import { _electron, type ElectronApplication, type Page, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
export interface Rig { app: ElectronApplication; avatar: Page; panel: Page; data: string; box: string }
export async function launch(o: { data?: string; env?: Record<string, string>; args?: string[] } = {}): Promise<Rig> {
  const data = o.data ?? fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-e2e-')); const box = path.join(data, 'Downloads'); fs.mkdirSync(box, { recursive: true });
  const app = await _electron.launch({ args: ['.', ...(o.args ?? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])], env: { ...process.env as Record<string, string>, NEXUS_DATA_DIR: data, NEXUS_TEST_CLAUDE: path.resolve('tests/fixtures/fake-claude.mjs'), ...o.env } });
  const find = async (n: string) => { let p: Page | undefined; await expect.poll(() => (p = app.windows().find((w) => w.url().includes(n))) !== undefined, { timeout: 10_000 }).toBe(true); return p!; };
  const avatar = await find('avatar.html'), panel = await find('panel.html');
  await avatar.waitForFunction(() => document.documentElement.dataset.mode); await panel.waitForSelector('nav');
  return { app, avatar, panel, data, box };
}
export const req = (p: Page, name: string, input?: unknown) => p.evaluate(([n, i]) => (window as any).nexus.request(n, i), [name, input] as const);
export const state = async (p: Page) => (await req(p, 'state.get')).value;
export const ready = (p: Page) => expect.poll(async () => (await state(p)).avatar, { timeout: 10_000 }).not.toBe('starting');
/** Faz a caixa de diálogo do sistema devolver uma pasta, como se a pessoa tivesse escolhido. */
export const pick = (a: ElectronApplication, p: string) => a.evaluate(({ dialog }, f) => { (dialog as any).showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, p);
export const files = (d: string) => fs.readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(d, path.join(e.parentPath, e.name))).sort();
export const mouse = (...a: (string | number)[]) => execFileSync('xdotool', a.map(String));
export const bounds = (a: ElectronApplication) => a.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('avatar'))!.getBounds());
