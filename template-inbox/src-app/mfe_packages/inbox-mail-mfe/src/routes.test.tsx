import { render, screen } from '@testing-library/react';
import { router } from '@gears-frontx/routing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMfeBridgeFixture } from '@frontx-test-utils/createMfeBridgeFixture';
import { InboxScreenFrame } from '@inbox-shared/lifecycle/InboxScreenFrame';
import { FRONTX_SCREEN_DOMAIN } from '@inbox-shared/shellContract';
import { mailCatalogues } from './screens/mail/i18n/catalogues';
import { mailRouteTree } from './routes';

// The page itself is the screen's own suite; here it only shows that the route rendered it.
vi.mock('./screens/mail/MailScreen', () => ({ MailScreen: () => <p data-testid="mail-page" /> }));

/** Renders the route tree in the screen's frame at an address inside the screen, as a screen previewed alone reads it: no entry address, so the router reads the page path. */
function renderAt(pathname: string) {
  window.history.replaceState(null, '', pathname);
  const { bridge } = createMfeBridgeFixture({ extDomainId: FRONTX_SCREEN_DOMAIN, extensionId: 'ext.mail' });
  return render(<InboxScreenFrame bridge={bridge} catalogues={mailCatalogues} routeTree={mailRouteTree} />);
}

beforeEach(() => {
  // Outside a host the runtime has no occupant value, and the router refuses to name an entry address.
  vi.spyOn(router, 'ownEntryAddress').mockReturnValue(undefined);
});

describe('mailRouteTree', () => {
  it('renders the mail at the screen root', async () => {
    renderAt('/');
    expect(await screen.findByTestId('mail-page')).toBeTruthy();
    expect(screen.queryByTestId('mail-route-not-found')).toBeNull();
  });

  it('leaves every other path to the root, whose not-found page renders in place of the screen', async () => {
    for (const path of ['/inbox', '/a/b']) {
      const view = renderAt(path);
      expect(await screen.findByTestId('mail-route-not-found'), path).toBeTruthy();
      expect(screen.queryByTestId('mail-page'), path).toBeNull();
      view.unmount();
    }
    expect(mailRouteTree.options.notFoundComponent).toBeDefined();
  });
});
