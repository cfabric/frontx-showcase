/**
 * MFE Bootstrap
 *
 * Registers the domains the host implements and the extensions of the MFE
 * manifests with the FrontX app.
 *
 * MFE manifest configs are fetched at runtime from `generated-mfe-manifests.json`
 * in the shell's own folder (`manifestsUrl`), a public asset produced by
 * `scripts/generate-mfe-manifests.ts` before each `vite dev` / `vite build`. The
 * JSON shape is identical to what the future backend API will return so the
 * transport swap is a one-line URL change here.
 *
 * A screen's `publicPath` in the file may be relative: the production layout
 * (`scripts/layout-dist.ts`) writes `mfe/<package>/`. The MFE handler resolves
 * it against the document, which the shell is served as from its own folder,
 * the folder the file sits in. The entries are registered exactly as the file
 * carries them, so every runtime that registers them from the same file (a
 * nested app's own bootstrap included) registers the same content.
 *
 * From the same file the bootstrap also keeps, for the site's own shell code,
 * each screen extension's declared route (the registry hands extensions out
 * without it, and the header links every screen by its canonical address) and
 * each screen's stylesheet addresses (the screen domain's mount handler starts
 * their download when the mount starts, `screenStyles.ts`).
 */

import { FRONTX_SHARED_PROPERTY_THEME, FRONTX_SHARED_PROPERTY_LANGUAGE } from '../../../src/index';
import type { JSONSchema } from '@gears-frontx/gts-plugin';
import type { FrontXApp } from '@gears-frontx/react';
import type {
  Extension,
  ExtensionDomain,
  MfManifest,
  MfeEntryMF,
  MfeRegistry,
} from '@gears-frontx/react/mfe';
import { menuLabels, type LabelDictionaryManifest } from './menuLabels';

const MFE_MANIFESTS_FILE = 'generated-mfe-manifests.json';

/**
 * Where the manifest aggregate is served: in the shell's own folder.
 *
 * A build with a relative base (`./`, the production build) resolves it
 * against this module's own address rather than the document's: the document
 * can sit at any address the hosting answers with `index.html`, while every
 * built module lives in the shell's `assets/` folder (`build.assetsDir` in
 * vite.config.ts), one level below the aggregate. An absolute base (the dev
 * server's `/`) is used as it is.
 *
 * @param base - The build's base (`import.meta.env.BASE_URL`)
 * @param moduleUrl - The address of the module asking (`import.meta.url`)
 */
// @cpt-algo:cpt-site-algo-production-build-layout-resolve-addresses:p2
export function manifestsUrl(base: string, moduleUrl: string): string {
  // @cpt-begin:cpt-site-algo-production-build-layout-resolve-addresses:p2:inst-aggregate-address
  if (base === '' || base.startsWith('.')) {
    return new URL(`../${MFE_MANIFESTS_FILE}`, moduleUrl).href;
  }
  return new URL(`${base.endsWith('/') ? base : `${base}/`}${MFE_MANIFESTS_FILE}`, moduleUrl).href;
  // @cpt-end:cpt-site-algo-production-build-layout-resolve-addresses:p2:inst-aggregate-address
}

/**
 * Shape of each MFE manifest config in the generated JSON.
 * Matches the output of scripts/generate-mfe-manifests.ts. `extensions` is
 * optional because an MFE may declare only loadable entries (with no
 * default wiring); the consumer chooses how those entries get wired into
 * domains. Self-declared `extensions[]` are still supported for MFEs that
 * propose default wirings the host should pick up. `domains` is optional
 * because most MFEs target host-owned domains; an MFE declares `domains`
 * only when it owns an ExtensionDomain instance (e.g., demo-mfe owns the
 * widgets domain - registered here so extensions targeting that domain
 * resolve content-addressed at the runtime store).
 */
interface MfeManifestConfig {
  manifest: MfManifest;
  domains?: ExtensionDomain[];
  entries: MfeEntryMF[];
  extensions?: Extension[];
  schemas?: JSONSchema[];
  labelDictionaries?: LabelDictionaryManifest[];
}

