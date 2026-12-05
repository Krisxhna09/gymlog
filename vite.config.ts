import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  root: 'src/client',
  publicDir: '../../public',
  build: {
    outDir: '../../dist/client',
    emptyOutDir: true,
    sourcemap: false,
    assetsInlineLimit: 0,
  },
  server: {
    port: 5173,
    proxy: {
      // Proxy API calls only; /api/client.ts is client source served by Vite.
      '^/api/(?!client\.ts)': {
        target: 'http://localhost:3000',
        changeOrigin: false,
      },
    },
  },
});
