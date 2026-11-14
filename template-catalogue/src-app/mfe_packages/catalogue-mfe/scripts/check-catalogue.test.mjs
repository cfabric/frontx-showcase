import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PACKAGE_DIR, checkCatalogue, importSpecifiers, parseArgs, readKit, resolveKitDir } from './check-catalogue.mjs';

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
  return tree({
    'package.json': JSON.stringify({ name: '@gears-frontx/ui-kit', version, dependencies, peerDependencies }),
    'dist/index.d.ts': `${components.map((name) => `export * from './components/${name}/public.js';`).join('\n')}\nexport * from './components/data-grid/plugins/filters/public.js';\n`,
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
    const dir = tree({ 'package.json': '{"version":"1.0.0"}', 'dist/index.d.ts': "export * from './button.js';\n" });
    expect(() => readKit(dir)).toThrow(/re-exports no \.\/components/);
  });

  it('says how to name the kit when the package cannot resolve it', () => {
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
  it('reads static, type-only, side-effect, multi-line, re-export and dynamic imports with their lines', () => {
    const text = "import a from 'a';\nimport type { B } from 'b';\nimport 'c.css';\nimport {\n  D,\n  type E,\n} from 'd';\nexport { F } from 'f';\nconst g = import('g');\n";
    expect(importSpecifiers(text)).toEqual([
      { specifier: 'a', line: 1 },
      { specifier: 'b', line: 2 },
      { specifier: 'c.css', line: 3 },
      { specifier: 'd', line: 4 },
      { specifier: 'f', line: 8 },
      { specifier: 'g', line: 9 },
    ]);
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

  it('refuses another package, a package the kit does not depend on and site code outside the helpers', () => {
    const example = "import { Button } from '@gears-frontx/ui-kit';\nimport { Hero } from '@gears-frontx/site-blocks';\nimport { motion } from 'framer-motion';\nimport { KIT_VERSION } from '../frame/kitVersion';\nexport default () => null;\n";
    const packageDir = catalogue({ examples: { button: example } });
    expect(checkCatalogue({ packageDir, kitDir: kit(['button']) }).problems).toEqual([
      expect.stringMatching(/^src\/examples\/button\.tsx:2: imports @gears-frontx\/site-blocks;/),
      expect.stringMatching(/^src\/examples\/button\.tsx:3: imports framer-motion;/),
      'src/examples/button.tsx:4: imports ../frame/kitVersion, outside the catalogue\'s examples, foundation pages and src/shared.tsx',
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

describe('this catalogue', () => {
  it('covers every component of the installed kit, and its examples import only what they may', () => {
    const { kit: installed, problems } = checkCatalogue({ packageDir: PACKAGE_DIR });
    expect(installed.components.length).toBeGreaterThan(0);
    expect(problems).toEqual([]);
  });
});
