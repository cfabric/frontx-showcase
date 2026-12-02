import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkCatalogue, importSpecifiers, parseArgs, readKit, resolveKitDir } from './check-catalogue.mjs';

const temporaryDirs = [];
afterEach(() => {
  for (const dir of temporaryDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

/** @param {Record<string, string>} files */
function tree(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'catalogue-check-'));
  temporaryDirs.push(root);
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
  return root;
}

/** A kit at `version` exporting `components`, depending on `dependencies` and asking for `peerDependencies`. */
function kit(components, { version = '9.9.9', dependencies = { 'lucide-react': '1.0.0' }, peerDependencies = { react: '^19.0.0', exceljs: '^4.4.0' } } = {}) {
  const reexports = components.map((name) => `export * from './components/${name}/public.js';`);
  // A deeper path (a data grid plugin) is part of its component, and the header comment names the shape without listing a component.
  if (components.length > 0) reexports.push(`export * from './components/${components[0]}/plugins/filters/public.js';`);
  return tree({
    'package.json': JSON.stringify({ name: '@gears-frontx/ui-kit', version, dependencies, peerDependencies }),
    'dist/index.d.ts': `// \`export * from './components/x/public'\` re-exports an already-separate chunk.\n${reexports.join('\n')}\n`,
  });
}

const EXAMPLE = "import { Button } from '@gears-frontx/ui-kit';\nimport { Row } from '../shared';\nexport default function Example() {\n  return <Row><Button /></Row>;\n}\n";

/** A catalogue package with these example and foundations page files. */
function catalogue({ examples = {}, pages = {}, shared = "import { type ReactNode } from 'react';\nexport const Row = ({ children }: { children: ReactNode }) => children;\n" } = {}) {
  return tree({
    'package.json': '{}',
    'src/examples/.gitkeep': '',
    'src/pages/.gitkeep': '',
    ...Object.fromEntries(Object.entries(examples).map(([name, text]) => [`src/examples/${name}.tsx`, text])),
    ...Object.fromEntries(Object.entries(pages).map(([name, text]) => [`src/pages/${name}`, text])),
    'src/shared.tsx': shared,
  });
}

describe('the kit', () => {
  it('lists one component per re-exported components/<name>/public.js, a plugin path folded into its component', () => {
    expect(readKit(kit(['button', 'card'])).components).toEqual(['button', 'card']);
  });

  it('refuses a barrel that names no component, so a changed kit layout is not read as an empty kit', () => {
    const dir = tree({ 'package.json': '{"name":"@gears-frontx/ui-kit","version":"1.0.0"}', 'dist/index.d.ts': "export * from './button.js';\n" });
    expect(() => readKit(dir)).toThrow(/re-exports no \.\/components/);
  });

  it('refuses a barrel that re-exports a component outside the public.js form, so a partly reshaped barrel is not read as full coverage', () => {
    const dir = tree({
      'package.json': '{"name":"@gears-frontx/ui-kit","version":"1.0.0"}',
      'dist/index.d.ts': "export * from './components/button/public.js';\nexport { Card } from './components/card/index.js';\n",
    });
    expect(() => readKit(dir)).toThrow(/re-exports card outside the '\.\/components\/<name>\/public\.js' form/);
  });

  it('refuses a barrel that re-exports a component outside the public.js form across lines, so a multi-line named export is not read as full coverage', () => {
    const dir = tree({
      'package.json': '{"name":"@gears-frontx/ui-kit","version":"1.0.0"}',
      'dist/index.d.ts': "export * from './components/button/public.js';\nexport {\n  Card,\n} from './components/card/index.js';\n",
    });
    expect(() => readKit(dir)).toThrow(/re-exports card outside the '\.\/components\/<name>\/public\.js' form/);
  });

  it('reads no component from a re-export inside a block comment, so commented-out exports are neither coverage nor a reshaped barrel', () => {
    const named = tree({
      'package.json': '{"name":"@gears-frontx/ui-kit","version":"1.0.0"}',
      'dist/index.d.ts': "/* export { Card } from './components/card/index.js'; */\nexport * from './components/button/public.js';\n",
    });
    expect(readKit(named).components).toEqual(['button']);
    const strictForm = tree({
      'package.json': '{"name":"@gears-frontx/ui-kit","version":"1.0.0"}',
      'dist/index.d.ts': "/*\nexport * from './components/card/public.js';\n*/\nexport * from './components/button/public.js';\n",
    });
    expect(readKit(strictForm).components).toEqual(['button']);
  });

  it('refuses a package.json that names another package, so --kit at a wrong folder names the package.json it found', () => {
    const dir = tree({ 'package.json': '{"name":"@gears-frontx/site","version":"1.0.0"}', 'dist/index.d.ts': "export * from './components/button/public.js';\n" });
    const packageFile = path.join(dir, 'package.json');
    expect(() => readKit(dir)).toThrow(/names @gears-frontx\/site, not @gears-frontx\/ui-kit/);
    expect(() => readKit(dir)).toThrow(new RegExp(`${packageFile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} names`));
  });

  it('resolves the kit installed where the package resolves packages, and says how to name it when it cannot', () => {
    const packageDir = tree({ 'package.json': '{}', 'node_modules/@gears-frontx/ui-kit/package.json': '{"name":"@gears-frontx/ui-kit","version":"1.0.0"}' });
    expect(fs.realpathSync(resolveKitDir(packageDir))).toBe(fs.realpathSync(path.join(packageDir, 'node_modules/@gears-frontx/ui-kit')));
    expect(() => resolveKitDir(catalogue())).toThrow(/--kit <dir>/);
  });
});

describe('coverage', () => {
  it('passes when every component has an example or a foundations page', () => {
    const packageDir = catalogue({ examples: { button: EXAMPLE }, pages: { 'grid-page.tsx': EXAMPLE, 'typography-page.tsx': EXAMPLE } });
    expect(checkCatalogue({ packageDir, kitDir: kit(['button', 'grid']) }).problems).toEqual([]);
  });

  it('names every component a new kit version adds without a page', () => {
    const packageDir = catalogue({ examples: { button: EXAMPLE } });
    expect(checkCatalogue({ packageDir, kitDir: kit(['button', 'grid', 'stepper'], { version: '1.2.0' }) }).problems).toEqual([
      expect.stringMatching(/^@gears-frontx\/ui-kit 1\.2\.0 exports grid, which has no page/),
      expect.stringMatching(/^@gears-frontx\/ui-kit 1\.2\.0 exports stepper, which has no page/),
    ]);
  });

  it('names an example whose component the kit no longer exports', () => {
    const packageDir = catalogue({ examples: { button: EXAMPLE, toast: EXAMPLE } });
    expect(checkCatalogue({ packageDir, kitDir: kit(['button']) }).problems).toEqual(['src/examples/toast.tsx names no component @gears-frontx/ui-kit 9.9.9 exports']);
  });
});

describe('imports', () => {
  it('reads static, type-only, side-effect, multi-line, re-export, dynamic and require imports with their lines', () => {
    const text = "import a from 'a';\nimport type { B } from 'b';\nimport 'c.css';\nimport {\n  D,\n  type E,\n} from 'd';\nexport { F } from 'f';\nconst g = import('g');\nconst h = require('h');\n";
    expect(importSpecifiers(text)).toEqual([
      { specifier: 'a', line: 1 },
      { specifier: 'b', line: 2 },
      { specifier: 'c.css', line: 3 },
      // The line is the one the module specifier sits on, which for an import over several lines is the line its `from` closes on, not the line the statement opens.
      { specifier: 'd', line: 7 },
      { specifier: 'f', line: 8 },
      { specifier: 'g', line: 9 },
      { specifier: 'h', line: 10 },
    ]);
  });

  it('reads a namespace re-export, an import equals, and an import in a type position, so a forbidden module cannot hide in `export * as ns from`', () => {
    // The gap this closed: the scanner of `ts.preProcessFile` reports a, b and c of this text and hides the framer-motion of the namespace re-export.
    const text = "export * as ns from 'framer-motion';\nexport * from 'a';\nimport eq = require('b');\nexport { y } from 'c';\ntype P = import('type-position').Props;\n";
    expect(importSpecifiers(text)).toEqual([
      { specifier: 'framer-motion', line: 1 },
      { specifier: 'a', line: 2 },
      { specifier: 'b', line: 3 },
      { specifier: 'c', line: 4 },
      { specifier: 'type-position', line: 5 },
    ]);
    const example = "import { Button } from '@gears-frontx/ui-kit';\nexport * as ns from 'framer-motion';\nexport default () => null;\n";
    const packageDir = catalogue({ examples: { button: example } });
    expect(checkCatalogue({ packageDir, kitDir: kit(['button']) }).problems).toEqual([expect.stringMatching(/^src\/examples\/button\.tsx:2: imports framer-motion;/)]);
  });

  it('allows the kit and its subpaths, react, the packages the kit depends on and the catalogue helpers', () => {
    const example = "import { useState } from 'react';\nimport { Button } from '@gears-frontx/ui-kit';\nimport '@gears-frontx/ui-kit/utilities.css';\nimport { Bell } from 'lucide-react';\nimport { Row } from '../shared';\nexport default () => null;\n";
    const page = "import { Section } from '../shared';\nimport { read } from './token-utils';\nimport styles from './grid-page.module.css';\nexport const GridPage = () => null;\n";
    const packageDir = catalogue({ examples: { button: example }, pages: { 'grid-page.tsx': page, 'token-utils.ts': 'export const read = 1;\n' } });
    expect(checkCatalogue({ packageDir, kitDir: kit(['button', 'grid']) }).problems).toEqual([]);
  });

  it('allows a package the kit declares only as a peer dependency', () => {
    const example = "import { Button } from '@gears-frontx/ui-kit';\nimport type { Workbook } from 'exceljs';\nexport default () => null;\n";
    const packageDir = catalogue({ examples: { button: example } });
    expect(readKit(kit(['button'])).dependencies).toEqual(['exceljs', 'lucide-react', 'react']);
    expect(checkCatalogue({ packageDir, kitDir: kit(['button']) }).problems).toEqual([]);
    expect(checkCatalogue({ packageDir, kitDir: kit(['button'], { peerDependencies: {} }) }).problems).toEqual([expect.stringMatching(/^src\/examples\/button\.tsx:2: imports exceljs;/)]);
  });

  it('refuses another package, a package the kit does not depend on and site code outside the helpers, reading an import a comment hides and reading none from a commented-out one', () => {
    const example = "import { Button } from '@gears-frontx/ui-kit';\nimport { Hero } from '@gears-frontx/site-blocks';\nimport { motion } from 'framer-motion';\nimport { KIT_VERSION } from '../frame/kitVersion';\nimport /* reuse */ { KIT_VERSION } from '../frame/kitVersion';\n// import { motion } from 'framer-motion';\nexport default () => null;\n";
    const packageDir = catalogue({ examples: { button: example } });
    expect(checkCatalogue({ packageDir, kitDir: kit(['button']) }).problems).toEqual([
      expect.stringMatching(/^src\/examples\/button\.tsx:2: imports @gears-frontx\/site-blocks;/),
      expect.stringMatching(/^src\/examples\/button\.tsx:3: imports framer-motion;/),
      'src/examples/button.tsx:4: imports ../frame/kitVersion, outside the catalogue\'s examples, foundation pages and src/shared.tsx',
      'src/examples/button.tsx:5: imports ../frame/kitVersion, outside the catalogue\'s examples, foundation pages and src/shared.tsx',
    ]);
  });

  it('refuses an import whose path holds a double slash inside the string literal, so the specifier is read as the path and named at its line', () => {
    const example = "import { Button } from '@gears-frontx/ui-kit';\nimport { KIT_VERSION } from '../frame//kitVersion';\nexport default () => null;\n";
    const packageDir = catalogue({ examples: { button: example } });
    expect(checkCatalogue({ packageDir, kitDir: kit(['button']) }).problems).toEqual([
      "src/examples/button.tsx:2: imports ../frame//kitVersion, outside the catalogue's examples, foundation pages and src/shared.tsx",
    ]);
  });

  it('reads a block-comment opener in a string literal and a closer in a later one as text, so they hide no import between them', () => {
    const example = "import { Button } from '@gears-frontx/ui-kit';\nconst open = '/*';\nimport { motion } from 'framer-motion';\nconst close = '*/';\nexport default () => null;\n";
    const packageDir = catalogue({ examples: { button: example } });
    expect(checkCatalogue({ packageDir, kitDir: kit(['button']) }).problems).toEqual([expect.stringMatching(/^src\/examples\/button\.tsx:3: imports framer-motion;/)]);
  });

  it('reads a lazy import a regex literal holding an apostrophe precedes, so the regex does not quote the rest of the file', () => {
    const example = "import { Button } from '@gears-frontx/ui-kit';\nconst apostrophe = /'/g;\nexport const load = () => import(/* lazy */ 'framer-motion');\nexport default () => null;\n";
    const packageDir = catalogue({ examples: { button: example } });
    expect(checkCatalogue({ packageDir, kitDir: kit(['button']) }).problems).toEqual([expect.stringMatching(/^src\/examples\/button\.tsx:3: imports framer-motion;/)]);
  });

  it('reads the imports an apostrophe in JSX text precedes, so the JSX text does not quote the rest of the file', () => {
    const example = "import { Button } from '@gears-frontx/ui-kit';\nexport default function Example() {\n  return <Button>don't stop</Button>;\n}\nimport { motion } from 'framer-motion';\nexport const load = () => import(/* lazy */ 'framer-motion');\n";
    const packageDir = catalogue({ examples: { button: example } });
    expect(checkCatalogue({ packageDir, kitDir: kit(['button']) }).problems).toEqual([
      expect.stringMatching(/^src\/examples\/button\.tsx:5: imports framer-motion;/),
      expect.stringMatching(/^src\/examples\/button\.tsx:6: imports framer-motion;/),
    ]);
  });

  it('reads a dynamic import inside a template interpolation', () => {
    const example = "import { Button } from '@gears-frontx/ui-kit';\nconst label = `${import(/* lazy */ 'framer-motion')}`;\nexport default () => null;\n";
    const packageDir = catalogue({ examples: { button: example } });
    expect(checkCatalogue({ packageDir, kitDir: kit(['button']) }).problems).toEqual([expect.stringMatching(/^src\/examples\/button\.tsx:2: imports framer-motion;/)]);
  });

  it('reads no commented-out import inside a template interpolation, in the interpolation and in the template text', () => {
    const example = "import { Button } from '@gears-frontx/ui-kit';\nconst note = `// import { motion } from 'framer-motion';`;\nconst label = `${\n  // import { motion } from 'framer-motion';\n  'ok'}`;\nexport default () => null;\n";
    const packageDir = catalogue({ examples: { button: example } });
    expect(checkCatalogue({ packageDir, kitDir: kit(['button']) }).problems).toEqual([]);
  });

  it('refuses a forbidden package however the import names it: a $ default, a $ alias, a re-export with $ or a template literal', () => {
    const example = "import { Button } from '@gears-frontx/ui-kit';\nimport $ from 'jquery';\nimport { a as $m } from 'moment';\nexport { $x } from 'rxjs';\nconst l = import(`lodash`);\nconst ok = import(`./${'x'}`);\nexport default () => null;\n";
    const packageDir = catalogue({ examples: { button: example } });
    expect(checkCatalogue({ packageDir, kitDir: kit(['button']) }).problems).toEqual([
      expect.stringMatching(/^src\/examples\/button\.tsx:2: imports jquery;/),
      expect.stringMatching(/^src\/examples\/button\.tsx:3: imports moment;/),
      expect.stringMatching(/^src\/examples\/button\.tsx:4: imports rxjs;/),
      expect.stringMatching(/^src\/examples\/button\.tsx:5: imports lodash;/),
    ]);
  });

  it('holds a helper in a subfolder of the examples or the foundation pages to the same rule', () => {
    const example = "import { Button } from '@gears-frontx/ui-kit';\nimport { x } from './parts/x';\nexport default () => null;\n";
    const packageDir = catalogue({ examples: { button: example, 'parts/x': "import { motion } from 'framer-motion';\nexport const x = motion;\n" }, pages: { 'deep/y.ts': "import '../../../../site/secret';\n" } });
    expect(checkCatalogue({ packageDir, kitDir: kit(['button']) }).problems).toEqual([
      expect.stringMatching(/^src\/examples\/parts\/x\.tsx:1: imports framer-motion;/),
      "src/pages/deep/y.ts:1: imports ../../../../site/secret, outside the catalogue's examples, foundation pages and src/shared.tsx",
    ]);
  });

  it('parses a .ts helper as TypeScript, so a generic arrow or an angle-bracket assertion hides no import after it', () => {
    const packageDir = catalogue({ examples: { button: "import { Button } from '@gears-frontx/ui-kit';\nimport { identity } from './parts/helper';\nexport default () => null;\n" } });
    // Both first lines are valid TypeScript that a TSX parse reads as JSX, which used to hide the forbidden import after them.
    for (const [file, text] of Object.entries({
      'src/examples/parts/helper.ts': "export const identity = <T>(value: T): T => value;\nexport const load = () => import('framer-motion');\n",
      'src/examples/parts/assert.ts': "export const size = <number>{};\nexport const load = () => import('framer-motion');\n",
    })) {
      fs.mkdirSync(path.dirname(path.join(packageDir, file)), { recursive: true });
      fs.writeFileSync(path.join(packageDir, file), text);
    }
    expect(checkCatalogue({ packageDir, kitDir: kit(['button']) }).problems).toEqual([
      expect.stringMatching(/^src\/examples\/parts\/assert\.ts:2: imports framer-motion;/),
      expect.stringMatching(/^src\/examples\/parts\/helper\.ts:2: imports framer-motion;/),
    ]);
  });

  it('holds the shared helper to the same rule', () => {
    const packageDir = catalogue({ examples: { button: EXAMPLE }, shared: "import { cn } from 'clsx';\nexport const Row = cn;\n" });
    expect(checkCatalogue({ packageDir, kitDir: kit(['button']) }).problems).toEqual([expect.stringMatching(/^src\/shared\.tsx:1: imports clsx;/)]);
  });
});

describe('the command', () => {
  it('takes --kit <dir> and refuses anything else', () => {
    expect(parseArgs(['--kit', 'some/dir']).kitDir).toBe(path.resolve('some/dir'));
    expect(parseArgs([]).kitDir).toBeUndefined();
    expect(() => parseArgs(['--kit'])).toThrow(/unknown argument --kit/);
    expect(() => parseArgs(['--check'])).toThrow(/the only option is --kit <dir>/);
  });
});
