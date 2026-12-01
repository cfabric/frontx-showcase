import { ShowPageHandler } from '@site-shared/navigation/openScreen';

/**
 * The templates screen's `show_template` handler: the payload's `template` names a template, whose page is the route of the same name inside the screen. The lifecycle registers it.
 */
export function showTemplateHandler(): ShowPageHandler {
  return new ShowPageHandler('template', (template) => `/${template}`);
}
