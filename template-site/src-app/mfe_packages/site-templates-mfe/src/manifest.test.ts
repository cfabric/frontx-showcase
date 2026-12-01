import { describe, expect, it } from 'vitest';
import { SHOW_TEMPLATE_ACTION, SITE_SCREEN_EXTENSIONS } from '@site-shared/navigation/siteScreens';
import manifest from '../mfe.json';
import pkg from '../package.json';
import viteConfig from '../vite.config.ts?raw';
import { templatesRouteTree } from './routes';
import { routeTreePaths } from '@site-shared/test-support/routeTreePaths';

const GTS_ID = /^gts(\.[a-z][a-z0-9_]*){4}\.v\d+(~[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){3}\.v\d+)*~?$/;
const SCREEN_DOMAIN = 'gts.frontx.mfes.ext.domain.v1~frontx.screensets.layout.screen.v1';
const TOKEN = /^[a-z][a-z0-9-]*$/;

type SeoBlock = { title?: string; description?: string; routes?: Record<string, { title?: string; description?: string; indexable?: boolean }> };
type Extension = (typeof manifest.extensions)[number] & { seo?: SeoBlock; route: string };

const screens = (manifest.extensions as Extension[]).filter((extension) => extension.domain === SCREEN_DOMAIN);

describe('mfe.json', () => {
  it('carries GTS ids that parse, and entries that name this manifest', () => {
    for (const id of [manifest.manifest.id, ...manifest.entries.map((entry) => entry.id), ...manifest.extensions.map((extension) => extension.id)]) {
      expect(id).toMatch(GTS_ID);
    }
    for (const entry of manifest.entries) expect(entry.manifest).toBe(manifest.manifest.id);
    expect(manifest.entries.map((entry) => entry.exposedModule)).toEqual(['./lifecycle']);
  });

  it('declares its show action on its entry, with a closed schema that names each page of its route tree and targets only this screen', () => {
    expect(manifest.entries.map((entry) => entry.actions)).toEqual([[SHOW_TEMPLATE_ACTION]]);
    expect(manifest.schemas.map((schema) => schema.$id)).toEqual([`gts://${SHOW_TEMPLATE_ACTION}`]);
    const [schema] = manifest.schemas;
    expect(schema?.additionalProperties).toBe(false);
    expect(schema?.properties.payload.additionalProperties).toBe(false);
    expect(schema?.properties.target['x-gts-instance-ref']).toBe(SITE_SCREEN_EXTENSIONS.templates);
    expect(manifest.extensions.map((extension) => extension.id)).toEqual([SITE_SCREEN_EXTENSIONS.templates]);
    expect(schema?.properties.payload.required).toEqual(['template']);
    const pages = routeTreePaths(templatesRouteTree).filter((path) => path !== '/');
    expect([...(schema?.properties.payload.properties.template.enum ?? [])].map((name) => `/${name}`).sort()).toEqual(pages);
  });

  it('is product content, not a template example', () => {
    expect('templateExample' in manifest).toBe(false);
  });

  it('serves the remote from the port the package previews on', () => {
    const port = /--port (\d+)/.exec(pkg.scripts.preview)?.[1];
    expect(manifest.manifest.remoteEntry).toBe(`http://localhost:${port}/assets/remoteEntry.js`);
  });

  it("builds the remote the template-mfe way: vitePluginMfeGts with the lifecycle exposed, no federation() and no shared list, the site's source-only packages excluded", () => {
    expect(Object.keys(manifest.manifest).sort()).toEqual(['id', 'remoteEntry']);
    expect(JSON.stringify(manifest)).not.toMatch(/"shared"/);
    expect(viteConfig).toMatch(/vitePluginMfeGts\(\{/);
    expect(viteConfig).toMatch(/'\.\/lifecycle': '\.\/src\/lifecycle\.tsx'/);
    expect(viteConfig).toMatch(/exclude: \['@gears-frontx\/site-blocks', '@gears-frontx\/site-brand'\],/);
    expect(viteConfig).not.toMatch(/federation\(/);
    expect(viteConfig).not.toMatch(/^\s*shared:/m);
  });

  it('depends on no shell package: the shell ids it needs come from the shared folder', () => {
    const declared = { ...pkg.dependencies, ...pkg.devDependencies } as Record<string, string>;
    expect(Object.keys(declared)).not.toContain('@gears-frontx/frontx-template-shell');
    expect(viteConfig).not.toMatch(/frontx-template-shell/);
  });

  it('declares the templates screen with its token, menu entry and page metadata', () => {
    expect(screens).toHaveLength(1);
    const [templates] = screens;
    expect(templates?.route).toBe('/templates');
    expect(templates?.route.slice(1)).toMatch(TOKEN);
    expect(templates?.presentation).toEqual({ label: 'Templates', icon: 'lucide:layout-template', order: 20 });
    expect(templates?.seo?.title).toBeTruthy();
    expect(templates?.seo?.description?.length).toBeGreaterThanOrEqual(50);
    expect(templates?.seo?.description?.length).toBeLessThanOrEqual(160);
  });

  it('declares page metadata for exactly the pages of its route tree', () => {
    const [templates] = screens;
    const declared = ['/', ...Object.keys(templates?.seo?.routes ?? {})];
    expect(declared.sort()).toEqual(routeTreePaths(templatesRouteTree));
  });
});
