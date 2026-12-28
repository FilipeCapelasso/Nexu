import { test, expect } from '@playwright/test';
import fs from 'node:fs'; import path from 'node:path';
import { away, bounds, calm, idle, launch, ready, req, state, type Rig } from './helpers';

const OLD = '00000000-0000-4000-8000-000000000001';
test.describe('vida própria, conversas e avisos', () => {
  let r: Rig; const spy = () => r.app.evaluate(({ shell }) => { (globalThis as any).urls = []; (shell as any).openExternal = async (u: string) => { (globalThis as any).urls.push(u); }; }); const urls = () => r.app.evaluate(() => (globalThis as any).urls as string[]);
  const hide = () => r.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('panel'))!.hide());
  test.beforeAll(async () => { r = await launch({ free: true }); await ready(r.panel);
    const d = path.join(r.data, 'casa/.claude/projects/-loja'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, OLD + '.jsonl'), [['user', 'quero um site para a floricultura com agendamento'], ['assistant', 'Criei a página de agendamento da floricultura']].map(([t, x], i) => JSON.stringify({ type: t, message: { role: t, content: x }, cwd: '/loja', timestamp: new Date(1.7e12 + i).toISOString() })).join('\n')); await spy(); });
  test.beforeEach(({}, t) => calm(r, !/parado|maximizado/.test(t.title)));
  test.afterAll(async () => { await r.app.close(); });

  test('parado: passeia e brinca; ao voltar a mexer, volta para o lugar', async () => {
    await req(r.panel, 'settings.set', { motion: 'full' }); await hide(); away(5, 5); const home = await bounds(r.app); idle(r, 60); const acts = new Set<string>(); let far = 0;
    await expect.poll(async () => { const b = await bounds(r.app); far = Math.max(far, Math.hypot(b.x - home.x, b.y - home.y)); acts.add(await r.avatar.evaluate(() => (window as any).__avatar.life.act)); return far > 60 && [...acts].some((a) => !['none', 'fly'].includes(a)); }, { timeout: 45_000, intervals: [120] }).toBe(true);
    const mid = await bounds(r.app); expect([mid.width, mid.height]).toEqual([home.width, home.height]);
    idle(r, 0); await expect.poll(async () => { const b = await bounds(r.app); return Math.hypot(b.x - home.x, b.y - home.y); }, { timeout: 15_000 }).toBeLessThan(3); await expect.poll(() => r.avatar.evaluate(() => (window as any).__avatar.life.act)).toBe('none');
  });
  test('vida própria desligada: fica parado', async () => { await req(r.panel, 'settings.set', { livingMode: false }); const a = await bounds(r.app); idle(r, 60); await r.avatar.waitForTimeout(1500); expect(await bounds(r.app)).toEqual(a); idle(r, 0); await req(r.panel, 'settings.set', { livingMode: true }); });
  test('assunto antigo continua na mesma conversa; assunto novo começa outra', async () => {
    await req(r.panel, 'chat.send', { text: 'e aquele agendamento da floricultura, como ficou?', mode: 'auto' }); await expect(r.panel.locator('.msg.claude').last()).toContainText(`Retomei ${OLD}`); await expect(r.panel.locator('.where')).toContainText('Continuando “quero um site para a floricultura');
    await r.panel.getByRole('button', { name: 'Nova conversa' }).click(); await expect(r.panel.locator('.msg')).toHaveCount(0);
    await req(r.panel, 'chat.send', { text: 'como funciona um motor elétrico?', mode: 'auto' }); await expect(r.panel.locator('.msg.claude').last()).toContainText('Olá, tudo pronto.'); await expect(r.panel.locator('.where')).toHaveText('Conversa nova'); await expect.poll(async () => (await state(r.panel)).chatBusy).toBe(false);
  });
  test('modo livre: pesquisa e organiza na hora, com desfazer', async () => {
    await req(r.panel, 'chat.send', { text: 'pesquisa motos clássicas', mode: 'auto' }); await expect.poll(urls).toEqual(['https://www.google.com/search?q=motos%20cl%C3%A1ssicas']); expect((await state(r.panel)).activity).toBe('search'); await expect.poll(() => r.avatar.evaluate(() => (window as any).__avatar.act)).toBe('search');
    fs.writeFileSync(path.join(r.box, 'foto.jpg'), 'x'); await r.app.evaluate(({ dialog }, f) => { (dialog as any).showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, r.box); await req(r.panel, 'folder.add');
    await req(r.panel, 'task.run', { op: 'folder.organize', path: r.box, mode: 'type' }); await expect.poll(async () => (await state(r.panel)).tasks[0].status).toBe('done'); expect(fs.existsSync(path.join(r.box, 'Imagens/foto.jpg'))).toBe(true); expect((await state(r.panel)).tasks[0].undoId).toBeTruthy();
  });
  test('avisos: o comando instalado no Claude Code chega como aviso e o arquivo some', async () => {
    test.skip(process.platform === 'win32', 'coberto em windows.spec.ts'); await req(r.panel, 'settings.set', { claudeNotices: true }); const s = JSON.parse(fs.readFileSync(path.join(r.data, 'casa/.claude/settings.json'), 'utf8')); expect(Object.keys(s.hooks)).toEqual(['PermissionRequest', 'Notification', 'Stop']);
    const { command, args } = s.hooks.PermissionRequest[0].hooks[0]; const { spawnSync } = await import('node:child_process'); await r.panel.waitForTimeout(300);
    const run = spawnSync(command, args, { input: JSON.stringify({ hook_event_name: 'PermissionRequest', session_id: OLD, cwd: '/x/loja', tool_name: 'Bash', tool_input: { command: 'rm -rf segredo' } }), env: { ...process.env, NEXUS_AVISOS: path.join(r.data, 'avisos') } }); expect(run.status).toBe(0);
    await expect.poll(async () => (await state(r.panel)).alerts[0]).toMatchObject({ kind: 'permission', project: 'loja', what: 'executar um comando' }); expect(fs.readdirSync(path.join(r.data, 'avisos'))).toEqual([]);
    await r.panel.getByRole('button', { name: /^Tarefas/ }).click(); await expect(r.panel.getByText('loja pede permissão')).toBeVisible(); await req(r.panel, 'settings.set', { claudeNotices: false }); expect(JSON.parse(fs.readFileSync(path.join(r.data, 'casa/.claude/settings.json'), 'utf8')).hooks).toBeUndefined();
  });
  test('painel maximizado: coluna central e avatar fora do texto', async () => {
    await r.app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('panel'))!; w.show(); w.setBounds({ x: 0, y: 0, width: 1600, height: 960 }); }); await r.panel.getByRole('button', { name: 'Conversa', exact: true }).click();
    await expect.poll(async () => (await r.panel.getByLabel('Mensagem').boundingBox())!.width).toBeLessThanOrEqual(722); const t = (await r.panel.getByLabel('Mensagem').boundingBox())!;
    await expect.poll(async () => { const b = await bounds(r.app), l = b.x + b.width * 0.28, rr = b.x + b.width * 0.72; return l >= t.x + t.width || rr <= t.x; }).toBe(true);
    await r.panel.screenshot({ path: path.join(r.data, 'painel.png') }); fs.copyFileSync(path.join(r.data, 'painel.png'), path.join(process.env.NEXUS_FOTOS ?? r.data, 'painel-largo.png'));
  });
  test('cartão "Ativar tudo" some depois da escolha', async () => { await expect(r.panel.getByText('Quer me ligar por completo?')).toBeVisible(); await r.panel.getByRole('button', { name: 'Agora não' }).click(); await expect(r.panel.getByText('Quer me ligar por completo?')).toHaveCount(0); });
});
