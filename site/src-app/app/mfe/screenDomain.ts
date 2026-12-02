/**
 * The screen domain's implementation.
 *
 * The screen domain exists because this shell implements it: `MfeScreenContainer`
 * renders its slot and hands `registerScreenDomain` to the bootstrap it starts,
 * and the bootstrap runs it before it walks the manifests. The registration
 * puts the domain's types on the type system itself (the screen extension type
 * the declaration names in `extensionsTypeId`, and the chrome actions it
 * opts into) and then registers the domain with the implementation below. A
 * project that renders no screen container has no screen domain.
 *
 * The site holds each screen back until its stylesheets have settled and its
 * first content is drawn (`screenStyles.ts`): the screen domain's containers
 * start hidden and out of the flow, the mount handler names the pending screen
 * and starts the download of its stylesheets before the mount, and reveals the
 * container after it, detached, never awaited.
 */

import {
  ExtensionDomainImplementation,
  ExtensionDomainImplementationFactory,
  ExclusiveMountStrategy,
  ActionHandler,
} from '@gears-frontx/react/mfe';
import type { FrontXApp } from '@gears-frontx/react';
import type {
  ContainerHooks,
  DomainContext,
  ActionPayload,
  MountStrategy,
} from '@gears-frontx/react/mfe';
import {
  extensionScreenSchema,
  languageCodeSchema,
  screenDomain,
} from '../../../src/index';
import { claimAutomaticReload } from './automaticReload';
import { isShellLanguage } from '@/app/i18n/shellLanguages';
import {
  CHROME_ACTION_SCHEMAS,
  CHROME_REFRESH_PAGE,
  CHROME_SET_LANGUAGE,
  CHROME_SET_MENU_COLLAPSED,
  CHROME_SET_THEME,
} from './chrome-actions';
import { createElementTrackingHooks } from './createElementTrackingHooks';
import { reloadPage } from './pageReload';
import { readHistoryIntent, screenLoadFailure } from './screenLoadFailure';
import { screenState } from './screenState';
import { screenStylesheetsOf } from './bootstrap';
import { preloadStyles, prefetchStyles, screenPending, whenContentDrawn, whenStylesReady } from './screenStyles';
import { FRONTX_ACTION_MOUNT_EXT } from '@gears-frontx/gts-plugin';

// The readers below state, to TypeScript, an invariant the type system
// already enforces at runtime: `chrome-actions.ts` closes each chrome payload
// around a single required field of a declared type, and the mediator validates
// an action against that schema before it resolves any handler for it. So a
// handler never sees a payload missing its field, and neither reader is a
// refusal path a caller can trigger - reaching a throw means the schema and the
// handler disagree about the payload, which is a defect in one of the two.

// @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-domains
function readThemeId(payload: Record<string, unknown> | undefined): string {
  const themeId = payload?.themeId;
  if (typeof themeId !== 'string') {
    throw new Error(
      '[MFE Bootstrap] set_theme payload has no string themeId; the action schema should have refused this action before it reached the handler',
    );
  }
  return themeId;
}

function readCollapsed(payload: Record<string, unknown> | undefined): boolean {
  const collapsed = payload?.collapsed;
  if (typeof collapsed !== 'boolean') {
    throw new Error(
      '[MFE Bootstrap] set_menu_collapsed payload has no boolean collapsed; the action schema should have refused this action before it reached the handler',
    );
  }
  return collapsed;
}

function readLanguage(payload: Record<string, unknown> | undefined): string {
  const language = payload?.language;
  if (typeof language !== 'string') {
    throw new Error(
      '[MFE Bootstrap] set_language payload has no string language; the action schema should have refused this action before it reached the handler',
    );
  }
  return language;
}
// @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-domains

/**
 * The declarations that hold a screen's container back while its mount runs and its stylesheets settle: hidden with visibility, not display, so the screen lays out and loads its own stylesheet links while the shell shows its loader, and taken out of the flow besides, so a long page laid out while hidden does not stretch the area the loader is centred in. The element still keeps the area's real width and height, so a screen that measures at mount gets real sizes.
 * @param el - the container the hooks created for a screen extension
 */
// @cpt-begin:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-hold-back-container
function holdBackContainer(el: HTMLElement): void {
  el.style.visibility = 'hidden';
  el.style.position = 'absolute';
  el.style.inset = '0';
  el.style.overflow = 'hidden';
}
// @cpt-end:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-hold-back-container

/**
 * Clears the hold-back declarations, giving the revealed screen its flow layout back. The one counterpart of `holdBackContainer`, so the declarations set at hide and cleared at reveal cannot drift apart.
 * @param el - the held-back container of the screen being revealed
 */
// @cpt-begin:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-release-container
function revealContainer(el: HTMLElement): void {
  el.style.visibility = '';
  el.style.position = '';
  el.style.inset = '';
  el.style.overflow = '';
}
// @cpt-end:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-release-container

