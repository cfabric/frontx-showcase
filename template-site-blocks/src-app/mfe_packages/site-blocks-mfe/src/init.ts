/**
 * The showcase package's own FrontX app, created once when the entry first loads.
 *
 * `microfrontends()` gives this app its registry: the theme-aware lifecycle reads it first on mount, which builds it inside the mount window so the host links it. The host owns the shared query client; `queryCacheShared()` joins it.
 */
import { createFrontX, effects, queryCacheShared } from '@gears-frontx/react';
import { microfrontends } from '@gears-frontx/react/mfe';
import { gtsPlugin } from '@gears-frontx/gts-plugin';

// @cpt-begin:cpt-template-site-blocks-flow-blocks-showcase-open:p1:inst-build-app
export const mfeApp = createFrontX()
  .use(effects())
  .use(queryCacheShared())
  .use(microfrontends({ typeSystem: gtsPlugin }))
  .build();
// @cpt-end:cpt-template-site-blocks-flow-blocks-showcase-open:p1:inst-build-app
