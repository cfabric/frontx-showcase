// @vitest-environment jsdom
import { router, type DomainKey, type ExtensionToken } from '@gears-frontx/routing';
import { navigation } from '@gears-frontx/routing-tanstack';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROUTE_PARAM } from './page-map.ts';

beforeEach(() => {
  // The entry address the host supplies a routed screen's runtime at mount: the screen domain's key and the screen's token.
  vi.spyOn(router, 'ownEntryAddress').mockReturnValue({ domainKey: 'screen' as DomainKey, extension: 'x' as ExtensionToken });
});

afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

/**
 * The name of the entry parameter that carries a screen's path is a routing-tanstack convention it keeps internal; head-sync names it once (`ROUTE_PARAM`). This reads and moves a screen's own subroute through routing-tanstack's public navigation facade, as a mounted screen does, and fails if the convention ever changes.
 */
describe('the route parameter convention', () => {
  it(`projects ?screen=x;${ROUTE_PARAM}=a/b onto the screen's pathname /a/b`, () => {
    window.history.replaceState(null, '', `/?screen=x;${ROUTE_PARAM}=a/b`);
    expect(navigation().location().pathname).toBe('/a/b');
  });

  it(`writes the screen's pathname /c/d into the address as ?screen=x;${ROUTE_PARAM}=c/d`, () => {
    window.history.replaceState(null, '', '/?screen=x');
    navigation().replace('/c/d');
    expect(window.location.search).toBe(`?screen=x;${ROUTE_PARAM}=c/d`);
  });
});
