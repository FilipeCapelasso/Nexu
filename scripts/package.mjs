// Gera o instalador do Windows. Em outro sistema, busca antes o binário do koffi para Windows (a versão vem do lockfile).
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import { createHash } from 'node:crypto'; import { build, Platform, Arch } from 'electron-builder';
const v = JSON.parse(fs.readFileSync('node_modules/koffi/package.json')).version;
if (!fs.existsSync('node_modules/@koromix/koffi-win32-x64')) execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['install', '--no-save', '--force', '--no-audit', '--no-fund', `@koromix/koffi-win32-x64@${v}`], { stdio: 'inherit', shell: process.platform === 'win32' });
// Avisos de licença do que vai dentro do aplicativo. O sherpa-onnx não traz o texto no pacote; é a Apache 2.0 padrão.
const parts = ['react', 'react-dom', 'scheduler', 'three', 'koffi', 'zod', 'unbzip2-stream', 'buffer', 'base64-js', 'ieee754', 'through', '@fontsource-variable/bricolage-grotesque', '@fontsource-variable/atkinson-hyperlegible-next', 'sherpa-onnx'].map((p) => {
  const d = `node_modules/${p}`, f = fs.readdirSync(d).find((n) => /^licen[sc]e/i.test(n)), text = f ? `${d}/${f}` : p === 'sherpa-onnx' ? 'node_modules/typescript/LICENSE' : null; if (!text) throw new Error(`Falta a licença de ${p}`);
  return `${'='.repeat(70)}\n${p} ${JSON.parse(fs.readFileSync(`${d}/package.json`)).version}\n${'='.repeat(70)}\n\n${fs.readFileSync(text, 'utf8').trim()}\n`;
});
fs.writeFileSync('dist/LICENCAS-TERCEIROS.txt', parts.join('\n'));
const out = await build({ targets: Platform.WINDOWS.createTarget('nsis', Arch.x64), publish: 'never' });
for (const f of out.filter((x) => x.endsWith('.exe'))) { const h = createHash('sha256').update(fs.readFileSync(f)).digest('hex'); fs.writeFileSync(f + '.sha256', `${h}  ${f.split(/[\\/]/).pop()}\n`); console.log(`${f}\nSHA-256 ${h}\n${(fs.statSync(f).size / 1e6).toFixed(1)} MB`); }
