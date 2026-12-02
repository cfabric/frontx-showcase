import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { APPLIED_TEMPLATES, appliedUnchangedFiles, compareChanges, diffShell, ownedAppliedFiles } from './shell-changes.mjs';

const EM = '\u2014';
const EN = '\u2013';

let root;

function write(file, content) {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), content);
}

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'shell-changes-'));
  write('shell/frontx-template.json', JSON.stringify({ ownershipBoundaries: { exclusiveSubtrees: ['src-app/app/', 'index.html', 'tailwind.config.ts'] } }));
  write('shell/index.html', '<title>FrontX</title>');
  write('shell/tailwind.config.ts', 'export default {};');
  write('shell/src-app/app/main.tsx', 'a');
  write('shell/src-app/app/keep.ts', 'same');
  write('site/index.html', '<title>FrontX</title>');
  write('site/src-app/app/main.tsx', 'b');
  write('site/src-app/app/keep.ts', 'same');
  write('site/src-app/app/layout/Header.tsx', 'new');
  write('site/src-app/app/node_modules/x/index.js', 'installed');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('diffShell', () => {
  it('finds the changed, added and removed files of the claimed subtrees, installs left out', () => {
    expect(diffShell(path.join(root, 'site'), path.join(root, 'shell'))).toEqual({
      changed: ['src-app/app/main.tsx'],
      added: ['src-app/app/layout/Header.tsx'],
      removed: ['tailwind.config.ts'],
    });
  });

  it('counts a file that differs from the template by its long dashes only as changed: an applied file keeps the template bytes', () => {
    write('shell/src-app/app/dashes.md', `a ${EM} b, 4${EN}8 px`);
    write('site/src-app/app/dashes.md', 'a - b, 4-8 px');
    write('shell/src-app/app/kept.md', `kept ${EM} as shipped`);
    write('site/src-app/app/kept.md', `kept ${EM} as shipped`);
    expect(diffShell(path.join(root, 'site'), path.join(root, 'shell')).changed).toEqual(['src-app/app/dashes.md', 'src-app/app/main.tsx']);
  });
});

describe('diffShell in a git checkout', () => {
  it('leaves out what .gitignore excludes, so a local cache or editor file is not an unrecorded addition', () => {
    execFileSync('git', ['init', '--quiet'], { cwd: root });
    write('.gitignore', '.DS_Store\n*.tsbuildinfo\n');
    write('site/src-app/app/layout/.DS_Store', 'finder');
    write('site/src-app/app/tsconfig.app.tsbuildinfo', '{}');
    write('site/src-app/app/layout/Menu.tsx', 'kept');
    const result = diffShell(path.join(root, 'site'), path.join(root, 'shell'));
    expect(result.added).toEqual(['src-app/app/layout/Header.tsx', 'src-app/app/layout/Menu.tsx']);
  });
});

describe('compareChanges', () => {
  it('names a change the list misses and a recorded change that is not there', () => {
    const actual = { changed: ['src-app/app/main.tsx'], added: [], removed: [] };
    expect(compareChanges(actual, { changed: ['index.html'], added: [], removed: [] })).toEqual([
      'site/src-app/app/main.tsx is changed against template-shell and not recorded in SHELL_CHANGES.changed',
      'SHELL_CHANGES.changed records site/index.html, which is not changed against template-shell',
    ]);
  });

  it('covers every file below a recorded folder entry and names an empty one', () => {
    const actual = { changed: [], added: [], removed: ['src-app/mfe_packages/demo-mfe/a.ts', 'src-app/mfe_packages/demo-mfe/b/c.ts'] };
    const template = { name: 'template-mfe', ledger: 'MFE_CHANGES' };
    expect(compareChanges(actual, { changed: [], added: [], removed: ['src-app/mfe_packages/demo-mfe/', 'src-app/mfe_packages/_blank-mfe/'] }, template)).toEqual([
      'MFE_CHANGES.removed records site/src-app/mfe_packages/_blank-mfe/, which is not removed against template-mfe',
    ]);
  });
});

describe('ownedAppliedFiles', () => {
  it('owns the changed and added applied files, never a removed one', () => {
    const owned = ownedAppliedFiles();
    expect(owned).toContain('site/src-app/app/layout/navigation.ts');
    for (const { changes } of APPLIED_TEMPLATES) for (const file of changes.removed) expect(owned).not.toContain(`site/${file}`);
  });
});

