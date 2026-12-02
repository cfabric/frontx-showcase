/**
 * Screen stylesheet readiness and the screen pending store.
 *
 * A screen is painted only after its stylesheets have loaded and its first content has been drawn: the shell starts
 * the download of a screen's own stylesheets when its mount starts
 * (`preloadStyles`) and hints the download of the ones its lazily loaded
 * components need (`prefetchStyles`), keeps the screen's container hidden while the mount runs
 * and the stylesheets settle (`whenStylesReady`) and the first render is on the screen
 * (`whenContentDrawn`), and shows the shell's own
 * centred loader meanwhile (`screenPending`, read by the screen container).
 * The shell's own CSS is in the document, so that loader never depends on late
 * CSS.
 */
import { useSyncExternalStore } from 'react';

/** The default wait for a screen's stylesheets, long enough for a slow network and short enough to never look like a hang. */
const DEFAULT_TIMEOUT_MS = 3000;

/** How long a wait that needs one animation frame keeps it on the books before it ends anyway: a background tab runs no frames. */
const FRAME_FALLBACK_MS = 100;

type Listener = () => void;

/** Every URL a `preloadStyles` call has already appended a link for, so a repeated call adds nothing. */
export const preloaded = new Set<string>();

/** Every URL a `prefetchStyles` call has already appended a link for, so a repeated call adds nothing. */
export const prefetched = new Set<string>();

/**
 * Start the download of stylesheets before the screen's JavaScript arrives: for every URL neither hint has asked for yet, append one `<link rel="preload" as="style">` to the document head. A URL a `prefetchStyles` call already asked for is not asked for again here: the prefetch link already started that download, and a second link would have the browser fetch the file twice. The `href` is the URL exactly as given and carries no `crossorigin` attribute: a mismatch would make the browser download the file twice (once for the preload, once for the stylesheet link the loader injects).
 * @param urls - the absolute stylesheet addresses of one screen
 */
// @cpt-dod:cpt-site-dod-production-build-layout-screen-styles:p2
// @cpt-algo:cpt-site-algo-production-build-layout-screen-styles:p2
export function preloadStyles(urls: readonly string[]): void {
  // @cpt-begin:cpt-site-algo-production-build-layout-screen-styles:p2:inst-preload-at-mount
  for (const url of urls) {
    if (preloaded.has(url) || prefetched.has(url)) continue;
    preloaded.add(url);
    const link = document.createElement('link');
    link.rel = 'preload';
    link.setAttribute('as', 'style');
    link.href = url;
    document.head.append(link);
  }
  // @cpt-end:cpt-site-algo-production-build-layout-screen-styles:p2:inst-preload-at-mount
}

/**
 * Hint the download of a screen's remaining stylesheets before its JavaScript arrives: for every URL neither hint has asked for yet, append one `<link rel="prefetch" as="style">` to the document head. The loader puts every stylesheet of a screen into its shadow root at mount and `whenStylesReady` waits for all of them, so the async files are needed for the reveal too, but a preload would compete with the screen's JavaScript for bandwidth on a slow network; `prefetch` is the browser's lowest priority, so the screen's code comes first, and an unused prefetch logs no console warning. The `href` is the URL exactly as given and carries no `crossorigin` attribute, the way `preloadStyles` appends its links.
 * @param urls - the absolute stylesheet addresses of one screen
 */
export function prefetchStyles(urls: readonly string[]): void {
  // @cpt-begin:cpt-site-algo-production-build-layout-screen-styles:p2:inst-preload-at-mount
  for (const url of urls) {
    if (prefetched.has(url) || preloaded.has(url)) continue;
    prefetched.add(url);
    const link = document.createElement('link');
    link.rel = 'prefetch';
    link.setAttribute('as', 'style');
    link.href = url;
    document.head.append(link);
  }
  // @cpt-end:cpt-site-algo-production-build-layout-screen-styles:p2:inst-preload-at-mount
}

/**
 * Whether a stylesheet link has settled: its sheet exists, or its `load` or `error` event fired.
 * @param link - a `link[rel="stylesheet"]` element
 */