/** The two stylesheet lists of one screen, resolved: `sync` is preloaded, `async` is prefetched. */
export type ScreenStylesheetUrls = { sync: string[]; async: string[] };

/**
 * The MFE handler's stylesheet base, built the way `@gears-frontx/mfes` builds its own (`MfeHandlerMF.resolvePublicPath` with `AssetBaseUrl.directory`, 0.7.1): `publicPath` (the empty string naming the document's directory) resolved against the document, as a directory whose pathname ends with a slash and that carries no query or hash, so a path joined under it names the exact address the loader later puts in its `link[rel="stylesheet"]` (`injectRemoteStylesheets`, `new URL(path, base)`).
 * @param publicPath - the manifest's `metaData.publicPath`, relative or absolute
 * @param documentUrl - the address the document resolves relative references against
 */
// @cpt-begin:cpt-site-algo-production-build-layout-screen-styles:p2:inst-collect-stylesheet-addresses
export function directoryBase(publicPath: string, documentUrl: string = document.baseURI): string {
  const resolved = new URL(publicPath === '' ? './' : publicPath, documentUrl);
  if (!resolved.pathname.endsWith('/')) resolved.pathname += '/';
  resolved.search = '';
  resolved.hash = '';
  return resolved.href;
}
// @cpt-end:cpt-site-algo-production-build-layout-screen-styles:p2:inst-collect-stylesheet-addresses

/**
 * The stylesheet addresses of every screen extension, read from the fetched manifest aggregate: for each extension, the paths of its entry's `exposeAssets.css.sync` and `exposeAssets.css.async`, resolved against the `publicPath` of the manifest the entry names (`entry.manifest`, the registered manifest's id, which the loader resolves the same way), itself resolved against the document: the same construction for both lists, because both name files under the package's `assets/`. Built once after the aggregate arrives and read by the screen mount handler (`screenDomain.ts`), which starts the download of a screen's stylesheets when its mount starts instead of after its JavaScript: the sync list is preloaded, because the screen needs those files to paint its first render, and the async list is prefetched, because the loader puts both lists of a screen's stylesheets into its shadow root at mount and the reveal waits for all of them (`whenStylesReady`), while a preload of the async files would compete with the screen's JavaScript for bandwidth on a slow network. An extension with no entry or no CSS in either list collects nothing.
 * @param manifests - the fetched manifest aggregate
 * @param documentUrl - the address the document resolves relative references against
 */
export function screenStylesheetUrls(
  manifests: readonly MfeManifestConfig[],
  documentUrl: string = document.baseURI,
): Map<string, ScreenStylesheetUrls> {
  // @cpt-begin:cpt-site-algo-production-build-layout-screen-styles:p2:inst-collect-stylesheet-addresses
  const publicPaths = new Map<string, string>();
  const entries = new Map<string, MfeEntryMF>();
  // The aggregate is read before the bootstrap disables a malformed package, so every list and item is checked here.
  const listOf = <T,>(items: unknown): T[] => (Array.isArray(items) ? items.filter((item): item is T => typeof item === 'object' && item !== null) : []);
  // The registry keeps the first package that claims an id, so the stylesheet maps keep the first package's record too.
  for (const config of listOf<MfeManifestConfig>(manifests)) {
    const publicPath = config.manifest?.metaData?.publicPath;
    if (typeof config.manifest?.id === 'string' && typeof publicPath === 'string' && !publicPaths.has(config.manifest.id)) publicPaths.set(config.manifest.id, publicPath);
    for (const entry of listOf<MfeEntryMF>(config.entries)) if (!entries.has(entry.id)) entries.set(entry.id, entry);
  }
  // @cpt-end:cpt-site-algo-production-build-layout-screen-styles:p2:inst-collect-stylesheet-addresses
  // @cpt-begin:cpt-site-algo-production-build-layout-screen-styles:p2:inst-collect-stylesheet-addresses
  const urls = new Map<string, ScreenStylesheetUrls>();
  for (const config of listOf<MfeManifestConfig>(manifests)) {
    for (const extension of listOf<Extension>(config.extensions)) {
      const entry = entries.get(extension.entry);
      const publicPath = entry ? publicPaths.get(entry.manifest) : undefined;
      if (entry === undefined || publicPath === undefined) continue;
      const base = directoryBase(publicPath, documentUrl);
      const resolve = (paths: readonly string[]) => paths.map((path) => new URL(path, base).href);
      const sync = resolve([...entry.exposeAssets?.css?.sync ?? []]);
      const async = resolve([...entry.exposeAssets?.css?.async ?? []]);
      if (sync.length === 0 && async.length === 0) continue;
      urls.set(extension.id, { sync, async });
    }
  }
  return urls;
  // @cpt-end:cpt-site-algo-production-build-layout-screen-styles:p2:inst-collect-stylesheet-addresses
}

