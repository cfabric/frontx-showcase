import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bundledPackages, mixedKitImportLines, runPolicyKitImports } from './policy-kit-imports.mjs';

let root;

function write(relative, text) {
  const file = path.join(root, relative);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, typeof text === 'string' ? text : JSON.stringify(text));
}

/** A screen vite config whose exclude list names the bundled packages, and a template that delivers one package's sources. */
function writeTemplate({ exclude = ['@gears-frontx/fake-blocks'], sources = {} } = {}) {
  write('template-demo/frontx-template.json', { name: '@gears-frontx/frontx-template-demo' });
  write('template-demo/src-app/verify_packages/fake-blocks/package.json', { name: '@gears-frontx/fake-blocks' });
  write(
    'template-demo/src-app/mfe_packages/blocks-mfe/vite.config.ts',
    [
      "import { defineConfig } from 'vite';",
      "import { vitePluginMfeGts } from '@gears-frontx/vite-plugin-mfe-gts';",
      'export default defineConfig({',
      '  plugins: [',
      '    vitePluginMfeGts({',
      `      exclude: ${JSON.stringify(exclude)},`,
      "      exposes: { './lifecycle': './src/lifecycle.tsx' },",
      '    }),',
      '  ],',
      '});',
    ].join('\n'),
  );
  for (const [file, text] of Object.entries(sources)) write(`template-demo/src-app/verify_packages/fake-blocks/${file}`, text);
}

const MIXED = "import { Heading, type HeadingProps } from '@gears-frontx/ui-kit';\nexport const use = () => Heading;";
const MOVED = "import { Heading } from '@gears-frontx/ui-kit';\nimport type { HeadingProps } from '@gears-frontx/ui-kit';\nexport const use = () => Heading;";
const TYPE_ONLY = "import type { HeadingProps } from '@gears-frontx/ui-kit';\nexport type Also = HeadingProps;";
const SUBPATH_MIXED = "import { Button, type ButtonProps } from '@gears-frontx/ui-kit/button';\nexport const use = () => Button;";

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'policy-kit-imports-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('bundledPackages', () => {
  it('reads the package names from the exclude list of every screen vite config, and nothing hard-coded', () => {
    writeTemplate({ exclude: ['@gears-frontx/fake-blocks', '@gears-frontx/fake-brand'] });
    expect(bundledPackages(root)).toEqual({
      names: new Map([
        ['@gears-frontx/fake-blocks', 'template-demo/src-app/mfe_packages/blocks-mfe/vite.config.ts'],
        ['@gears-frontx/fake-brand', 'template-demo/src-app/mfe_packages/blocks-mfe/vite.config.ts'],
      ]),
      errors: [],
    });
  });

  it('finds nothing when no screen excludes a package', () => {
    writeTemplate({ exclude: [] });
    expect(bundledPackages(root)).toEqual({ names: new Map(), errors: [] });
  });
});

describe('isMixedKitImport through mixedKitImportLines', () => {
  it('reports the line of a mixed import, of the barrel and of a subpath alike, and stays quiet otherwise', () => {
    const file = path.join(root, 'pkg/src/a.tsx');
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, [MIXED, MOVED, TYPE_ONLY, SUBPATH_MIXED].join('\n'));
    expect(mixedKitImportLines(file)).toEqual({ lines: [1, 8], errors: [] });
  });
});

describe('runPolicyKitImports', () => {
  it('fails on a mixed kit import of a bundled package, naming file and line and what to do', () => {
    writeTemplate({ sources: { 'src/art/Bars.tsx': MIXED } });
    expect(runPolicyKitImports(root)).toEqual({
      packages: 1,
      checked: 1,
      errors: [
        'template-demo/src-app/verify_packages/fake-blocks/src/art/Bars.tsx:1: move the types to a separate `import type` line: an inline type next to a value in a bundled package leaves a bare import of the kit\'s barrel in the built screen (npm run policy:kit-imports)',
      ],
    });
  });

  it('passes when the type sits on its own import line, and on a whole-statement import type', () => {
    writeTemplate({ sources: { 'src/art/Bars.tsx': MOVED, 'src/art/kind.ts': TYPE_ONLY } });
    expect(runPolicyKitImports(root)).toEqual({ packages: 1, checked: 2, errors: [] });
  });

  it('ignores a mixed import in a package no screen bundles', () => {
    writeTemplate({ sources: { 'src/art/Bars.tsx': MOVED } });
    write('template-demo/src-app/verify_packages/other-blocks/package.json', { name: '@gears-frontx/other-blocks' });
    write('template-demo/src-app/verify_packages/other-blocks/src/Other.tsx', MIXED);
    expect(runPolicyKitImports(root)).toEqual({ packages: 1, checked: 1, errors: [] });
  });

  it('fails on a multi-line mixed import', () => {
    writeTemplate({
      sources: {
        'src/art/Bars.tsx': ['import {', '  Heading,', '  type HeadingProps,', "} from '@gears-frontx/ui-kit';", 'export const use = () => Heading;'].join('\n'),
      },
    });
    expect(runPolicyKitImports(root).errors).toEqual([
      'template-demo/src-app/verify_packages/fake-blocks/src/art/Bars.tsx:1: move the types to a separate `import type` line: an inline type next to a value in a bundled package leaves a bare import of the kit\'s barrel in the built screen (npm run policy:kit-imports)',
    ]);
  });

  it('fails when a bundled package is composed but not delivered', () => {
    writeTemplate({ exclude: ['@gears-frontx/undelivered'], sources: { 'src/art/Bars.tsx': MOVED } });
    const { errors, checked } = runPolicyKitImports(root);
    expect(checked).toBe(0);
    expect(errors).toEqual(['template-demo/src-app/mfe_packages/blocks-mfe/vite.config.ts: excludes @gears-frontx/undelivered, whose sources no template delivers under src-app/verify_packages; the policy cannot check them']);
  });
});
