import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActionHandler } from '@gears-frontx/react';

const registerDomain = vi.fn();
const updateSharedProperty = vi.fn();
const registerSchema = vi.fn();
const registerInstance = vi.fn();
const registerExtension = vi.fn().mockResolvedValue(undefined);
const getDomain = vi.fn();
const getExtension = vi.fn();
const getExtensionsForDomain = vi.fn((_domainId: string): unknown[] => []);
const getMountedExtensions = vi.fn(() => []);
const executeActionsChain = vi.fn(() => undefined);
// Real `ExclusiveMountStrategy`/`OptionalMountStrategy` need a fully wired
// `mfes` registry/mounter/bridge to mount anything - out of scope here (that
// machinery is `mfes`'s own tested behaviour, Global Constraints). These
// fakes stand in for them so the cases below can exercise only what this
// package owns: the order between a strategy settling and `routing.afterMount`
// / `routing.afterUnmount` being called.
const exclusiveMount = vi.fn().mockResolvedValue(undefined);
// The container hooks a strategy was built with, so a case can stand in for the framework's own create call, which the real `ExclusiveMountStrategy` makes. A plain binding read lazily: the mock factory below runs before this module's body.
const strategyHooksRef: { current: unknown } = { current: undefined };
class FakeExclusiveMountStrategy {
  constructor(_mounter: unknown, hooks: unknown) {
    strategyHooksRef.current = hooks;
  }
  mount = exclusiveMount;
}
const optionalMount = vi.fn().mockResolvedValue(undefined);
const optionalUnmount = vi.fn().mockResolvedValue(undefined);
// The container hooks an optional strategy was built with, read the same way as `strategyHooksRef` above.
const optionalHooksRef: { current: unknown } = { current: undefined };
class FakeOptionalMountStrategy {
  constructor(_mounter: unknown, hooks: unknown) {
    optionalHooksRef.current = hooks;
  }
  mount = optionalMount;
  unmount = optionalUnmount;
}

