import { build } from 'esbuild';
import { build as vite } from 'vite';
import fs from 'node:fs';
fs.rmSync('dist', { recursive: true, force: true });
const base = { bundle: true, platform: 'node', format: 'cjs', target: 'node24', logLevel: 'warning', legalComments: 'none', external: ['electron', 'koffi', 'sherpa-onnx', 'electron-updater'], outExtension: { '.js': '.cjs' } };
await Promise.all([
  build({ ...base, entryPoints: ['src/main/main.ts', 'src/main/voice-worker.ts', 'src/main/guard-worker.ts'], outdir: 'dist/main' }),
  build({ ...base, entryPoints: ['src/preload/avatar.ts', 'src/preload/panel.ts', 'src/preload/notice.ts'], outdir: 'dist/preload' }),
  vite(),
]);
console.log('Compilado em dist/');
