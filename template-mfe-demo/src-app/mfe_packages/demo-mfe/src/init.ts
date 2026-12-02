/**
 * MFE Bootstrap
 *
 * Creates the MFE-local FrontX app instance, registers slices with effects,
 * and registers API services. This module is imported once (as a side effect)
 * by ThemeAwareReactLifecycle, which provides the FrontXProvider to all screens.
 *
 * The MFE bundles its own copy of @gears-frontx/react, giving it isolated singletons:
 * - eventBus (no cross-MFE event leakage)
 * - apiRegistry (isolated service instances)
 * - storeInstance (isolated Redux store)
 */

import { createFrontX, apiRegistry, effects, mock, queryCacheShared } from '@gears-frontx/react';
import { microfrontends } from '@gears-frontx/react/mfe';
import { gtsPlugin } from '@gears-frontx/gts-plugin';
import { AccountsApiService } from './api/AccountsApiService';

// @cpt-dod:cpt-template-mfe-demo-dod-demo-app-package-app:p1
// @cpt-algo:cpt-template-mfe-demo-algo-demo-app-build-app:p1
// @cpt-begin:cpt-template-mfe-demo-algo-demo-app-build-app:p1:inst-register-services
// Register API services BEFORE build - mock plugin syncs during build(),
// so services must already be present for mock activation to find them
apiRegistry.register(AccountsApiService);
apiRegistry.initialize();
// @cpt-end:cpt-template-mfe-demo-algo-demo-app-build-app:p1:inst-register-services

// @cpt-begin:cpt-template-mfe-demo-algo-demo-app-build-app:p1:inst-build-app
// Create the MFE-local app shell only.
// queryCacheShared() joins the host-owned QueryClient without reconfiguring it.
// microfrontends() gives the app its registry: KitThemedLifecycle's mount reads it first, so the registry is built inside the mount window and the host links it.
const mfeApp = createFrontX()
  .use(effects())
  // enabledByDefault - the demo has no backend, so its mocks answer in every build; a template user with a real backend drops the option (mocks then stay on localhost only).
  .use(mock({ enabledByDefault: true }))
  // mock() before queryCacheShared(): its initial mock toggle then passes before this runtime's shared cache listens, which would clear the whole page's query cache (a FrontX limitation: queryCacheShared() clears the page's shared cache on a mock toggle that differs from its scope's state).
  .use(queryCacheShared())
  .use(microfrontends({ typeSystem: gtsPlugin }))
  .build();
  // @cpt-end:cpt-template-mfe-demo-algo-demo-app-build-app:p1:inst-build-app

export { mfeApp };
