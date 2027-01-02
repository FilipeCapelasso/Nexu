import { test, expect } from '@playwright/test';
import fs from 'node:fs'; import path from 'node:path';
import { launch, ready, req, state } from './helpers';

test('reinício mantém ajustes e posição; banco danificado não impede abrir', async () => {
  let r = await launch(); await ready(r.panel); await req(r.panel, 'settings.set', { economy: true, theme: 'dark' }); await r.app.close();
  r = await launch({ data: r.data }); expect((await state(r.panel)).settings).toMatchObject({ economy: true, theme: 'dark' }); await r.app.close();
  for (const s of ['-wal', '-shm']) fs.rmSync(path.join(r.data, 'nexus.db' + s), { force: true }); fs.writeFileSync(path.join(r.data, 'nexus.db'), 'isto não é um banco de dados'.repeat(200));
  r = await launch({ data: r.data }); await ready(r.panel); expect((await state(r.panel)).settings.economy).toBe(false); expect(fs.readdirSync(r.data).some((f) => f.includes('danificado'))).toBe(true); await r.app.close();
});
test('depois de atualizar, a guarda volta com o mesmo aviso, e só uma vez', async () => {
  let r = await launch(); await ready(r.panel); await r.app.close(); const { DatabaseSync } = require('node:sqlite') as typeof import('node:sqlite'), db = new DatabaseSync(path.join(r.data, 'nexus.db'));
  db.prepare('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)').run('_volta', JSON.stringify({ at: Date.now(), from: '0.0.1', to: '9.9.9', paused: false, guard: 'Sai daí' })); db.close();
  r = await launch({ data: r.data }); await expect.poll(async () => (await state(r.panel)).guard.on, { timeout: 25_000 }).toBe(true); expect(fs.readFileSync(path.join(r.data, 'logs/nexus.log'), 'utf8')).toMatch(/Atualizado da 0\.0\.1[\s\S]*A guarda voltou/); await r.app.close();
  r = await launch({ data: r.data }); await ready(r.panel); await r.panel.waitForTimeout(3000); expect((await state(r.panel)).guard.on).toBe(false); await r.app.close();
});
test('sem GPU: usa o rosto 2D e o app segue funcionando', async () => { const r = await launch({ args: ['--disable-gpu', '--disable-software-rasterizer', '--disable-3d-apis'] }); expect(await r.avatar.evaluate(() => document.documentElement.dataset.mode)).toBe('2d'); await ready(r.panel); await r.avatar.screenshot({ path: path.join(r.data, '2d.png'), omitBackground: true }); await r.app.close(); });
test('sem internet: avisa e mantém tarefas locais', async () => { const r = await launch({ env: { NEXUS_TEST_OFFLINE: '1' } }); await expect.poll(async () => (await state(r.panel)).avatar, { timeout: 10_000 }).toBe('offline'); await req(r.panel, 'task.run', { op: 'apps.list' }); await expect.poll(async () => (await state(r.panel)).tasks[0].status).toBe('done'); await r.app.close(); });
test('Claude sem login e sem instalação: orienta em vez de falhar', async () => {
  let r = await launch({ env: { FAKE_LOGGED_OUT: '1' } }); await expect(r.panel.getByRole('button', { name: 'Entrar no Claude' })).toBeVisible(); await r.app.close();
  r = await launch({ env: { NEXUS_TEST_CLAUDE: '/nao/existe' } }); await expect(r.panel.getByText('Falta o Claude Code')).toBeVisible(); await r.app.close();
});
