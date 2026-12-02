// @cpt-dod:cpt-template-calendar-demo-dod-calendar-placeholder-screen-frame:p1
// @cpt-algo:cpt-template-calendar-demo-algo-calendar-placeholder-package-app:p1
/**
 * The calendar demo package's own FrontX app, created once when the entry first loads.
 *
 * `microfrontends()` gives this app its registry, which the theme-aware base lifecycle reads first thing in `mount()`, so the registry is built inside the mount window and the host links it to this runtime; `<ExtensionRouter>` then renders the screen's route tree at the entry address the host gave the runtime. The host owns the shared query client; `queryCacheShared()` joins it.
 */
// @cpt-begin:cpt-template-calendar-demo-algo-calendar-placeholder-package-app:p1:inst-build-app
import { createFrontX, effects, queryCacheShared } from '@gears-frontx/react';
import { microfrontends } from '@gears-frontx/react/mfe';
import { gtsPlugin } from '@gears-frontx/gts-plugin';

export const mfeApp = createFrontX()
  .use(effects())
  .use(queryCacheShared())
  .use(microfrontends({ typeSystem: gtsPlugin }))
  .build();
  // @cpt-end:cpt-template-calendar-demo-algo-calendar-placeholder-package-app:p1:inst-build-app
