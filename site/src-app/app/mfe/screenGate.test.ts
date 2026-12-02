/**
 * The screen style gate on the screen domain (`screenDomain.ts`): only the screen domain's containers are held back, the pending state and the two stylesheet hints come before the screen's mount, the detached reveal after it, and the failure report of a mount that failed. The domain is built from the real `registerScreenDomain` through `bootstrapMFE`; the strategies are fakes that hand their container hooks to the case, which stands in for the framework's own create call.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActionHandler } from '@gears-frontx/react/mfe';

const registerDomain = vi.fn();
const updateSharedProperty = vi.fn();
const registerSchema = vi.fn();
const registerInstance = vi.fn();
const registerExtension = vi.fn().mockResolvedValue(undefined);
const getDomain = vi.fn();
const getExtension = vi.fn();
const getExtensionsForDomain = vi.fn((_domainId: string): unknown[] => []);
const executeActionsChain = vi.fn(() => undefined);
const exclusiveMount = vi.fn().mockResolvedValue(undefined);
// The container hooks a strategy was built with, so a case can stand in for the framework's own create call, which the real `ExclusiveMountStrategy` makes. A plain binding read lazily: the mock factory below runs before this module's body.
const strategyHooksRef: { current: unknown } = { current: undefined };
class FakeExclusiveMountStrategy {
  constructor(_mounter: unknown, hooks: unknown) {
    strategyHooksRef.current = hooks;
  }
  mount = exclusiveMount;
}
// The container hooks an optional strategy (the modal domain's) was built with, read the same way.
const optionalHooksRef: { current: unknown } = { current: undefined };
class FakeOptionalMountStrategy {
  constructor(_mounter: unknown, hooks: unknown) {
    optionalHooksRef.current = hooks;
  }
  mount = vi.fn().mockResolvedValue(undefined);
  unmount = vi.fn().mockResolvedValue(undefined);
}

const mockMfeRegistry = {
  registerDomain,
  updateSharedProperty,
  registerExtension,
  getDomain,
  getExtension,
  getExtensionsForDomain,
  executeActionsChain,
  typeSystem: {
    register: registerInstance,
    registerSchema,
  },
};

const mockApp = {
  mfeRegistry: mockMfeRegistry,
  themeRegistry: { getCurrent: () => undefined },
  i18nRegistry: { getLanguage: () => null },
};

// Each domain needs a valid `route`: the injected router rejects a routed domain that declares none.
vi.mock('../../../src/index', async (importOriginal) => {
  const real = await importOriginal<Record<string, never>>();
  return {
    ...real,
    // `actions` is spread by the domain registrations to append the chrome actions.
    screenDomain: { id: 'screen-domain', route: 'screen', actions: [] },
    popupDomain: { id: 'popup-domain', route: 'popup', actions: [] },
  };
});
vi.mock('@gears-frontx/react/mfe', async (importOriginal) => {
  const real = await importOriginal<Record<string, never>>();
  return {
    ...real,
    ExclusiveMountStrategy: FakeExclusiveMountStrategy,
    OptionalMountStrategy: FakeOptionalMountStrategy,
  };
});

describe('the screen style gate on the screen domain', () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.resetModules();
    registerDomain.mockReset();
    updateSharedProperty.mockReset();
    registerSchema.mockReset();
    registerInstance.mockReset();
    registerExtension.mockReset();
    registerExtension.mockResolvedValue(undefined);
    getDomain.mockReset();
    getExtension.mockReset();
    getExtensionsForDomain.mockReset();
    getExtensionsForDomain.mockReturnValue([]);
    executeActionsChain.mockClear();
    exclusiveMount.mockClear();
    exclusiveMount.mockResolvedValue(undefined);
    vi.spyOn(console, 'info').mockImplementation(() => {});
    fetchSpy = vi.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
    vi.restoreAllMocks();
  });

  describe('screen styles', () => {
    /**
     * A manifest aggregate naming one screen extension whose entry carries CSS, in the shape a real
     * record has: the package's manifest with its `publicPath`, the entry with its `exposeAssets`, and
     * the extension whose `entry` names the entry's id.
     */
    function aggregate(publicPath: string): unknown[] {
      return [
        {
          manifest: { id: 'manifest.demo', metaData: { publicPath } },
          entries: [
            {
              id: 'entry.demo',
              manifest: 'manifest.demo',
              actions: [],
              domainActions: [],
              exposeAssets: {
                js: { sync: ['assets/lifecycle-x.js'], async: [] },
                css: { sync: ['assets/lifecycle-x.css'], async: ['assets/lazy-y.css'] },
              },
            },
            { id: 'entry.other', actions: [], domainActions: [] },
          ],
          extensions: [{ id: 'ext.demo', domain: 'screen-domain', entry: 'entry.demo' }],
        },
      ];
    }

    /** The container hooks of the latest built strategy, as the mount handler reads them. */
    function strategyHooks(): { create: (extensionId: string) => Element } {
      if (typeof strategyHooksRef.current !== 'object' || strategyHooksRef.current === null) {
        throw new Error('the screen domain built no strategy with container hooks');
      }
      return strategyHooksRef.current as { create: (extensionId: string) => Element };
    }

    /**
     * Lets the detached reveal's continuation and a link's own settle timer run, then the animation frames the reveal needs: one for the drawn wait to see the screen's content, and the next one, which ends the pending state a frame after the container is revealed.
     */
    const flushReveal = async (): Promise<void> => {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    };

    /** A content element a screen's first render would have put into the container, as opposed to the stylesheet links the loader injects. */
    function contentElement(): HTMLElement {
      return document.createElement('div');
    }

    /** Bootstraps over the given aggregate and returns the screen domain's mount handler. */
    async function screenMountHandlerFor(aggregateBody: unknown[]): Promise<(payload: unknown) => Promise<unknown>> {
      getDomain.mockImplementation((id: string) => (id === 'screen-domain' ? { id } : undefined));
      fetchSpy.mockResolvedValue(new Response(JSON.stringify(aggregateBody), { status: 200 }));
      const { bootstrapMFE } = await import('./bootstrap');
      const { registerScreenDomain } = await import('./screenDomain');
      const { registerModalDomain } = await import('./modalDomain');
      await bootstrapMFE(mockApp as never, [registerScreenDomain, registerModalDomain]);
      const [, screenFactory] = registerDomain.mock.calls[0];
      const handlers = new Map<string, ActionHandler>();
      screenFactory.build({
        mounter: {},
        registerHandler: (actionTypeId: string, handler: ActionHandler) => {
          handlers.set(actionTypeId, handler);
        },
      });
      const mountType = 'gts.frontx.mfes.comm.action.v1~frontx.mfes.ext.mount_ext.v1~';
      const handler = handlers.get(mountType);
      if (!handler) throw new Error('the screen domain registered no mount handler');
      return (payload: unknown) => handler.handleAction(mountType, payload as Record<string, unknown> | undefined);
    }

    beforeEach(() => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(async () => {
      document.head.replaceChildren();
      const { preloaded, prefetched, screenPending } = await import('./screenStyles');
      preloaded.clear();
      prefetched.clear();
      screenPending.end('ext.demo');
      screenPending.end('ext.other');
      vi.useRealTimers();
      vi.unstubAllGlobals();
    });

    it('hides only the screen domain\u0027s containers: an optional domain\u0027s container starts visible and in the flow, since nothing ever reveals it', async () => {
      fetchSpy.mockResolvedValue(new Response('[]', { status: 200 }));

      const { bootstrapMFE } = await import('./bootstrap');
      const { registerScreenDomain } = await import('./screenDomain');
      const { registerModalDomain } = await import('./modalDomain');
      await bootstrapMFE(mockApp as never, [registerScreenDomain, registerModalDomain]);

      // The popup domain, presented as the modal domain, is the second `registerDomain` call (screen, modal).
      const [, modalFactory] = registerDomain.mock.calls[1];
      modalFactory.build({ mounter: {}, registerHandler: () => undefined });
      const hooks = optionalHooksRef.current as { create: (extensionId: string) => Element };

      const container = hooks.create('ext.modal-thing') as HTMLElement;

      expect(container.style.visibility).toBe('');
      expect(container.style.position).toBe('');
      expect(container.style.inset).toBe('');
      expect(container.style.overflow).toBe('');
    });

    it('holds the screen container back out of the flow: hidden, absolute over the screen area, clipped, so a long page laid out while hidden does not stretch the area the loader is centred in', async () => {
      fetchSpy.mockResolvedValue(new Response('[]', { status: 200 }));

      const { bootstrapMFE } = await import('./bootstrap');
      const { registerScreenDomain } = await import('./screenDomain');
      const { registerModalDomain } = await import('./modalDomain');
      await bootstrapMFE(mockApp as never, [registerScreenDomain, registerModalDomain]);

      const [, screenFactory] = registerDomain.mock.calls[0];
      screenFactory.build({ mounter: {}, registerHandler: () => undefined });
      const hooks = strategyHooksRef.current as { create: (extensionId: string) => Element };

      const container = hooks.create('ext.demo') as HTMLElement;

      expect(container.style.visibility).toBe('hidden');
      expect(container.style.position).toBe('absolute');
      expect(container.style.inset).toBe('0');
      expect(container.style.overflow).toBe('hidden');
    });

    it('preloads exactly the sync stylesheet addresses resolved from a relative public path when its mount starts, with the container held back and the pending screen named while the styles settle', async () => {
      const mount = await screenMountHandlerFor(aggregate('mfe/demo-mfe/'));
      let duringMount: { preloaded: string[]; prefetched: string[]; visibility: string; position: string; inset: string; overflow: string; pending: string | undefined } | undefined;
      exclusiveMount.mockImplementationOnce(async () => {
        // The real strategy creates the container through the hooks; the screen's own loader appends its stylesheet link inside it later in the mount.
        const container = strategyHooks().create('ext.demo') as HTMLElement;
        duringMount = {
          preloaded: [...document.head.querySelectorAll('link[rel="preload"]')].map((link) => link.getAttribute('href') ?? ''),
          prefetched: [...document.head.querySelectorAll('link[rel="prefetch"]')].map((link) => link.getAttribute('href') ?? ''),
          visibility: container.style.visibility,
          position: container.style.position,
          inset: container.style.inset,
          overflow: container.style.overflow,
          pending: (await import('./screenStyles')).screenPending.current(),
        };
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        container.append(link, contentElement());
        setTimeout(() => link.dispatchEvent(new Event('load')), 0);
      });

      await expect(mount({ subject: 'ext.demo', history: 'replace' })).resolves.toBeUndefined();

      // The sync list preloaded, the async list prefetched: the loader puts both into the shadow root at mount and the reveal waits for all of them, but the prefetch is the lowest priority, so the async files do not compete with the screen's JavaScript.
      expect(duringMount?.preloaded).toEqual([
        'http://localhost:3000/mfe/demo-mfe/assets/lifecycle-x.css',
      ]);
      expect(duringMount?.prefetched).toEqual([
        'http://localhost:3000/mfe/demo-mfe/assets/lazy-y.css',
      ]);
      expect(duringMount?.visibility).toBe('hidden');
      expect(duringMount?.position).toBe('absolute');
      expect(duringMount?.inset).toBe('0');
      expect(duringMount?.overflow).toBe('hidden');
      expect(duringMount?.pending).toBe('ext.demo');
      // The handler resolved before the detached reveal ran; the link settles a task later and the reveal then ends the pending state.
      await flushReveal();
      expect((await import('./screenStyles')).screenPending.current()).toBeUndefined();
      const { screenLoadFailure } = await import('./screenLoadFailure');
      expect(screenLoadFailure.current()).toBeUndefined();
    });

    it('reveals the container once its stylesheet link settles and its first content is drawn, giving the flow layout back', async () => {
            const mount = await screenMountHandlerFor(aggregate('mfe/demo-mfe/'));
      let container: HTMLElement | undefined;
      exclusiveMount.mockImplementationOnce(async () => {
        container = strategyHooks().create('ext.demo') as HTMLElement;
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        container.append(link, contentElement());
        setTimeout(() => link.dispatchEvent(new Event('load')), 0);
      });

      await expect(mount({ subject: 'ext.demo' })).resolves.toBeUndefined();
      expect(container!.style.visibility).toBe('hidden');
      expect(container!.style.position).toBe('absolute');
      expect(container!.style.inset).toBe('0');
      expect(container!.style.overflow).toBe('hidden');

      // The link settles a task after the handler resolved, so the detached reveal needs its own turn and a frame.
      await flushReveal();

      expect(container).toBeDefined();
      expect(container!.style.visibility).toBe('');
      expect(container!.style.position).toBe('');
      expect(container!.style.inset).toBe('');
      expect(container!.style.overflow).toBe('');
    });

    it('stays held back with the screen named while the stylesheets have settled but no content is drawn yet, and reveals once the content appears and a frame passes', async () => {
      const mount = await screenMountHandlerFor(aggregate('mfe/demo-mfe/'));
      let container: HTMLElement | undefined;
      let link: HTMLLinkElement | undefined;
      exclusiveMount.mockImplementationOnce(async () => {
        container = strategyHooks().create('ext.demo') as HTMLElement;
        link = document.createElement('link');
        link.rel = 'stylesheet';
        container.append(link);
      });

      await expect(mount({ subject: 'ext.demo' })).resolves.toBeUndefined();
      link!.dispatchEvent(new Event('load'));
      await new Promise<void>((resolve) => setTimeout(resolve, 0));

      // The stylesheets are settled, but the screen has rendered nothing yet: the reveal waits, the container is still held back and the pending store still names the screen.
      expect(container!.style.visibility).toBe('hidden');
      expect((await import('./screenStyles')).screenPending.current()).toBe('ext.demo');

      container!.append(contentElement());
      await flushReveal();

      expect(container!.style.visibility).toBe('');
      expect((await import('./screenStyles')).screenPending.current()).toBeUndefined();
    });

    it('resolves the mount while a stylesheet link is still pending, leaving the container held back and the screen named', async () => {
      const mount = await screenMountHandlerFor(aggregate('mfe/demo-mfe/'));
      let container: HTMLElement | undefined;
      exclusiveMount.mockImplementationOnce(async () => {
        container = strategyHooks().create('ext.demo') as HTMLElement;
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        container.append(link, contentElement());
      });

      await expect(mount({ subject: 'ext.demo', history: 'replace' })).resolves.toBeUndefined();

      expect(container!.style.visibility).toBe('hidden');
      expect((await import('./screenStyles')).screenPending.current()).toBe('ext.demo');

      // Nothing holds the wait open for the test: the link settles and the detached reveal finishes its work.
      container!.querySelector('link')!.dispatchEvent(new Event('load'));
      await flushReveal();
      expect((await import('./screenStyles')).screenPending.current()).toBeUndefined();
    });

    it('reveals the container and clears the pending screen only when the link settles after the mount resolved', async () => {
      const mount = await screenMountHandlerFor(aggregate('mfe/demo-mfe/'));
      let container: HTMLElement | undefined;
      let link: HTMLLinkElement | undefined;
      exclusiveMount.mockImplementationOnce(async () => {
        container = strategyHooks().create('ext.demo') as HTMLElement;
        link = document.createElement('link');
        link.rel = 'stylesheet';
        container.append(link, contentElement());
      });

      await expect(mount({ subject: 'ext.demo' })).resolves.toBeUndefined();
      expect(container!.style.visibility).toBe('hidden');
      expect((await import('./screenStyles')).screenPending.current()).toBe('ext.demo');

      link!.dispatchEvent(new Event('load'));
      await flushReveal();

      expect(container!.style.visibility).toBe('');
      expect((await import('./screenStyles')).screenPending.current()).toBeUndefined();
    });

    it('a second mount runs without waiting for the first screen\'s stylesheets, whose late end clears nothing of the second', async () => {
      const { screenPending } = await import('./screenStyles');
      const mount = await screenMountHandlerFor(aggregate('mfe/demo-mfe/'));
      let aContainer: HTMLElement | undefined;
      exclusiveMount.mockImplementationOnce(async () => {
        aContainer = strategyHooks().create('ext.demo') as HTMLElement;
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        aContainer.append(link, contentElement());
      });

      await expect(mount({ subject: 'ext.demo' })).resolves.toBeUndefined();
      expect(aContainer!.style.visibility).toBe('hidden');

      let bContainer: HTMLElement | undefined;
      exclusiveMount.mockImplementationOnce(async () => {
        bContainer = strategyHooks().create('ext.other') as HTMLElement;
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        bContainer.append(link, contentElement());
      });

      // B's handler runs while A's stylesheet link is still pending.
      await expect(mount({ subject: 'ext.other' })).resolves.toBeUndefined();
      expect(bContainer!.style.visibility).toBe('hidden');
      expect(screenPending.current()).toBe('ext.other');

      // A's link settles while B is the pending screen: A's late end leaves B's state alone.
      aContainer!.querySelector('link')!.dispatchEvent(new Event('load'));
      await flushReveal();
      expect(screenPending.current()).toBe('ext.other');

      // B's own link settles: B is revealed and the pending state ends.
      bContainer!.querySelector('link')!.dispatchEvent(new Event('load'));
      await flushReveal();
      expect(bContainer!.style.visibility).toBe('');
      expect(screenPending.current()).toBeUndefined();
    });

    /**
     * Fake timers and a frame queue the test fires by hand: the continuation's
     * own animation frame (and the one the drawn wait asks for) come only when
     * the test passes them, so it can hold one back and let another through.
     */
    function stubFrames(): { fire: () => void; passAll: () => Promise<void> } {
      const queued: Array<() => void> = [];
      vi.stubGlobal('requestAnimationFrame', (callback: () => void) => {
        queued.push(callback);
        return queued.length;
      });
      vi.stubGlobal('cancelAnimationFrame', () => {});
      const fire = (): void => {
        // One frame per call: the tests decide which of the queued frames (a drawn wait's, the reveal's own) passes.
        const callback = queued.shift();
        callback?.();
      };
      return {
        fire,
        // One frame at a time, until a round passes none: a fired frame resolves a wait whose continuation queues the next one (the reveal's own frame), and the microtasks between them need a timer turn.
        passAll: async () => {
          for (let round = 0; round < 10; round += 1) {
            if (queued.length === 0) return;
            fire();
            await vi.advanceTimersByTimeAsync(0);
          }
        },
      };
    }

    it('a first mount of a screen the visitor opens again leaves the second mount\u0027s pending state alone', async () => {
      vi.useFakeTimers();
      const warnSpy = vi.mocked(console.warn);
      const frames = stubFrames();
      const { screenPending } = await import('./screenStyles');
      const mount = await screenMountHandlerFor(aggregate('mfe/demo-mfe/'));

      // A's first mount, with a stylesheet link that never settles: its waits stay open.
      let aFirst: HTMLElement | undefined;
      exclusiveMount.mockImplementationOnce(async () => {
        aFirst = strategyHooks().create('ext.demo') as HTMLElement;
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        aFirst.append(link, contentElement());
        document.body.append(aFirst);
      });
      await expect(mount({ subject: 'ext.demo' })).resolves.toBeUndefined();
      expect(screenPending.current()).toBe('ext.demo');

      // B mounts and reveals while A's first waits are still open.
      exclusiveMount.mockImplementationOnce(async () => {
        const bContainer = strategyHooks().create('ext.other') as HTMLElement;
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        bContainer.append(link, contentElement());
        document.body.append(bContainer);
        setTimeout(() => link.dispatchEvent(new Event('load')), 0);
      });
      await expect(mount({ subject: 'ext.other' })).resolves.toBeUndefined();
      await vi.advanceTimersByTimeAsync(0);
      await frames.passAll();
      expect(screenPending.current()).toBeUndefined();

      // A again: a new element takes the first one's place in the document. Its stylesheet settles at once, but it renders nothing yet, so its drawn wait stays open past the first mount's waits.
      let aSecond: HTMLElement | undefined;
      let aSecondLink: HTMLLinkElement | undefined;
      exclusiveMount.mockImplementationOnce(async () => {
        aFirst!.remove();
        aSecond = strategyHooks().create('ext.demo') as HTMLElement;
        aSecondLink = document.createElement('link');
        aSecondLink.rel = 'stylesheet';
        aSecond.append(aSecondLink);
        document.body.append(aSecond);
      });
      await expect(mount({ subject: 'ext.demo' })).resolves.toBeUndefined();
      expect(screenPending.current()).toBe('ext.demo');
      aSecondLink!.dispatchEvent(new Event('load'));

      // A's first waits finish late: the styles run out on the element the second mount removed. The frame its continuation asked to end the state on passes next.
      await vi.advanceTimersByTimeAsync(3001);
      frames.fire();

      // The detached element is revealed, but its end of the pending state does nothing: the second mount's drawn wait is still open, and its state must still name the screen.
      expect(aFirst!.style.visibility).toBe('');
      expect(warnSpy).not.toHaveBeenCalled();
      expect(screenPending.current()).toBe('ext.demo');

      // A's second waits finish too (its content never arrives; a content timeout reveals silently), and the state clears when their continuation ends it.
      await vi.advanceTimersByTimeAsync(150);
      expect(aSecond!.style.visibility).toBe('');
      expect(screenPending.current()).toBeUndefined();
    });

    it('ends the pending state with the frame after the reveal, not in the frame of the reveal itself', async () => {
      vi.useFakeTimers();
      const frames = stubFrames();
      const { screenPending } = await import('./screenStyles');
      const mount = await screenMountHandlerFor(aggregate('mfe/demo-mfe/'));
      let container: HTMLElement | undefined;
      exclusiveMount.mockImplementationOnce(async () => {
        container = strategyHooks().create('ext.demo') as HTMLElement;
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        container.append(link, contentElement());
        setTimeout(() => link.dispatchEvent(new Event('load')), 0);
      });

      await expect(mount({ subject: 'ext.demo' })).resolves.toBeUndefined();
      // The link settles, then the frame the drawn wait asked for passes: the continuation reveals the container.
      await vi.advanceTimersByTimeAsync(0);
      frames.fire();
      await vi.advanceTimersByTimeAsync(0);

      // The reveal and the end of the pending state are a frame apart: the loader still names the screen.
      expect(container!.style.visibility).toBe('');
      expect(screenPending.current()).toBe('ext.demo');

      // The next frame ends it.
      frames.fire();
      await vi.advanceTimersByTimeAsync(0);
      expect(screenPending.current()).toBeUndefined();
    });

    it('ends the pending state 100 ms after the reveal when no frame ever comes, as in a background tab', async () => {
      vi.useFakeTimers();
      const frames = stubFrames();
      const { screenPending } = await import('./screenStyles');
      const mount = await screenMountHandlerFor(aggregate('mfe/demo-mfe/'));
      let container: HTMLElement | undefined;
      exclusiveMount.mockImplementationOnce(async () => {
        container = strategyHooks().create('ext.demo') as HTMLElement;
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        container.append(link, contentElement());
        setTimeout(() => link.dispatchEvent(new Event('load')), 0);
      });

      await expect(mount({ subject: 'ext.demo' })).resolves.toBeUndefined();
      // The drawn wait's one frame passes and the container is revealed; the frame the end waits for never comes.
      await vi.advanceTimersByTimeAsync(0);
      frames.fire();
      await vi.advanceTimersByTimeAsync(0);
      expect(container!.style.visibility).toBe('');
      expect(screenPending.current()).toBe('ext.demo');

      // 100 ms without a frame: the timer of the race ends the state.
      await vi.advanceTimersByTimeAsync(100);
      expect(screenPending.current()).toBeUndefined();
    });

    it('reveals the container after the wait runs out and warns naming the screen', async () => {
      vi.useFakeTimers();
      const warnSpy = vi.mocked(console.warn);
            const mount = await screenMountHandlerFor(aggregate('mfe/demo-mfe/'));
      let container: HTMLElement | undefined;
      exclusiveMount.mockImplementationOnce(async () => {
        container = strategyHooks().create('ext.demo') as HTMLElement;
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        container.append(link);
        // The framework puts the container into the document; the wait runs out while the element is still connected there.
        document.body.append(container);
      });

      const mounted = mount({ subject: 'ext.demo' });
      // The handler resolves while the link is still pending; the reveal runs detached from it.
      await expect(mounted).resolves.toBeUndefined();
      expect(container!.style.visibility).toBe('hidden');

      await vi.advanceTimersByTimeAsync(3001);

      expect(container!.style.visibility).toBe('');
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('ext.demo'));
    });

    it('clears the pending screen when the mount fails, before the failure is reported', async () => {
            const mount = await screenMountHandlerFor(aggregate('mfe/demo-mfe/'));
      let pendingAtFailure: string | undefined;
      exclusiveMount.mockImplementationOnce(async () => {
        strategyHooks().create('ext.demo');
        pendingAtFailure = (await import('./screenStyles')).screenPending.current();
        throw new Error('offline');
      });

      await expect(mount({ subject: 'ext.demo' })).rejects.toThrow(/offline/);

      expect(pendingAtFailure).toBe('ext.demo');
      expect((await import('./screenStyles')).screenPending.current()).toBeUndefined();
      const { screenLoadFailure } = await import('./screenLoadFailure');
      expect(screenLoadFailure.current()).toEqual({ extensionId: 'ext.demo', history: 'push' });
    });

    it('collects no stylesheet addresses for an extension without an entry, without CSS, or a package without a public path', async () => {
      const { screenStylesheetUrls } = await import('./bootstrap');
      const urls = screenStylesheetUrls(
        [
          {
            manifest: { id: 'manifest.demo', metaData: { publicPath: 'mfe/demo-mfe/' } },
            entries: [{ id: 'entry.demo', actions: [], domainActions: [] }],
            extensions: [
              { id: 'ext.no-entry', domain: 'screen-domain', entry: 'entry.missing' },
              { id: 'ext.no-css', domain: 'screen-domain', entry: 'entry.demo' },
            ],
          },
          {
            manifest: { id: 'manifest.nopath' },
            entries: [],
            extensions: [{ id: 'ext.no-path', domain: 'screen-domain', entry: 'entry.demo' }],
          },
        ] as never,
        'https://example.test/',
      );
      expect([...urls.keys()]).toEqual([]);
    });

    it('resolves a screen stylesheet against a relative public path the way the MFE handler builds its own base, so the preload names the exact address the loader injects', async () => {
      const { directoryBase, screenStylesheetUrls } = await import('./bootstrap');
      // The handler resolves `publicPath` against document.baseURI, adds the trailing slash, drops query
      // and hash and joins the path (`injectRemoteStylesheets`,
      // site/node_modules/@gears-frontx/mfes/dist/index.js).
      expect(directoryBase('mfe/demo-mfe/', 'https://example.test/frontx/index.html')).toBe('https://example.test/frontx/mfe/demo-mfe/');
      expect(directoryBase('mfe/demo-mfe', 'https://example.test/frontx/')).toBe('https://example.test/frontx/mfe/demo-mfe/');
      expect(directoryBase('', 'https://example.test/frontx/?screen=docs')).toBe('https://example.test/frontx/');
      expect(directoryBase('http://localhost:3050/', 'https://example.test/')).toBe('http://localhost:3050/');
      expect(screenStylesheetUrls(aggregate('mfe/demo-mfe/') as never, 'https://example.test/frontx/index.html').get('ext.demo')).toEqual({
        sync: ['https://example.test/frontx/mfe/demo-mfe/assets/lifecycle-x.css'],
        async: ['https://example.test/frontx/mfe/demo-mfe/assets/lazy-y.css'],
      });
    });

  });

  describe('screen load failures', () => {
    async function screenMountHandler() {
      fetchSpy.mockResolvedValue(new Response('[]', { status: 200 }));
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { bootstrapMFE } = await import('./bootstrap');
      const { registerScreenDomain } = await import('./screenDomain');
      const { registerModalDomain } = await import('./modalDomain');
      await bootstrapMFE(mockApp as never, [registerScreenDomain, registerModalDomain]);
      const [, screenFactory] = registerDomain.mock.calls[0];
      const handlers = new Map<string, { handleAction: (t: string, p: unknown) => Promise<unknown> }>();
      screenFactory.build({
        mounter: {},
        registerHandler: (actionTypeId: string, handler: { handleAction: (t: string, p: unknown) => Promise<unknown> }) => {
          handlers.set(actionTypeId, handler);
        },
      });
      const type = 'gts.frontx.mfes.comm.action.v1~frontx.mfes.ext.mount_ext.v1~';
      return (payload: unknown) => handlers.get(type)!.handleAction(type, payload);
    }

    it('reports the screen whose mount failed and still fails the action', async () => {
      const mount = await screenMountHandler();
      const { screenLoadFailure } = await import('./screenLoadFailure');
      exclusiveMount.mockRejectedValueOnce(new Error('HTTP 404 fetching chunk source'));

      await expect(mount({ subject: 'ext.docs' })).rejects.toThrow(/HTTP 404/);
      expect(screenLoadFailure.current()).toEqual({ extensionId: 'ext.docs', history: 'push' });
    });

    it.each(['push', 'replace', 'none'] as const)('records the failed action history intent %s for the retry', async (history) => {
      const mount = await screenMountHandler();
      const { screenLoadFailure } = await import('./screenLoadFailure');
      exclusiveMount.mockRejectedValueOnce(new Error('offline'));

      await expect(mount({ subject: 'ext.docs', history })).rejects.toThrow();
      expect(screenLoadFailure.current()).toEqual({ extensionId: 'ext.docs', history });
    });

    it('clears the report once a screen mounts', async () => {
      const mount = await screenMountHandler();
      const { screenLoadFailure } = await import('./screenLoadFailure');
      exclusiveMount.mockRejectedValueOnce(new Error('offline'));
      await expect(mount({ subject: 'ext.docs' })).rejects.toThrow();

      await mount({ subject: 'ext.home' });
      expect(screenLoadFailure.current()).toBeUndefined();
    });
  });
});
