// Vite: дві сторінки — прев'ю-рамка (/) та сам сайт (/site/)
import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  server: { port: 5188, strictPort: false, host: '127.0.0.1' },
  preview: { port: 5189, host: '127.0.0.1' },
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        preview: resolve(__dirname, 'index.html'),
        site: resolve(__dirname, 'site/index.html'),
      },
    },
  },
});