/** The stylesheet addresses the screen mount handler hints at mount, set once the aggregate has been read. */
let screenStylesheets: ReadonlyMap<string, ScreenStylesheetUrls> = new Map();

/** A screen's stylesheet addresses, once the aggregate has been read; `undefined` for a screen with none or before that. */
export function screenStylesheetsOf(extensionId: string): ScreenStylesheetUrls | undefined {
  return screenStylesheets.get(extensionId);
}

/** Every extension's declared `route` in the aggregate, by extension id; the registry hands extensions out without it. */
let declaredRoutes: ReadonlyMap<string, string> = new Map();

/** The route an extension declares in the manifest aggregate, once it has been read: what the site's navigation links a screen by. */
export function declaredRouteOf(extensionId: string): string | undefined {
  return declaredRoutes.get(extensionId);
}

/**
 * The declared route of every extension in the aggregate, by extension id.
 * @param manifests - the fetched manifest aggregate
 */
export function extensionRoutes(manifests: readonly MfeManifestConfig[]): Map<string, string> {
  const routes = new Map<string, string>();
  for (const config of Array.isArray(manifests) ? manifests : []) {
    const extensions: unknown = config?.extensions;
    if (!Array.isArray(extensions)) continue;
    for (const extension of extensions as Array<{ id?: unknown; route?: unknown } | null>) {
      if (typeof extension?.id === 'string' && typeof extension.route === 'string') routes.set(extension.id, extension.route);
    }
  }
  return routes;
}

/**
 * What one bootstrap run knows while it walks the packages: which packages
 * and extensions it disabled, which package registered each entry and
 * domain, and which ids belong to a disabled package.
 */
interface BootstrapRun {
  /** Ids of the packages and extensions the run disabled, in order. */
  readonly disabled: string[];
  /** Entry or domain id of a disabled package, to that package's manifest id. */
  readonly disabledOwners: Map<string, string>;
  /** Entry or domain id to the manifest id of the package that registered it first. */
  readonly registeredBy: Map<string, string>;
}

/**
 * First pass over every package: register every schema with an `$id` it
 * ships (its action types, and any derived `ExtensionDomain` or `Extension`
 * type a parent MFE declares) before any instance. A domain or entry names
 * action types and an extension chains through derived types by GTS type
 * reference, which the store requires to exist, so registering every
 * package's schemas first keeps the walk independent of the order of
 * `generated-mfe-manifests.json`.
 * `registerSchema` resolves no reference and keeps the first definition of an
 * id, so the order within this pass does not matter.
 */
function registerAllSchemas(
  registry: MfeRegistry,
  manifests: readonly MfeManifestConfig[],
  run: BootstrapRun,
): MfeManifestConfig[] {
  // @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-schemas-first
  return manifests.filter((config) =>
    disablingOnFailure(registry, config, run, () => {
      for (const schema of config.schemas ?? []) {
        if (schema.$id) registry.typeSystem.registerSchema(schema);
      }
    }),
  );
  // @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-schemas-first
}

/**
 * Runs one package's registration step. A step that throws disables that
 * package alone: the failure is reported and the walk goes on with every other
 * package, so one rejected manifest or entry never stops the shell or another
 * microfrontend (`cpt-frontx-adr-mfe-asset-discovery`).
 *
 * @returns true when the step completed
 */
