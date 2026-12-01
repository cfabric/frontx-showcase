import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { vitePluginShell } from '@gears-frontx/vite-plugin-shell';
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

/** What the dev server reads from the site-meta package (template-site-meta): `devTwin` and `sitePaths` of its `src/dev.ts`. */
type DevModule = {
  devTwin: (paths: unknown, origin: string, requestPath: string) => { content: string; contentType: string } | undefined;
  sitePaths: (project: string, config?: string) => unknown;
};

function isDevModule(value: unknown): value is DevModule {
  return typeof value === 'object' && value !== null && 'devTwin' in value && typeof value.devTwin === 'function' && 'sitePaths' in value && typeof value.sitePaths === 'function';
}

/**
 * Serves the pages' plain-text twins (`/docs/get-started.md`) in dev, rendered from the current sources on each request, with the content type the site-meta package names (`text/plain; charset=utf-8`, which a browser shows in the tab), so the "Plain-text version" links work as they do in a build, where `seo:generate` writes the files into `dist/`. Without it the SPA fallback answers such a path with the app. The site config is the repository's `site.config.json`, next to this project. A project without the site-meta package serves no twins.
 */
function plainTextTwins(): Plugin {
  const devModule = path.join(__dirname, 'src-app/verify_packages/site-meta/src/dev.ts');
  const config = path.resolve(__dirname, '..', 'site.config.json');
  return {
    name: 'frontx-site:plain-text-twins',
    apply: 'serve',
    configureServer(server) {
      if (!fs.existsSync(devModule)) return;
      server.middlewares.use((req, res, next) => {
        const requestPath = (req.url ?? '').split('?')[0] ?? '';
        if (req.method !== 'GET' || !requestPath.endsWith('.md')) return next();
        import(pathToFileURL(devModule).href)
          .then((module: unknown) => {
            if (!isDevModule(module)) throw new Error(`${devModule} exports no devTwin and sitePaths`);
            const twin = module.devTwin(module.sitePaths(__dirname, config), `http://${req.headers.host ?? 'localhost'}`, decodeURIComponent(requestPath));
            if (!twin) return next();
            res.setHeader('Content-Type', twin.contentType);
            res.end(twin.content);
          })
          .catch(next);
      });
    },
  };
}

/** react-day-picker's English locale module, the one file that takes date-fns's `enUS` from the `date-fns/locale` barrel. */
const DAY_PICKER_EN_US = /react-day-picker[\\/]dist[\\/]esm[\\/]locale[\\/]en-US\.js$/;

/**
 * Points react-day-picker's English locale at `date-fns/locale/en-US`, the module that defines `enUS`, instead of the `date-fns/locale` barrel: through the barrel Rollup loads and parses every date-fns locale (over 500 modules) in the build to keep that one. The bundle is the same; the build holds far less in memory.
 */
function dateFnsEnglishLocale(): Plugin {
  return {
    name: 'frontx-site:date-fns-english-locale',
    apply: 'build',
    enforce: 'pre',
    resolveId(source, importer, options) {
      if (source !== 'date-fns/locale' || !importer || !DAY_PICKER_EN_US.test(importer)) return null;
      return this.resolve('date-fns/locale/en-US', importer, { ...options, skipSelf: true });
    },
  };
}

/** The entry module whose dev-only imports `devOnlyModules` takes out of a build. */
const APP_ENTRY = /[\\/]src-app[\\/]app[\\/]main\.tsx$/;
/** A verify package's dev entry, which the app entry loads through `import.meta.glob` under `vite dev` only. */
const VERIFY_DEV_ENTRY = /(^|[\\/])verify_packages[\\/][^\\/]+[\\/]src[\\/]dev-entry\.ts$/;
/** The empty module a dev-only import resolves to in a build. */
const DEV_ONLY_EMPTY = '\0frontx-site:dev-only-empty';

/**
 * Resolves the imports the app entry makes for `vite dev` only to an empty module in a build: the kit's root, imported for its side effects (every component's CSS in the host document), and the verify packages' dev entries with the checkers they load (axe-core among them). An import in a dead `if (import.meta.env.DEV)` branch or behind a literal `false` still makes Rollup load and parse its whole graph before it drops the code, so a condition in main.tsx cannot keep it out; resolved here, it never enters the build. The bundle is the same.
 */
function devOnlyModules(): Plugin {
  return {
    name: 'frontx-site:dev-only-modules',
    apply: 'build',
    enforce: 'pre',
    resolveId(source, importer) {
      if (!importer || !APP_ENTRY.test(importer)) return null;
      return source === '@gears-frontx/ui-kit' || VERIFY_DEV_ENTRY.test(source) ? DEV_ONLY_EMPTY : null;
    },
    load(id) {
      return id === DEV_ONLY_EMPTY ? 'export {};' : null;
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  // A relative base makes the build independent of where it is deployed: the
  // document and its assets resolve against the folder the shell is served
  // from, at the root of a domain or under any sub-path. The dev server keeps
  // `/`. Deploying `dist/` is described in README.md, "Deploying the build".
  base: './',
  plugins: [
    plainTextTwins(),
    dateFnsEnglishLocale(),
    devOnlyModules(),
    react(),
    // The host is hosted and loaded like a Module Federation host: the
    // plugin derives the shared set from this package's package.json
    // (the shared set over the build graph, no curated list), applies the bundler settings
    // sharing requires (resolve.dedupe for the whole set, dev
    // optimizeDeps for its CJS packages and their used subpaths),
    // externalizes the set, emits content-addressed units and fetch
    // lists into this build's own dist (under shared/), and generates
    // an inline import map so the emitted index.html boots the shell
    // natively — the browser fetches the shared chunks straight off
    // this dist. From the shell entry, a small fill chunk importing
    // @gears-frontx/mfes/unit-loader refills the realm content-identity
    // text cache from the boot list so MFE loads reuse those sources
    // and mint their own instances. Packages that are not runtime code
    // packages, uninstalled declarations) never join the shared set on
    // their own; `exclude` stays the escape hatch for JavaScript that is
    // not browser code:
    //  - `esbuild` is a non-optional peer for the library build — a Node
    //    build tool, never browser code; bundling it into a unit fails on
    //    its Node builtins.
    //  - `tailwindcss-animate` is a Tailwind plugin `tailwind.config.ts`
    //    loads at build time, and `tailwindcss` (which it imports) the
    //    Node CSS compiler — neither is browser code, and minting either
    //    fails on Node builtins. Excluded together: excluding a package a
    //    still-shared package imports is rejected.
    vitePluginShell({
      exclude: ['esbuild', 'tailwindcss-animate', 'tailwindcss'],
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src-app'),
    },
  },
  build: {
    target: 'esnext',
    // Every built module lands here, one level below the shell folder;
    // `manifestsUrl` in src-app/app/mfe/bootstrap.ts reads the manifest
    // aggregate one level up from its own module for that reason.
    assetsDir: 'assets',
    // Increase chunk size warning limit or disable it
    chunkSizeWarningLimit: 500,
  },
});
