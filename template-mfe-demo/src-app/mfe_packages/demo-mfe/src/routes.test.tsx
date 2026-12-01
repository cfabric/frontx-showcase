import { render, screen } from '@testing-library/react';
import { router } from '@gears-frontx/routing';
import { ExtensionRouter, type ExtensionRouterProps } from '@gears-frontx/routing-tanstack';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMfeBridgeFixture } from '@frontx-test-utils/createMfeBridgeFixture';
import { BridgeProvider, createScreenRouteTree } from './shared/screenRoutes';
import { WidgetsHostPage, widgetsHostRouteTree } from './routes-widgets-host';

function renderAt(pathname: string, routeTree: ExtensionRouterProps['routeTree'], page: React.ReactNode = null) {
  window.history.replaceState(null, '', pathname);
  const { bridge } = createMfeBridgeFixture({ extDomainId: 'screen-domain', extensionId: 'screen-instance' });
  return render(
    <WidgetsHostPage.Provider value={page}>
      <BridgeProvider bridge={bridge}>
        <ExtensionRouter routeTree={routeTree} />
      </BridgeProvider>
    </WidgetsHostPage.Provider>
  );
}

const probeTree = createScreenRouteTree(({ bridge }) => <p data-testid="probe">{bridge.extensionId}</p>);

beforeEach(() => {
  // No entry address: the standalone case, the router reads the page address.
  vi.spyOn(router, 'ownEntryAddress').mockReturnValue(undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

describe('screen route trees', () => {
  it('render the screen at the screen root, with the mounted bridge', async () => {
    renderAt('/', probeTree);
    expect((await screen.findByTestId('probe')).textContent).toBe('screen-instance');
  });

  it("render the screen's not-found page for any other path", async () => {
    renderAt('/nowhere', probeTree);
    expect(await screen.findByRole('heading', { level: 1, name: 'Page not found' })).toBeTruthy();
    expect(screen.queryByTestId('probe')).toBeNull();
  });

  it('place the Widgets Host page the lifecycle provides at the root', async () => {
    renderAt('/', widgetsHostRouteTree, <p data-testid="widgets-page">host</p>);
    expect(await screen.findByTestId('widgets-page')).toBeTruthy();
  });
});
