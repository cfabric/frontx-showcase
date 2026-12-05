import { act, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createMfeBridgeFixture } from '@frontx-test-utils/createMfeBridgeFixture';
import { FRONTX_SHARED_PROPERTY_LANGUAGE, FRONTX_SHARED_PROPERTY_THEME } from './shellContract';

type Lifecycle = (typeof import('./lifecycle'))['default'];
let lifecycle: Lifecycle;

// The screen's app joins the page's QueryClient with `queryCacheShared()` and renders nothing until a host has created one, so a host app with `queryCache()` is built first, as the shell does, and the lifecycle module is loaded after it in a module graph of its own.
beforeAll(async () => {
  const host = await import('@gears-frontx/react');
  host.createFrontX().use(host.queryCache()).build();
  // A runtime builds one app: the screen's app comes from a fresh module graph, like a screen package loaded beside the shell.
  vi.resetModules();
  lifecycle = (await import('./lifecycle')).default;
});

// The router needs the shell's ready FrontX router. Here it stands in for a page and renders one kit overlay that passes no `container` of its own, the way the examples do.
vi.mock('@gears-frontx/routing-tanstack', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@gears-frontx/routing-tanstack')>();
  const kit = await import('@gears-frontx/ui-kit');
  return {
    ...actual,
    ExtensionRouter: () => (
      <kit.Popover>
        <kit.PopoverTrigger>Open popover</kit.PopoverTrigger>
        <kit.PopoverContent>Popover body</kit.PopoverContent>
      </kit.Popover>
    ),
  };
});

type Fixture = ReturnType<typeof createMfeBridgeFixture>;

function shadowRootOnPage(): ShadowRoot {
  const host = document.createElement('div');
  document.body.appendChild(host);
  return host.attachShadow({ mode: 'open' });
}

function bridgeFixture(theme: string): Fixture {
  return createMfeBridgeFixture({
    extDomainId: 'd',
    extensionId: 'e',
    initialProperties: { [FRONTX_SHARED_PROPERTY_THEME]: theme, [FRONTX_SHARED_PROPERTY_LANGUAGE]: 'en' },
  });
}

async function mount(root: ShadowRoot, fixture: Fixture): Promise<void> {
  await act(async () => {
    await lifecycle.mount(root, fixture.bridge);
  });
  await waitFor(() => expect(trigger(root)).not.toBeNull());
}

function trigger(root: ShadowRoot): HTMLElement | null {
  return Array.from(root.querySelectorAll('button')).find((button) => button.textContent === 'Open popover') ?? null;
}

function popupIn(node: ParentNode): Element | null {
  return Array.from(node.querySelectorAll('[role="dialog"]')).find((element) => element.textContent?.includes('Popover body')) ?? null;
}

async function openPopover(root: ShadowRoot): Promise<Element> {
  const button = trigger(root);
  if (button === null) throw new Error('the trigger did not render');
  await act(async () => {
    fireEvent.click(button);
  });
  await waitFor(() => expect(popupIn(root)).not.toBeNull());
  return popupIn(root) as Element;
}

const mounted: ShadowRoot[] = [];

afterEach(async () => {
  for (const root of mounted.splice(0)) {
    await act(async () => {
      await lifecycle.unmount(root);
    });
  }
  document.body.replaceChildren();
});

describe('CatalogueLifecycle portal target', () => {
  it("renders a kit overlay's popup inside the screen's shadow root and theme scope, not on the document body", async () => {
    const root = shadowRootOnPage();
    const fixture = bridgeFixture('light');
    mounted.push(root);
    await mount(root, fixture);

    const popup = await openPopover(root);

    const frame = root.querySelector('[data-testid="screen-root"]');
    expect(frame?.contains(popup)).toBe(true);
    expect(popup.closest('[data-theme]')?.getAttribute('data-theme')).toBe('light');
    expect(popupIn(document)).toBeNull();

    act(() => fixture.setProperty(FRONTX_SHARED_PROPERTY_THEME, 'dark'));
    expect(popup.closest('[data-theme]')?.getAttribute('data-theme')).toBe('dark');
  });

  it('closes the popup inside the shadow root on Escape', async () => {
    const root = shadowRootOnPage();
    mounted.push(root);
    await mount(root, bridgeFixture('light'));
    const popup = await openPopover(root);

    await act(async () => {
      fireEvent.keyDown(popup, { key: 'Escape' });
    });

    await waitFor(() => expect(popupIn(root)).toBeNull());
    expect(popupIn(document)).toBeNull();
  });

  it('leaves no popup behind on unmount and portals into the new shadow root after a mount into another one', async () => {
    const first = shadowRootOnPage();
    await mount(first, bridgeFixture('light'));
    await openPopover(first);

    await act(async () => {
      await lifecycle.unmount(first);
    });
    expect(popupIn(first)).toBeNull();
    expect(popupIn(document)).toBeNull();

    const second = shadowRootOnPage();
    mounted.push(second);
    await mount(second, bridgeFixture('dark'));
    const popup = await openPopover(second);

    expect(second.querySelector('[data-testid="screen-root"]')?.contains(popup)).toBe(true);
    expect(popup.closest('[data-theme]')?.getAttribute('data-theme')).toBe('dark');
    expect(popupIn(first)).toBeNull();
    expect(popupIn(document)).toBeNull();
  });
});
