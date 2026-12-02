
/**
 * MFE Screen Container Component
 *
 * Implements the screen domain: on first mount it starts the MFE bootstrap with the registrations of the domains this shell implements (the screen domain, `screenDomain.ts`, and the popup domain presented as a modal extension domain, `modalDomain.ts`), so the domains and their types are registered before the manifests are walked, then renders the per-domain `<ExtensionDomainSlot>` for the screen domain and the dialog layer that holds the popup domain's slot. The registry starts and stops each routed domain when its slot attaches and detaches its root; this container builds no routing wiring of its own.
 *
 * At an address with no screen entry (the bare address) the container opens the home screen, the one `site.config.json` names as `homeScreen`, through the screen domain's `mount_ext` action with a `replace` history intent, so the visit gains no history entry and the router writes its address. A deep link always wins over it. An address whose screen entry names no registered screen shows a not-found state on the kit's `Empty`.
 *
 * A screen that fails to load or mount (`screenLoadFailure`, reported by the screen domain's mount handler) and a bootstrap that fails (the manifest aggregate unreachable) show the `LoadFailed` error state instead of an empty page: the site's one (`SiteLoadFailed`) is built from the kit's `Empty` and `Button`, announced as an alert. Both states stand in for a screen, so each carries the page's level-one heading. Its retry mounts the failed screen again with the failed action's own history intent; after a failed bootstrap, which is not safe to repeat in the same page (`bootstrapOnce.ts`), it reloads the page.
 *
 * While a screen's mount runs and its stylesheets settle, the shell's loader stands over the container (`screenStyles.ts`, the gate in `screenDomain.ts`), and each screen's shadow host takes the active theme's appearance (`hostTheme.ts`) while the slot is attached.
 */

import { createElement, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ComponentType } from 'react';
import { createPortal } from 'react-dom';
import { useFrontX, useTranslation } from '@gears-frontx/react';
import { ExtensionDomainSlot, type MfeRegistry } from '@gears-frontx/react/mfe';
import { parseGrammar } from '@gears-frontx/routing';
import { Button } from '@gears-frontx/ui-kit/button';
import { Empty, EmptyActions, EmptyDescription, EmptyHeader, EmptyTitle } from '@gears-frontx/ui-kit/empty';
import { Spinner } from '@gears-frontx/ui-kit/spinner';
import { Text } from '@gears-frontx/ui-kit/text';
import { layoutKey } from '@/app/layout/i18n';
import { HOME_SCREEN_TOKEN } from '@/app/layout/home';
import { homeScreen, type NavEntry } from '@/app/layout/navigation';
import { useScreenNavigation } from '@/app/layout/useScreenNavigation';
import { bootstrapOnce } from './bootstrapOnce';
import { registerScreenDomain } from './screenDomain';
import {
  modalState,
  registerModalDomain,
  type ModalExtensionPresentation,
  type RegistryModalExtension,
} from './modalDomain';
import { markModalSlotAttached, markModalSlotDetached } from './modalSlotAttached';
import { useShellWord } from '@/app/i18n/useShellWord';
import type { LoadFailedProps } from './loadFailedText';
import { stampHostTheme } from './hostTheme';
import { screenLoadFailure, useScreenLoadFailure } from './screenLoadFailure';
import { useScreenPending } from './screenStyles';
import { screenState } from './screenState';
import { FRONTX_SCREEN_DOMAIN, screenDomain, popupDomain } from '../../../src/index';
import { FRONTX_ACTION_MOUNT_EXT, FRONTX_ACTION_UNMOUNT_EXT } from '@gears-frontx/gts-plugin';
import styles from './MfeScreenContainer.module.css';

/** The level-one heading a state takes when it stands in for a screen (an element, not JSX, so the heading rule reads its content from the kit part that renders it). */
const pageHeading = createElement('h1');

