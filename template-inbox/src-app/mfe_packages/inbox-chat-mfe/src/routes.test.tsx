import { render, screen } from '@testing-library/react';
import { router } from '@gears-frontx/routing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMfeBridgeFixture } from '@frontx-test-utils/createMfeBridgeFixture';
import { InboxScreenFrame } from '@inbox-shared/lifecycle/InboxScreenFrame';
import { FRONTX_SCREEN_DOMAIN } from '@inbox-shared/shellContract';
import { chatCatalogues } from './screens/chat/i18n/catalogues';
import { chatRouteTree } from './routes';

// The page itself is the screen's own suite; here it only shows that the route rendered it.
vi.mock('./screens/chat/ChatScreen', () => ({ ChatScreen: () => <p data-testid="chat-page" /> }));

/** Renders the route tree in the screen's frame at an address inside the screen, as a screen previewed alone reads it: no entry address, so the router reads the page path. */
function renderAt(pathname: string) {
  window.history.replaceState(null, '', pathname);
  const { bridge } = createMfeBridgeFixture({ extDomainId: FRONTX_SCREEN_DOMAIN, extensionId: 'ext.chat' });
  return render(<InboxScreenFrame bridge={bridge} catalogues={chatCatalogues} routeTree={chatRouteTree} />);
}

beforeEach(() => {
  // Outside a host the runtime has no occupant value, and the router refuses to name an entry address.
  vi.spyOn(router, 'ownEntryAddress').mockReturnValue(undefined);
});

describe('chatRouteTree', () => {
  it('renders the chat at the screen root', async () => {
    renderAt('/');
    expect(await screen.findByTestId('chat-page')).toBeTruthy();
    expect(screen.queryByTestId('chat-route-not-found')).toBeNull();
  });

  it('leaves every other path to the root, whose not-found page renders in place of the screen', async () => {
    for (const path of ['/thread', '/a/b']) {
      const view = renderAt(path);
      expect(await screen.findByTestId('chat-route-not-found'), path).toBeTruthy();
      expect(screen.queryByTestId('chat-page'), path).toBeNull();
      view.unmount();
    }
    expect(chatRouteTree.options.notFoundComponent).toBeDefined();
  });
});
