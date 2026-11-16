// Build config for the lazy-chunk CSS fixture, run by
// `__tests__/build/shared-chunk-css.test.ts` in a child process: the
// federation plugin turns itself off under Vitest. Ported from
// template-shell's fixture of the same name (764d14d3), lazy-chunk cases only:
// lifecycle-a and lifecycle-b share a module that imports a CSS Module, and
// lifecycle-b loads two lazy chunks that both import a third chunk with CSS.
import { defineConfig } from 'vite';
import { federation } from '@module-federation/vite';
import { frontxMfGts } from '../../../../src/build/mf-gts.ts';

export default defineConfig({
  plugins: [
    federation({
      name: 'sharedChunkCssFixture',
      filename: 'remoteEntry.js',
      exposes: {
        './lifecycle-a': './src/lifecycle-a.js',
        './lifecycle-b': './src/lifecycle-b.js',
      },
      shared: {},
      manifest: true,
      dts: false,
    }),
    frontxMfGts(),
  ],
  build: {
    emptyOutDir: true,
    target: 'esnext',
    modulePreload: false,
    minify: false,
    cssCodeSplit: true,
  },
});
