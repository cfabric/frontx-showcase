import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { vitePluginMfeGts } from '@gears-frontx/vite-plugin-mfe-gts';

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
    // One copy of the kit in the bundle, whatever the install layout, and one copy of its icons: the kit's own nested lucide-react would otherwise load the whole icon set a second time.
    dedupe: ['@gears-frontx/ui-kit', 'lucide-react'],
  },
});
