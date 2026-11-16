#!/usr/bin/env node
// The pin writer next to policy:pins (architecture/ADR/0008-exact-registry-pins.md): `npm run pins:set -- <package>@<version> ...` writes each named `@gears-frontx/*` registry version, exactly, into the repository's package.json, the site application's (site/package.json) and every template package.json policy:pins checks, wherever the package is a dependency or a dev dependency. A package a file does not name is left out of that file. It refuses a version that is not exact, a package outside the scope, a shell workspace or the shell itself (their versions are the applied shell's), a package a template here delivers (its pin is that package's own version) and a package named twice, and writes nothing then. It installs nothing: the lock files follow with `npm install` and `npm install --prefix site`, and policy:pins checks the result.
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { isEntryPoint } from './entry-point.mjs';
import { expectedPins, templatePackageFiles } from './policy-pins.mjs';

const ECOSYSTEM_SCOPE = '@gears-frontx/';
const EXACT_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const FIELDS = ['dependencies', 'devDependencies'];

/**
 * The requested pins, `<package>@<version>` each.
 * @param {string[]} args
 * @returns {Map<string, string>}
 */
export function parsePinArgs(args) {
  if (args.length === 0) throw new Error('usage: npm run pins:set -- <@gears-frontx/package>@<exact version> ...');
  const pins = new Map();
  for (const arg of args) {
    const at = arg.lastIndexOf('@');
    const name = at > 0 ? arg.slice(0, at) : '';
    const version = at > 0 ? arg.slice(at + 1) : '';
    if (!name.startsWith(ECOSYSTEM_SCOPE)) throw new Error(`${arg}: only @gears-frontx/* packages are pinned here, as <package>@<version>`);
    if (name === ECOSYSTEM_SCOPE) throw new Error(`${arg}: a package name is required after ${ECOSYSTEM_SCOPE}`);
    if (!EXACT_VERSION.test(version)) throw new Error(`${arg}: "${version}" is not an exact version; the ecosystem is pinned exactly (ADR 0008)`);
    if (pins.has(name)) throw new Error(`${arg}: ${name} is given more than once; name each package once`);
    pins.set(name, version);
  }
  return pins;
}

/**
 * Writes the pins into every package.json that names them.
 * @param {string} root - the repository root
 * @param {Map<string, string>} pins
 * @returns {{ written: Map<string, string[]> }} for each package, the files it was written into (repository-relative)
 */
export function setPins(root, pins) {
  const shell = JSON.parse(fs.readFileSync(path.join(root, 'site', 'package.json'), 'utf8'));
  const { pins: expected } = expectedPins(root);
  for (const name of pins.keys()) {
    const source = expected.get(name)?.source;
    if (name === shell.name || (source !== undefined && source !== 'site/package.json')) throw new Error(`${name}: its version is ${source ?? 'the applied shell'}'s own, not an ecosystem pin; pins:set does not write it`);
  }
  const files = ['package.json', path.join('site', 'package.json'), ...templatePackageFiles(root).map((file) => path.relative(root, file))];
  /** @type {Map<string, string[]>} */
  const written = new Map([...pins.keys()].map((name) => [name, []]));
  const updates = [];
  for (const file of files) {
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    const pkg = JSON.parse(text);
    let changed = false;
    for (const [name, version] of pins) {
      const fields = FIELDS.filter((field) => pkg[field]?.[name] !== undefined);
      if (fields.length === 0) continue;
      written.get(name)?.push(file.split(path.sep).join('/'));
      for (const field of fields) {
        if (pkg[field][name] !== version) {
          pkg[field][name] = version;
          changed = true;
        }
      }
    }
    if (changed) updates.push({ file, text: `${JSON.stringify(pkg, null, 2)}\n` });
  }
  const unused = [...written].filter(([, where]) => where.length === 0).map(([name]) => name);
  if (unused.length > 0) throw new Error(`${unused.join(', ')}: no package.json here depends on it; nothing was written`);
  for (const { file, text } of updates) fs.writeFileSync(path.join(root, file), text);
  return { written };
}

if (isEntryPoint(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  try {
    const { written } = setPins(root, parsePinArgs(process.argv.slice(2)));
    for (const [name, files] of written) console.log(`pins:set: ${name} in ${files.length} file(s): ${files.join(', ')}`);
    console.log('pins:set: run npm install (and npm install --prefix site) to move the lock files, then npm run policy:pins');
  } catch (error) {
    console.error(`pins:set: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
