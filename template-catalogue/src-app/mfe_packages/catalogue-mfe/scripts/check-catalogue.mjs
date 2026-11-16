#!/usr/bin/env node
// Checks the catalogue against the installed `@gears-frontx/ui-kit`: every component the kit exports has a page (an example `src/examples/<name>.tsx` or a foundations page `src/pages/<name>-page.tsx`), every example names a component the kit exports, and the example files, the foundation pages and `src/shared.tsx` import only the kit, React, the packages the kit itself declares in dependencies and peerDependencies and the catalogue's own helpers. After a kit bump the check lists each component the new version adds without a page and each example whose component it dropped.
//
// Usage (from the package directory):
//   node scripts/check-catalogue.mjs              read the kit this package resolves
//   node scripts/check-catalogue.mjs --kit <dir>  read the kit installed at <dir> (the folder holding its package.json)
//
// Only Node built-ins, the `typescript` package the package pins as a devDependency and this package's own files are used, so the package stays self-contained.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

export const PACKAGE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const KIT_PACKAGE = '@gears-frontx/ui-kit';
/** The kit's barrel, which re-exports one `components/<name>/public.js` per component. */
export const KIT_BARREL = 'dist/index.d.ts';
export const EXAMPLES_DIR = 'src/examples';
export const PAGES_DIR = 'src/pages';
export const SHARED_FILE = 'src/shared.tsx';
/** A foundations page file: `src/pages/<slug>-page.tsx`. */
const PAGE_FILE = /^(.+)-page\.tsx$/;
/** The strict re-export form of the kit's barrel: `./components/<name>/public.js`. */
const COMPONENT_REEXPORT = /^\.\/components\/([a-z0-9-]+)\/public\.js$/;
/** A deeper `public.js` path below a component folder, a plugin of that component: `./components/<name>/<more>/public.js`. */
const COMPONENT_PLUGIN = /^\.\/components\/[a-z0-9-]+\/.+\/public\.js$/;
/** Any specifier that reaches into a component folder: `./components/<name>/`. */
const COMPONENT_FOLDER = /^\.\/components\/([a-z0-9-]+)\//;

/**
 * The folder of the installed kit, resolved from the package directory.
 * @param {string} packageDir
 */
export function resolveKitDir(packageDir) {
  // @cpt-begin:cpt-template-catalogue-flow-catalogue-coverage-check:p1:inst-resolve-kit
  try {
    return path.dirname(createRequire(path.join(packageDir, 'package.json')).resolve(`${KIT_PACKAGE}/package.json`));
  } catch {
    throw new Error(`${KIT_PACKAGE} is not installed where ${packageDir} resolves packages; run the check on an installed copy, or name the kit with --kit <dir>`);
  }
  // @cpt-end:cpt-template-catalogue-flow-catalogue-coverage-check:p1:inst-resolve-kit
}

/**
 * The installed kit's version, the packages it declares (dependencies and peerDependencies) and its components.
 * @param {string} kitDir
 */
