import { render, screen } from '@testing-library/react';
import { router } from '@gears-frontx/routing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMfeBridgeFixture } from '@frontx-test-utils/createMfeBridgeFixture';
import { InboxScreenFrame } from '@inbox-shared/lifecycle/InboxScreenFrame';
import { FRONTX_SCREEN_DOMAIN } from '@inbox-shared/shellContract';
import { contactsCatalogues } from './screens/contacts/i18n/catalogues';
import { contactsRouteTree } from './routes';

// The screen itself is its own suite's; here it only shows which person's page the route named.
vi.mock('./screens/contacts/ContactsScreen', () => ({
  ContactsScreen: ({ openContactId }: { openContactId: string | null }) => <p data-testid="contacts-page">{openContactId ?? 'directory'}</p>,
}));

/** Renders the route tree in the screen's frame at an address inside the screen, as a screen previewed alone reads it: no entry address, so the router reads the page path. */
function renderAt(pathname: string) {
  window.history.replaceState(null, '', pathname);
  const { bridge } = createMfeBridgeFixture({ extDomainId: FRONTX_SCREEN_DOMAIN, extensionId: 'ext.contacts' });
  return render(<InboxScreenFrame bridge={bridge} catalogues={contactsCatalogues} routeTree={contactsRouteTree} />);
}

beforeEach(() => {
  // Outside a host the runtime has no occupant value, and the router refuses to name an entry address.
  vi.spyOn(router, 'ownEntryAddress').mockReturnValue(undefined);
});

describe('contactsRouteTree', () => {
  it('renders the directory at the screen root, under the layout that keeps it mounted', async () => {
    renderAt('/');
    expect((await screen.findByTestId('contacts-page')).textContent).toBe('directory');
  });

  it("renders a person's page and reads the id from its one segment", async () => {
    renderAt('/r-42');
    expect((await screen.findByTestId('contacts-page')).textContent).toBe('r-42');
    expect(screen.queryByTestId('contacts-route-not-found')).toBeNull();
  });

  it("renders the screen's not-found page alone for a deeper path, never the directory under it", async () => {
    renderAt('/r-42/notes');
    expect(await screen.findByTestId('contacts-route-not-found')).toBeTruthy();
    expect(screen.queryByTestId('contacts-page')).toBeNull();
  });

  it('gives the root a not-found page for an address no route matches', () => {
    expect(contactsRouteTree.options.notFoundComponent).toBeDefined();
  });
});
