/**
 * The templates package's own FrontX app, created once when the entry first loads.
 *
 * The API service is registered before `build()`: the `mock()` plugin switches the mock plugins of the services already registered, on by default because the site has no backend and its data ships with the package. `microfrontends()` gives the app its registry, which the theme-aware base lifecycle reads first thing in `mount()`, so the registry is built inside the mount window and the host links it to this runtime; `<ExtensionRouter>` then renders the screen's route tree at the entry address the host gave the runtime; `queryCacheShared()` joins the host's query client.
 */
// @cpt-begin:cpt-template-site-algo-data-services-app-setup:p1:inst-register-service
import { apiRegistry, createFrontX, effects, mock, queryCacheShared } from '@gears-frontx/react';
import { microfrontends } from '@gears-frontx/react/mfe';
import { gtsPlugin } from '@gears-frontx/gts-plugin';
import { TemplatesApiService } from './api/TemplatesApiService';
// @cpt-end:cpt-template-site-algo-data-services-app-setup:p1:inst-register-service

// @cpt-algo:cpt-template-site-algo-data-services-app-setup:p1
// @cpt-dod:cpt-template-site-dod-data-services-app-setup:p1
// @cpt-begin:cpt-template-site-algo-data-services-app-setup:p1:inst-register-service
apiRegistry.register(TemplatesApiService);
apiRegistry.initialize();
// @cpt-end:cpt-template-site-algo-data-services-app-setup:p1:inst-register-service

// @cpt-begin:cpt-template-site-algo-data-services-app-setup:p1:inst-add-effects
export const mfeApp = createFrontX()
  .use(effects())
  // @cpt-end:cpt-template-site-algo-data-services-app-setup:p1:inst-add-effects
  // @cpt-begin:cpt-template-site-algo-data-services-app-setup:p1:inst-enable-mocks
  .use(mock({ enabledByDefault: true }))
  // @cpt-end:cpt-template-site-algo-data-services-app-setup:p1:inst-enable-mocks
  // @cpt-begin:cpt-template-site-algo-data-services-app-setup:p1:inst-join-query-cache
  // mock() before queryCacheShared(): its initial mock toggle then passes before this runtime's shared cache listens, which would clear the whole page's query cache (a FrontX limitation: queryCacheShared() clears the page's shared cache on every mock toggle it hears).
  .use(queryCacheShared())
  // @cpt-end:cpt-template-site-algo-data-services-app-setup:p1:inst-join-query-cache
  // @cpt-begin:cpt-template-site-algo-data-services-app-setup:p1:inst-add-microfrontends
  .use(microfrontends({ typeSystem: gtsPlugin }))
  // @cpt-end:cpt-template-site-algo-data-services-app-setup:p1:inst-add-microfrontends
  // @cpt-begin:cpt-template-site-algo-data-services-app-setup:p1:inst-build-app
  .build();
  // @cpt-end:cpt-template-site-algo-data-services-app-setup:p1:inst-build-app
