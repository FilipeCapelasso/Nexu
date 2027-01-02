import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
const root = path.resolve('src/renderer');
export default defineConfig({ root, base: './', publicDir: path.resolve('assets'), plugins: [react()], logLevel: 'warn',
  build: { outDir: path.resolve('dist/renderer'), emptyOutDir: true, target: 'chrome140', chunkSizeWarningLimit: 1200, assetsInlineLimit: 0, modulePreload: { polyfill: false }, rollupOptions: { input: [path.join(root, 'avatar.html'), path.join(root, 'panel.html'), path.join(root, 'notice.html'), path.join(root, 'studio.html'), path.join(root, 'effect.html')] } } });
