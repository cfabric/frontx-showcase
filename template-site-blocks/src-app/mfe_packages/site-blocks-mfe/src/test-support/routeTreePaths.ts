import type { ExtensionRouterProps } from '@gears-frontx/routing-tanstack';

/** A route of the tree as authored: its options and, once `addChildren` ran, its children. */
type RouteNode = { readonly options?: { readonly path?: string }; readonly children?: unknown };

/** Joins a parent path and a child's own path into the child's full path, with one leading slash and no trailing one. */
function joinPath(parent: string, path: string): string {
  const segments = [parent, path].flatMap((part) => part.split('/')).filter((segment) => segment !== '');
  return `/${segments.join('/')}`;
}

/** The children of a route as `addChildren` stores them: an array or an object keyed by route. */
function childrenOf(route: RouteNode): RouteNode[] {
  const children = route.children;
  if (Array.isArray(children)) return children as RouteNode[];
  if (children && typeof children === 'object') return Object.values(children) as RouteNode[];
  return [];
}

/** Collects the full paths of `route`'s descendants that declare a path; a pathless layout route passes its parent's path on. */
function collect(route: RouteNode, parent: string, paths: string[]): void {
  for (const child of childrenOf(route)) {
    const path = child.options?.path;
    const full = path === undefined ? parent : joinPath(parent, path);
    if (path !== undefined) paths.push(full);
    collect(child, full, paths);
  }
}

/**
 * The paths of a route tree's pages (the root and pathless layout routes excluded): static paths such as `/week`, and patterns such as `/components/$slug`.
 *
 * Read from the authored tree, not from a router: the routing package builds its router only inside `<ExtensionRouter>` over the shell's history, and exports no router constructor.
 * @param routeTree - the package's route tree
 */
export function routeTreePaths(routeTree: ExtensionRouterProps['routeTree']): string[] {
  const paths: string[] = [];
  collect(routeTree as unknown as RouteNode, '', paths);
  return [...new Set(paths)].sort();
}
