import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    outDir: 'dist/client',
  },
  server: {
    proxy: {
      '/api': 'http://localhost:10000',
      '/healthz': 'http://localhost:10000',
    },
  },
});