/** Container hooks that also hand out the element a screen's latest mount created, so the mount handler can reveal it. */
export interface HeldBackContainerHooks extends ContainerHooks {
  /** The container an extension's mount created, while the mount that created it is the latest one. */
  element(extensionId: string): HTMLElement | undefined;
}

/**
 * The screen domain's container hooks: the template's element tracking (`createElementTrackingHooks`, which keeps `screenState` in step), with every container created hidden and out of the flow (`holdBackContainer`) until the mount handler reveals it. Only the screen domain's containers are held back: the modal domain's have nothing to reveal them.
 * @param inner - the tracking hooks the containers are created by
 */
// @cpt-begin:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-hide-container
export function holdBackHooks(inner: ContainerHooks): HeldBackContainerHooks {
  const elements = new Map<string, HTMLElement>();
  return {
    create(extensionId: string): Element {
      const el = inner.create(extensionId) as HTMLElement;
      holdBackContainer(el);
      elements.set(extensionId, el);
      return el;
    },
    // The exclusive strategy releases an occupant before it creates the next container, one mount of the domain at a time, so a release always names the extension's current container.
    destroy(extensionId: string): void {
      elements.delete(extensionId);
      inner.destroy(extensionId);
    },
    element(extensionId: string): HTMLElement | undefined {
      return elements.get(extensionId);
    },
  };
}
// @cpt-end:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-hide-container

/**
 * Reveals a screen's container once its stylesheets have settled AND its first content has been drawn, detached from the mount: the framework runs one mount of a domain at a time and writes the address only after the mount handler settles, so awaiting the stylesheets there would hold the next navigation for up to the whole wait. A stylesheet wait that runs out reveals the screen anyway and says so, while a content wait that runs out reveals silently, because a screen may legitimately render nothing. The pending state ends one frame after the reveal, and only while the revealed element is still the screen's current container.
 * @param hooks - the screen domain's container hooks
 * @param screenId - the screen whose mount has just completed
 */
function revealDetached(hooks: HeldBackContainerHooks, screenId: string): void {
  // @cpt-begin:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-reveal-container
  const element = hooks.element(screenId);
  if (element === undefined) {
    // No container to reveal: nothing else will end the pending state, so it ends at once.
    screenPending.end(screenId);
    return;
  }
  void Promise.all([whenStylesReady(element), whenContentDrawn(element)])
    .then(([stylesOutcome]) => {
      // @cpt-end:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-reveal-container
      // @cpt-begin:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-release-container
      // A stylesheet wait that ran out is worth saying only while the element it waited on is still in the document: a screen a newer mount of the same extension replaced leaves its old element detached, and the newer mount's own wait, if it runs out too, warns in its turn.
      if (stylesOutcome === 'timeout' && element.isConnected) {
        console.warn(`[MFE Bootstrap] ${screenId} styles did not finish loading; the screen is shown unstyled`);
      }
      // Revealing the element of a superseded mount is harmless: it is out of the document, so clearing its hold-back changes nothing the visitor sees.
      revealContainer(element);
      // @cpt-end:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-release-container
      // @cpt-begin:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-track-pending
      let ended = false;
      const endPending = () => {
        if (ended) return;
        ended = true;
        cancelAnimationFrame(frame);
        clearTimeout(late);
        // The store holds one name, so a continuation of a mount a newer one superseded must not end the newer mount's pending state: the loader would disappear while the new container is still held back. The check runs when the state is ended, not when the continuation ran, so it sees the container the screen has then.
        if (hooks.element(screenId) === element) {
          screenPending.end(screenId);
        }
      };
      // The loader cover and the hold-back are both gone in the frame the reveal happens, so ending the pending state in that same frame would show one white frame while the revealed screen waits for its own first paint: the loader stays up one frame more. A background tab runs no frames, so a 100 ms timer ends the state there too, and the loser of the two is cancelled.
      const frame = requestAnimationFrame(endPending);
      const late = setTimeout(endPending, 100);
      // @cpt-end:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-track-pending
      // @cpt-begin:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-reveal-container
    })
    .catch((error: unknown) => {
      // The continuation runs outside the action chain, so its own failure must not surface as an unhandled rejection.
      console.error(`[MFE Bootstrap] revealing ${screenId} failed:`, error);
    });
  // @cpt-end:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-reveal-container
}

class ScreenDomainImpl extends ExtensionDomainImplementation {
  private readonly strategy: ExclusiveMountStrategy;
  private readonly hooks: HeldBackContainerHooks;
  private latestMount = 0;

