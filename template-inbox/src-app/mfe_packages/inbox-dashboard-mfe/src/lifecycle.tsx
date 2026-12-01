import { InboxScreenLifecycle } from '@inbox-shared/lifecycle/InboxScreenLifecycle';
import { dashboardCatalogues } from './screens/dashboard/i18n/catalogues';
import { mfeApp } from './init';
import { dashboardRouteTree } from './routes';

/** The dashboard screen: KPIs, charts and the recent activity table. */
export class DashboardLifecycle extends InboxScreenLifecycle {
  constructor() {
    // @cpt-begin:cpt-template-inbox-flow-screen-frame-mount:p1:inst-construct-lifecycle
    super(mfeApp, { catalogues: dashboardCatalogues, routeTree: dashboardRouteTree });
    // @cpt-end:cpt-template-inbox-flow-screen-frame-mount:p1:inst-construct-lifecycle
  }
}

/** Module Federation expects a default export with `mount` and `unmount`. */
export default new DashboardLifecycle();
