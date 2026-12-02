import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parsePinArgs, setPins } from './pins-set.mjs';
import { runPolicyPins } from './policy-pins.mjs';

let root;

function write(relative, value) {
  const file = path.join(root, relative);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}
const read = (relative) => JSON.parse(readFileSync(path.join(root, relative), 'utf8'));

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'pins-set-'));
  write('package.json', { name: 'repo', devDependencies: { '@gears-frontx/cli': '0.3.0' } });
  write('site/package.json', { name: '@gears-frontx/frontx-template-shell', version: '0.1.0', dependencies: { '@gears-frontx/routing': '0.3.0', '@gears-frontx/mfes': '0.5.0', react: '19.2.4' } });
  write('site/package-lock.json', { packages: { 'node_modules/react': { version: '19.2.4' } } });
  write('site/packages/react/package.json', { name: '@gears-frontx/react', version: '0.2.0' });
  write('template-demo/frontx-template.json', { name: '@gears-frontx/frontx-template-demo' });
  write('template-demo/src-app/mfe_packages/a-mfe/package.json', { name: 'a-mfe', dependencies: { '@gears-frontx/routing': '0.3.0', '@gears-frontx/mfes': '0.5.0', react: '19.2.4' } });
  // b-mfe does not use the mfes package.
  write('template-demo/src-app/mfe_packages/b-mfe/package.json', { name: 'b-mfe', devDependencies: { '@gears-frontx/routing': '0.3.0' } });
  write('template-demo/src-app/verify_packages/tool/package.json', { name: '@gears-frontx/tool', version: '0.1.0' });
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('setPins', () => {
  it('writes a set into the site application and every template package that names each package, and policy:pins then passes', () => {
    expect(runPolicyPins(root).errors).toEqual([]);
    const { written } = setPins(root, parsePinArgs(['@gears-frontx/routing@0.4.0', '@gears-frontx/mfes@0.6.0', '@gears-frontx/cli@0.3.1']));
    expect(read('site/package.json').dependencies).toEqual({ '@gears-frontx/routing': '0.4.0', '@gears-frontx/mfes': '0.6.0', react: '19.2.4' });
    expect(read('template-demo/src-app/mfe_packages/a-mfe/package.json').dependencies).toEqual({ '@gears-frontx/routing': '0.4.0', '@gears-frontx/mfes': '0.6.0', react: '19.2.4' });
    expect(read('template-demo/src-app/mfe_packages/b-mfe/package.json')).toEqual({ name: 'b-mfe', devDependencies: { '@gears-frontx/routing': '0.4.0' } });
    expect(read('package.json').devDependencies).toEqual({ '@gears-frontx/cli': '0.3.1' });
    // A package missing in a file is not added there.
    expect(written.get('@gears-frontx/mfes')).toEqual(['site/package.json', 'template-demo/src-app/mfe_packages/a-mfe/package.json']);
    expect(runPolicyPins(root).errors).toEqual([]);
  });

  it('names a file once and writes both fields when it lists a package as a dependency and a dev dependency', () => {
    write('template-demo/src-app/mfe_packages/b-mfe/package.json', { name: 'b-mfe', dependencies: { '@gears-frontx/routing': '0.3.0' }, devDependencies: { '@gears-frontx/routing': '0.3.0' } });
    const { written } = setPins(root, parsePinArgs(['@gears-frontx/routing@0.4.0']));
    expect(written.get('@gears-frontx/routing')).toEqual(['site/package.json', 'template-demo/src-app/mfe_packages/a-mfe/package.json', 'template-demo/src-app/mfe_packages/b-mfe/package.json']);
    expect(read('template-demo/src-app/mfe_packages/b-mfe/package.json')).toEqual({ name: 'b-mfe', dependencies: { '@gears-frontx/routing': '0.4.0' }, devDependencies: { '@gears-frontx/routing': '0.4.0' } });
  });

  it('re-runs idempotently: every requested version already in place writes nothing and changes no package.json bytes', () => {
    setPins(root, parsePinArgs(['@gears-frontx/routing@0.4.0', '@gears-frontx/mfes@0.6.0']));
    const files = ['package.json', 'site/package.json', 'template-demo/src-app/mfe_packages/a-mfe/package.json', 'template-demo/src-app/mfe_packages/b-mfe/package.json'];
    const snapshot = () => files.map((file) => readFileSync(path.join(root, file), 'utf8'));
    const before = snapshot();
    const { written, updates } = setPins(root, parsePinArgs(['@gears-frontx/routing@0.4.0', '@gears-frontx/mfes@0.6.0']));
    expect(written.get('@gears-frontx/routing')).toEqual([]);
    expect(written.get('@gears-frontx/mfes')).toEqual([]);
    expect(updates).toBe(0);
    expect(snapshot()).toEqual(before);
  });

  it('refuses a package no file depends on, a shell workspace, the shell and a package a template delivers, and writes nothing', () => {
    const files = ['package.json', 'site/package.json', 'template-demo/src-app/mfe_packages/a-mfe/package.json', 'template-demo/src-app/mfe_packages/b-mfe/package.json'];
    const snapshot = () => files.map((file) => readFileSync(path.join(root, file), 'utf8'));
    const before = snapshot();
    expect(() => setPins(root, parsePinArgs(['@gears-frontx/routing@0.4.0', '@gears-frontx/state@1.0.0']))).toThrow('@gears-frontx/state: no package.json here depends on it; nothing was written');
    expect(() => setPins(root, parsePinArgs(['@gears-frontx/react@0.3.0']))).toThrow("@gears-frontx/react: its version is site/packages/react/package.json's own");
    expect(() => setPins(root, parsePinArgs(['@gears-frontx/frontx-template-shell@0.2.0']))).toThrow("its version is the applied shell's own, not an ecosystem pin");
    expect(() => setPins(root, parsePinArgs(['@gears-frontx/tool@0.2.0']))).toThrow('its version is template-demo/src-app/verify_packages/tool/package.json');
    expect(snapshot()).toEqual(before);
  });
});