  constructor(
    ctx: DomainContext,
    hooks: HeldBackContainerHooks,
    app: FrontXApp,
  ) {
    super();
    this.hooks = hooks;
    // @cpt-begin:cpt-site-algo-production-build-layout-report-mount-failure:p2:inst-try-mount
    this.strategy = new ExclusiveMountStrategy(ctx.mounter, hooks);
    // @cpt-end:cpt-site-algo-production-build-layout-report-mount-failure:p2:inst-try-mount
    // The runtime's `reflect` commands to the router of
    // `@gears-frontx/routing`, which the framework injects into the registry,
    // write this mount into the URL - no domain-implementation call is needed
    // for it. An Exclusive domain
    // declares and registers no `unmount_ext`: a screen leaves through a
    // replacing `mount_ext`.
    // A new mount drops the report of the one before it; a failed mount is
    // reported for the screen container's error state and still fails the
    // action. Only the latest mount, started in the current visit, reports, so
    // a mount failing late never shows its error over a newer screen or after a
    // history step left its address.
    // @cpt-dod:cpt-site-dod-production-build-layout-failure-report:p2
    // @cpt-algo:cpt-site-algo-production-build-layout-report-mount-failure:p2
    ctx.registerHandler(
      FRONTX_ACTION_MOUNT_EXT,
      ActionHandler.fromFunction(async (_t, p) => {
        // @cpt-begin:cpt-site-algo-production-build-layout-report-mount-failure:p2:inst-catch-report
        const mount = ++this.latestMount;
        const visit = screenLoadFailure.visit();
        // @cpt-end:cpt-site-algo-production-build-layout-report-mount-failure:p2:inst-catch-report
        // @cpt-begin:cpt-site-algo-production-build-layout-report-mount-failure:p2:inst-clear-on-start
        screenLoadFailure.clear();
        // @cpt-end:cpt-site-algo-production-build-layout-report-mount-failure:p2:inst-clear-on-start
        // @cpt-begin:cpt-site-algo-production-build-layout-screen-styles:p2:inst-preload-at-mount
        const subject = p?.subject;
        const screenId = typeof subject === 'string' ? subject : undefined;
        // @cpt-end:cpt-site-algo-production-build-layout-screen-styles:p2:inst-preload-at-mount
        // The shell's loader names the screen while its mount runs and its stylesheets settle, and the download of the screen's stylesheets starts here, before its JavaScript arrives: the sync list preloaded, the async list prefetched, so the two do not compete with the screen's code.
        // @cpt-begin:cpt-site-algo-production-build-layout-screen-styles:p2:inst-preload-at-mount
        if (screenId !== undefined) {
          screenPending.begin(screenId);
          const stylesheetUrls = screenStylesheetsOf(screenId);
          if (stylesheetUrls !== undefined) {
            preloadStyles(stylesheetUrls.sync);
            prefetchStyles(stylesheetUrls.async);
          }
        }
        // @cpt-end:cpt-site-algo-production-build-layout-screen-styles:p2:inst-preload-at-mount
        try {
          // @cpt-begin:cpt-site-algo-production-build-layout-report-mount-failure:p2:inst-try-mount
          await this.strategy.mount(p as ActionPayload);
          // @cpt-end:cpt-site-algo-production-build-layout-report-mount-failure:p2:inst-try-mount
        } catch (error) {
          // @cpt-begin:cpt-site-algo-production-build-layout-report-mount-failure:p2:inst-catch-report
          if (screenId !== undefined) screenPending.end(screenId);
          if (mount === this.latestMount && screenId !== undefined) {
            screenLoadFailure.report(screenId, readHistoryIntent(p), visit);
          }
          // The failure is reported above only for the latest mount of the current visit; whatever the report decides, the failed mount is logged: a silent failure of a superseded mount would leave no trace of why the screen is not there.
          console.error('[screen] mount failed:', screenId, error);
          throw error;
          // @cpt-end:cpt-site-algo-production-build-layout-report-mount-failure:p2:inst-catch-report
        }
        // The reveal is detached, never awaited (`revealDetached`).
        // @cpt-begin:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-reveal-container
        if (screenId !== undefined) revealDetached(this.hooks, screenId);
        // @cpt-end:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-reveal-container
      }),
    );
    // The host chrome a mounted screen may drive. The one thing neither the
    // action schema nor the domain declaration can decide is whether THIS host
    // runs the plugin the action needs - `themes`, `layout` and `i18n` are all
    // opt-in - so each handler resolves rather than throws when it does not:
    // chrome is decoration around a screen, and a request the shell cannot
    // honour should leave the screen running instead of failing its chain.
    // @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-domains
    ctx.registerHandler(
      CHROME_SET_THEME,
      ActionHandler.fromFunction((_t, p) => {
        if (typeof app.actions.changeTheme !== 'function') {
          console.warn('[MFE Bootstrap] set_theme ignored: no themes plugin on this host');
        } else {
          app.actions.changeTheme({ themeId: readThemeId(p) });
        }
        return Promise.resolve();
      }),
    );
    // @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-domains
    // @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-domains
    ctx.registerHandler(
      CHROME_SET_MENU_COLLAPSED,
      ActionHandler.fromFunction((_t, p) => {
        if (typeof app.actions.toggleMenuCollapsed !== 'function') {
          console.warn('[MFE Bootstrap] set_menu_collapsed ignored: no layout plugin on this host');
        } else {
          app.actions.toggleMenuCollapsed({ collapsed: readCollapsed(p) });
        }
        return Promise.resolve();
      }),
    );
    // @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-domains
    // @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-domains
    ctx.registerHandler(
      CHROME_SET_LANGUAGE,
      ActionHandler.fromFunction((_t, p) => {
        if (typeof app.actions.setLanguage !== 'function') {
          console.warn('[MFE Bootstrap] set_language ignored: no i18n plugin on this host');
        } else {
          // The action schema only checks the code against the SDK's language
          // list, which is wider than what this shell carries words for.
          // Storage, profile and the header control all go through
          // `isShellLanguage`, and this handler does too: a code the shell
          // cannot speak is ignored with a warning instead of switching to a
          // language that has no words and no header entry.
          const language = readLanguage(p);
          if (!isShellLanguage(language)) {
            console.warn(
              `[MFE Bootstrap] set_language ignored: ${language} is not a language this shell offers`,
            );
          } else {
            app.actions.setLanguage({ language });
          }
        }
        return Promise.resolve();
      }),
    );
    // @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-domains
    // The reload the tail of the sign-in chain asks for (and the fallback of
    // every stage of it): the same page, reloaded, so the requests that ran
    // without a session run again. Unlike the chrome decoration above, this
    // one has no plugin to be missing - it is the browser's own reload, behind
    // the `pageReload` seam a test watches - so it always resolves. It is also
    // bounded: the chain's fallbacks reload on every failure, so a failure
    // that repeats on every load would reload forever (issue 112). The guard
    // allows one automatic reload in a short window; the repeats it blocks are
    // said on the console and the page is left as it is.
    // @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-domains
    ctx.registerHandler(
      CHROME_REFRESH_PAGE,
      ActionHandler.fromFunction((_t, _p) => {
        if (claimAutomaticReload()) {
          reloadPage();
        }
        return Promise.resolve();
      }),
    );
    // @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-domains
  }