const mockMfeRegistry = {
  registerDomain,
  updateSharedProperty,
  registerExtension,
  getDomain,
  getExtension,
  getExtensionsForDomain,
  getMountedExtensions,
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

// Each domain needs a valid `route` - the injected router rejects a routed
// domain that declares none, and `bootstrapMFE` would then throw before ever
// reaching the manifest fetch these cases exercise.
vi.mock('@gears-frontx/react', async (importOriginal) => {
  const real = await importOriginal<Record<string, never>>();
  return {
    ...real,
    // `actions` is spread by the host bootstrap to append the chrome actions.
    screenDomain: { id: 'screen-domain', route: 'screen', actions: [] },
    sidebarDomain: { id: 'sidebar-domain', route: 'sidebar' },
    popupDomain: { id: 'popup-domain', route: 'popup' },
    overlayDomain: { id: 'overlay-domain', route: 'overlay' },
    ExclusiveMountStrategy: FakeExclusiveMountStrategy,
    OptionalMountStrategy: FakeOptionalMountStrategy,
  };
});

describe('bootstrapMFE (host-app)', () => {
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
    getMountedExtensions.mockReset();
    getMountedExtensions.mockReturnValue([]);
    executeActionsChain.mockClear();
    exclusiveMount.mockClear();
    exclusiveMount.mockResolvedValue(undefined);
    optionalMount.mockClear();
    optionalMount.mockResolvedValue(undefined);
    optionalUnmount.mockClear();
    optionalUnmount.mockResolvedValue(undefined);

    fetchSpy = vi.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
    vi.restoreAllMocks();
  });

  it('registers the four base domains before fetching manifests', async () => {
    fetchSpy.mockResolvedValue(new Response('[]', { status: 200 }));
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const { bootstrapMFE } = await import('./bootstrap');
    await bootstrapMFE(mockApp as never);

    expect(registerDomain).toHaveBeenCalledTimes(4);
    expect(updateSharedProperty.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(warnSpy).toHaveBeenCalled();
  });

  it('opts the screen domain into the host chrome actions', async () => {
    fetchSpy.mockResolvedValue(new Response('[]', { status: 200 }));
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    const { bootstrapMFE } = await import('./bootstrap');
    const { CHROME_SET_MENU_COLLAPSED, CHROME_SET_THEME } = await import('./chrome-actions');
    await bootstrapMFE(mockApp as never);

    const [screenDeclaration] = registerDomain.mock.calls[0];
    expect(screenDeclaration.actions).toEqual([CHROME_SET_THEME, CHROME_SET_MENU_COLLAPSED]);
    // Making them domain actions must not make them mandatory for the
    // extensions that mount into the domain.
    expect(screenDeclaration.extensionsActions).toBeUndefined();
    expect(registerSchema).toHaveBeenCalledTimes(2);
  });

  it("the screen mount handler only calls the strategy's own mount - URL reflection is the injected router's own settled-action report now (ADR 0036), not this handler's concern", async () => {
    fetchSpy.mockResolvedValue(new Response('[]', { status: 200 }));
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    const { bootstrapMFE } = await import('./bootstrap');
    await bootstrapMFE(mockApp as never);

    const [, screenFactory] = registerDomain.mock.calls[0];
    const handlers = new Map<string, { handleAction: (t: string, p: unknown) => unknown }>();
    screenFactory.build({
      mounter: {},
      registerHandler: (actionTypeId: string, handler: { handleAction: (t: string, p: unknown) => unknown }) => {
        handlers.set(actionTypeId, handler);
      },
    });

    const mountHandler = handlers.get('gts.frontx.mfes.comm.action.v1~frontx.mfes.ext.mount_ext.v1~');
    expect(mountHandler).toBeDefined();
    await mountHandler!.handleAction('gts.frontx.mfes.comm.action.v1~frontx.mfes.ext.mount_ext.v1~', {
      subject: 'ext.hello-world',
    });

    expect(exclusiveMount).toHaveBeenCalledWith({ subject: 'ext.hello-world' });
  });

  it("an optional domain's mount and unmount handlers only call their own strategy - URL reflection is the injected router's own settled-action report now (ADR 0036)", async () => {
    fetchSpy.mockResolvedValue(new Response('[]', { status: 200 }));
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    const { bootstrapMFE } = await import('./bootstrap');
    await bootstrapMFE(mockApp as never);

    // Sidebar is the second `registerDomain` call (screen, sidebar, popup, overlay).
    const [, sidebarFactory] = registerDomain.mock.calls[1];
    const handlers = new Map<string, { handleAction: (t: string, p: unknown) => unknown }>();
    sidebarFactory.build({
      mounter: {},
      registerHandler: (actionTypeId: string, handler: { handleAction: (t: string, p: unknown) => unknown }) => {
        handlers.set(actionTypeId, handler);
      },
    });
    const mountHandler = handlers.get('gts.frontx.mfes.comm.action.v1~frontx.mfes.ext.mount_ext.v1~');
    const unmountHandler = handlers.get('gts.frontx.mfes.comm.action.v1~frontx.mfes.ext.unmount_ext.v1~');
    expect(mountHandler).toBeDefined();
    expect(unmountHandler).toBeDefined();

    await mountHandler!.handleAction('mount', { subject: 'ext.sidebar-thing' });
    await unmountHandler!.handleAction('unmount', { subject: 'ext.sidebar-thing' });

    expect(optionalMount).toHaveBeenCalledWith({ subject: 'ext.sidebar-thing' });
    expect(optionalUnmount).toHaveBeenCalledWith({ subject: 'ext.sidebar-thing' });
  });

  it('throws when the manifest fetch fails', async () => {
    fetchSpy.mockResolvedValue(new Response('not found', { status: 404, statusText: 'Not Found' }));

    const { bootstrapMFE } = await import('./bootstrap');
    await expect(bootstrapMFE(mockApp as never)).rejects.toThrow(/Failed to load MFE manifests/);
  });

  it('registers schemas, manifest, entries, and extensions for each package', async () => {
    const screenDomainId = 'screen-domain';
    getDomain.mockImplementation((id: string) => (id === screenDomainId ? { id } : undefined));

    const manifestEntity = { $id: 'manifest.demo', id: 'manifest.demo' };
    const entry = { id: 'entry.demo', actions: ['act.a'], domainActions: ['act.b'] };
    const ext = { id: 'ext.demo', domain: screenDomainId };
    const schemaActionA = { $id: 'gts://act.a' };
    const schemaActionB = { $id: 'gts://act.b' };
    const schemaUnrelated = { $id: 'gts://other' };

    fetchSpy.mockResolvedValue(
      new Response(
        JSON.stringify([
          {
            manifest: manifestEntity,
            entries: [entry],
            extensions: [ext],
            schemas: [schemaActionA, schemaActionB, schemaUnrelated],
          },
        ]),
        { status: 200 },
      ),
    );

    const { bootstrapMFE } = await import('./bootstrap');
    await bootstrapMFE(mockApp as never);

    // Action schemas registered by scoped pass (act.a/act.b match entry actions/domainActions).
    expect(registerSchema).toHaveBeenCalledWith(schemaActionA);
    expect(registerSchema).toHaveBeenCalledWith(schemaActionB);
    // Non-action schemas are registered up-front via the first pass too.
    expect(registerSchema).toHaveBeenCalledWith(schemaUnrelated);
    expect(registerInstance).toHaveBeenCalledWith(manifestEntity);
    expect(registerInstance).toHaveBeenCalledWith(entry);
    expect(registerExtension).toHaveBeenCalledWith(ext);
  });

  it('registers every extension in a package, in order', async () => {
    const extA = { id: 'ext.a', domain: 'screen-domain' };
    const extB = { id: 'ext.b', domain: 'screen-domain' };
    getDomain.mockImplementation((id: string) => (id === 'screen-domain' ? { id } : undefined));
    fetchSpy.mockResolvedValue(
      new Response(
        JSON.stringify([
          { manifest: { $id: 'manifest.demo', id: 'manifest.demo' }, entries: [], extensions: [extA, extB] },
        ]),
        { status: 200 },
      ),
    );

    const { bootstrapMFE } = await import('./bootstrap');
    await expect(bootstrapMFE(mockApp as never)).resolves.toBeUndefined();

    expect(registerExtension).toHaveBeenCalledWith(extA);
    expect(registerExtension).toHaveBeenCalledWith(extB);
  });

  it('skips extension registration when host does not own the target domain', async () => {
    getDomain.mockReturnValue(undefined);
    fetchSpy.mockResolvedValue(
      new Response(
        JSON.stringify([
          {
            manifest: { $id: 'manifest.foreign', id: 'manifest.foreign' },
            entries: [],
            extensions: [{ id: 'ext.foreign', domain: 'foreign-domain' }],
          },
        ]),
        { status: 200 },
      ),
    );

    const { bootstrapMFE } = await import('./bootstrap');
    await bootstrapMFE(mockApp as never);

    expect(registerExtension).not.toHaveBeenCalled();
  });

  describe('screen-domain chrome handlers', () => {
    /**
     * Bootstraps with the given `app.actions` surface and returns the handlers
     * the screen domain's implementation registered. The factory is taken from
     * the `registerDomain` call rather than reconstructed, so the handlers
     * under test are the ones the real bootstrap would have installed.
     */
    async function chromeHandlersFor(
      actions: Record<string, unknown>,
    ): Promise<Map<string, ActionHandler>> {
      fetchSpy.mockResolvedValue(new Response('[]', { status: 200 }));

      const { bootstrapMFE } = await import('./bootstrap');
      await bootstrapMFE({ ...mockApp, actions } as never);

      const handlers = new Map<string, ActionHandler>();
      const [, screenFactory] = registerDomain.mock.calls[0];
      screenFactory.build({
        mounter: {},
        registerHandler: (actionTypeId: string, handler: ActionHandler) => {
          handlers.set(actionTypeId, handler);
        },
      });
      return handlers;
    }

    /**
     * The handler registered for `actionTypeId`, or a failure naming what was
     * not registered. `Map.get` returns `ActionHandler | undefined`, and calling
     * it optionally would hand every case below an `undefined` in place of the
     * call it meant to make: a screen domain that registered no handler at all
     * then fails as whatever shape each assertion happens to reject, or does not
     * fail, instead of as the missing registration it is.
     */
    function handlerFor(handlers: Map<string, ActionHandler>, actionTypeId: string): ActionHandler {
      const handler = handlers.get(actionTypeId);
      if (!handler) {
        throw new Error(`the screen domain registered no handler for '${actionTypeId}'`);
      }
      return handler;
    }

    beforeEach(() => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    it('applies the theme a set_theme action names through the host themes plugin', async () => {
      const changeTheme = vi.fn();
      const { CHROME_SET_THEME } = await import('./chrome-actions');

      const handlers = await chromeHandlersFor({ changeTheme });
      await handlerFor(handlers, CHROME_SET_THEME).handleAction(CHROME_SET_THEME, {
        themeId: 'dark',
      });

      expect(changeTheme).toHaveBeenCalledWith({ themeId: 'dark' });
    });

    it('collapses the menu a set_menu_collapsed action names through the host layout plugin', async () => {
      const toggleMenuCollapsed = vi.fn();
      const { CHROME_SET_MENU_COLLAPSED } = await import('./chrome-actions');

      const handlers = await chromeHandlersFor({ toggleMenuCollapsed });
      await handlerFor(handlers, CHROME_SET_MENU_COLLAPSED).handleAction(
        CHROME_SET_MENU_COLLAPSED,
        { collapsed: true },
      );

      expect(toggleMenuCollapsed).toHaveBeenCalledWith({ collapsed: true });
    });

    it.each([
      ['set_theme', 'CHROME_SET_THEME', { themeId: 'dark' }],
      ['set_menu_collapsed', 'CHROME_SET_MENU_COLLAPSED', { collapsed: true }],
    ] as const)(
      'resolves %s on a host that runs no plugin for it, leaving the chain to continue',
      async (_name, constantName, payload) => {
        const chromeActions = await import('./chrome-actions');
        const actionTypeId = chromeActions[constantName];

        // An empty `actions` surface is the shell that opted into neither the
        // themes nor the layout plugin - the only case these handlers still
        // guard against.
        const handlers = await chromeHandlersFor({});

        await expect(
          handlerFor(handlers, actionTypeId).handleAction(actionTypeId, payload),
        ).resolves.toBeUndefined();
      },
    );

    it('refuses a set_theme payload carrying no theme id rather than driving the plugin with it', async () => {
      const changeTheme = vi.fn();
      const { CHROME_SET_THEME } = await import('./chrome-actions');

      const handlers = await chromeHandlersFor({ changeTheme });

      // The action schema marks `themeId` required, so the mediator refuses
      // this action before any handler sees it; reaching the throw means schema
      // and handler have drifted apart.
      expect(() =>
        handlerFor(handlers, CHROME_SET_THEME).handleAction(CHROME_SET_THEME, {}),
      ).toThrow(/no string themeId/);
      expect(changeTheme).not.toHaveBeenCalled();
    });
  });
  describe('production layout addressing', () => {
    function config(publicPath: string) {
      const manifest = { id: 'manifest.demo', metaData: { publicPath } };
      const entry = (id: string) => ({ id, actions: [], domainActions: [], manifest: { ...manifest, metaData: { ...manifest.metaData } } });
      return { manifest, entries: [entry('entry.demo'), entry('entry.other')], extensions: [] };
    }

    function registeredPublicPaths(): string[] {
      return registerInstance.mock.calls
        .map(([instance]) => (instance as { metaData?: { publicPath?: string }; manifest?: { metaData?: { publicPath?: string } } }))
        .map((instance) => instance.metaData?.publicPath ?? instance.manifest?.metaData?.publicPath)
        .filter((value): value is string => value !== undefined);
    }

    it('resolves the aggregate from the build base against the document, so a sub-path mount reads its own copy', async () => {
      const { manifestsUrl } = await import('./bootstrap');
      expect(manifestsUrl('./', 'https://example.test/frontx/?screen=docs')).toBe('https://example.test/frontx/generated-mfe-manifests.json');
      expect(manifestsUrl('./', 'https://example.test/?screen=docs')).toBe('https://example.test/generated-mfe-manifests.json');
      // The dev server's base is absolute and keeps the aggregate at the origin's root.
      expect(manifestsUrl('/', 'http://localhost:5173/?screen=docs')).toBe('http://localhost:5173/generated-mfe-manifests.json');
    });

    it('fetches the aggregate from manifestsUrl(), not from a root-absolute path', async () => {
      fetchSpy.mockResolvedValue(new Response('[]', { status: 200 }));
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { bootstrapMFE, manifestsUrl } = await import('./bootstrap');
      await bootstrapMFE(mockApp as never);
      expect(fetchSpy.mock.calls[0]?.[0]).toBe(manifestsUrl());
    });

    it('asks the server to confirm a stored copy of the aggregate, so an earlier build\'s list is never reused unchecked', async () => {
      fetchSpy.mockResolvedValue(new Response('[]', { status: 200 }));
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { bootstrapMFE, manifestsUrl } = await import('./bootstrap');
      await bootstrapMFE(mockApp as never);
      expect(fetchSpy).toHaveBeenCalledWith(manifestsUrl(), { cache: 'no-cache' });
    });

    it('registers a relative publicPath unchanged on the manifest and on every entry, for the MFE handler to resolve', async () => {
      fetchSpy.mockResolvedValue(new Response(JSON.stringify([config('mfe/demo-mfe/')]), { status: 200 }));
      const { bootstrapMFE } = await import('./bootstrap');
      await bootstrapMFE(mockApp as never);
      expect(registeredPublicPaths()).toEqual(['mfe/demo-mfe/', 'mfe/demo-mfe/', 'mfe/demo-mfe/']);
    });

    it('keeps an absolute publicPath on the manifest and on every entry, the dev aggregate pointing at the remotes\' preview servers', async () => {
      fetchSpy.mockResolvedValue(new Response(JSON.stringify([config('http://localhost:3050/')]), { status: 200 }));
      const { bootstrapMFE } = await import('./bootstrap');
      await bootstrapMFE(mockApp as never);
      expect(registeredPublicPaths()).toEqual(['http://localhost:3050/', 'http://localhost:3050/', 'http://localhost:3050/']);
    });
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
      await bootstrapMFE(mockApp as never);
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
      await bootstrapMFE(mockApp as never);

      // Sidebar is the second `registerDomain` call (screen, sidebar, popup, overlay).
      const [, sidebarFactory] = registerDomain.mock.calls[1];
      sidebarFactory.build({ mounter: {}, registerHandler: () => undefined });
      const hooks = optionalHooksRef.current as { create: (extensionId: string) => Element };

      const container = hooks.create('ext.sidebar-thing') as HTMLElement;

      expect(container.style.visibility).toBe('');
      expect(container.style.position).toBe('');
      expect(container.style.inset).toBe('');
      expect(container.style.overflow).toBe('');
    });

    it('holds the screen container back out of the flow: hidden, absolute over the screen area, clipped, so a long page laid out while hidden does not stretch the area the loader is centred in', async () => {
      fetchSpy.mockResolvedValue(new Response('[]', { status: 200 }));

      const { bootstrapMFE } = await import('./bootstrap');
      await bootstrapMFE(mockApp as never);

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
      await bootstrapMFE(mockApp as never);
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