/** The site's error state for a screen or a bootstrap that failed, passed to the container as its `LoadFailed` (`App.tsx`). */
// @cpt-flow:cpt-site-flow-shell-layout-navigation-retry-failed-screen:p1
export function SiteLoadFailed({ onRetry }: LoadFailedProps) {
  // @cpt-begin:cpt-site-flow-shell-layout-navigation-retry-failed-screen:p1:inst-render-error-state
  const { t } = useTranslation();
  return (
    <Empty role="alert" className={styles.screenState}>
      <EmptyHeader>
        <EmptyTitle render={pageHeading}>{t(layoutKey('screens.loadFailed.title'))}</EmptyTitle>
        <EmptyDescription>{t(layoutKey('screens.loadFailed.description'))}</EmptyDescription>
      </EmptyHeader>
      <EmptyActions>
        <Button onClick={onRetry}>{t(layoutKey('screens.loadFailed.retry'))}</Button>
      </EmptyActions>
    </Empty>
  );
  // @cpt-end:cpt-site-flow-shell-layout-navigation-retry-failed-screen:p1:inst-render-error-state
}

export interface MfeScreenContainerProps {
  /** The error state a failed screen or bootstrap shows; `App.tsx` passes the site's (`SiteLoadFailed`), which is also the default. */
  LoadFailed?: ComponentType<LoadFailedProps>;
}

/**
 * The screen token the address names under the screen domain's key, or `undefined` when it names none.
 * @param search - the query string to read
 * @param domainKey - the screen domain's URL key (`screenDomain.route`)
 */
export function addressScreenToken(search: string, domainKey: string | undefined): string | undefined {
  if (!domainKey) return undefined;
  const { entries } = parseGrammar({ shellSubroute: '/', search: search.replace(/^\?/, ''), hash: undefined });
  return entries.find((entry) => entry.domainKey === domainKey)?.extension;
}

/** Whether a navigation lists a screen with the given token, in a group or not. */
function listsToken(entries: readonly NavEntry[], token: string): boolean {
  return entries.some((entry) => (entry.kind === 'screen' ? entry.token === token : entry.items.some((item) => item.token === token)));
}

/**
 * Reads a mounted modal's presentation off the registry. The derived modal
 * type (`modalDomain.ts`) requires `size` and `cancelable`, so an admitted
 * modal carries both; the layer's fallbacks (medium, not closable from the
 * UI) only keep it consistent if the registry cannot answer for the mounted
 * id.
 */
function readModalPresentation(registry: MfeRegistry, extensionId: string): ModalExtensionPresentation | undefined {
  const extensions = registry.getExtensionsForDomain(popupDomain.id) as RegistryModalExtension[];
  return extensions.find((candidate) => candidate.id === extensionId)?.presentation;
}

/**
 * The close button's words, from the shell namespace (`app/i18n/shell`): the
 * button is the shell's own chrome around the modal, not the modal
 * extension's, so it is translated with the rest of the shell's words and
 * carries the plain English word until that dictionary has loaded.
 */
const MODAL_CLOSE_KEY = 'shell:modal.close';
const MODAL_CLOSE_TEXT = 'Close';

/**
 * Whether Tab can actually stop at `element`: a non-negative `tabIndex`, not
 * disabled, not an `<input type="hidden">`, and rendered. Rendered is
 * `checkVisibility()` where the browser has it (which also catches
 * `visibility: hidden`), else a box on the page whose computed visibility is
 * neither `hidden` nor `collapse`: an element under `display: none` has no
 * client rects, and one that is `visibility: hidden` keeps its box.
 */
function isTabStop(element: HTMLElement): boolean {
  if (element.tabIndex < 0) return false;
  if ((element as HTMLElement & { disabled?: boolean }).disabled) return false;
  if (element instanceof HTMLInputElement && element.type === 'hidden') return false;
  if (typeof element.checkVisibility === 'function') {
    return element.checkVisibility({ checkVisibilityCSS: true, visibilityProperty: true });
  }
  const visibility = getComputedStyle(element).visibility;
  if (visibility === 'hidden' || visibility === 'collapse') return false;
  return element.getClientRects().length > 0;
}

/**
 * The elements under `root` that Tab stops at, in document order, including
 * the ones inside open shadow roots: a host with a shadow root is walked
 * through that root. Subtrees under `hidden` or `inert` are skipped. Positive
 * `tabindex` values are taken in document order.
 */
