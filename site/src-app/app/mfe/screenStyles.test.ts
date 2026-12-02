import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { preloaded, prefetchStyles, prefetched, preloadStyles, screenPending, whenContentDrawn, whenStylesReady } from './screenStyles';

/** A stylesheet link the browser has not applied yet: jsdom never fills `sheet`, so the tests settle links through their events. */
function stylesheetLink(href: string): HTMLLinkElement {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  return link;
}

/** Fires `load` or `error` on a link the way a browser does, as a task so fake timers can pass the time first. */
function settle(link: HTMLLinkElement, outcome: 'load' | 'error' = 'load'): void {
  setTimeout(() => link.dispatchEvent(new Event(outcome)), 0);
}

describe('whenStylesReady', () => {
  afterEach(() => {
    document.head.replaceChildren();
    preloaded.clear();
    vi.useRealTimers();
  });

  it('resolves ready at once when the root holds no stylesheet link', async () => {
    const host = document.createElement('div');
    await expect(whenStylesReady(host)).resolves.toBe('ready');
  });

  it('resolves ready at once when every link already has its sheet', async () => {
    const host = document.createElement('div');
    const link = stylesheetLink('a.css');
    host.append(link);
    Object.defineProperty(link, 'sheet', { value: {} });
    await expect(whenStylesReady(host)).resolves.toBe('ready');
  });

  it('waits for a link whose sheet is null until it fires load', async () => {
    const host = document.createElement('div');
    const link = stylesheetLink('a.css');
    host.append(link);
    settle(link);

    await expect(whenStylesReady(host)).resolves.toBe('ready');
  });

  it('an error settles a link the same way', async () => {
    const host = document.createElement('div');
    const link = stylesheetLink('missing.css');
    host.append(link);
    settle(link, 'error');

    await expect(whenStylesReady(host)).resolves.toBe('ready');
  });

  it('waits for a stylesheet link appended to the shadow root after it started waiting', async () => {
    const host = document.createElement('div');
    host.attachShadow({ mode: 'open' });
    const later = stylesheetLink('late.css');

    const ready = whenStylesReady(host);
    host.shadowRoot!.append(later);
    settle(later);

    await expect(ready).resolves.toBe('ready');
  });

  it('reads the document container itself when the element carries no shadow root', async () => {
    const host = document.createElement('div');
    const link = stylesheetLink('plain.css');
    host.append(link);
    settle(link);

    await expect(whenStylesReady(host)).resolves.toBe('ready');
  });

  it('resolves timeout naming no ready state when a link never settles', async () => {
    vi.useFakeTimers();
    const host = document.createElement('div');
    host.append(stylesheetLink('never.css'));

    const ready = whenStylesReady(host, { timeoutMs: 50 });
    vi.advanceTimersByTime(51);

    await expect(ready).resolves.toBe('timeout');
  });

  it('resolves ready at once when the last pending link is removed from the root, without waiting out the timeout', async () => {
    vi.useFakeTimers();
    const host = document.createElement('div');
    const link = stylesheetLink('gone.css');
    host.append(link);

    const ready = whenStylesReady(host, { timeoutMs: 3000 });
    host.removeChild(link);

    // No timer advanced: the removal itself ends the wait, as ready, not as a timeout.
    await expect(ready).resolves.toBe('ready');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('removes its listeners even from a link that left the root before the wait resolved', async () => {
    const host = document.createElement('div');
    const link = stylesheetLink('gone.css');
    host.append(link);

    const ready = whenStylesReady(host);
    const removeListener = vi.spyOn(link, 'removeEventListener');
    host.removeChild(link);

    await expect(ready).resolves.toBe('ready');

    expect(removeListener).toHaveBeenCalledWith('load', expect.any(Function));
    expect(removeListener).toHaveBeenCalledWith('error', expect.any(Function));
  });

  it('leaves no listener, timer or observer behind after it resolves', async () => {
    vi.useFakeTimers();
    const host = document.createElement('div');
    const link = stylesheetLink('a.css');
    host.append(link);
    const removeListener = vi.spyOn(link, 'removeEventListener');

    const ready = whenStylesReady(host, { timeoutMs: 100 });
    link.dispatchEvent(new Event('load'));
    await ready;

    // Settled before its timeout: the timer is gone and the link's listeners are off it, so a later event and the expiry both land on nothing.
    link.dispatchEvent(new Event('load'));
    vi.advanceTimersByTime(200);
    expect(vi.getTimerCount()).toBe(0);
    expect(removeListener).toHaveBeenCalledWith('load', expect.any(Function));
    expect(removeListener).toHaveBeenCalledWith('error', expect.any(Function));

    // The observer is disconnected with the rest: a link appended after the resolve starts no new wait, so its listeners are never added.
    const late = stylesheetLink('late.css');
    const lateAddListener = vi.spyOn(late, 'addEventListener');
    host.append(late);
    await vi.advanceTimersByTimeAsync(0);
    expect(lateAddListener).not.toHaveBeenCalled();
  });
});

describe('whenContentDrawn', () => {
  /**
   * The animation frame the wait asks for, driven through the fake timers: one stubbed frame callback per id, so a test passes exactly the frames it means to and the timer count proves nothing was left behind.
   */
  let frames: Array<FrameRequestCallback>;
  const passFrame = (): void => {
    const callbacks = frames;
    frames = [];
    for (const callback of callbacks) callback(0);
  };

  beforeEach(() => {
    vi.useFakeTimers();
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.push(callback);
      return frames.length;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('does not resolve while the root holds only style and link elements', async () => {
    const host = document.createElement('div');
    host.append(document.createElement('style'), stylesheetLink('a.css'));

    let outcome: 'drawn' | 'timeout' | undefined;
    void whenContentDrawn(host).then((value) => {
      outcome = value;
    });
    await vi.advanceTimersByTimeAsync(100);
    passFrame();
    await Promise.resolve();

    expect(outcome).toBeUndefined();
  });

  it('resolves drawn one frame after a content element is appended', async () => {
    const host = document.createElement('div');

    const drawn = whenContentDrawn(host);
    await vi.advanceTimersByTimeAsync(0);
    expect(frames).toHaveLength(0);

    host.append(document.createElement('div'));
    await vi.advanceTimersByTimeAsync(0);
    // The observer saw the content, but the frame has not passed: the wait is still open.
    expect(frames).toHaveLength(1);
    passFrame();

    await expect(drawn).resolves.toBe('drawn');
  });

  it('a root that already holds content resolves after one frame, not synchronously', async () => {
    const host = document.createElement('div');
    host.append(document.createElement('div'));

    const drawn = whenContentDrawn(host);
    expect(frames).toHaveLength(1);

    passFrame();
    await expect(drawn).resolves.toBe('drawn');
  });

  it('resolves timeout when no content element arrives in time', async () => {
    const host = document.createElement('div');
    host.append(document.createElement('style'));

    const drawn = whenContentDrawn(host, { timeoutMs: 50 });
    vi.advanceTimersByTime(51);

    await expect(drawn).resolves.toBe('timeout');
  });

  it('resolves drawn 100 ms after the content is there when no frame ever fires, as in a background tab', async () => {
    const host = document.createElement('div');
    host.append(document.createElement('div'));

    const drawn = whenContentDrawn(host);
    // The frame is on the books and stays there: a background tab runs no frames.
    expect(frames).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(100);

    await expect(drawn).resolves.toBe('drawn');
    // Nothing is left behind: the timer of the race is gone and the held-back frame lands on a settled wait.
    expect(vi.getTimerCount()).toBe(0);
    passFrame();
    expect(frames).toHaveLength(0);
  });

  it('leaves no observer, frame request or timer behind after it resolves', async () => {
    const host = document.createElement('div');
    host.append(document.createElement('div'));
    const disconnect = vi.spyOn(MutationObserver.prototype, 'disconnect');

    const drawn = whenContentDrawn(host, { timeoutMs: 100 });
    passFrame();
    await drawn;

    // Settled before its timeout: the timer is gone, the observer is disconnected, and no frame was requested beyond the one that resolved the wait.
    vi.advanceTimersByTime(200);
    passFrame();
    expect(vi.getTimerCount()).toBe(0);
    expect(disconnect).toHaveBeenCalled();
    expect(frames).toHaveLength(0);
  });
});

describe('preloadStyles', () => {
  afterEach(() => {
    document.head.replaceChildren();
    preloaded.clear();
    prefetched.clear();
  });

  it('adds one preload link per URL, exactly as given, with no crossorigin', () => {
    preloadStyles(['https://cdn.test/mfe/a/assets/one.css', 'https://cdn.test/mfe/a/assets/two.css']);

    const links = [...document.head.querySelectorAll('link[rel="preload"]')];
    expect(links).toHaveLength(2);
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      'https://cdn.test/mfe/a/assets/one.css',
      'https://cdn.test/mfe/a/assets/two.css',
    ]);
    for (const link of links) {
      expect(link.getAttribute('as')).toBe('style');
      expect(link.hasAttribute('crossorigin')).toBe(false);
    }
  });

  it('adds nothing for a URL an earlier call already preloaded', () => {
    preloadStyles(['https://cdn.test/mfe/a/assets/one.css']);
    preloadStyles(['https://cdn.test/mfe/a/assets/one.css', 'https://cdn.test/mfe/a/assets/three.css']);

    const links = [...document.head.querySelectorAll('link[rel="preload"]')];
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      'https://cdn.test/mfe/a/assets/one.css',
      'https://cdn.test/mfe/a/assets/three.css',
    ]);
  });

  it('a URL an earlier call prefetched is not preloaded', () => {
    prefetchStyles(['https://cdn.test/mfe/a/assets/one.css']);
    preloadStyles(['https://cdn.test/mfe/a/assets/one.css', 'https://cdn.test/mfe/a/assets/three.css']);

    const links = [...document.head.querySelectorAll('link[rel="preload"]')];
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      'https://cdn.test/mfe/a/assets/three.css',
    ]);
  });
});

