import { ShowPageHandler } from '@site-shared/navigation/openScreen';

/**
 * The templates screen's `show_template` handler: the payload's `template` names a template, whose page is the route of the same name inside the screen. The lifecycle registers it.
 */
// @cpt-begin:cpt-template-site-algo-site-links-show-page:p1:inst-register-handler
export function showTemplateHandler(): ShowPageHandler {
  return new ShowPageHandler('template', (template) => `/${template}`);
}
// @cpt-end:cpt-template-site-algo-site-links-show-page:p1:inst-register-handler