describe('appliedUnchangedFiles', () => {
  const SHELL = '@gears-frontx/frontx-template-shell';
  const inventory = (file) => `.frontx-inventory/${SHELL}/${file}`;
  const provenance = (identity = SHELL) => write('site/.frontx/provenance.json', JSON.stringify([{ templateIdentity: identity, sourceSpec: 'github:o/r//template-shell@abc' }]));

  // Any file SHELL_CHANGES.changed lists under the claimed subtree.
  const changed = APPLIED_TEMPLATES.find((template) => template.identity === SHELL)?.changes.changed.find((file) => file.startsWith('src-app/app/') && !file.endsWith('/'));

  beforeEach(() => {
    if (changed === undefined) throw new Error('SHELL_CHANGES.changed lists no file under src-app/app/');
    write(inventory('frontx-template.json'), JSON.stringify({ ownershipBoundaries: { exclusiveSubtrees: ['src-app/app/'] } }));
    write(inventory('src-app/app/keep.ts'), `same ${EM}`);
    write('site/src-app/app/keep.ts', `same ${EM}`);
    write(inventory(changed), 'template');
    write(`site/${changed}`, 'site');
    write('site/src-app/app/site-own.ts', 'the site adds this');
  });

  it('names the files a recorded template applied that its ledger does not list as changed, never a listed or an added one', () => {
    provenance();
    // The listed file is on both sides, so only the ledger leaves it out; site-own.ts is not in the template.
    const applied = appliedUnchangedFiles(root);
    expect(applied.has(`site/${changed}`)).toBe(false);
    expect([...applied]).toEqual(['site/src-app/app/keep.ts']);
  });

  it('is empty without a provenance file, and refuses a template with no ledger or missing from the inventory', () => {
    expect(appliedUnchangedFiles(root).size).toBe(0);
    provenance('@gears-frontx/frontx-template-other');
    expect(() => appliedUnchangedFiles(root)).toThrow(expect.objectContaining({ code: 'FRONTX_LEDGER_MISSING', message: expect.stringContaining('records @gears-frontx/frontx-template-other, which has no entry in APPLIED_TEMPLATES') }));
    provenance();
    rmSync(path.join(root, '.frontx-inventory'), { recursive: true, force: true });
    expect(() => appliedUnchangedFiles(root)).toThrow(expect.objectContaining({ code: 'FRONTX_INVENTORY_MISSING', message: expect.stringContaining('not in .frontx-inventory; run npm run site:data first') }));
  });

  it('refuses a provenance file that is not a list of records, or a record without a templateIdentity, with a setup error', () => {
    write('site/.frontx/provenance.json', JSON.stringify({ templateIdentity: SHELL }));
    expect(() => appliedUnchangedFiles(root)).toThrow(expect.objectContaining({ code: 'FRONTX_LEDGER_INVALID', message: expect.stringContaining('must hold a list of the applied templates') }));
    write('site/.frontx/provenance.json', JSON.stringify([{}]));
    expect(() => appliedUnchangedFiles(root)).toThrow(expect.objectContaining({ code: 'FRONTX_LEDGER_INVALID', message: expect.stringContaining('templateIdentity') }));
    // A record that is not an object at all, null included, is refused the same way.
    write('site/.frontx/provenance.json', JSON.stringify([null]));
    expect(() => appliedUnchangedFiles(root)).toThrow(expect.objectContaining({ code: 'FRONTX_LEDGER_INVALID', message: expect.stringContaining('templateIdentity') }));
    write('site/.frontx/provenance.json', JSON.stringify(['x']));
    expect(() => appliedUnchangedFiles(root)).toThrow(expect.objectContaining({ code: 'FRONTX_LEDGER_INVALID', message: expect.stringContaining('templateIdentity') }));
  });
});

describe('shell:changes --check', () => {
  it('stops with one line naming npm run site:data when the CLI inventory is missing', () => {
    const scripts = path.dirname(fileURLToPath(import.meta.url));
    mkdirSync(path.join(root, 'scripts'));
    for (const file of ['shell-changes.mjs', 'entry-point.mjs']) copyFileSync(path.join(scripts, file), path.join(root, 'scripts', file));
    const run = spawnSync(process.execPath, [path.join(root, 'scripts', 'shell-changes.mjs'), '--check'], { cwd: root, encoding: 'utf8' });
    expect(run.status).toBe(1);
    expect(run.stdout).toBe('');
    expect(run.stderr).toBe(`shell:changes: ${APPLIED_TEMPLATES.map((template) => template.name).join(', ')} not in .frontx-inventory; run npm run site:data first, which installs the applied templates\n`);
  });
});
