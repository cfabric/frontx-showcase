import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { vitePluginMfeGts } from '@gears-frontx/vite-plugin-mfe-gts';
import { exampleSource } from './exampleSourcePlugin';

export default defineConfig({
  plugins: [
    exampleSource(),
    react(),
    // Owns Module Federation, the shared set and the build settings; the package declares only its exposes.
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