function collectTabbable(root: Element): HTMLElement[] {
  const found: HTMLElement[] = [];
  const visit = (parent: Element | ShadowRoot) => {
    for (const child of Array.from(parent.children)) {
      if (child.hasAttribute('hidden') || child.hasAttribute('inert')) continue;
      if (child instanceof HTMLElement && isTabStop(child)) found.push(child);
      visit(child.shadowRoot ?? child);
    }
  };
  visit(root);
  return found;
}

/** The focused element, read through open shadow roots down to the innermost one. */
function deepActiveElement(): Element | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active;
}

/** The node itself, or the shadow host in the document that contains it. */
function hostInDocument(node: Node): Node {
  let current = node;
  for (let root = current.getRootNode(); root instanceof ShadowRoot; root = current.getRootNode()) {
    current = root.host;
  }
  return current;
}

/**
 * The dialog layer of the popup domain: the presentation the shell puts
 * around the domain's slot (`modalDomain.ts`). It always renders the slot, so
 * the routed domain is started and can be mounted into whatever the layer
 * shows; what follows the mount is the layer itself. A mounted modal opens
 * the layer as a dialog (`role="dialog"`, `aria-modal`): presentation size
 * `full` covers the whole viewport, `medium` centres a panel over a backdrop
 * of the app behind it. A cancelable modal also renders a close button and
 * answers Escape, both by sending `unmount_ext` for the mounted extension; a
 * non-cancelable one renders neither. Focus that leaves the layer is brought
 * back into it, and Tab and Shift+Tab wrap between its first and last
 * controls, through the shadow root the modal renders into.
 *
 * The layer renders through a portal into `document.body`, not where the
 * component tree puts it: the tree mounts the container inside the layout's
 * content column, and that column is `inert` while the narrow menu overlays
 * it (`layout/Layout.tsx`), which would keep a modal that opens beside the
 * menu out of the accessibility tree, its panel off focus, and taps going
 * through to the menu. The body is inside the theme scope: the tokens the
 * layer paints with are declared on `:root` and `[data-theme]` (the kit's
 * `theme.css`, and the registry's own sheet at `:root:root`), so they inherit
 * into it, and every rule the layer's CSS module carries travels with the
 * classes. The focus handling is document-level, so it needs no change.
 */