describe('parsePinArgs', () => {
  it('refuses a version that is not exact, a package outside the scope and an empty call', () => {
    expect(parsePinArgs(['@gears-frontx/ui-kit@0.5.2', '@gears-frontx/mfes@0.6.0-alpha.1'])).toEqual(new Map([['@gears-frontx/ui-kit', '0.5.2'], ['@gears-frontx/mfes', '0.6.0-alpha.1']]));
    expect(() => parsePinArgs(['@gears-frontx/ui-kit@^0.5.2'])).toThrow('"^0.5.2" is not an exact version');
    expect(() => parsePinArgs(['@gears-frontx/ui-kit@01.2.3'])).toThrow('is not an exact version');
    expect(() => parsePinArgs(['@gears-frontx/ui-kit@1.2.3-a..1'])).toThrow('is not an exact version');
    expect(() => parsePinArgs(['@gears-frontx/ui-kit@latest'])).toThrow('is not an exact version');
    expect(() => parsePinArgs(['@gears-frontx/ui-kit'])).toThrow('only @gears-frontx/* packages');
    expect(() => parsePinArgs(['react@19.0.0'])).toThrow('only @gears-frontx/* packages');
    expect(() => parsePinArgs([])).toThrow('usage: npm run pins:set');
  });

  it('refuses a package named twice, at the same or another version, and a bare scope', () => {
    expect(() => parsePinArgs(['@gears-frontx/x@1.0.0', '@gears-frontx/x@1.1.0'])).toThrow('@gears-frontx/x@1.1.0: @gears-frontx/x is given more than once');
    expect(() => parsePinArgs(['@gears-frontx/x@1.0.0', '@gears-frontx/x@1.0.0'])).toThrow('is given more than once');
    expect(() => parsePinArgs(['@gears-frontx/@1.0.0'])).toThrow('@gears-frontx/@1.0.0: a package name is required after @gears-frontx/');
  });
});