// @cpt-algo:cpt-template-catalogue-algo-catalogue-coverage-list-kit-components:p1
export function readKit(kitDir) {
  // @cpt-begin:cpt-template-catalogue-algo-catalogue-coverage-list-kit-components:p1:inst-read-barrel
  const packageFile = path.join(kitDir, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(packageFile, 'utf8'));
  if (pkg.name !== KIT_PACKAGE) throw new Error(`${packageFile} names ${String(pkg.name)}, not ${KIT_PACKAGE}: --kit <dir> must name the installed kit's own folder`);
  const barrelPath = path.join(kitDir, KIT_BARREL);
  // The barrel is a `.d.ts`, so it parses as TypeScript, not as the TSX the catalogue's own sources parse as.
  const specifiers = importSpecifiers(fs.readFileSync(barrelPath, 'utf8'), ts.ScriptKind.TS).map((found) => found.specifier);
  // @cpt-end:cpt-template-catalogue-algo-catalogue-coverage-list-kit-components:p1:inst-read-barrel
  // @cpt-begin:cpt-template-catalogue-algo-catalogue-coverage-list-kit-components:p1:inst-take-components
  const components = [...new Set(specifiers.map((specifier) => specifier.match(COMPONENT_REEXPORT)?.[1]).filter((name) => name !== undefined))].sort();
  // Every specifier that reaches into a component folder another way than the strict re-export or a deeper public.js of a component that form names: one like that means the barrel reshaped part of its re-exports and the list would be partial.
  const reshaped = [...new Set(specifiers.flatMap((specifier) => {
    if (COMPONENT_REEXPORT.test(specifier)) return [];
    const name = specifier.match(COMPONENT_FOLDER)?.[1];
    if (name === undefined || (components.includes(name) && COMPONENT_PLUGIN.test(specifier))) return [];
    return [name];
  }))].sort();
  // @cpt-end:cpt-template-catalogue-algo-catalogue-coverage-list-kit-components:p1:inst-take-components
  // @cpt-begin:cpt-template-catalogue-algo-catalogue-coverage-list-kit-components:p1:inst-refuse-empty
  if (reshaped.length > 0) throw new Error(`${barrelPath} re-exports ${reshaped.join(', ')} outside the './components/<name>/public.js' form: the kit's barrel changed shape, so the check cannot list its components`);
  if (components.length === 0) throw new Error(`${barrelPath} re-exports no ./components/<name>/public.js: the kit's barrel changed shape, so the check cannot list its components`);
  // @cpt-end:cpt-template-catalogue-algo-catalogue-coverage-list-kit-components:p1:inst-refuse-empty
  // @cpt-begin:cpt-template-catalogue-algo-catalogue-coverage-list-kit-components:p1:inst-return-components
  // What the kit declares in dependencies and peerDependencies is what any kit consumer has installed, so an example may import it too.
  const dependencies = [...new Set([...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.peerDependencies ?? {})])].sort();
  return { version: String(pkg.version), dependencies, components };
  // @cpt-end:cpt-template-catalogue-algo-catalogue-coverage-list-kit-components:p1:inst-return-components
}

/**
 * The catalogue's pages that can show a kit component: the example slugs and the foundations page slugs.
 * @param {string} packageDir
 */
// @cpt-algo:cpt-template-catalogue-algo-catalogue-coverage-list-pages:p1
export function readPages(packageDir) {
  // @cpt-begin:cpt-template-catalogue-algo-catalogue-coverage-list-pages:p1:inst-list-examples
  const examples = fs.readdirSync(path.join(packageDir, EXAMPLES_DIR)).filter((name) => name.endsWith('.tsx')).map((name) => name.slice(0, -'.tsx'.length)).sort();
  // @cpt-end:cpt-template-catalogue-algo-catalogue-coverage-list-pages:p1:inst-list-examples
  // @cpt-begin:cpt-template-catalogue-algo-catalogue-coverage-list-pages:p1:inst-list-foundations
  const foundations = fs.readdirSync(path.join(packageDir, PAGES_DIR)).map((name) => PAGE_FILE.exec(name)?.[1]).filter((slug) => slug !== undefined).sort();
  // @cpt-end:cpt-template-catalogue-algo-catalogue-coverage-list-pages:p1:inst-list-foundations
  // @cpt-begin:cpt-template-catalogue-algo-catalogue-coverage-list-pages:p1:inst-return-pages
  return { examples, foundations };
  // @cpt-end:cpt-template-catalogue-algo-catalogue-coverage-list-pages:p1:inst-return-pages
}

/**
 * Kit components without a page, and examples without a kit component.
 * @param {string[]} components
 * @param {{ examples: string[], foundations: string[] }} pages
 * @param {string} version
 */
// @cpt-algo:cpt-template-catalogue-algo-catalogue-coverage-compare:p1
// @cpt-dod:cpt-template-catalogue-dod-catalogue-coverage-every-component:p1
export function coverageProblems(components, pages, version) {
  // @cpt-begin:cpt-template-catalogue-algo-catalogue-coverage-compare:p1:inst-index-pages
  const problems = [];
  const covered = new Set([...pages.examples, ...pages.foundations]);
  const exported = new Set(components);
  // @cpt-end:cpt-template-catalogue-algo-catalogue-coverage-compare:p1:inst-index-pages
  // @cpt-begin:cpt-template-catalogue-algo-catalogue-coverage-compare:p1:inst-missing-page
  for (const component of components) if (!covered.has(component)) problems.push(`${KIT_PACKAGE} ${version} exports ${component}, which has no page: add ${EXAMPLES_DIR}/${component}.tsx (or a foundations page ${PAGES_DIR}/${component}-page.tsx) built from kit components`);
  // @cpt-end:cpt-template-catalogue-algo-catalogue-coverage-compare:p1:inst-missing-page
  // @cpt-begin:cpt-template-catalogue-algo-catalogue-coverage-compare:p1:inst-orphan-example
  for (const example of pages.examples) if (!exported.has(example)) problems.push(`${EXAMPLES_DIR}/${example}.tsx names no component ${KIT_PACKAGE} ${version} exports`);
  // @cpt-end:cpt-template-catalogue-algo-catalogue-coverage-compare:p1:inst-orphan-example
  // @cpt-begin:cpt-template-catalogue-algo-catalogue-coverage-compare:p1:inst-return-sorted
  return problems.sort();
  // @cpt-end:cpt-template-catalogue-algo-catalogue-coverage-compare:p1:inst-return-sorted
}