function settled(link: HTMLLinkElement): boolean {
  return link.sheet !== null || link.dataset.screenStylesSettled === 'true';
}

/** Marks a link settled for good; its `sheet` is still null in jsdom and before the browser applies the file. */
function markSettled(link: HTMLLinkElement): void {
  link.dataset.screenStylesSettled = 'true';
}

/**
 * Resolves `'ready'` when every `link[rel="stylesheet"]` inside `container.shadowRoot` (or inside `container` when it has no shadow root) is settled: its `sheet` is not null, or it has fired `load` or `error`. Resolves at once when there is no such link, and `'timeout'` after `timeoutMs` if some link is still pending. Links added to the root while it waits are waited for too. No listener or timer is left behind after it resolves.
 * @param container - the element a screen is mounted in
 * @param options - `timeoutMs`, the wait before `'timeout'` (3000 by default)
 */
// @cpt-dod:cpt-site-dod-shell-layout-navigation-screen-styles:p1
// @cpt-algo:cpt-site-algo-shell-layout-navigation-screen-styles:p1
export function whenStylesReady(
  container: Element,
  options?: { timeoutMs?: number },
): Promise<'ready' | 'timeout'> {
  // @cpt-begin:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-await-styles
  const root = container.shadowRoot ?? container;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const pending = new Set<HTMLLinkElement>();
  // Every link a listener was added to, so `release` takes the listeners off exactly those links, also when one has left the root (and maybe the document) by then.
  const listened = new Set<HTMLLinkElement>();
  const links = () => [...root.querySelectorAll('link[rel="stylesheet"]')] as HTMLLinkElement[];
  const collect = (onSettled: (event: Event) => void) => {
    for (const link of links()) {
      if (settled(link)) continue;
      if (!pending.has(link)) {
        pending.add(link);
        listened.add(link);
        link.addEventListener('load', onSettled);
        link.addEventListener('error', onSettled);
      }
    }
  };

  // @cpt-end:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-await-styles
  return new Promise((resolve) => {
    // @cpt-begin:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-await-styles
    const release = () => {
      observer.disconnect();
      clearTimeout(timer);
      for (const link of listened) {
        link.removeEventListener('load', onSettled);
        link.removeEventListener('error', onSettled);
      }
      listened.clear();
    };
    // @cpt-end:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-await-styles
    // @cpt-begin:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-await-styles
    const observer = new MutationObserver(() => {
      // A stylesheet link the loader appended while we wait is waited for too.
      collect(onSettled);
      check();
    });
    // @cpt-end:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-await-styles
    // @cpt-begin:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-await-styles
    const check = () => {
      // A link removed from the root can never settle here, so it stops counting as pending: the MutationObserver fires on the removal, and the wait resolves instead of running out on a link that is gone.
      for (const link of pending) if (settled(link) || !root.contains(link)) pending.delete(link);
      if (pending.size > 0) return;
      release();
      resolve('ready');
    };
    const onSettled = (event: Event) => {
      markSettled(event.currentTarget as HTMLLinkElement);
      check();
    };
    // @cpt-end:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-await-styles
    // @cpt-begin:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-await-styles
    const timer = setTimeout(() => {
      release();
      resolve('timeout');
    }, timeoutMs);

    // @cpt-end:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-await-styles
    // @cpt-begin:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-await-styles
    observer.observe(root, { childList: true, subtree: true });
    // A link whose `sheet` is already set reads as settled on the first `check`; the links are appended in the same task as the mount, before `load` or `error` can fire, so none of them fires unheard. With no pending link at all the promise resolves at once.
    collect(onSettled);
    check();
    // @cpt-end:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-await-styles
  });
}

