import { render } from '@testing-library/react';
import { FRONTX_SHARED_PROPERTY_LANGUAGE } from '@site-shared/shellContract';
import { ExtensionRouter } from '@gears-frontx/routing-tanstack';
import { createMfeBridgeFixture } from '@frontx-test-utils/createMfeBridgeFixture';
import { templatesRouteTree } from '../routes';
import { ScreenFrame } from '../shared/ScreenFrame';

/** The templates screen's extension, as its tests name it. */
export const TEMPLATES_EXTENSION_ID = 'ext.templates';

/**
 * Renders the templates route tree at a page address, as a standalone mount reads it (no entry address, so the router reads the whole page path; the calling test stubs `router.ownEntryAddress` to undefined), inside the screen frame with an English bridge.
 * @param pathname - the path inside the screen
 */
export function renderTemplatesAt(pathname: string) {
  window.history.replaceState(null, '', pathname);
  const fixture = createMfeBridgeFixture({
    extDomainId: 'gts.frontx.mfes.ext.domain.v1~frontx.screensets.layout.screen.v1',
    extensionId: TEMPLATES_EXTENSION_ID,
    initialProperties: { [FRONTX_SHARED_PROPERTY_LANGUAGE]: 'en' },
  });
  const result = render(
    <ScreenFrame bridge={fixture.bridge} languages={['en']}>
      <ExtensionRouter routeTree={templatesRouteTree} />
    </ScreenFrame>
  );
  return { ...result, bridge: fixture.bridge };
}