function disablingOnFailure(
  registry: MfeRegistry,
  config: MfeManifestConfig,
  run: BootstrapRun,
  step: () => void,
): boolean {
  // @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-packages
  try {
    step();
    return true;
  } catch (error) {
    const packageId = config?.manifest?.id ?? 'unknown';
    console.error(`[MFE Bootstrap] Disabling the MFE package '${packageId}':`, error);
    run.disabled.push(packageId);
    // What the package declared stays unusable for every later extension,
    // except an id that belongs to someone else: a host domain, or an entry
    // or domain another package registered. A package that registers the id
    // after this one failed takes it over (`claim`), so the manifests' order
    // never decides whether its extensions run.
    const declared = [config?.entries, config?.domains]
      .flatMap((items): unknown[] => (Array.isArray(items) ? items : []))
      .map((item) => (item as { id?: unknown } | null)?.id)
      .filter((id): id is string => typeof id === 'string');
    for (const id of declared) {
      const owner = run.registeredBy.get(id);
      if (hostOwnsDomain(registry, id) || (owner !== undefined && owner !== packageId)) continue;
      run.disabledOwners.set(id, packageId);
    }
    return false;
  }
  // @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-packages
}

/**
 * Returns true when the given domain ID is registered on the host registry -
 * i.e., this host owns the domain and is responsible for registering its
 * extensions. Foreign-domain extensions (those whose target domain is owned by
 * a different runtime, like the widgets domain owned by demo-mfe's child
 * FrontX app) MUST NOT be registered on the host registry; they reach their
 * owning runtime through a content-addressed dispatcher: that runtime reads
 * the same manifests and registers the extensions whose `domain` is the GTS
 * instance ID of a domain it owns.
 */
function hostOwnsDomain(registry: MfeRegistry, domainId: string): boolean {
  // @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-extensions
  return registry.getDomain(domainId) !== undefined;
  // @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-extensions
}

/**
 * Registers one package's manifest, domains and entries, after every
 * package's schemas and before any package's extensions. Runs for every
 * package before any extension is
 * registered, because an extension's `domain` and `entry` are GTS instance
 * references the store requires to exist, and a package's extension may name
 * a domain another package declares (widgets-fixture-a's widgets target the
 * widgets domain demo-mfe declares), whatever order the manifests come in.
 */
function registerMfePackageEntities(
  registry: MfeRegistry,
  config: MfeManifestConfig,
  run: BootstrapRun,
): void {
  // @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-declarations
  const packageId = config.manifest.id;
  // The extensions pass iterates this list later, outside the guard of a
  // package's own step, so a value that is not a list disables the package here.
  if (config.extensions != null && !Array.isArray(config.extensions)) {
    throw new TypeError(`the extensions of the MFE package '${packageId}' are not a list`);
  }
  const claim = (id: string): void => {
    if (!run.registeredBy.has(id)) run.registeredBy.set(id, packageId);
    run.disabledOwners.delete(id);
  };
  // @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-declarations
  // register() validates each instance against its schema and throws on
  // failure; the caller disables the package whose instance threw. Each entry names its manifest by
  // id, so the manifest is registered first and entries are registered opaquely -
  // no spread/override needed here.
  // @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-declarations
  registry.typeSystem.register(config.manifest);
  // Registration order: every package's schemas, then manifest -> domains ->
  // entries per package, then every package's extensions (`bootstrapMFE`).
  // Domains MUST be registered before any extension references them so the
  // content-addressed dispatcher can resolve target-domain ownership at the
  // GTS runtime store. Domain registration is opaque - the aggregator passes
  // each `ExtensionDomain` instance through verbatim.
  for (const domain of config.domains ?? []) {
    console.info(`[MFE Bootstrap] Registering domain ${domain.id}`);
    registry.typeSystem.register(domain);
    claim(domain.id);
  }
  for (const entry of config.entries) {
    registry.typeSystem.register(entry);
    claim(entry.id);
  }
  // @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-declarations
}

