import { describe, expect, it } from 'vitest';
import type { ExtensionRouterProps } from '@gears-frontx/routing-tanstack';

const GTS_ID = /^gts(\.[a-z][a-z0-9_]*){4}\.v\d+(~[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){3}\.v\d+)*~?$/;
const SCREEN_DOMAIN = 'gts.frontx.mfes.ext.domain.v1~frontx.screensets.layout.screen.v1';
const TOKEN = /^[a-z][a-z0-9-]*$/;
/** The shell's screen extension type. */
const SCREEN_TYPE = 'gts.frontx.mfes.ext.extension.v1~frontx.screensets.layout.screen.v1~';
/** The site host's demos navigation group, an instance of the shell's nav group type. */
const DEMOS_GROUP = 'gts.frontx.screensets.layout.nav_group.v1~frontx.site.layout.demos.v1';

type RouteSeo = { title?: string; description?: string; indexable?: boolean };
type Manifest = {
  schemas?: { $id: string }[];
  manifest: { id: string; remoteEntry: string };
  entries: { id: string; manifest: string; exposedModule: string }[];
  extensions: { id: string; domain: string; route: string; presentation: { label: string; order: number; group?: string }; seo?: RouteSeo & { routes?: Record<string, RouteSeo> } }[];
};

/** A route of the tree as authored: its options and, once `addChildren` ran, its children. */
type RouteNode = { readonly options?: { readonly path?: string }; readonly children?: unknown };

/** Joins a parent path and a child's own path into the child's full path, with one leading slash and no trailing one. */
function joinPath(parent: string, path: string): string {
  const segments = [parent, path].flatMap((part) => part.split('/')).filter((segment) => segment !== '');
  return `/${segments.join('/')}`;
}

/** Collects the full paths of `route`'s descendants that declare a path; a pathless layout route passes its parent's path on. */
function collect(route: RouteNode, parent: string, paths: string[]): void {
  const children = route.children;
  const list = Array.isArray(children) ? children : children && typeof children === 'object' ? Object.values(children) : [];
  for (const child of list as RouteNode[]) {
    const path = child.options?.path;
    const full = path === undefined ? parent : joinPath(parent, path);
    if (path !== undefined) paths.push(full);
    collect(child, full, paths);
  }
}

/**
 * The paths of a route tree's pages (the root and pathless layout routes excluded): static paths such as `/`, and patterns such as `/$contactId`.
 *
 * Read from the authored tree, not from a router: routing-tanstack builds its router only inside `<ExtensionRouter>` over the shell's history, and exports no router constructor.
 * @param routeTree - the package's route tree
 */
export function routeTreePaths(routeTree: ExtensionRouterProps['routeTree']): string[] {
  const paths: string[] = [];
  collect(routeTree as unknown as RouteNode, '', paths);
  return [...new Set(paths)].sort();
}

/** What a package imports from the shell, none of which a screen package may do: it is an independent unit. */
const SHELL_PACKAGE = /@gears-frontx\/frontx-template-shell/;

/**
 * Holds one inbox package's `mfe.json` to the uniform shape: GTS ids, the remote port, no shared dependencies in mfe.json and the remote built the template-mfe way, one screen extension with its token and menu order, and page metadata declared for exactly the pages of its route tree.
 */
export function describeScreenManifest(options: { manifest: Manifest; preview: string; token: string; order: number; routeTree: ExtensionRouterProps['routeTree']; viteConfig: string }) {
  const { manifest, preview, token, order, routeTree, viteConfig } = options;
  describe('mfe.json', () => {
    it('declares no shared dependencies in mfe.json', () => {
      expect(Object.keys(manifest.manifest).sort()).toEqual(['id', 'remoteEntry']);
      expect(JSON.stringify(manifest)).not.toMatch(/"shared"/);
    });

    it('builds the remote the template-mfe way: vitePluginMfeGts with the lifecycle exposed, no federation() and no shared list', () => {
      expect(viteConfig).toMatch(/vitePluginMfeGts\(\{[\s\S]*'\.\/lifecycle': '\.\/src\/lifecycle\.tsx'/);
      expect(viteConfig).not.toMatch(/federation\(/);
      expect(viteConfig).not.toMatch(/sharedDeps/);
      expect(viteConfig).not.toMatch(/^\s*shared:/m);
    });

    it('depends on no shell package: the shell ids it needs come from the shared folder', () => {
      expect(viteConfig).not.toMatch(SHELL_PACKAGE);
    });

    it('carries GTS ids that parse, one entry exposing ./lifecycle', () => {
      for (const id of [manifest.manifest.id, ...manifest.entries.map((entry) => entry.id), ...manifest.extensions.map((extension) => extension.id)]) {
        expect(id).toMatch(GTS_ID);
      }
      expect(manifest.entries.map((entry) => [entry.manifest, entry.exposedModule])).toEqual([[manifest.manifest.id, './lifecycle']]);
      expect('templateExample' in manifest).toBe(false);
    });

    it('serves the remote from the port the package previews on', () => {
      const port = /--port (\d+)/.exec(preview)?.[1];
      expect(manifest.manifest.remoteEntry).toBe(`http://localhost:${port}/assets/remoteEntry.js`);
    });

    it(`declares the ${token} screen at menu order ${order} in the demos group`, () => {
      expect(manifest.extensions).toHaveLength(1);
      expect(manifest.extensions[0]?.domain).toBe(SCREEN_DOMAIN);
      expect(manifest.extensions[0]?.route).toBe(`/${token}`);
      expect(manifest.extensions[0]?.route.slice(1)).toMatch(TOKEN);
      expect(manifest.extensions[0]?.presentation.order).toBe(order);
      expect(manifest.extensions[0]?.presentation.group).toBe(DEMOS_GROUP);
    });

    it("declares the screen as the shell's screen extension type and carries no screen type schema", () => {
      expect(manifest.extensions[0]?.id.startsWith(SCREEN_TYPE)).toBe(true);
      expect((manifest.schemas ?? []).filter((schema) => schema.$id.startsWith(`gts://${SCREEN_TYPE}`))).toEqual([]);
    });

    it('declares page metadata for exactly the pages of its route tree', () => {
      const seo = manifest.extensions[0]?.seo;
      expect(seo?.title).toBeTruthy();
      expect(seo?.description?.length).toBeGreaterThanOrEqual(50);
      expect(seo?.description?.length).toBeLessThanOrEqual(160);
      const declared = ['/', ...Object.keys(seo?.routes ?? {})];
      expect(declared.sort()).toEqual(routeTreePaths(routeTree));
      for (const [path, page] of Object.entries(seo?.routes ?? {})) {
        // A pattern route is a template for many addresses, never one indexable page.
        if (path.includes('$')) expect(page.indexable, path).toBe(false);
      }
    });
  });
}