describe('prefetchStyles', () => {
  afterEach(() => {
    document.head.replaceChildren();
    preloaded.clear();
    prefetched.clear();
  });

  it('adds one prefetch link per URL, exactly as given, with no crossorigin', () => {
    prefetchStyles(['https://cdn.test/mfe/a/assets/one.css', 'https://cdn.test/mfe/a/assets/two.css']);

    const links = [...document.head.querySelectorAll('link[rel="prefetch"]')];
    expect(links).toHaveLength(2);
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      'https://cdn.test/mfe/a/assets/one.css',
      'https://cdn.test/mfe/a/assets/two.css',
    ]);
    for (const link of links) {
      expect(link.getAttribute('as')).toBe('style');
      expect(link.hasAttribute('crossorigin')).toBe(false);
    }
  });

  it('adds nothing for a URL an earlier call already prefetched', () => {
    prefetchStyles(['https://cdn.test/mfe/a/assets/one.css']);
    prefetchStyles(['https://cdn.test/mfe/a/assets/one.css', 'https://cdn.test/mfe/a/assets/three.css']);

    const links = [...document.head.querySelectorAll('link[rel="prefetch"]')];
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      'https://cdn.test/mfe/a/assets/one.css',
      'https://cdn.test/mfe/a/assets/three.css',
    ]);
  });

  it('a URL an earlier call preloaded is not prefetched', () => {
    preloadStyles(['https://cdn.test/mfe/a/assets/one.css']);
    prefetchStyles(['https://cdn.test/mfe/a/assets/one.css', 'https://cdn.test/mfe/a/assets/two.css']);

    const links = [...document.head.querySelectorAll('link[rel="prefetch"]')];
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      'https://cdn.test/mfe/a/assets/two.css',
    ]);
  });
});

describe('screenPending', () => {
  let changes: Array<string | undefined>;
  let unsubscribe: (() => void) | undefined;

  beforeEach(() => {
    changes = [];
    unsubscribe = screenPending.subscribe(() => changes.push(screenPending.current()));
  });

  afterEach(() => {
    unsubscribe?.();
    screenPending.end('ext.whatever');
  });

  it('names the screen whose mount has begun and none after it ends', () => {
    expect(screenPending.current()).toBeUndefined();

    screenPending.begin('ext.docs');
    expect(screenPending.current()).toBe('ext.docs');

    screenPending.end('ext.docs');
    expect(screenPending.current()).toBeUndefined();
  });

  it('an end of a screen that is not the current one changes nothing', () => {
    screenPending.begin('ext.docs');

    screenPending.end('ext.home');
    expect(screenPending.current()).toBe('ext.docs');

    screenPending.begin('ext.home');
    screenPending.end('ext.docs');
    expect(screenPending.current()).toBe('ext.home');
  });

  it('tells its subscribers on every change', () => {
    expect(changes).toEqual([]);

    screenPending.begin('ext.docs');
    screenPending.end('ext.docs');
    expect(changes).toEqual(['ext.docs', undefined]);
  });
});