function ModalExtensionLayer({ registry }: { registry: MfeRegistry }) {
  const layerRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const mountedId = useSyncExternalStore(modalState.subscribe, modalState.getSnapshot);
  const presentation = mountedId ? readModalPresentation(registry, mountedId) : undefined;
  const open = mountedId !== undefined;
  const size = presentation?.size ?? 'medium';
  const cancelable = presentation?.cancelable ?? false;
  const closeLabel = useShellWord(MODAL_CLOSE_KEY, MODAL_CLOSE_TEXT);

  const unmountMountedModal = useCallback(() => {
    if (!mountedId) return;
    registry.executeActionsChain({
      action: {
        type: FRONTX_ACTION_UNMOUNT_EXT,
        target: popupDomain.id,
        payload: { subject: mountedId },
      },
    });
  }, [registry, mountedId]);

  // Escape closes a cancelable modal, with the same action a close button
  // sends. An Escape a control inside the modal has already handled and
  // prevented does not close it. A non-cancelable modal registers no listener
  // at all: Escape does nothing for it.
  useEffect(() => {
    if (!open || !cancelable) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) unmountMountedModal();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, cancelable, unmountMountedModal]);

  // The modal takes focus when it opens and keeps it: focus that lands
  // outside the layer is brought back to the panel, so keyboard focus cannot
  // reach the app the modal covers. On close, focus returns to where it was.
  useEffect(() => {
    if (!open) return;
    const layer = layerRef.current;
    const panel = panelRef.current;
    if (!layer || !panel) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panel.focus();
    const keepFocusInside = (event: FocusEvent) => {
      if (event.target instanceof Node && !layer.contains(event.target)) {
        panel.focus();
      }
    };
    // Tab and Shift+Tab wrap inside the layer. Without this, Tab past the last
    // control moves focus to the browser's own UI, which raises no `focusin`
    // in the document and so escapes the check above, and Shift+Tab from the
    // first control lands outside and is sent to the panel, not to the last
    // control. The modal renders inside a shadow root, so the controls are
    // collected through open shadow roots and the focused one is read through
    // them too.
    const wrapTab = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || event.defaultPrevented) return;
      const tabbable = collectTabbable(layer);
      const first = tabbable[0];
      const last = tabbable[tabbable.length - 1];
      const active = deepActiveElement();
      const inside = active instanceof Node && layer.contains(hostInDocument(active));
      if (!first || !last) {
        event.preventDefault();
        panel.focus();
      } else if (event.shiftKey && (!inside || active === first || active === panel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (!inside || active === last)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('focusin', keepFocusInside, true);
    document.addEventListener('keydown', wrapTab, true);
    return () => {
      document.removeEventListener('focusin', keepFocusInside, true);
      document.removeEventListener('keydown', wrapTab, true);
      // This passive cleanup runs after the commit that switched the layer to
      // `display: none`, and by then the browser may already have moved focus
      // to the body while fixing up the hidden panel. Focus still returns to
      // where it was in that case.
      const active = document.activeElement;
      if (!active || active === document.body || layer.contains(active)) {
        previous?.focus();
      }
    };
  }, [open]);

  const sizeClassName = size === 'full' ? styles.modalFull : styles.modalMedium;
  const layerClassName = [styles.modalLayer, open ? sizeClassName : styles.modalLayerClosed].join(' ');

  return createPortal(
    <div
      ref={layerRef}
      className={layerClassName}
      data-modal-layer=""
      data-modal-open={open ? 'true' : 'false'}
      role={open ? 'dialog' : undefined}
      aria-modal={open || undefined}
      aria-label={open ? presentation?.label : undefined}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={size === 'full' ? styles.modalPanelFull : styles.modalPanelMedium}
      >
        {open && cancelable ? (
          <button type="button" className={styles.modalClose} onClick={unmountMountedModal}>
            {closeLabel}
          </button>
        ) : null}
        {/* The slot reports its root to `modalSlotAttached`: a `mount_ext` into
            the popup domain sent before this attach fails with "no root
            attached for domain" (the sign-in chain's live walk, issue 112), so
            its senders wait for the signal instead. */}
        <ExtensionDomainSlot
          registry={registry}
          domainId={popupDomain.id}
          className={styles.modalSlot}
          onAttached={markModalSlotAttached}
          onDetached={markModalSlotDetached}
        />
      </div>
    </div>,
    // Outside the layout's content column, which the narrow menu makes inert
    // (the doc comment above); the body is inside the theme scope.
    document.body,
  );
}

