import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { vitePluginMfeGts } from '@gears-frontx/vite-plugin-mfe-gts';

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [
    react(),
    // vitePluginMfeGts owns Module Federation and the build settings: the
    // federation name comes from package.json, remoteEntry.js is fixed,
    // `shared` is always {} (the shared set is every bare package the build
    // graph imports, provided at runtime by the handler), and mf-manifest.json
    // is emitted alongside remoteEntry.js. The remote declares only its
    // exposes map and what stays out of the shared set.
    vitePluginMfeGts({
      // The site's own source-only packages are bundled into this remote, not shared: a shared unit is built by plain Rollup, which has no TypeScript or JSX transform, turns a CSS Modules import into an empty string and leaves import.meta.glob as it is. The two are excluded together because site-blocks declares site-brand, and a shared package that declares an excluded one fails the build. React and the kit they import stay shared.
      exclude: ['@gears-frontx/site-blocks', '@gears-frontx/site-brand'],
      exposes: {
        './lifecycle': './src/lifecycle.tsx',
      },
    }),
  ],
  resolve: {
    // The site's content model and links in this template's shared folder, bundled into each package's build.
    alias: { '@site-shared': path.resolve(here, '../shared/site') },
    // The shared folder sits outside the package: without dedupe its imports resolve upward from its own directory and could reach other copies than the versions this package pins.
    dedupe: ['@gears-frontx/ui-kit', 'lucide-react', '@gears-frontx/routing', '@gears-frontx/routing-tanstack'],
  },
});