  protected getMountStrategies(): MountStrategy[] {
    return [this.strategy];
  }
}

// @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-domains
class ScreenDomainFactory extends ExtensionDomainImplementationFactory {
  constructor(private readonly app: FrontXApp) { super(); }
  build(ctx: DomainContext): ScreenDomainImpl {
    // Only the screen domain's containers start hidden; its mount handler reveals each one once the screen's stylesheets have settled.
    return new ScreenDomainImpl(ctx, holdBackHooks(createElementTrackingHooks(screenState)), this.app);
  }
}
// @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-domains

/**
 * Registers the screen domain and the types it names on `app`'s registry.
 *
 * The types go first: the registry validates the declaration against them,
 * and an action carrying a chrome type can be dispatched as soon as the
 * domain is registered. The set is complete for the schemas it holds, the
 * language code type included, so a host without the app entry's own schema
 * block still resolves every reference the chrome actions declare.
 *
 * The shipped `screenDomain` is spread rather than edited: this shell opts
 * itself into the chrome actions its handlers answer, and the declaration's
 * `extensionsActions` stays untouched, since listing them there would make
 * them mandatory for every screen extension.
 *
 * @param app - FrontX application instance whose registry hosts the domain
 */
export function registerScreenDomain(app: FrontXApp): void {
  // @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-if-no-registry
  const registry = app.mfeRegistry;
  if (!registry) {
    throw new Error('[MFE Bootstrap] mfeRegistry is not available on app instance');
  }
  // @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-if-no-registry
  // @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-chrome-schemas
  // The set_language schema validates its payload through a `$ref` to
  // `gts://gts.frontx.i18n.lang.code.v1~`, so the language code type has to be
  // on this type system before the chrome schemas: `registerSchema` resolves
  // no references, and the mediator resolves them per action at dispatch.
  registry.typeSystem.registerSchema(languageCodeSchema);
  // @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-chrome-schemas
  registry.typeSystem.registerSchema(extensionScreenSchema);
  // @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-chrome-schemas
  for (const schema of CHROME_ACTION_SCHEMAS) {
    registry.typeSystem.registerSchema(schema);
  }
  // @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-chrome-schemas
  // @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-domains
  registry.registerDomain(
    {
      ...screenDomain,
      actions: [...screenDomain.actions, CHROME_SET_THEME, CHROME_SET_MENU_COLLAPSED, CHROME_SET_LANGUAGE, CHROME_REFRESH_PAGE],
    },
    new ScreenDomainFactory(app),
  );
  // @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-domains
}
