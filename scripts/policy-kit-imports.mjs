#!/usr/bin/env node
// Kit import policy of the packages a screen bundles: a screen's `vite.config.ts` under `src-app/mfe_packages/` lists the site's own source packages its remote bundles instead of sharing (`vitePluginMfeGts({ exclude: [...] })`). Inside such a bundled package, an import from `@gears-frontx/ui-kit` that carries a value and an inline type in one statement, such as `import { ChartContainer, type ChartConfig } from '@gears-frontx/ui-kit';`, makes the unit producer rewrite the value to its own file and leave a bare `import "@gears-frontx/ui-kit";` in the built screen chunk, which loads the kit's whole barrel and broke five screens at mount. A separate `import type` line leaves nothing behind. This policy finds the bundled packages from the screens' exclude lists alone (no hard-coded package list), reads their sources where the templates deliver them (`src-app/verify_packages/`), and refuses every mixed value-plus-inline-type import from the kit, the barrel and its subpaths included.
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { isEntryPoint } from './entry-point.mjs';
import { findTemplateDirs } from './template-discovery.mjs';

/** The UI kit whose barrel a bundled package must not leave a bare import of. */
export const KIT = '@gears-frontx/ui-kit';

/** The template folder that holds the screens, whose vite configs name the bundled packages. */
const SCREEN_PACKAGES = path.join('src-app', 'mfe_packages');

/** The template folder that holds the sources of the packages a template delivers (the composed site takes them from here). */
const SOURCE_PACKAGES = path.join('src-app', 'verify_packages');

/** The source file extensions a kit import can sit in. */
const SOURCE_FILE = /\.(?:tsx?|jsx?|mts|cts|mjs|cjs)$/;

/** The directory names never scanned for sources. */
const SKIPPED_DIRS = new Set(['dist', 'node_modules', 'coverage', '.git']);

const MESSAGE = 'move the types to a separate `import type` line: an inline type next to a value in a bundled package leaves a bare import of the kit\'s barrel in the built screen';

/** Whether a module specifier is the kit's barrel or one of its subpaths. */
// @cpt-algo:cpt-site-algo-repository-policies-check-kit-imports:p3
function isKitModule(specifier) {
  return specifier === KIT || specifier.startsWith(`${KIT}/`);
}

/**
 * Whether one import declaration carries both a value and an inline type: a default or namespace binding or a named element without `type` is a value, a named element with `type` is an inline type, and a whole-statement `import type` is neither mixed nor a value import at all.
 * @param {ts.ImportDeclaration} node
 * @returns {boolean}
 */
export function isMixedKitImport(node) {
  // @cpt-begin:cpt-site-algo-repository-policies-check-kit-imports:p3:inst-judge-import
  const clause = node.importClause;
  if (!clause || clause.isTypeOnly) return false;
  if (!isKitModule(ts.isStringLiteral(node.moduleSpecifier) ? node.moduleSpecifier.text : '')) return false;
  const elements = clause.namedBindings && ts.isNamedImports(clause.namedBindings) ? clause.namedBindings.elements : [];
  const values = (clause.name ? 1 : 0) + elements.filter((element) => !element.isTypeOnly).length;
  const inlineTypes = elements.filter((element) => element.isTypeOnly).length;
  return values > 0 && inlineTypes > 0;
  // @cpt-end:cpt-site-algo-repository-policies-check-kit-imports:p3:inst-judge-import
}

/**
 * The lines of the mixed kit imports of one source file, or an error message when the file cannot be read or parsed.
 * @param {string} file - absolute path
 * @returns {{ lines: number[], errors: string[] }}
 */
export function mixedKitImportLines(file) {
  // @cpt-begin:cpt-site-algo-repository-policies-check-kit-imports:p3:inst-check-file
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    return { lines: [], errors: [`${file}: cannot be read: ${error instanceof Error ? error.message : String(error)}`] };
  }
  const kind = file.endsWith('.tsx') || file.endsWith('.jsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
  const lines = [];
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement) && isMixedKitImport(statement)) {
      lines.push(source.getLineAndCharacterOfPosition(statement.getStart(source)).line + 1);
    }
  }
  return { lines, errors: [] };
  // @cpt-end:cpt-site-algo-repository-policies-check-kit-imports:p3:inst-check-file
}

/**
 * The package names the screens bundle, read from the `exclude` list of every template screen's `vitePluginMfeGts({...})` call, with the config each name comes from.
 * @param {string} root - repository root
 * @returns {{ names: Map<string, string>, errors: string[] }} - a package name mapped to the config that excludes it (relative, `/` separators)
 */