/** Registers one package's extensions, after every package's entities. */
async function registerMfePackageExtensions(
  registry: MfeRegistry,
  config: MfeManifestConfig,
  run: BootstrapRun,
): Promise<void> {
  // @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-extensions
  for (const extension of config.extensions ?? []) {
    const extensionId = extension?.id ?? 'unknown';
    try {
      // An extension of an enabled package may still name an entry or a
      // domain a disabled package declared: what a disabled package
      // registered before it failed is not available to any other package.
      const owner = run.disabledOwners.get(extension.entry) ?? run.disabledOwners.get(extension.domain);
      if (owner !== undefined) {
        const what = run.disabledOwners.has(extension.entry)
          ? `entry '${extension.entry}'`
          : `domain '${extension.domain}'`;
        throw new Error(`its ${what} belongs to the disabled MFE package '${owner}'`);
      }
      await registerMfePackageExtension(registry, extension);
    } catch (error) {
      console.error(`[MFE Bootstrap] Disabling the extension '${extensionId}':`, error);
      run.disabled.push(extensionId);
    }
  }
  // @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-extensions
}

/** Registers one extension of a package; a rejection propagates to the caller. */
async function registerMfePackageExtension(registry: MfeRegistry, extension: Extension): Promise<void> {
  // Only extensions whose target domain is owned by this host registry are
  // registered here. Extensions targeting a domain owned by another FrontX
  // app (e.g., widgets-fixture-a's two widget extensions target the widgets
  // domain owned by demo-mfe's child app) are dispatched to the owning
  // runtime by that runtime's own bootstrap.
  // @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-extensions
  if (!hostOwnsDomain(registry, extension.domain)) {
    // This host doesn't own the target domain, so it must not admit/mount
    // this extension - but it still needs the declaration present on its
    // own type system: a registry's type system is not
    // guaranteed to share the realm store (an isolated `GtsPlugin` does
    // not), and `x-gts-instance-ref` admission validation for an
    // action originating here (e.g. Hello World's ping dispatched at the
    // shell's own registry, escalating down to widget-a two hops away)
    // checks referenced entities against THIS store, before the action
    // ever reaches cross-hop routing. Registering opaquely here (no
    // `registerExtension`/mounting) mirrors the widgets-host's own
    // registration of foreign-domain entities in
    // `bootstrapWidgetsRuntime`.
    registry.typeSystem.register(extension);
    return;
  }
  await registry.registerExtension(extension);
  // @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-extensions
  // The extension's own entry address, if it declares a route, is
  // supplied automatically at mount through the router's occupant value -
  // no shared-property broadcast to keep in step with registration.
}

/**
 * Registers one extension domain this host implements, together with the
 * types its declaration names, on `app`'s registry.
 */
export type DomainRegistration = (app: FrontXApp) => void;

/**
 * Bootstrap MFE system for the host application.
 *
 * Runs each of `domains` first, so every domain the host implements is
 * registered before the manifest walk decides, per extension, whether this
 * host admits it (`hostOwnsDomain`). The registry admits an extension only
 * when its domain is already registered, so a domain registered after the
 * walk admits none of the extensions the manifests declare for it. A package
 * or an extension the registry or the type system rejects, one whose domain
 * is unknown included, is disabled alone and the walk goes on; a failure of
 * one microfrontend never reaches the shell. The registry
 * admits each routed domain to the router of `@gears-frontx/routing` that
 * the framework injects into it, and starts and stops the domain when its
 * root attaches and detaches; this function builds no routing wiring. It then
 * broadcasts the initial shared properties (theme, language) and
 * asynchronously registers the extensions declared in
 * `generated-mfe-manifests.json`, logging one summary of the ids it disabled.
 *
 * Mount/unmount lifecycle is not driven here.
 *
 * @param app - FrontX application instance
 * @param domains - The registrations of the domains this host implements
 */
