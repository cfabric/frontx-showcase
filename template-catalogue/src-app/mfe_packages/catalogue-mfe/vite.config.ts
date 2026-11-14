import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { federation } from '@module-federation/vite';
import { frontxMfGts } from '@gears-frontx/frontx-template-shell/build/mf-gts';
import { exampleSource } from './exampleSourcePlugin';

// Externalized and built by frontxMfGts() as standalone modules the MFE handler links at runtime. The routing packages are among them so that `<ExtensionRouter>` (from @gears-frontx/react) and this package's route tree share one router copy and its React context.
const sharedDeps = [
  'react',
  'react-dom',
  '@gears-frontx/react',
  '@gears-frontx/framework',
  '@gears-frontx/state',
  '@gears-frontx/mfes',
  '@gears-frontx/gts-plugin',
  '@gears-frontx/api',
  '@gears-frontx/i18n',
  '@gears-frontx/routing',
  '@gears-frontx/routing-tanstack',
  '@tanstack/react-query',
  '@reduxjs/toolkit',
  'react-redux',
];

export default defineConfig({
  plugins: [
    exampleSource(),
    react(),
    federation({
      name: 'catalogueMfe',
      filename: 'remoteEntry.js',
      exposes: {
        './lifecycle': './src/lifecycle.tsx',
      },
      // Empty on purpose: shared dependencies are externalized below and linked by the MFE handler at runtime.
      shared: {},
      // mf-manifest.json is what the host's MFE handler reads to find the expose chunks and their CSS.
      manifest: true,
      // No federation types: nothing reads @mf-types, and generating them forks tsc in every package build.
      dts: false,
    }),
    frontxMfGts(),
  ],
  resolve: {
    // One copy of the kit in the bundle, whatever the install layout, and one copy of its icons: the kit's own nested lucide-react would otherwise load the whole icon set a second time.
    dedupe: ['@gears-frontx/ui-kit', 'lucide-react'],
  },
  build: {
    target: 'esnext',
    modulePreload: false,
    minify: true,
    cssCodeSplit: true,
    rollupOptions: {
      external: sharedDeps,
    },
  },
});
