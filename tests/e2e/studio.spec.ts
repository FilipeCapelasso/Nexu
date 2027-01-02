/** Captura, gravação, efeitos e travas. Os arquivos são de verdade e são abertos de novo para conferir. */
import { test, expect } from '@playwright/test';
import fs from 'node:fs'; import path from 'node:path';
import { bounds, launch, ready, req, state, type Rig } from './helpers';

const win = process.platform === 'win32';
test.describe('tela, som e efeitos', () => {
  test.describe.configure({ mode: 'serial' });
  let r: Rig; const studio = async () => (await state(r.panel)).studio;
  const run = async (op: object) => { const t = await req(r.panel, 'task.run', op); expect(t.ok, JSON.stringify(t)).toBe(true); await expect.poll(async () => (await state(r.panel)).tasks.find((x: any) => x.id === t.value)?.finishedAt, { timeout: 40_000 }).toBeTruthy(); const x = (await state(r.panel)).tasks.find((y: any) => y.id === t.value); console.log(x.op, x.status, x.result ?? x.error); return x; };
  const made = (k: string, re: RegExp) => { const d = path.join(r.data, k, 'Nexus'); return (fs.existsSync(d) ? fs.readdirSync(d) : []).filter((f) => re.test(f)).map((f) => path.join(d, f)); };
  /** Abre o arquivo no Chromium, vai até o fim e mede o que aparece. */
  const play = (f: string) => r.app.evaluate(async ({ BrowserWindow }, file) => {
    const w = new BrowserWindow({ show: false, webPreferences: { partition: 'conferir' } }); const page = file + '.html'; process.getBuiltinModule('fs').writeFileSync(page, `<video src="${encodeURIComponent(file.split(/[\\/]/).pop()!)}"></video>`); await w.loadFile(page); process.getBuiltinModule('fs').rmSync(page); const out = await w.webContents.executeJavaScript(`(async () => { const v = document.querySelector('video'); v.muted = true; if (v.readyState < 1) await new Promise((ok) => (v.onloadedmetadata = ok)); const d = v.duration; v.currentTime = Math.max(0, (isFinite(d) ? d : 2) - .3); await new Promise((ok) => (v.onseeked = ok)); let light = 0; if (v.videoWidth) { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); x.drawImage(v, 0, 0, 32, 32); light = Math.max(...x.getImageData(0, 0, 32, 32).data.filter((_, i) => i % 4 < 3)); } return { w: v.videoWidth, h: v.videoHeight, d, at: v.currentTime, light }; })()`); w.destroy(); return out;
  }, f);
  const shown = () => r.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.webContents.getURL().includes('effect') && w.isVisible()).map((w) => ({ top: w.isAlwaysOnTop(), ...w.getBounds() })));
  const size = () => r.app.evaluate(({ screen }) => { const d = screen.getPrimaryDisplay(); return { w: Math.round(d.size.width * d.scaleFactor), h: Math.round(d.size.height * d.scaleFactor), bounds: d.bounds }; });
  const photo = async (n: string) => { const w = r.app.windows().find((x) => x.url().includes('effect')); if (w && process.env.NEXUS_FOTOS) await w.screenshot({ path: path.join(process.env.NEXUS_FOTOS, n + '.png') }); };
  test.beforeAll(async () => { r = await launch({ free: true, env: { NEXUS_TEST_STRICT: '1' } }); await ready(r.panel); await r.app.evaluate(({ app }, d) => { for (const k of ['pictures', 'videos', 'music'] as const) { const p = `${d}/${k}`; process.getBuiltinModule('fs').mkdirSync(p, { recursive: true }); app.setPath(k, p); } }, r.data.replaceAll('\\', '/')); });
  test.afterEach(async ({}, t) => { if (t.status !== t.expectedStatus) console.log(fs.readFileSync(path.join(r.data, 'logs/nexus.log'), 'utf8')); });
  test.afterAll(async () => { await r.app.close(); });

  test('captura em PNG na resolução real da tela', async () => {
    const x = await run({ op: 'screen.capture', monitor: 0, face: false }); expect(x.status).toBe('done'); const [f] = made('pictures', /\.png$/); const b = fs.readFileSync(f!), s = await size(); expect([b.readUInt32BE(16), b.readUInt32BE(20)]).toEqual([s.w, s.h]); if (process.env.NEXUS_FOTOS) fs.copyFileSync(f!, path.join(process.env.NEXUS_FOTOS, 'captura.png'));
    expect((await run({ op: 'screen.capture', monitor: 7, face: false })).error).toMatch(/monitor/); expect((await run({ op: 'screen.capture', monitor: 0, face: false, window: 'não existe essa' })).error).toMatch(/Nenhuma janela/);
  });
  test('grava a tela, marca no rosto e salva um vídeo que abre até o fim', async () => {
    test.setTimeout(90_000); await r.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('avatar'))!.hide()); const x = await run({ op: 'record.start', what: 'screen', sound: 'pc', minutes: 5, monitor: 1, face: false }); expect(x.status, x.error).toBe('done');
    await expect(r.avatar.locator('#rec')).toContainText('Gravando'); expect(await r.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('avatar'))!.isVisible())).toBe(true); expect((await run({ op: 'record.start', what: 'screen', sound: 'pc', minutes: 5, monitor: 1, face: false })).error).toMatch(/Já estou gravando/);
    await r.panel.waitForTimeout(4000); if (process.env.NEXUS_FOTOS) await r.avatar.screenshot({ path: path.join(process.env.NEXUS_FOTOS, 'gravando.png') }); const s = await run({ op: 'record.stop' }); expect(s.status).toBe('done'); await expect(r.avatar.locator('#rec')).toBeHidden(); expect((await studio()).recording).toBeNull();
    const [f] = made('videos', /\.(mp4|webm)$/), v = await play(f!), d = await size(); console.log(path.extname(f!), fs.statSync(f!).size, 'bytes', v); expect([v.w, v.h]).toEqual([d.w, d.h]); expect(v.d).toBeGreaterThan(3); expect(v.at).toBeGreaterThan(2.5); expect(v.light).toBeGreaterThan(20); if (process.env.NEXUS_FOTOS) fs.copyFileSync(f!, path.join(process.env.NEXUS_FOTOS, 'gravacao' + path.extname(f!)));
  });
  test('grava o som do computador', async () => {
    const x = await run({ op: 'record.start', what: 'audio', sound: 'pc', minutes: 1, monitor: 1, face: false }); test.skip(x.status !== 'done', 'esta máquina não tem saída de som: ' + x.error); await r.panel.waitForTimeout(2500); await run({ op: 'record.stop' }); const [f] = made('music', /\.(m4a|webm)$/), v = await play(f!); console.log(path.extname(f!), fs.statSync(f!).size, v); expect(v.d).toBeGreaterThan(1.5);
  });
  test('o prazo encerra a gravação; sair do Nexus também salva', async () => {
    test.setTimeout(60_000); const n = made('videos', /./).length; await run({ op: 'record.start', what: 'screen', sound: 'none', minutes: 0.05, monitor: 1, face: true }); await expect.poll(async () => (await studio()).recording, { timeout: 15_000 }).toBeNull(); expect(made('videos', /./)).toHaveLength(n + 1); expect((await run({ op: 'record.stop' })).result).toContain('Gravação salva');
  });
  for (const kind of ['glitch', 'freeze', 'static', 'matrix', 'melt', 'shake', 'black', 'blue'] as const) test(`efeito ${kind}: cobre a tela toda e sai quando mandam`, async () => {
    const x = await run({ op: 'effect.start', kind, seconds: 60, strength: 7, block: false, noise: false }); expect(x.status, x.error).toBe('done'); const s = await size(); const w = await shown(); expect(w.length).toBeGreaterThan(0); expect(w[0]).toMatchObject({ top: true, x: s.bounds.x, y: s.bounds.y }); expect(w[0]!.width).toBeGreaterThanOrEqual(s.bounds.width); expect(w[0]!.height).toBeGreaterThanOrEqual(s.bounds.height); await r.panel.waitForTimeout(700); await photo('efeito-' + kind); expect((await studio()).effect).toMatchObject({ kind });
    await run({ op: 'effect.stop' }); expect(await shown()).toEqual([]); expect((await studio()).effect).toBeNull();
  });
  test('computador travado: prende o mouse e o teclado, termina no prazo e com Ctrl+Alt+Espaço', async () => {
    test.setTimeout(60_000); expect((await run({ op: 'effect.start', kind: 'freeze', seconds: 2, strength: 5, block: true, noise: false })).result).toContain('travados'); await expect.poll(shown, { timeout: 8000 }).toEqual([]);
    await run({ op: 'effect.start', kind: 'blue', seconds: 600, strength: 5, block: true, noise: false }); expect(await r.app.evaluate(({ globalShortcut }) => globalShortcut.isRegistered('Control+Alt+Space'))).toBe(true); out(); await expect.poll(shown, { timeout: 8000 }).toEqual([]);
  });
  const user = () => (require('koffi') as typeof import('koffi')).load('user32.dll');
  /** A pessoa aperta Ctrl+Alt+Espaço. */
  const out = () => { if (!win) { fs.writeFileSync(path.join(r.data, 'mexeu'), 'out'); return; } const k = user().func('void __stdcall keybd_event(uint8_t vk, uint8_t scan, uint32_t flags, uintptr_t extra)'); for (const v of [17, 18, 32]) k(v, 0, 0, 0); for (const v of [32, 18, 17]) k(v, 0, 2, 0); };
  test('trava só o mouse, solta no atalho; pausar o Nexus tira tudo e salva a gravação', async () => {
    test.setTimeout(60_000); expect((await run({ op: 'input.lock', what: 'mouse', minutes: 5 })).result).toContain('O mouse está travado'); expect((await studio()).lock).toMatchObject({ what: 'mouse' });
    if (win) { const u = user(), pos = () => { const p = [0, 0]; u.func('bool __stdcall GetCursorPos(_Out_ int32_t *pt)')(p); return p; }, move = () => u.func('void __stdcall mouse_event(uint32_t flags, int32_t dx, int32_t dy, int32_t data, uintptr_t extra)')(1, 60, 40, 0, 0), a = pos(); move(); await r.panel.waitForTimeout(200); expect(pos()).toEqual(a); out(); await expect.poll(async () => (await studio()).lock).toBeNull(); await r.panel.waitForTimeout(600); move(); await expect.poll(pos).not.toEqual(a); } else { out(); await expect.poll(async () => (await studio()).lock).toBeNull(); }
    const n = made('videos', /./).length; await run({ op: 'record.start', what: 'screen', sound: 'none', minutes: 5, monitor: 1, face: false }); await run({ op: 'effect.start', kind: 'glitch', seconds: 60, strength: 5, block: false, noise: false }); await r.panel.waitForTimeout(1200); await req(r.panel, 'app.pause', true); await expect.poll(async () => await studio(), { timeout: 15_000 }).toEqual({ recording: null, effect: null, lock: null }); expect(made('videos', /./)).toHaveLength(n + 1); await req(r.panel, 'app.pause', false);
  });
  test('sair do Nexus no meio da gravação salva o vídeo', async () => {
    test.setTimeout(60_000); const n = made('videos', /./).length, b = await bounds(r.app); expect(b.width).toBeGreaterThan(0); await run({ op: 'record.start', what: 'screen', sound: 'none', minutes: 5, monitor: 1, face: false }); await r.panel.waitForTimeout(1500); const p = r.app.process(), gone = new Promise((ok) => p.once('exit', ok)); await r.app.evaluate(({ app }) => { setTimeout(() => app.quit(), 50); }); await gone; const l = made('videos', /./); expect(l).toHaveLength(n + 1); expect(fs.statSync(l.at(-1)!).size).toBeGreaterThan(5000);
    r = await launch({ data: r.data }); await ready(r.panel);
  });
});
