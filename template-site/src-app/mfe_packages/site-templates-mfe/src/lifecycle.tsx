// @cpt-dod:cpt-template-site-dod-screen-frame-lifecycle:p1
// @cpt-begin:cpt-template-site-flow-screen-frame-mount-screen:p1:inst-prepare-module
import type React from 'react';
import type { ChildMfeBridge, MfeMountContext } from '@gears-frontx/react/mfe';
import { ThemeAwareReactLifecycle } from '@gears-frontx/react/mfe';
import { ExtensionRouter } from '@gears-frontx/routing-tanstack';
import kitThemeCss from '@gears-frontx/ui-kit/theme.css?inline';
import { registerShowPageHandler } from '@site-shared/navigation/openScreen';
import { SHOW_TEMPLATE_ACTION } from '@site-shared/navigation/siteScreens';
import { anchorKitThemeOnShadowHost } from '@site-shared/theme/anchorKitThemeOnShadowHost';
import { mfeApp } from './init';
import { showTemplateHandler } from './showTemplate';
import { templatesRouteTree } from './routes';
import { ScreenFrame, shippedLanguages } from './shared/ScreenFrame';
// @cpt-end:cpt-template-site-flow-screen-frame-mount-screen:p1:inst-prepare-module

// @cpt-flow:cpt-template-site-flow-screen-frame-mount-screen:p1
// @cpt-dod:cpt-template-site-dod-screen-frame-shadow-tokens:p1
/** The kit's design tokens rewritten for a shadow root, once at module load. The brand is not appended here: it reaches the shadow root from the document with the host's adopted head styles. */
// @cpt-begin:cpt-template-site-flow-screen-frame-mount-screen:p1:inst-prepare-module
const kitThemeCssForShadowRoot = anchorKitThemeOnShadowHost(kitThemeCss);
// @cpt-end:cpt-template-site-flow-screen-frame-mount-screen:p1:inst-prepare-module

/** The languages the screen ships strings for; the shell may offer more. */
// @cpt-begin:cpt-template-site-flow-screen-frame-mount-screen:p1:inst-prepare-module
const LANGUAGES = shippedLanguages(Object.keys(import.meta.glob('./screens/*/i18n/*.json')));
// @cpt-end:cpt-template-site-flow-screen-frame-mount-screen:p1:inst-prepare-module

/** Marks the style node that carries the kit's tokens in a shadow root. */
// @cpt-begin:cpt-template-site-flow-screen-frame-mount-screen:p1:inst-create-style-node
const KIT_THEME_STYLE_ATTRIBUTE = 'data-kit-theme';
// @cpt-end:cpt-template-site-flow-screen-frame-mount-screen:p1:inst-create-style-node

/**
 * The templates screen's lifecycle: the kit's tokens on the shadow host, and the screen's own route tree rendered by routing-tanstack's `<ExtensionRouter>` at the entry address the host gave this runtime.
 */
// @cpt-begin:cpt-template-site-flow-screen-frame-mount-screen:p1:inst-prepare-module
export class TemplatesLifecycle extends ThemeAwareReactLifecycle {
  constructor() {
    super(mfeApp);
  }
  // @cpt-end:cpt-template-site-flow-screen-frame-mount-screen:p1:inst-prepare-module

  /** The shell keeps a screen's shadow root across mounts and calls this on every mount; the tokens go into one style node. */
  // @cpt-begin:cpt-template-site-flow-screen-frame-mount-screen:p1:inst-reuse-style-node
  protected override initializeStyles(container: Element | ShadowRoot): void {
    const existing = container.querySelector(`style[${KIT_THEME_STYLE_ATTRIBUTE}]`);
    if (existing) {
      existing.textContent = kitThemeCssForShadowRoot;
      return;
    }
    // @cpt-end:cpt-template-site-flow-screen-frame-mount-screen:p1:inst-reuse-style-node
    // @cpt-begin:cpt-template-site-flow-screen-frame-mount-screen:p1:inst-create-style-node
    const style = document.createElement('style');
    style.setAttribute(KIT_THEME_STYLE_ATTRIBUTE, '');
    style.textContent = kitThemeCssForShadowRoot;
    container.appendChild(style);
  }
  // @cpt-end:cpt-template-site-flow-screen-frame-mount-screen:p1:inst-create-style-node

  /** Renders the screen, then registers its `show_template` handler before `mount()` returns, so a chain's `next` step that shows a template's page finds it. */
  // @cpt-begin:cpt-template-site-flow-screen-frame-mount-screen:p1:inst-base-mount
  override mount(container: Element | ShadowRoot, bridge: ChildMfeBridge, mountContext?: MfeMountContext): void {
    super.mount(container, bridge, mountContext);
    // @cpt-end:cpt-template-site-flow-screen-frame-mount-screen:p1:inst-base-mount
    // @cpt-begin:cpt-template-site-flow-screen-frame-mount-screen:p1:inst-register-show-action
    registerShowPageHandler(bridge, SHOW_TEMPLATE_ACTION, showTemplateHandler());
  }
  // @cpt-end:cpt-template-site-flow-screen-frame-mount-screen:p1:inst-register-show-action

  // @cpt-begin:cpt-template-site-flow-screen-frame-mount-screen:p1:inst-render-router
  protected renderContent(bridge: ChildMfeBridge): React.ReactNode {
    return (
      <ScreenFrame bridge={bridge} languages={LANGUAGES}>
        <ExtensionRouter routeTree={templatesRouteTree} />
      </ScreenFrame>
    );
  }
}

// @cpt-end:cpt-template-site-flow-screen-frame-mount-screen:p1:inst-render-router
// @cpt-begin:cpt-template-site-flow-screen-frame-mount-screen:p1:inst-prepare-module
/** Module Federation expects a default export with `mount` and `unmount`. */
export default new TemplatesLifecycle();
// @cpt-end:cpt-template-site-flow-screen-frame-mount-screen:p1:inst-prepare-module
