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
    // exposes map.
    vitePluginMfeGts({
      exposes: {
        './lifecycle': './src/lifecycle.tsx',
      },
    }),
  ],
  resolve: {
    // The inbox's cross-screen code in this template's shared folder, bundled into each package's build.
    alias: { '@inbox-shared': path.resolve(here, '../shared/inbox') },
    // The shared folder sits outside the package: without dedupe its imports resolve upward from its own directory and could reach the application root's copies instead of the versions this package pins.
    dedupe: ['@gears-frontx/ui-kit', 'lucide-react', '@gears-frontx/routing', '@gears-frontx/routing-tanstack', 'recharts'],
  },
});
