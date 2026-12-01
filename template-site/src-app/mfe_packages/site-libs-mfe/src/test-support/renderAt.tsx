import { render } from '@testing-library/react';
import { FRONTX_SHARED_PROPERTY_LANGUAGE } from '@site-shared/shellContract';
import { ExtensionRouter } from '@gears-frontx/routing-tanstack';
import { createMfeBridgeFixture } from '@frontx-test-utils/createMfeBridgeFixture';
import { libsRouteTree } from '../routes';
import { ScreenFrame } from '../shared/ScreenFrame';

/** The libs screen's extension, as its tests name it. */
export const LIBS_EXTENSION_ID = 'ext.libs';

/**
 * Renders the libs route tree at a page address, as a standalone mount reads it, inside the screen frame with an English bridge.
 *
 * Outside a host the runtime has no occupant value and the router refuses to name an entry address: a test that calls this stubs `router.ownEntryAddress` (from `@gears-frontx/routing`) to return `undefined`, the standalone case, so the router reads the whole page path.
 * @param pathname - the path inside the screen
 */
export function renderLibsAt(pathname: string) {
  window.history.replaceState(null, '', pathname);
  const fixture = createMfeBridgeFixture({
    extDomainId: 'gts.frontx.mfes.ext.domain.v1~frontx.screensets.layout.screen.v1',
    extensionId: LIBS_EXTENSION_ID,
    initialProperties: { [FRONTX_SHARED_PROPERTY_LANGUAGE]: 'en' },
  });
  const result = render(
    <ScreenFrame bridge={fixture.bridge} languages={['en']}>
      <ExtensionRouter routeTree={libsRouteTree} />
    </ScreenFrame>
  );
  return { ...result, bridge: fixture.bridge };
}