/**
 * The parser kind a file's extension asks for: TSX for `.tsx`, JSX for `.jsx`, TS for `.ts`, `.mts` and `.cts` (a `.d.ts` included) and JS for `.js`, `.mjs` and `.cjs`. The kinds matter beyond markup: parsed as TSX, a `.ts` helper's generic arrow or angle-bracket assertion reads as JSX and hides the imports after it.
 * @param {string} file
 * @returns {ts.ScriptKind}
 */
function scriptKindOf(file) {
  if (/\.tsx$/.test(file)) return ts.ScriptKind.TSX;
  if (/\.jsx$/.test(file)) return ts.ScriptKind.JSX;
  if (/\.[cm]?ts$/.test(file)) return ts.ScriptKind.TS;
  return ts.ScriptKind.JS;
}

/**
 * The module specifiers a source file imports or re-exports, with their lines, read from the syntax tree the TypeScript parser builds: the tree is the language's own reading of the text, so a quote inside a regex literal or JSX text opens no string, a specifier inside a template literal's interpolation is read and comments hide nothing, and every import, re-export (a namespace re-export `export * as ns from` included, which the scanner of `ts.preProcessFile` does not report), dynamic import, `require` call and `import()` in a type position is reported.
 * @param {string} text
 * @param {ts.ScriptKind} [scriptKind] - the kind to parse `text` as: TSX by default, `scriptKindOf(file)` for the catalogue's sources so each is read as its extension asks, TS for the kit's `.d.ts` barrel
 */
// @cpt-algo:cpt-template-catalogue-algo-catalogue-coverage-read-imports:p1
export function importSpecifiers(text, scriptKind = ts.ScriptKind.TSX) {
  // @cpt-begin:cpt-template-catalogue-algo-catalogue-coverage-read-imports:p1:inst-match-forms
  const source = ts.createSourceFile('example.tsx', text, ts.ScriptTarget.Latest, true, scriptKind);
  const found = [];
  const visit = (node) => {
    const literal = moduleSpecifierLiteral(node);
    // The line is the one the module specifier sits on: the parser stamps every node with its position, and the source file turns that into a line.
    if (literal) found.push({ specifier: literal.text, line: source.getLineAndCharacterOfPosition(literal.getStart(source)).line + 1 });
    ts.forEachChild(node, visit);
  };
  visit(source);
  // @cpt-end:cpt-template-catalogue-algo-catalogue-coverage-read-imports:p1:inst-match-forms
  // @cpt-begin:cpt-template-catalogue-algo-catalogue-coverage-read-imports:p1:inst-return-in-line-order
  // A stable sort keeps two specifiers of one line in the order the tree reads them.
  return found.sort((a, b) => a.line - b.line);
  // @cpt-end:cpt-template-catalogue-algo-catalogue-coverage-read-imports:p1:inst-return-in-line-order
}

/**
 * The literal that names the module of an import, re-export, `require` or dynamic `import()`, or undefined when the node names none: a static import or export declaration, a namespace re-export and an `import x = require('x')` alias name it with a string literal, a dynamic `import()` or `require()` call with a string literal or a template literal without interpolation, and `import('x')` in a type position with its argument.
 * @param {ts.Node} node
 * @returns {ts.StringLiteral | ts.NoSubstitutionTemplateLiteral | undefined}
 */
function moduleSpecifierLiteral(node) {
  if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) return node.moduleSpecifier;
  if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference) && ts.isStringLiteral(node.moduleReference.expression)) return node.moduleReference.expression;
  if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) {
    const argument = node.arguments[0];
    if (argument && (ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument))) return argument;
  }
  if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) return node.argument.literal;
  return undefined;
}