export function bundledPackages(root) {
  /** @type {Map<string, string>} */
  const names = new Map();
  const errors = [];
  // @cpt-begin:cpt-site-algo-repository-policies-check-kit-imports:p3:inst-read-excludes
  for (const templateDir of findTemplateDirs(root)) {
    const packagesDir = path.join(templateDir, SCREEN_PACKAGES);
    if (!fs.existsSync(packagesDir)) continue;
    for (const entry of fs.readdirSync(packagesDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      // A screen package sits one level under mfe_packages/; the shared folder and dot entries hold no screen.
      if (!entry.isDirectory() || entry.name === 'shared' || entry.name.startsWith('.')) continue;
      const config = path.join(packagesDir, entry.name, 'vite.config.ts');
      if (!fs.existsSync(config)) continue;
      const source = ts.createSourceFile(config, fs.readFileSync(config, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
      const visit = (/** @type {ts.Node} */ node) => {
        if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'vitePluginMfeGts') {
          const argument = node.arguments[0];
          if (argument && ts.isObjectLiteralExpression(argument)) {
            for (const property of argument.properties) {
              if (ts.isPropertyAssignment(property) && ts.isIdentifier(property.name) && property.name.text === 'exclude' && ts.isArrayLiteralExpression(property.initializer)) {
                for (const element of property.initializer.elements) {
                  if (ts.isStringLiteral(element) && element.text !== '') names.set(element.text, path.relative(root, config).split(path.sep).join('/'));
                }
              }
            }
          }
        }
        ts.forEachChild(node, visit);
      };
      ts.forEachChild(source, visit);
    }
  }
  // @cpt-end:cpt-site-algo-repository-policies-check-kit-imports:p3:inst-read-excludes
  return { names, errors };
}

/**
 * Every source directory whose delivered package.json names `name`, as absolute paths (a package one template delivers may be composed through several).
 * @param {string} root
 * @param {string} name
 * @returns {string[]}
 */
export function packageSourceDirs(root, name) {
  const dirs = [];
  // @cpt-begin:cpt-site-algo-repository-policies-check-kit-imports:p3:inst-find-sources
  for (const templateDir of findTemplateDirs(root)) {
    const packagesDir = path.join(templateDir, SOURCE_PACKAGES);
    if (!fs.existsSync(packagesDir)) continue;
    for (const entry of fs.readdirSync(packagesDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
      const manifest = path.join(packagesDir, entry.name, 'package.json');
      if (!fs.existsSync(manifest)) continue;
      let pkg;
      try {
        pkg = JSON.parse(fs.readFileSync(manifest, 'utf8'));
      } catch {
        continue;
      }
      if (pkg.name === name) dirs.push(path.join(packagesDir, entry.name));
    }
  }
  // @cpt-end:cpt-site-algo-repository-policies-check-kit-imports:p3:inst-find-sources
  return dirs;
}

/** Every source file under a directory, as absolute paths, sorted, the installs and the build output out. */
function sourceFiles(dir) {
  // @cpt-begin:cpt-site-algo-repository-policies-check-kit-imports:p3:inst-list-files
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => {
      const child = path.join(dir, entry.name);
      if (entry.isDirectory()) return SKIPPED_DIRS.has(entry.name) ? [] : sourceFiles(child);
      return entry.isFile() && SOURCE_FILE.test(entry.name) ? [child] : [];
    });
  // @cpt-end:cpt-site-algo-repository-policies-check-kit-imports:p3:inst-list-files
}

/**
 * @param {string} root - repository root
 * @returns {{ errors: string[], checked: number, packages: number }} - `checked` counts the source files read, `packages` the bundled packages found
 */
// @cpt-dod:cpt-site-dod-repository-policies-kit-imports:p3
export function runPolicyKitImports(root) {
  const { names, errors: discoveryErrors } = bundledPackages(root);
  const errors = [...discoveryErrors];
  let checked = 0;
  for (const [name, config] of [...names].sort(([a], [b]) => a.localeCompare(b))) {
    const dirs = packageSourceDirs(root, name);
    // @cpt-begin:cpt-site-algo-repository-policies-check-kit-imports:p3:inst-if-no-source
    if (dirs.length === 0) {
      errors.push(`${config}: excludes ${name}, whose sources no template delivers under ${SOURCE_PACKAGES.split(path.sep).join('/')}; the policy cannot check them`);
      continue;
    }
    // @cpt-end:cpt-site-algo-repository-policies-check-kit-imports:p3:inst-if-no-source
    for (const dir of dirs) {
      for (const file of sourceFiles(dir)) {
        checked += 1;
        const { lines, errors: readErrors } = mixedKitImportLines(file);
        errors.push(...readErrors);
        // @cpt-begin:cpt-site-algo-repository-policies-check-kit-imports:p3:inst-report-mixed
        const where = path.relative(root, file).split(path.sep).join('/');
        for (const line of lines) errors.push(`${where}:${line}: ${MESSAGE} (npm run policy:kit-imports)`);
        // @cpt-end:cpt-site-algo-repository-policies-check-kit-imports:p3:inst-report-mixed
      }
    }
  }
  // @cpt-begin:cpt-site-algo-repository-policies-check-kit-imports:p3:inst-return-result
  return { errors, checked, packages: names.size };
  // @cpt-end:cpt-site-algo-repository-policies-check-kit-imports:p3:inst-return-result
}

// @cpt-flow:cpt-site-flow-repository-policies-run-policy:p3
if (isEntryPoint(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  // @cpt-begin:cpt-site-flow-repository-policies-run-policy:p3:inst-run-policy
  const { errors, checked, packages } = runPolicyKitImports(root);
  // @cpt-end:cpt-site-flow-repository-policies-run-policy:p3:inst-run-policy
  // @cpt-begin:cpt-site-flow-repository-policies-run-policy:p3:inst-if-findings
  if (errors.length > 0) {
    for (const error of errors) console.error(`policy:kit-imports: ${error}`);
    process.exit(1);
  }
  // @cpt-end:cpt-site-flow-repository-policies-run-policy:p3:inst-if-findings
  // @cpt-begin:cpt-site-flow-repository-policies-run-policy:p3:inst-report-checked
  console.log(`policy:kit-imports: ${packages} bundled package(s), ${checked} source files, no kit import mixes a value and an inline type`);
  // @cpt-end:cpt-site-flow-repository-policies-run-policy:p3:inst-report-checked
}
