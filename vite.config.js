import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset URLs keep the build deployable at a domain root or a subpath.
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true
  }
});