// @cpt-flow:cpt-site-flow-production-build-layout-load-screens:p2
// @cpt-dod:cpt-site-dod-production-build-layout-mount-independent-bootstrap:p2
export async function bootstrapMFE(app: FrontXApp, domains: readonly DomainRegistration[]): Promise<void> {
  // @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-if-no-registry
  const registry = app.mfeRegistry;
  if (!registry) {
    throw new Error('[MFE Bootstrap] mfeRegistry is not available on app instance');
  }
  // @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-if-no-registry

  // @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-domains
  for (const registerDomain of domains) {
    registerDomain(app);
  }
  // @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-domains

  // @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-broadcast-properties
  const currentThemeId = app.themeRegistry?.getCurrent()?.id ?? 'default';
  registry.updateSharedProperty(FRONTX_SHARED_PROPERTY_THEME, currentThemeId);
  const derivedLanguage = app.i18nRegistry.getLanguage();
  registry.updateSharedProperty(FRONTX_SHARED_PROPERTY_LANGUAGE, derivedLanguage ?? 'en');
  // @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-broadcast-properties

  // @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-resolve-aggregate-url
  const aggregateUrl = manifestsUrl(import.meta.env.BASE_URL, import.meta.url);
  // @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-resolve-aggregate-url
  // @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-fetch-aggregate
  console.info(`[MFE Bootstrap] Fetching MFE manifests from ${aggregateUrl}`);
  // The aggregate declares the extensions the shell registers at startup:
  // it is on the critical path to their mounts. It also keeps its name across
  // builds while the chunks it names carry a content hash, so a copy the
  // browser stored from an earlier build names files a later build has
  // removed: `no-cache` makes the browser check its copy with the server on
  // every start, whatever caching headers the host sends.
  const response = await fetch(aggregateUrl, { cache: 'no-cache', priority: 'high' });
  if (!response.ok) {
    throw new Error(
      `[MFE Bootstrap] Failed to load MFE manifests from ${aggregateUrl}: ${response.status} ${response.statusText}`,
    );
  }
  const manifests = (await response.json()) as MfeManifestConfig[];
  // @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-fetch-aggregate

  // The stylesheet addresses of every screen and the declared routes, read once from the aggregate.
  // @cpt-begin:cpt-site-algo-production-build-layout-screen-styles:p2:inst-collect-stylesheet-addresses
  screenStylesheets = screenStylesheetUrls(manifests);
  // @cpt-end:cpt-site-algo-production-build-layout-screen-styles:p2:inst-collect-stylesheet-addresses
  declaredRoutes = extensionRoutes(manifests);

  // @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-if-empty
  if (manifests.length === 0) {
    console.warn(
      '[MFE Bootstrap] No MFE manifests found. Run `npm run generate:mfe-manifests` to generate them.',
    );
    return;
  }
  // @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-if-empty
  // Three passes, each over every package, so no reference to a type,
  // manifest, domain or entry depends on manifest order: schemas, then
  // manifests, domains and entries, then extensions. Extensions are checked
  // one by one, so one whose type references another extension needs it
  // earlier. A lifecycle hook's action `target` is checked at registration
  // too, so it must be the hooked instance itself or one registered earlier:
  // a domain's hook can target no declared extension, since every domain
  // registers first.
  // A package whose schemas, manifest, domains or entries the type system
  // rejects is disabled alone and takes no part in the later passes.
  // @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-packages
  const run: BootstrapRun = { disabled: [], disabledOwners: new Map(), registeredBy: new Map() };
  // @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-schemas-first
  const withSchemas = registerAllSchemas(registry, manifests, run);
  // @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-schemas-first
  // @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-declarations
  const enabled = withSchemas.filter((config) =>
    disablingOnFailure(registry, config, run, () => registerMfePackageEntities(registry, config, run)),
  );
  // @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-declarations
  // @cpt-begin:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-extensions
  for (const config of enabled) {
    await registerMfePackageExtensions(registry, config, run);
  }
  // @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-extensions
  // @cpt-end:cpt-site-flow-production-build-layout-load-screens:p2:inst-register-packages
  if (run.disabled.length > 0) {
    console.warn(`[MFE Bootstrap] Disabled ${run.disabled.length}: ${run.disabled.join(', ')}`);
  }
  menuLabels.configure(enabled, aggregateUrl, registry.typeSystem);
}