/**
 * Resolves `'drawn'` one animation frame after the container's shadow root (or the container itself when it has no shadow root) holds at least one element that is not a `style` or `link` element: the frame after the element is in the root is the one the browser draws it in, so a reveal then never shows an empty root for a frame. An element that is already there still waits that one frame. A background tab runs no frames, so the frame is raced with a 100 ms timer that resolves the same way and cancels the loser. It watches the root with a `MutationObserver` until then, and resolves `'timeout'` after `timeoutMs` (3000 by default) if no content element arrives; a content timeout reveals silently, because a screen may legitimately render nothing. No observer, frame request or timer is left behind after it resolves.
 * @param container - the element a screen is mounted in
 * @param options - `timeoutMs`, the wait before `'timeout'` (3000 by default)
 */
// @cpt-begin:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-await-content-drawn
export function whenContentDrawn(
  container: Element,
  options?: { timeoutMs?: number },
): Promise<'drawn' | 'timeout'> {
  const root = container.shadowRoot ?? container;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  // @cpt-end:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-await-content-drawn
  // @cpt-begin:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-await-content-drawn
  return new Promise((resolve) => {
    const observer = new MutationObserver(() => check());
    const release = () => {
      observer.disconnect();
      clearTimeout(timer);
    };
    // @cpt-end:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-await-content-drawn
    // @cpt-begin:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-await-content-drawn
    const check = () => {
      if (settled) return;
      // Direct element children only: a screen's content is an element the framework renders into the root, and text on its own is not something a frame draws.
      const hasContent = [...root.children].some((child) => child.tagName !== 'STYLE' && child.tagName !== 'LINK');
      if (!hasContent) return;
      settled = true;
      release();
      // @cpt-end:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-await-content-drawn
      // @cpt-begin:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-await-content-drawn
      // The frame itself would never come in a background tab, so the wait races it with a short timer and the loser of the race is cancelled: either way the wait resolves once, as drawn, and no frame request or timer is left behind.
      let raced = false;
      const finish = () => {
        if (raced) return;
        raced = true;
        cancelAnimationFrame(frame);
        clearTimeout(late);
        resolve('drawn');
      };
      const frame = requestAnimationFrame(() => finish());
      const late = setTimeout(finish, FRAME_FALLBACK_MS);
    };
    // @cpt-end:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-await-content-drawn
    // @cpt-begin:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-await-content-drawn
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      release();
      resolve('timeout');
    }, timeoutMs);
    let settled = false;

    // @cpt-end:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-await-content-drawn
    // @cpt-begin:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-await-content-drawn
    observer.observe(root, { childList: true });
    // Content the screen already rendered reads on the first check; the frame is still waited for.
    check();
  });
}
// @cpt-end:cpt-site-algo-shell-layout-navigation-screen-styles:p1:inst-await-content-drawn

// @cpt-state:cpt-site-state-shell-layout-navigation-screen-pending:p1
function createScreenPendingStore() {
  let pending: string | undefined;
  const listeners = new Set<Listener>();
  const set = (next: string | undefined) => {
    if (pending === next) return;
    pending = next;
    for (const listener of listeners) listener();
  };
  return {
    current: (): string | undefined => pending,
    /** Names the screen whose mount has begun; a newer navigation replaces an earlier one. */
    // @cpt-begin:cpt-site-state-shell-layout-navigation-screen-pending:p1:inst-begin
    begin: (extensionId: string): void => set(extensionId),
    // @cpt-end:cpt-site-state-shell-layout-navigation-screen-pending:p1:inst-begin
    /** Clears the name only when it is still the screen it was begun for. */
    // @cpt-begin:cpt-site-state-shell-layout-navigation-screen-pending:p1:inst-end
    end: (extensionId: string): void => {
      if (pending === extensionId) set(undefined);
    },
    // @cpt-end:cpt-site-state-shell-layout-navigation-screen-pending:p1:inst-end
    subscribe: (listener: Listener): (() => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** One per page, like the failure store it sits beside (`screenLoadFailure.ts`). */
export const screenPending = createScreenPendingStore();

/** The screen whose mount has begun and is not revealed yet, re-rendering on every change. */
export function useScreenPending(): string | undefined {
  return useSyncExternalStore(screenPending.subscribe, screenPending.current);
}
