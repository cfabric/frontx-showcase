// @vitest-environment node

/**
 * Real builds of a fixture MFE package (`fixtures/shared-chunk-css`), ported
 * from template-shell's test of the same name (764d14d3), lazy-chunk cases
 * only. Its two exposes share a module that imports a CSS Module, so Rollup
 * hoists that CSS into a chunk both share, and one expose loads two lazy
 * chunks that both import a third chunk with CSS. `@module-federation/vite`
 * attributes to an expose only the CSS of its own chunk: the shared chunk's
 * file and every lazy chunk's file reach no screen, since the host injects
 * into a screen's shadow root only the files its expose lists. The plugin's
 * attribution lists the shared chunk's CSS in `css.sync` ahead of the
 * expose's own, and the lazy chunks' CSS in `css.async`, each after its
 * static dependencies.
 *
 * The build runs `vite build` in a child process, with NODE_ENV unset and
 * `MFE_VITE_NO_TEST_ENV_CHECK=true`, the federation plugin's documented
 * opt-out of turning itself off under a test runner. Assertions read what
 * the shell consumes: `entries[].exposeAssets` in `dist/mfe-manifest.json`,
 * and `mf-manifest.json`, which the plugin writes back with the same lists.
 */
// @cpt-FEATURE:frontx-mf-gts-plugin:p1

import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const fixtureDir = path.join(__dirname, 'fixtures', 'shared-chunk-css');
const viteBin = path.join(__dirname, '..', '..', 'node_modules', 'vite', 'bin', 'vite.js');

interface CssLists {
  sync: string[];
  async: string[];
}

/** One expose entry of federation's raw mf-manifest.json. */
type ManifestExpose = { path: string; assets: { css: CssLists } };

const outDirs: string[] = [];

afterEach(() => {
  for (const dir of outDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

/** One child build may take up to its 120 s limit; the global test timeout is shorter. */
const BUILD_TEST_TIMEOUT_MS = 150_000;

/** Builds the fixture in a child process and returns its outDir. A failed build throws an error carrying the child's `stderr`. */
function buildFixture(): string {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shared-chunk-css-'));
  outDirs.push(outDir);
  const env: Record<string, string | undefined> = { ...process.env };
  delete env.NODE_ENV;
  env.MFE_VITE_NO_TEST_ENV_CHECK = 'true';
  const result = spawnSync(process.execPath, [viteBin, 'build', '--outDir', outDir, '--logLevel', 'error'], {
    cwd: fixtureDir,
    env,
    stdio: 'pipe',
    timeout: 120_000,
  });
  if (result.error || result.status !== 0) {
    throw Object.assign(result.error ?? new Error(`vite build exited with ${result.status ?? result.signal}`), {
      stderr: String(result.stderr),
    });
  }
  return outDir;
}

/** Drops Vite's content hash so assertions name files, not builds. */
function stripHash(file: string): string {
  return file.replace(/-[A-Za-z0-9_-]{8}\.css$/, '.css');
}

function unhashed(lists: CssLists): CssLists {
  return { sync: lists.sync.map(stripHash), async: lists.async.map(stripHash) };
}

function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(file, 'utf-8')) as T;
}

const EXPECTED: Record<string, CssLists> = {
  './lifecycle-a': { sync: ['assets/shared.css', 'assets/lifecycle-a.css'], async: [] },
  './lifecycle-b': {
    sync: ['assets/shared.css', 'assets/lifecycle-b.css'],
    async: ['assets/lazy-dep.css', 'assets/lazy-panel.css', 'assets/lazy-other.css'],
  },
};

describe('frontxMfGts lazy-chunk CSS attribution', () => {
  it('lists the shared chunk CSS for every expose that declares CSS of its own, before that CSS, and lazy chunk CSS as async with dependencies first', () => {
    const outDir = buildFixture();
    const enriched = readJson<{ entries: Array<{ exposedModule: string; exposeAssets: { css: CssLists } }> }>(
      path.join(outDir, 'mfe-manifest.json')
    );
    const css = Object.fromEntries(enriched.entries.map((e) => [e.exposedModule, unhashed(e.exposeAssets.css)]));
    expect(css).toEqual(EXPECTED);

    // mf-manifest.json is written back with the same lists, and every CSS
    // file the build emitted is listed for some expose.
    const raw = readJson<{ exposes: ManifestExpose[] }>(path.join(outDir, 'mf-manifest.json'));
    expect(Object.fromEntries(raw.exposes.map((e) => [e.path, unhashed(e.assets.css)]))).toEqual(EXPECTED);
    const listed = new Set(raw.exposes.flatMap((e) => [...e.assets.css.sync, ...e.assets.css.async]));
    const emitted = fs
      .readdirSync(path.join(outDir, 'assets'))
      .filter((f) => f.endsWith('.css'))
      .map((f) => `assets/${f}`);
    expect(emitted.filter((f) => !listed.has(f))).toEqual([]);
  }, BUILD_TEST_TIMEOUT_MS);
});
