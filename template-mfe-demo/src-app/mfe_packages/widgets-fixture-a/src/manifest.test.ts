import { describe, expect, it } from 'vitest';
import manifest from '../mfe.json';
import pkg from '../package.json';
import viteConfig from '../vite.config.ts?raw';

const WIDGETS_DOMAIN = 'gts.frontx.mfes.ext.domain.v1~frontx.widgets.area.main.v1';

describe('widgets-fixture-a mfe.json', () => {
  it('builds the remote the template-mfe way: vitePluginMfeGts with the lifecycle exposed, no federation() and no shared list', () => {
    expect(Object.keys(manifest.manifest).sort()).toEqual(['id', 'remoteEntry']);
    expect(JSON.stringify(manifest)).not.toMatch(/"shared"/);
    expect(viteConfig).toMatch(/\bvitePluginMfeGts\(/);
    expect(viteConfig).toContain("'./lifecycle': './src/lifecycle.tsx'");
    expect(viteConfig).not.toMatch(/\bfederation\(/);
    expect(viteConfig).not.toMatch(/\bsharedDeps\b|^\s*shared:|\bexternal\s*:/m);
  });

  it('depends on no shell package: the shell ids it needs are declared in the package', () => {
    expect(viteConfig).not.toContain('@gears-frontx/frontx-template-shell');
    expect(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })).not.toContain('@gears-frontx/frontx-template-shell');
  });

  it('is product content, not a template example', () => {
    expect('templateExample' in manifest).toBe(false);
  });

  it('serves the remote from the port the package previews on', () => {
    const port = /--port (\d+)/.exec(pkg.scripts.preview)?.[1];
    expect(manifest.manifest.remoteEntry).toBe(`http://localhost:${port}/assets/remoteEntry.js`);
  });

  it('contributes two widget instances of one entry to the widgets domain, and no page metadata (widgets are not pages)', () => {
    expect(manifest.extensions.map((extension) => [extension.route, extension.domain, extension.entry])).toEqual([
      ['/widget-alpha', WIDGETS_DOMAIN, manifest.entries[0]?.id],
      ['/widget-beta', WIDGETS_DOMAIN, manifest.entries[0]?.id],
    ]);
    for (const extension of manifest.extensions) expect('seo' in extension).toBe(false);
  });
});
