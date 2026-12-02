import { render, screen } from '@testing-library/react';
import { router, serializeGrammar, type DomainKey, type EntryAddress, type ExtensionToken, type Param } from '@gears-frontx/routing';
import { ExtensionRouter } from '@gears-frontx/routing-tanstack';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMfeBridgeFixture } from '@frontx-test-utils/createMfeBridgeFixture';
import { LAST_PING_PARAM, randomHex, WidgetBridge, widgetARouteTree } from './routes';

/** The entry the widget is mounted at in these tests: routing-tanstack reads a runtime's search only from its own entry of the composed address (a shell-mode router reads the pathname alone). */
const ENTRY: EntryAddress = { domainKey: 'widgets' as DomainKey, extension: 'widget-alpha' as ExtensionToken };

/** Renders the widget's route tree with its own entry at `pathname` and `search`, the way the widgets domain mounts it. */
function renderAt(pathname: string, search: Record<string, string> = {}) {
  const route = pathname.replace(/^\//, '');
  const params: Param[] = [...(route ? [{ name: 'route', value: route }] : []), ...Object.entries(search).map(([name, value]) => ({ name, value }))];
  window.history.replaceState(null, '', serializeGrammar({ shellSubroute: '/', hash: undefined, entries: [{ ...ENTRY, params }] }));
  const { bridge } = createMfeBridgeFixture({ extDomainId: 'widgets-domain', extensionId: 'widget-alpha-instance' });
  render(
    <WidgetBridge.Provider value={bridge}>
      <ExtensionRouter routeTree={widgetARouteTree} />
    </WidgetBridge.Provider>
  );
  return bridge;
}

beforeEach(() => {
  vi.spyOn(router, 'ownEntryAddress').mockReturnValue(ENTRY);
});

afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

describe('widgetARouteTree', () => {
  it('shows the instance at the widget root, with its own module copy value and no ping yet', async () => {
    vi.stubGlobal('scrollTo', vi.fn());
    renderAt('/');
    const instance = await screen.findByTestId('widget-a-instance');
    expect(instance.getAttribute('data-instance-id')).toBe('widget-alpha-instance');
    expect(screen.getByTestId('widget-a-random').textContent).toBe(randomHex);
    expect(screen.getByTestId('widget-a-last-ping').getAttribute('data-last-ping')).toBe('');
    vi.unstubAllGlobals();
  });

  it('shows the last ping its own entry parameter carries', async () => {
    vi.stubGlobal('scrollTo', vi.fn());
    renderAt('/', { [LAST_PING_PARAM]: '2026-01-01T00:00:00.000Z' });
    expect((await screen.findByTestId('widget-a-last-ping')).getAttribute('data-last-ping')).toBe('2026-01-01T00:00:00.000Z');
    vi.unstubAllGlobals();
  });

  it("renders the widget's not-found page for any other path", async () => {
    vi.stubGlobal('scrollTo', vi.fn());
    renderAt('/nowhere');
    expect(await screen.findByTestId('widget-a-not-found')).toBeTruthy();
    expect(screen.queryByTestId('widget-a-last-ping')).toBeNull();
    vi.unstubAllGlobals();
  });
});
