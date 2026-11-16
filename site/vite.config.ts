import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { federation } from '@module-federation/vite';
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
  // A relative base makes the build location-independent: the site addresses screens in the query string, so the document is always served from the folder it was deployed to, the root of an origin or any sub-path, and every asset resolves next to it. The dev server keeps `/`.
  base: './',
  plugins: [
    plainTextTwins(),
    dateFnsEnglishLocale(),
    devOnlyModules(),
    react(),
    federation({
      name: 'host',
      shared: {
        react: { singleton: true, requiredVersion: '^19.0.0' },
        'react-dom': { singleton: true, requiredVersion: '^19.0.0' },
        // Same React Query instance as the host when remotes use federation scope;
        // separately mounted MFEs still receive the host QueryClient via runtime mount context.
        '@tanstack/react-query': {
          singleton: true,
          requiredVersion: '^5.90.0',
        },
      },
      // No federation types: nothing reads @mf-types (site:dist leaves them out of the site), and generating them forks a type-generation process beside the host build.
      dts: false,
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src-app'),
    },
    dedupe: ['@gears-frontx/api', '@gears-frontx/framework', '@gears-frontx/react'],
  },
  optimizeDeps: {
    include: ['react', 'react-dom', 'react/jsx-runtime', '@globaltypesystem/gts-ts'],
  },
  build: {
    target: 'esnext',
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Split node_modules into vendor chunks
          if (id.includes('node_modules')) {
            // Split React and React DOM separately
            if (id.includes('react-dom')) {
              return 'vendor-react-dom';
            }
            if (id.includes('react/') || id.includes('react\\')) {
              return 'vendor-react';
            }

            // Split large charting library
            if (id.includes('recharts')) {
              return 'vendor-recharts';
            }

            // Split date libraries
            if (id.includes('date-fns') || id.includes('react-day-picker')) {
              return 'vendor-dates';
            }

            // Split carousel library
            if (id.includes('embla-carousel')) {
              return 'vendor-embla';
            }

            // Split drawer library
            if (id.includes('vaul')) {
              return 'vendor-vaul';
            }

            // Split OTP library
            if (id.includes('input-otp')) {
              return 'vendor-input-otp';
            }

            // Split form libraries (react-hook-form + zod + resolvers)
            if (id.includes('react-hook-form') || id.includes('zod') || id.includes('@hookform')) {
              return 'vendor-forms';
            }

            // Split Radix UI primitives (they're relatively small individually but many)
            if (id.includes('@radix-ui')) {
              return 'vendor-radix';
            }

            // Split other large utilities
            if (id.includes('lodash')) {
              return 'vendor-lodash';
            }

            // All other node_modules go to vendor chunk
            return 'vendor';
          }

          // Split framework and react packages into separate chunk
          if (id.includes('@gears-frontx/framework') || id.includes('@gears-frontx/react')) {
            return 'frontx-core';
          }
          // Split React and React DOM
          if (id.includes('react') || id.includes('react-dom')) {
            return 'react';
          }
        },
      },
    },
    // Increase chunk size warning limit or disable it
    chunkSizeWarningLimit: 500,
  },
});
