import { _electron, type ElectronApplication, type Page, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path';
import { fakeClaude, TMP } from '../fixtures/base';
export interface Rig { app: ElectronApplication; avatar: Page; panel: Page; data: string; box: string }
export async function launch(o: { data?: string; free?: boolean; env?: Record<string, string>; args?: string[] } = {}): Promise<Rig> {
  const data = o.data ?? fs.mkdtempSync(path.join(TMP, 'nexus-e2e-')); const box = path.join(data, 'Downloads'); fs.mkdirSync(box, { recursive: true }); fs.writeFileSync(path.join(data, 'parado'), '0');
  const t0 = Date.now(); const app = await _electron.launch({ args: ['.', ...(o.args ?? (process.platform === 'win32' ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']))], env: { ...process.env as Record<string, string>, NEXUS_DATA_DIR: data, NEXUS_TEST_CLAUDE: fakeClaude(), NEXUS_TEST_HOME: path.join(data, 'casa'), NEXUS_TEST_IDLE: path.join(data, 'parado'), NEXUS_AVISOS: path.join(data, 'avisos'), NEXUS_FAKE_LOG: path.join(data, 'pedidos.log'), NEXUS_TEST_GUARD: path.join(data, 'mexeu'), ...o.env } });
  const find = async (n: string) => { let p: Page | undefined; await expect.poll(() => (p = app.windows().find((w) => w.url().includes(n))) !== undefined, { timeout: 30_000 }).toBe(true).catch((e) => { const log = path.join(data, 'logs/nexus.log'); console.log(`janela ${n} ausente; abertas: ${app.windows().map((w) => w.url())}\n${fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : 'sem registro'}`); throw e; }); return p!; };
  const avatar = await find('avatar.html'), panel = await find('panel.html');
  await avatar.waitForFunction(() => document.documentElement.dataset.mode); await panel.waitForSelector('nav');
  if (process.env.CI) console.log(`abriu em ${Date.now() - t0} ms, modo ${await avatar.evaluate(() => document.documentElement.dataset.mode)}`);
  // Os testes de aprovação valem para quem desliga o modo livre.
  if (!o.free && !o.data) await req(panel, 'settings.set', { freeMode: false });
  return { app, avatar, panel, data, box };
}
export const req = (p: Page, name: string, input?: unknown) => p.evaluate(([n, i]) => (window as any).nexus.request(n, i), [name, input] as const);
export const state = async (p: Page) => (await req(p, 'state.get')).value;
export const ready = (p: Page) => expect.poll(async () => (await state(p)).avatar, { timeout: 25_000 }).not.toBe('starting');
/** Faz a caixa de diálogo do sistema devolver uma pasta, como se a pessoa tivesse escolhido. */
export const pick = (a: ElectronApplication, p: string) => a.evaluate(({ dialog }, f) => { (dialog as any).showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, p);
/** Diz ao Nexus há quantos segundos ninguém mexe no computador. */
export const idle = (r: Rig, s: number) => fs.writeFileSync(path.join(r.data, 'parado'), String(s));
/** Uma subpasta pode sumir no meio da leitura, enquanto o app desfaz: nesse caso, lê de novo. */
export const files = (d: string, tries = 5): string[] => { try { return fs.readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(d, path.join(e.parentPath, e.name)).replaceAll('\\', '/')).sort(); } catch (e) { if (tries > 0 && (e as NodeJS.ErrnoException).code === 'ENOENT') return files(d, tries - 1); throw e; } };
export const mouse = (...a: (string | number)[]) => execFileSync('xdotool', a.map(String));
/** Leva o cursor para um canto: perto do avatar, ele fica parado de propósito para ser clicado. */
export const away = (x: number, y: number) => { if (process.platform === 'win32') (require('koffi') as typeof import('koffi')).load('user32.dll').func('bool __stdcall SetCursorPos(int x, int y)')(x, y); else mouse('mousemove', x, y); };
/** Sem placa de vídeo, o Playwright faz o desenho do avatar tomar a máquina de testes do Windows. Quem não testa o avatar roda com ele oculto. */
export const calm = (r: Rig, hidden = true) => (process.platform === 'win32' && process.env.CI ? r.app.evaluate(({ BrowserWindow }, h) => { const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('avatar'))!; if (h) w.hide(); else w.showInactive(); }, hidden) : Promise.resolve());
export const bounds = (a: ElectronApplication) => a.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('avatar'))!.getBounds());
