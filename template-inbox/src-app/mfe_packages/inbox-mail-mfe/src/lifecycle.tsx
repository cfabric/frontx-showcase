import { InboxScreenLifecycle } from '@inbox-shared/lifecycle/InboxScreenLifecycle';
import { mailCatalogues } from './screens/mail/i18n/catalogues';
import { mfeApp } from './init';
import { mailRouteTree } from './routes';

/** The mail screen: the mailboxes, the mail list and the reading pane. */
export class MailLifecycle extends InboxScreenLifecycle {
  constructor() {
    // @cpt-begin:cpt-template-inbox-flow-screen-frame-mount:p1:inst-construct-lifecycle
    super(mfeApp, { catalogues: mailCatalogues, routeTree: mailRouteTree });
    // @cpt-end:cpt-template-inbox-flow-screen-frame-mount:p1:inst-construct-lifecycle
  }
}

/** Module Federation expects a default export with `mount` and `unmount`. */
export default new MailLifecycle();