/** The package name of a bare specifier: `@scope/name/sub` gives `@scope/name`, `name/sub` gives `name`. @param {string} specifier */
function packageOf(specifier) {
  // @cpt-begin:cpt-template-catalogue-algo-catalogue-coverage-check-imports:p1:inst-package-name
  const parts = specifier.split('/');
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
  // @cpt-end:cpt-template-catalogue-algo-catalogue-coverage-check-imports:p1:inst-package-name
}

/**
 * The files whose imports the check holds: every source file below the examples and foundation pages folders, subfolders included, and the shared helper.
 * @param {string} packageDir
 */
export function checkedFiles(packageDir) {
  // @cpt-begin:cpt-template-catalogue-algo-catalogue-coverage-check-imports:p1:inst-list-files
  // Recursive: a relative import may reach any file below the two folders (inst-allow-own-helpers), so every such file is held to the rule too.
  const list = (dir) => fs.readdirSync(path.join(packageDir, dir), { recursive: true, encoding: 'utf8' }).map((name) => name.split(path.sep).join('/')).filter((name) => /\.[cm]?[jt]sx?$/.test(name)).sort().map((name) => `${dir}/${name}`);
  return [...list(EXAMPLES_DIR), ...list(PAGES_DIR), SHARED_FILE];
  // @cpt-end:cpt-template-catalogue-algo-catalogue-coverage-check-imports:p1:inst-list-files
}

/**
 * Imports outside what an example may use.
 * @param {string} packageDir
 * @param {string[]} kitDependencies - the packages the installed kit declares in dependencies and peerDependencies
 */
// @cpt-algo:cpt-template-catalogue-algo-catalogue-coverage-check-imports:p1
// @cpt-dod:cpt-template-catalogue-dod-catalogue-coverage-imports:p1
export function importProblems(packageDir, kitDependencies) {
  // @cpt-begin:cpt-template-catalogue-algo-catalogue-coverage-check-imports:p1:inst-allowed-sets
  const problems = [];
  const allowedPackages = new Set([KIT_PACKAGE, 'react', ...kitDependencies]);
  const helperRoots = [EXAMPLES_DIR, PAGES_DIR].map((dir) => `${path.join(packageDir, dir)}${path.sep}`);
  const sharedFile = path.join(packageDir, SHARED_FILE);
  // @cpt-end:cpt-template-catalogue-algo-catalogue-coverage-check-imports:p1:inst-allowed-sets
  // @cpt-begin:cpt-template-catalogue-algo-catalogue-coverage-check-imports:p1:inst-each-file
  for (const file of checkedFiles(packageDir)) {
    // @cpt-begin:cpt-template-catalogue-algo-catalogue-coverage-check-imports:p1:inst-read-specifiers
    const specifiers = importSpecifiers(fs.readFileSync(path.join(packageDir, file), 'utf8'), scriptKindOf(file));
    // @cpt-end:cpt-template-catalogue-algo-catalogue-coverage-check-imports:p1:inst-read-specifiers
    for (const { specifier, line } of specifiers) {
      // @cpt-begin:cpt-template-catalogue-algo-catalogue-coverage-check-imports:p1:inst-allow-own-helpers
      if (specifier.startsWith('.')) {
        const target = path.resolve(path.dirname(path.join(packageDir, file)), specifier);
        if (target === sharedFile || target === sharedFile.replace(/\.tsx$/, '') || helperRoots.some((root) => target.startsWith(root))) continue;
        problems.push(`${file}:${line}: imports ${specifier}, outside the catalogue's examples, foundation pages and ${SHARED_FILE}`);
        continue;
      }
      // @cpt-end:cpt-template-catalogue-algo-catalogue-coverage-check-imports:p1:inst-allow-own-helpers
      // @cpt-begin:cpt-template-catalogue-algo-catalogue-coverage-check-imports:p1:inst-allow-packages
      if (allowedPackages.has(packageOf(specifier))) continue;
      // @cpt-end:cpt-template-catalogue-algo-catalogue-coverage-check-imports:p1:inst-allow-packages
      // @cpt-begin:cpt-template-catalogue-algo-catalogue-coverage-check-imports:p1:inst-report-other
      problems.push(`${file}:${line}: imports ${specifier}; an example imports only ${KIT_PACKAGE}, react, a package the kit declares in dependencies or peerDependencies and the catalogue's own helpers`);
      // @cpt-end:cpt-template-catalogue-algo-catalogue-coverage-check-imports:p1:inst-report-other
    }
  }
  // @cpt-end:cpt-template-catalogue-algo-catalogue-coverage-check-imports:p1:inst-each-file
  // @cpt-begin:cpt-template-catalogue-algo-catalogue-coverage-check-imports:p1:inst-return-problems
  return problems;
  // @cpt-end:cpt-template-catalogue-algo-catalogue-coverage-check-imports:p1:inst-return-problems
}

