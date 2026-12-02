/*
 * The demo answers its requests from its mocks in a production build too: `mock({ enabledByDefault: true })` in `init.ts`, not the framework's development detection, decides. The framework's own default would switch mocks off outside development (`isDevEnvironment` in the framework's mock plugin reads `window.location.hostname`: localhost, 127.0.0.1 or a `.local` domain), so this test serves the bootstrap a `window` whose hostname is a production one and lets the real init build the app there.
 */

// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiRegistry } from '@gears-frontx/react';
import { AccountsApiService } from './api/AccountsApiService';
import { createDefaultAccountsMockUser } from './api/mock-user-store';

/** The jsdom `Location` cannot be re-pointed, so the window the framework reads is stubbed with a production hostname over the real one. */
function stubProductionWindow(): void {
  const realWindow = window;
  vi.stubGlobal(
    'window',
    new Proxy(realWindow, {
      get(target, prop, receiver) {
        if (prop === 'location') {
          return { hostname: 'app.example.com', href: 'https://app.example.com/', origin: 'https://app.example.com' };
        }
        return Reflect.get(target, prop, receiver);
      },
    }),
  );
}

describe('demo mocks outside development', () => {
  // The stubbed window must not reach a test added after this one.
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('answers the current-user request from its mock on a production origin', async () => {
    expect(window.location.hostname).toBe('localhost');
    stubProductionWindow();

    // The real bootstrap: the service registers before `build()`, and `mock()` switches its mock plugin on while the app builds.
    await import('./init');

    const service = apiRegistry.getService(AccountsApiService);
    // Without the mock plugin this request would reach the network, which answers nothing here: the fetch would reject instead of resolving with the mock user.
    await expect(service.getCurrentUser.fetch()).resolves.toEqual({ user: createDefaultAccountsMockUser() });
  });
});