// @cpt-dod:cpt-site-dod-shell-layout-navigation-home-at-bare-address:p1
// @cpt-dod:cpt-site-dod-shell-layout-navigation-load-failure:p1
// @cpt-flow:cpt-site-flow-shell-layout-navigation-open-home:p1
// @cpt-algo:cpt-site-algo-shell-layout-navigation-page-frame:p1
export function MfeScreenContainer({ LoadFailed = SiteLoadFailed }: MfeScreenContainerProps = {}) {
  const app = useFrontX();
  const { t } = useTranslation();
  // @cpt-begin:cpt-site-flow-shell-layout-navigation-open-home:p1:inst-bootstrap-once
  const [bootstrapped, setBootstrapped] = useState(false);
  const [bootstrapFailed, setBootstrapFailed] = useState(false);
  // @cpt-end:cpt-site-flow-shell-layout-navigation-open-home:p1:inst-bootstrap-once
  // @cpt-begin:cpt-site-flow-shell-layout-navigation-retry-failed-screen:p1:inst-read-failure
  const loadFailure = useScreenLoadFailure();
  // @cpt-end:cpt-site-flow-shell-layout-navigation-retry-failed-screen:p1:inst-read-failure
  // The screen the shell holds back until its stylesheets have settled (screenStyles.ts): the loader stands in for it, centred over the screen container, while a failure state is not shown instead.
  // @cpt-begin:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-render-loader
  const pendingScreen = useScreenPending();
  // @cpt-end:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-render-loader
  // The element the loader is centred in and the screens mount into; its height is what the screens' own loaders stand in.
  // @cpt-begin:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-screen-area-size
  const containerRef = useRef<HTMLDivElement>(null);
  // Each time a screen becomes pending, the held-back screen is out of the flow (screenDomain.ts), so the container's clientHeight is the height of the free area, not of a long page. Custom properties inherit into the screens' shadow roots, so a screen's own loader can stand exactly where this container's loader stood.
  useLayoutEffect(() => {
    if (pendingScreen === undefined) return;
    const element = containerRef.current;
    if (element === null) return;
    element.style.setProperty('--screen-area-block-size', `${element.clientHeight}px`);
  }, [pendingScreen]);
  // @cpt-end:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-screen-area-size
  // @cpt-begin:cpt-site-algo-shell-layout-navigation-page-frame:p1:inst-not-found
  const mountedScreen = useSyncExternalStore(screenState.subscribe, screenState.getSnapshot);
  // @cpt-end:cpt-site-algo-shell-layout-navigation-page-frame:p1:inst-not-found
  // @cpt-begin:cpt-site-flow-shell-layout-navigation-open-home:p1:inst-if-home-missing
  const { entries } = useScreenNavigation();
  const home = entries ? homeScreen(entries, HOME_SCREEN_TOKEN) : undefined;
  // @cpt-end:cpt-site-flow-shell-layout-navigation-open-home:p1:inst-if-home-missing
  // The screen token the address named when the bootstrap settled. Read at the settle, before the flip below renders the slot: once the slot starts the routed domain, the router's page-load step has already cleared every entry from the address, so this is the last moment a deep link can still be seen in it. The home screen defers to what was recorded here.
  // @cpt-begin:cpt-site-flow-shell-layout-navigation-open-home:p1:inst-detect-bare
  const [addressToken, setAddressToken] = useState<string | undefined>(undefined);
  // @cpt-end:cpt-site-flow-shell-layout-navigation-open-home:p1:inst-detect-bare

  // The slot root holds the screens' shadow hosts; each one takes the active theme's appearance (hostTheme.ts) while the slot is attached.
  const releaseHostTheme = useRef<(() => void) | undefined>(undefined);
  const onSlotAttached = useCallback(
    (root: Element) => {
      // @cpt-begin:cpt-site-algo-shell-layout-navigation-host-theme:p1:inst-on-attach
      releaseHostTheme.current?.();
      releaseHostTheme.current = stampHostTheme(root, app.themeRegistry);
      // @cpt-end:cpt-site-algo-shell-layout-navigation-host-theme:p1:inst-on-attach
    },
    [app],
  );
  const onSlotDetached = useCallback(() => {
    // @cpt-begin:cpt-site-algo-shell-layout-navigation-host-theme:p1:inst-on-detach
    releaseHostTheme.current?.();
    releaseHostTheme.current = undefined;
    // @cpt-end:cpt-site-algo-shell-layout-navigation-host-theme:p1:inst-on-detach
  }, []);

  // @cpt-begin:cpt-site-flow-shell-layout-navigation-open-home:p1:inst-bootstrap-once
  useEffect(() => {
    let cancelled = false;
    bootstrapOnce(app, [registerScreenDomain, registerModalDomain])
      .then(() => {
        if (cancelled) return;
        // @cpt-begin:cpt-site-flow-shell-layout-navigation-open-home:p1:inst-detect-bare
        setAddressToken(addressScreenToken(window.location.search, screenDomain.route));
        // @cpt-end:cpt-site-flow-shell-layout-navigation-open-home:p1:inst-detect-bare
        setBootstrapped(true);
      })
      .catch((error) => {
        if (cancelled) return;
        console.error('[MFE Bootstrap] Failed to bootstrap MFE:', error);
        setBootstrapFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [app]);
  // @cpt-end:cpt-site-flow-shell-layout-navigation-open-home:p1:inst-bootstrap-once

  // The home screen. Runs once the bootstrap has settled, the slot is rendered (so the screen domain is started and the mount writes the address itself) and the navigation is known. An address that named no screen has opened nothing at this point: mount the configured home screen, with the `replace` history intent, so the visit gains no history entry and the address reads as if that screen had been opened all along. A deep link recorded at the settle wins over it, and so does a screen that is already mounted or arriving.
  // @cpt-begin:cpt-site-flow-shell-layout-navigation-open-home:p1:inst-if-home-missing
  const homeId = home?.id;
  // @cpt-end:cpt-site-flow-shell-layout-navigation-open-home:p1:inst-if-home-missing
  // @cpt-begin:cpt-site-flow-shell-layout-navigation-open-home:p1:inst-if-not-bare
  const navigationKnown = entries !== undefined;
  const homeOpened = useRef(false);
  // @cpt-end:cpt-site-flow-shell-layout-navigation-open-home:p1:inst-if-not-bare
  useEffect(() => {
    // @cpt-begin:cpt-site-flow-shell-layout-navigation-open-home:p1:inst-if-not-bare
    if (!bootstrapped || !navigationKnown || homeOpened.current) return;
    // @cpt-end:cpt-site-flow-shell-layout-navigation-open-home:p1:inst-if-not-bare
    // @cpt-begin:cpt-site-flow-shell-layout-navigation-open-home:p1:inst-if-address-names-screen
    if (addressToken !== undefined) return;
    if (screenState.getSnapshot() !== undefined) return;
    // @cpt-end:cpt-site-flow-shell-layout-navigation-open-home:p1:inst-if-address-names-screen
    // @cpt-begin:cpt-site-flow-shell-layout-navigation-open-home:p1:inst-if-not-bare
    homeOpened.current = true;
    // @cpt-end:cpt-site-flow-shell-layout-navigation-open-home:p1:inst-if-not-bare
    // @cpt-begin:cpt-site-flow-shell-layout-navigation-open-home:p1:inst-if-home-missing
    if (homeId === undefined) {
      // A configured home that no registered screen carries is a configuration error; opening some other screen would hide it.
      console.error(`[MFE Screens] site.config.json homeScreen "${HOME_SCREEN_TOKEN}" names no registered screen`);
      return;
    }
    // @cpt-end:cpt-site-flow-shell-layout-navigation-open-home:p1:inst-if-home-missing
    // @cpt-begin:cpt-site-flow-shell-layout-navigation-open-home:p1:inst-mount-home
    app.mfeRegistry?.executeActionsChain({ action: { type: FRONTX_ACTION_MOUNT_EXT, target: FRONTX_SCREEN_DOMAIN, payload: { subject: homeId, history: 'replace' } } });
    // @cpt-end:cpt-site-flow-shell-layout-navigation-open-home:p1:inst-mount-home
  }, [app, bootstrapped, navigationKnown, homeId, addressToken]);

  // A history step (back, forward) leaves the failed navigation behind, so its error state and Retry go with it, and so does the report of a mount still loading for it; whatever the new address names mounts and reports on its own.
  useEffect(() => {
    // In the capture phase, so the new visit starts before the router's own `popstate` listener (bubble phase) mounts whatever the new address names.
    const leave = () => screenLoadFailure.leave();
    window.addEventListener('popstate', leave, { capture: true });
    return () => window.removeEventListener('popstate', leave, { capture: true });
  }, []);

  // The address named a screen token at the settle that no registered screen carries, and no screen has mounted since: an unknown token in the address bar, not a moment mid-mount.
  // @cpt-begin:cpt-site-algo-shell-layout-navigation-page-frame:p1:inst-not-found
  const unresolvedOnly =
    bootstrapped && entries !== undefined && addressToken !== undefined && !listsToken(entries, addressToken) && mountedScreen === undefined && pendingScreen === undefined;
  // @cpt-end:cpt-site-algo-shell-layout-navigation-page-frame:p1:inst-not-found

  // The retry replays the failed action's history intent, so a failed menu click still adds its entry and a mount the address drove writes nothing.
  const retryScreen = () => {
    // @cpt-begin:cpt-site-flow-shell-layout-navigation-retry-failed-screen:p1:inst-retry-intent
    if (!loadFailure) return;
    const { extensionId, history } = loadFailure;
    // @cpt-end:cpt-site-flow-shell-layout-navigation-retry-failed-screen:p1:inst-retry-intent
    // @cpt-begin:cpt-site-flow-shell-layout-navigation-retry-failed-screen:p1:inst-retry-clear
    screenLoadFailure.clear();
    // @cpt-end:cpt-site-flow-shell-layout-navigation-retry-failed-screen:p1:inst-retry-clear
    // @cpt-begin:cpt-site-flow-shell-layout-navigation-retry-failed-screen:p1:inst-retry-mount
    Promise.resolve(app.mfeRegistry?.executeActionsChain({ action: { type: FRONTX_ACTION_MOUNT_EXT, target: FRONTX_SCREEN_DOMAIN, payload: { subject: extensionId, history } } })).catch((error: unknown) => {
      console.error(`[MFE Screens] retrying ${extensionId} failed:`, error);
    });
    // @cpt-end:cpt-site-flow-shell-layout-navigation-retry-failed-screen:p1:inst-retry-mount
  };

  // One error state at a time: a failed bootstrap wins, since no screen can mount without it.
  // @cpt-begin:cpt-site-flow-shell-layout-navigation-retry-failed-screen:p1:inst-if-bootstrap-failed
  let retryFailed: (() => void) | undefined;
  // @cpt-end:cpt-site-flow-shell-layout-navigation-retry-failed-screen:p1:inst-if-bootstrap-failed
  // @cpt-begin:cpt-site-flow-shell-layout-navigation-retry-failed-screen:p1:inst-if-bootstrap-failed
  if (bootstrapFailed) retryFailed = () => window.location.reload();
  // @cpt-end:cpt-site-flow-shell-layout-navigation-retry-failed-screen:p1:inst-if-bootstrap-failed
  // @cpt-begin:cpt-site-flow-shell-layout-navigation-retry-failed-screen:p1:inst-if-load-failed
  else if (loadFailure) retryFailed = retryScreen;
  // @cpt-end:cpt-site-flow-shell-layout-navigation-retry-failed-screen:p1:inst-if-load-failed

  return (
    <>
      {/* @cpt-begin:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-screen-area-size */}
      <div ref={containerRef} className={styles.container} data-mfe-screen-container>
        {/* @cpt-end:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-screen-area-size */}
        {retryFailed ? <LoadFailed onRetry={retryFailed} /> : null}
        {/* @cpt-begin:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-render-loader */}
        {pendingScreen !== undefined && !retryFailed ? (
          // The kit spinner the way the screens' own page loaders draw it when they have no label: a bare spinner, no visible text, named for assistive technology by its aria-label, which is the loader's one live region, so a screen being waited for is announced once.
          <div className={styles.loadingCover}>
            <Spinner aria-label={t(layoutKey('screens.loading'))} />
          </div>
        ) : null}
        {/* @cpt-end:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-render-loader */}
        {bootstrapped && app.mfeRegistry ? (
          <ExtensionDomainSlot registry={app.mfeRegistry} domainId={screenDomain.id} className={styles.slot} onAttached={onSlotAttached} onDetached={onSlotDetached} />
        ) : null}
        {/* @cpt-begin:cpt-site-algo-shell-layout-navigation-page-frame:p1:inst-not-found */}
        {unresolvedOnly && !retryFailed ? (
          <Empty data-testid="screen-route-fallback" role="status" className={styles.screenState}>
            <EmptyHeader>
              <EmptyTitle render={pageHeading}>{t(layoutKey('screens.unresolved'))}</EmptyTitle>
            </EmptyHeader>
          </Empty>
        ) : null}
        {/* @cpt-end:cpt-site-algo-shell-layout-navigation-page-frame:p1:inst-not-found */}
        {/* After a failed bootstrap the navigation lists nothing because nothing loaded, not because no screen exists: the alert above is the only message. */}
        {/* @cpt-begin:cpt-site-flow-shell-layout-navigation-retry-failed-screen:p1:inst-empty-navigation */}
        {!bootstrapFailed && entries?.length === 0 ? (
          <Text role="status" tone="muted" className={styles.fallback}>
            {t(layoutKey('screens.empty'))}
          </Text>
        ) : null}
        {/* @cpt-end:cpt-site-flow-shell-layout-navigation-retry-failed-screen:p1:inst-empty-navigation */}
      </div>
      {bootstrapped && app.mfeRegistry ? <ModalExtensionLayer registry={app.mfeRegistry} /> : null}
    </>
  );
}