/**
 * Every problem of the catalogue against the installed kit.
 * @param {{ packageDir?: string, kitDir?: string }} [options]
 */
// @cpt-flow:cpt-template-catalogue-flow-catalogue-coverage-check:p1
export function checkCatalogue({ packageDir = PACKAGE_DIR, kitDir } = {}) {
  // @cpt-begin:cpt-template-catalogue-flow-catalogue-coverage-check:p1:inst-read-kit
  const kit = readKit(kitDir ?? resolveKitDir(packageDir));
  // @cpt-end:cpt-template-catalogue-flow-catalogue-coverage-check:p1:inst-read-kit
  // @cpt-begin:cpt-template-catalogue-flow-catalogue-coverage-check:p1:inst-read-pages
  const pages = readPages(packageDir);
  // @cpt-end:cpt-template-catalogue-flow-catalogue-coverage-check:p1:inst-read-pages
  // @cpt-begin:cpt-template-catalogue-flow-catalogue-coverage-check:p1:inst-collect-problems
  const problems = [...coverageProblems(kit.components, pages, kit.version), ...importProblems(packageDir, kit.dependencies)];
  // @cpt-end:cpt-template-catalogue-flow-catalogue-coverage-check:p1:inst-collect-problems
  // @cpt-begin:cpt-template-catalogue-flow-catalogue-coverage-check:p1:inst-return-problems
  return { kit, pages, problems };
  // @cpt-end:cpt-template-catalogue-flow-catalogue-coverage-check:p1:inst-return-problems
}

/** @param {string[]} argv */
// @cpt-dod:cpt-template-catalogue-dod-catalogue-coverage-command:p2
export function parseArgs(argv) {
  // @cpt-begin:cpt-template-catalogue-flow-catalogue-coverage-check:p1:inst-parse-args
  const args = { kitDir: undefined };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--kit' && argv[index + 1] && !argv[index + 1].startsWith('--')) args.kitDir = path.resolve(argv[++index]);
    else throw new Error(`unknown argument ${arg}; the only option is --kit <dir>`);
  }
  return args;
  // @cpt-end:cpt-template-catalogue-flow-catalogue-coverage-check:p1:inst-parse-args
}

function main() {
  // @cpt-begin:cpt-template-catalogue-flow-catalogue-coverage-check:p1:inst-run-check
  const { kit, pages, problems } = checkCatalogue({ kitDir: parseArgs(process.argv.slice(2)).kitDir });
  // @cpt-end:cpt-template-catalogue-flow-catalogue-coverage-check:p1:inst-run-check
  // @cpt-begin:cpt-template-catalogue-flow-catalogue-coverage-check:p1:inst-report-problems
  if (problems.length > 0) {
    console.error(`The catalogue does not cover ${KIT_PACKAGE} ${kit.version}:\n${problems.map((problem) => `  ${problem}`).join('\n')}`);
    process.exitCode = 1;
    return;
  }
  // @cpt-end:cpt-template-catalogue-flow-catalogue-coverage-check:p1:inst-report-problems
  // @cpt-begin:cpt-template-catalogue-flow-catalogue-coverage-check:p1:inst-report-match
  console.log(`The catalogue covers all ${kit.components.length} components of ${KIT_PACKAGE} ${kit.version} (${pages.examples.length} examples, ${pages.foundations.length} foundation pages), and its examples import only what they may.`);
  // @cpt-end:cpt-template-catalogue-flow-catalogue-coverage-check:p1:inst-report-match
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (invokedPath === fileURLToPath(import.meta.url)) {
  // @cpt-begin:cpt-template-catalogue-flow-catalogue-coverage-check:p1:inst-fail-on-error
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
  // @cpt-end:cpt-template-catalogue-flow-catalogue-coverage-check:p1:inst-fail-on-error
}
