import { InboxScreenLifecycle } from '@inbox-shared/lifecycle/InboxScreenLifecycle';
import { chatCatalogues } from './screens/chat/i18n/catalogues';
import { mfeApp } from './init';
import { chatRouteTree } from './routes';

/** The chat screen: channels, the conversation list, the thread and the customer details. */
export class ChatLifecycle extends InboxScreenLifecycle {
  constructor() {
    // @cpt-begin:cpt-template-inbox-flow-screen-frame-mount:p1:inst-construct-lifecycle
    super(mfeApp, { catalogues: chatCatalogues, routeTree: chatRouteTree });
    // @cpt-end:cpt-template-inbox-flow-screen-frame-mount:p1:inst-construct-lifecycle
  }
}

/** Module Federation expects a default export with `mount` and `unmount`. */
export default new ChatLifecycle();
