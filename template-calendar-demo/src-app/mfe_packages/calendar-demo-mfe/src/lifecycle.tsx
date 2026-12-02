// @cpt-begin:cpt-template-calendar-demo-flow-calendar-placeholder-open-screen:p1:inst-render-frame
import type React from 'react';
import type { ChildMfeBridge } from '@gears-frontx/react/mfe';
// @cpt-end:cpt-template-calendar-demo-flow-calendar-placeholder-open-screen:p1:inst-render-frame
// @cpt-begin:cpt-template-calendar-demo-flow-calendar-placeholder-open-screen:p1:inst-bind-app
import { ThemeAwareReactLifecycle } from '@gears-frontx/react/mfe';
// @cpt-end:cpt-template-calendar-demo-flow-calendar-placeholder-open-screen:p1:inst-bind-app
// @cpt-begin:cpt-template-calendar-demo-flow-calendar-placeholder-open-screen:p1:inst-render-frame
import { ExtensionRouter } from '@gears-frontx/routing-tanstack';
// @cpt-end:cpt-template-calendar-demo-flow-calendar-placeholder-open-screen:p1:inst-render-frame
// @cpt-begin:cpt-template-calendar-demo-algo-calendar-placeholder-kit-token-node:p1:inst-rewrite-once
import kitThemeCss from '@gears-frontx/ui-kit/theme.css?inline';
// @cpt-end:cpt-template-calendar-demo-algo-calendar-placeholder-kit-token-node:p1:inst-rewrite-once
// @cpt-begin:cpt-template-calendar-demo-flow-calendar-placeholder-open-screen:p1:inst-bind-app
import { mfeApp } from './init';
// @cpt-end:cpt-template-calendar-demo-flow-calendar-placeholder-open-screen:p1:inst-bind-app
// @cpt-begin:cpt-template-calendar-demo-flow-calendar-placeholder-open-screen:p1:inst-render-frame
import { calendarRouteTree } from './routes';
// @cpt-end:cpt-template-calendar-demo-flow-calendar-placeholder-open-screen:p1:inst-render-frame
// @cpt-begin:cpt-template-calendar-demo-algo-calendar-placeholder-kit-token-node:p1:inst-rewrite-once
import { anchorKitThemeOnShadowHost } from './shared/anchorKitThemeOnShadowHost';
// @cpt-end:cpt-template-calendar-demo-algo-calendar-placeholder-kit-token-node:p1:inst-rewrite-once
// @cpt-begin:cpt-template-calendar-demo-flow-calendar-placeholder-open-screen:p1:inst-render-frame
import { ScreenFrame } from './shared/ScreenFrame';
// @cpt-end:cpt-template-calendar-demo-flow-calendar-placeholder-open-screen:p1:inst-render-frame

// @cpt-dod:cpt-template-calendar-demo-dod-calendar-placeholder-screen-frame:p1
// @cpt-flow:cpt-template-calendar-demo-flow-calendar-placeholder-open-screen:p1
// @cpt-algo:cpt-template-calendar-demo-algo-calendar-placeholder-kit-token-node:p1
// @cpt-begin:cpt-template-calendar-demo-algo-calendar-placeholder-kit-token-node:p1:inst-rewrite-once
/** The kit's design tokens rewritten for a shadow root, once at module load. */
const kitThemeCssForShadowRoot = anchorKitThemeOnShadowHost(kitThemeCss);
// @cpt-end:cpt-template-calendar-demo-algo-calendar-placeholder-kit-token-node:p1:inst-rewrite-once

// @cpt-begin:cpt-template-calendar-demo-algo-calendar-placeholder-kit-token-node:p1:inst-append-node
/** Marks the style node that carries the kit's tokens in a shadow root. */
const KIT_THEME_STYLE_ATTRIBUTE = 'data-kit-theme';
// @cpt-end:cpt-template-calendar-demo-algo-calendar-placeholder-kit-token-node:p1:inst-append-node

// @cpt-begin:cpt-template-calendar-demo-flow-calendar-placeholder-open-screen:p1:inst-bind-app
/**
 * The calendar screen's lifecycle: the ui-kit tokens in the shadow root, and the screen's own route tree rendered by routing-tanstack's `<ExtensionRouter>` at the entry address the host gave this runtime.
 */
export class CalendarDemoLifecycle extends ThemeAwareReactLifecycle {
  constructor() {
    super(mfeApp);
  }
  // @cpt-end:cpt-template-calendar-demo-flow-calendar-placeholder-open-screen:p1:inst-bind-app

  // @cpt-begin:cpt-template-calendar-demo-flow-calendar-placeholder-open-screen:p1:inst-kit-token-node
  /** The shell keeps a screen's shadow root across mounts and calls this on every mount; the tokens go into one style node. */
  protected override initializeStyles(container: Element | ShadowRoot): void {
    // @cpt-begin:cpt-template-calendar-demo-algo-calendar-placeholder-kit-token-node:p1:inst-reuse-node
    const existing = container.querySelector(`style[${KIT_THEME_STYLE_ATTRIBUTE}]`);
    if (existing) {
      existing.textContent = kitThemeCssForShadowRoot;
      return;
    }
    // @cpt-end:cpt-template-calendar-demo-algo-calendar-placeholder-kit-token-node:p1:inst-reuse-node
    // @cpt-begin:cpt-template-calendar-demo-algo-calendar-placeholder-kit-token-node:p1:inst-append-node
    const style = document.createElement('style');
    style.setAttribute(KIT_THEME_STYLE_ATTRIBUTE, '');
    style.textContent = kitThemeCssForShadowRoot;
    container.appendChild(style);
    // @cpt-end:cpt-template-calendar-demo-algo-calendar-placeholder-kit-token-node:p1:inst-append-node
  }
  // @cpt-end:cpt-template-calendar-demo-flow-calendar-placeholder-open-screen:p1:inst-kit-token-node

  // @cpt-begin:cpt-template-calendar-demo-flow-calendar-placeholder-open-screen:p1:inst-render-frame
  protected renderContent(bridge: ChildMfeBridge): React.ReactNode {
    return (
      <ScreenFrame bridge={bridge}>
        <ExtensionRouter routeTree={calendarRouteTree} />
      </ScreenFrame>
    );
  }
  // @cpt-end:cpt-template-calendar-demo-flow-calendar-placeholder-open-screen:p1:inst-render-frame
}

// @cpt-begin:cpt-template-calendar-demo-flow-calendar-placeholder-open-screen:p1:inst-export-entry
/** Module Federation expects a default export with `mount` and `unmount`. */
export default new CalendarDemoLifecycle();
// @cpt-end:cpt-template-calendar-demo-flow-calendar-placeholder-open-screen:p1:inst-export-entry
