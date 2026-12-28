import { test, expect, chromium } from '@playwright/test'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
test('extensão: volta à aba existente do Claude, fecha a auxiliar e não toca nas outras', async () => {
  const ext = path.resolve('extension'); expect(JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8'))).toMatchObject({ host_permissions: ['https://claude.ai/*'] }); expect(JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8')).permissions).toBeUndefined();
  const c = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'ext-')), { headless: false, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
  await c.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: `<title>${new URL(r.request().url()).host}</title>` })); // sem rede: o domínio é simulado
  const sw = c.serviceWorkers()[0] ?? await c.waitForEvent('serviceworker');
  const claude = c.pages()[0]!; await claude.goto('https://claude.ai/chat/abc'); const other = await c.newPage(); await other.goto('https://exemplo.com/'); await other.bringToFront();
  const aux = await c.newPage(); await aux.goto('https://claude.ai/#nexus-focus').catch(() => {});
  await expect.poll(() => c.pages().map((p) => p.url()).sort()).toEqual(['https://claude.ai/chat/abc', 'https://exemplo.com/']);
  const act = await sw.evaluate(async () => { const [t] = await (globalThis as any).chrome.tabs.query({ active: true, lastFocusedWindow: true }); return t.url; }); expect(act).toBe('https://claude.ai/chat/abc');
  expect(await sw.evaluate(async () => (await (globalThis as any).chrome.tabs.query({})).map((t: any) => t.url ?? 'oculto'))).toContain('oculto');
  await claude.close(); const only = await c.newPage(); await only.goto('https://claude.ai/#nexus-focus'); await only.waitForTimeout(400); expect(only.isClosed()).toBe(false); await c.close();
});
