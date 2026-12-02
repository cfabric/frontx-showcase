/**
 * The home package's own FrontX app, created once when the entry first loads.
 *
 * `microfrontends()` gives this app its registry, which the theme-aware base lifecycle reads first thing in `mount()`, so the registry is built inside the mount window and the host links it to this runtime; `<ExtensionRouter>` then renders the screen's route tree at the entry address the host gave the runtime. The host owns the shared query client; `queryCacheShared()` joins it.
 */
// @cpt-begin:cpt-template-site-algo-screen-frame-home-app:p1:inst-add-effects
import { createFrontX, effects, queryCacheShared } from '@gears-frontx/react';
import { microfrontends } from '@gears-frontx/react/mfe';
import { gtsPlugin } from '@gears-frontx/gts-plugin';
// @cpt-end:cpt-template-site-algo-screen-frame-home-app:p1:inst-add-effects

// @cpt-algo:cpt-template-site-algo-screen-frame-home-app:p2
// @cpt-dod:cpt-template-site-dod-screen-frame-lifecycle:p1
// @cpt-begin:cpt-template-site-algo-screen-frame-home-app:p1:inst-add-effects
export const mfeApp = createFrontX()
  .use(effects())
  // @cpt-end:cpt-template-site-algo-screen-frame-home-app:p1:inst-add-effects
  // @cpt-begin:cpt-template-site-algo-screen-frame-home-app:p1:inst-join-query-cache
  .use(queryCacheShared())
  // @cpt-end:cpt-template-site-algo-screen-frame-home-app:p1:inst-join-query-cache
  // @cpt-begin:cpt-template-site-algo-screen-frame-home-app:p1:inst-add-microfrontends
  .use(microfrontends({ typeSystem: gtsPlugin }))
  // @cpt-end:cpt-template-site-algo-screen-frame-home-app:p1:inst-add-microfrontends
  // @cpt-begin:cpt-template-site-algo-screen-frame-home-app:p1:inst-build-app
  .build();
  // @cpt-end:cpt-template-site-algo-screen-frame-home-app:p1:inst-build-app
