#!/usr/bin/env node
// The pin writer next to policy:pins (architecture/ADR/0008-exact-registry-pins.md): `npm run pins:set -- <package>@<version> ...` writes each named `@gears-frontx/*` registry version, exactly, into the repository's package.json, the site application's (site/package.json) and every template package.json policy:pins checks, wherever the package is a dependency or a dev dependency. A package a file does not name is left out of that file. It refuses a version that is not exact, a package outside the scope, a shell workspace or the shell itself (their versions are the applied shell's), a package a template here delivers (its pin is that package's own version) and a package named twice, and writes nothing then. It installs nothing: the lock files follow with `npm install` and `npm install --prefix site`, and policy:pins checks the result.
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { isEntryPoint } from './entry-point.mjs';
import { ECOSYSTEM_SCOPE, EXACT_VERSION, PIN_FIELDS, expectedPins, templatePackageFiles } from './policy-pins.mjs';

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
 * @returns {{ written: Map<string, string[]>, updates: number }} for each package, the files one of its pins was written into (repository-relative), and the number of files that changed
 */
export function setPins(root, pins) {
  const shell = JSON.parse(fs.readFileSync(path.join(root, 'site', 'package.json'), 'utf8'));
  const { pins: expected } = expectedPins(root);
  for (const name of pins.keys()) {
    if (name === shell.name) throw new Error(`${name}: its version is the applied shell's own, not an ecosystem pin; pins:set does not write it`);
    const source = expected.get(name)?.source;
    if (source !== undefined && source !== 'site/package.json') throw new Error(`${name}: its version is ${source}'s own, not an ecosystem pin; pins:set does not write it`);
  }
  const files = ['package.json', path.join('site', 'package.json'), ...templatePackageFiles(root).map((file) => path.relative(root, file))];
  /** The files each requested package is named in, repository-relative. @type {Map<string, string[]>} */
  const named = new Map([...pins.keys()].map((name) => [name, []]));
  /** @type {Map<string, string[]>} */
  const written = new Map([...pins.keys()].map((name) => [name, []]));
  const updates = [];
  for (const file of files) {
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    const pkg = JSON.parse(text);
    const where = file.split(path.sep).join('/');
    let changed = false;
    for (const [name, version] of pins) {
      const fields = PIN_FIELDS.filter((field) => pkg[field]?.[name] !== undefined);
      if (fields.length === 0) continue;
      /** @type {string[]} */ (named.get(name)).push(where);
      let packageChanged = false;
      for (const field of fields) {
        if (pkg[field][name] !== version) {
          pkg[field][name] = version;
          changed = true;
          packageChanged = true;
        }
      }
      if (packageChanged) /** @type {string[]} */ (written.get(name)).push(where);
    }
    if (changed) updates.push({ file, text: `${JSON.stringify(pkg, null, 2)}\n` });
  }
  const unused = [...named].filter(([, places]) => places.length === 0).map(([name]) => name);
  if (unused.length > 0) throw new Error(`${unused.join(', ')}: no package.json here depends on it; nothing was written`);
  for (const { file, text } of updates) fs.writeFileSync(path.join(root, file), text);
  return { written, updates: updates.length };
}

if (isEntryPoint(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  try {
    const { written, updates } = setPins(root, parsePinArgs(process.argv.slice(2)));
    for (const [name, files] of written) console.log(files.length === 0 ? `pins:set: ${name}: already at the requested version` : `pins:set: ${name} in ${files.length} file(s): ${files.join(', ')}`);
    if (updates > 0) console.log('pins:set: run npm install (and npm install --prefix site) to move the lock files, then npm run policy:pins');
  } catch (error) {
    console.error(`pins:set: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
