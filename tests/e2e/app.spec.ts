import { test, expect } from '@playwright/test';
import fs from 'node:fs'; import path from 'node:path';
import { bounds, calm, files, launch, mouse, pick, ready, req, state, type Rig } from './helpers';

test.describe('uso principal', () => {
  let r: Rig;
  test.beforeAll(async () => { r = await launch(); await ready(r.panel); });
  test.beforeEach(({}, t) => calm(r, !/3D|se recupera/.test(t.title)));
  test.afterAll(async () => { await r.app.close(); });

  test('avatar: 3D, transparente, sem moldura, no topo e sem roubar foco', async () => {
    expect(await r.avatar.evaluate(() => document.documentElement.dataset.mode)).toBe('3d');
    const w = await r.app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('avatar'))!; const c = w.getContentBounds(), b = w.getBounds(); return { top: w.isAlwaysOnTop(), focus: w.isFocusable(), frameless: c.height === b.height, visible: w.isVisible() }; });
    expect(w).toEqual({ top: true, focus: false, frameless: true, visible: true });
    const px = await r.avatar.evaluate(() => { (window as any).__avatar.step(0.1); const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d')!; x.drawImage(document.querySelector('#face') as HTMLCanvasElement, 0, 0, 1, 1, 0, 0, 1, 1); return x.getImageData(0, 0, 1, 1).data[3]; });
    expect(px).toBe(0);
  });
  test('arraste com o mouse real move; clique real abre o painel', async () => {
    const b = await bounds(r.app), cx = b.x + Math.round(b.width / 2), cy = b.y + Math.round(b.height * 0.45);
    await r.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('panel'))!.hide());
    mouse('mousemove', cx, cy); mouse('mousedown', 1); for (let i = 1; i <= 8; i++) { mouse('mousemove', cx - i * 20, cy - i * 12); await r.avatar.waitForTimeout(25); } mouse('mouseup', 1); await r.avatar.waitForTimeout(150);
    const a = await bounds(r.app); expect(Math.abs(a.x - (b.x - 160))).toBeLessThanOrEqual(6); expect(Math.abs(a.y - (b.y - 96))).toBeLessThanOrEqual(6); expect([a.width, a.height]).toEqual([b.width, b.height]);
    const vis = () => r.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('panel'))!.isVisible());
    expect(await vis()).toBe(false);
    mouse('mousemove', a.x + Math.round(a.width / 2), a.y + Math.round(a.height * 0.45)); mouse('click', 1); await expect.poll(vis).toBe(true);
  });
  test('conversa: transmite a resposta', async () => {
    await r.panel.getByRole('button', { name: 'Conversa', exact: true }).click(); await r.panel.getByLabel('Mensagem').fill('oi'); await r.panel.getByRole('button', { name: 'Enviar' }).click();
    const t0 = Date.now(); await expect(r.panel.locator('.msg.claude').last()).toContainText('Olá, tudo pronto.'); if (process.env.CI) console.log(`resposta do simulador em ${Date.now() - t0} ms`);
  });
  test('tarefa do Claude: plano, aprovação, execução e desfazer', async () => {
    for (const f of ['foto.jpg', 'nota.pdf']) fs.writeFileSync(path.join(r.box, f), f);
    await pick(r.app, r.box); await r.panel.getByRole('button', { name: 'Ferramentas' }).click(); await r.panel.getByRole('button', { name: 'Liberar uma pasta' }).click(); await expect(r.panel.locator('.item .path')).toContainText(r.box);
    await r.panel.getByRole('button', { name: 'Conversa', exact: true }).click(); await r.panel.getByLabel('Mensagem').fill(`organize PASTA=${r.box}`); await r.panel.getByRole('button', { name: 'Enviar' }).click();
    const card = r.panel.getByRole('region', { name: 'Aprovação necessária' }); await expect(card).toContainText(/vai para Imagens[\\/]foto\.jpg/); expect(files(r.box)).toEqual(['foto.jpg', 'nota.pdf']);
    await expect.poll(async () => (await r.avatar.locator('#tag').textContent())).toContain('Esperando você');
    await card.getByRole('button', { name: 'Aprovar', exact: true }).click(); await expect.poll(() => files(r.box)).toEqual(['Documentos/nota.pdf', 'Imagens/foto.jpg']);
    await r.panel.getByRole('button', { name: 'Histórico' }).click(); await r.panel.getByRole('button', { name: 'Desfazer' }).first().click(); await r.panel.getByRole('button', { name: 'Aprovar', exact: true }).click();
    await expect.poll(() => files(r.box)).toEqual(['foto.jpg', 'nota.pdf']);
  });
  test('recusar não altera nada', async () => {
    await req(r.panel, 'task.run', { op: 'folder.organize', path: r.box, mode: 'type' }); await r.panel.getByRole('button', { name: /^Tarefas/ }).click(); await r.panel.getByRole('button', { name: 'Não aprovar' }).click();
    await expect.poll(async () => (await state(r.panel)).tasks[0].status).toBe('denied'); expect(files(r.box)).toEqual(['foto.jpg', 'nota.pdf']);
  });
  test('injeção: operação inventada é descartada e pasta não liberada falha sem pedir aprovação', async () => {
    const before = (await state(r.panel)).tasks.length; await req(r.panel, 'chat.send', { text: `INJECAO PASTA=${r.box}`, mode: 'auto' });
    await expect.poll(async () => (await state(r.panel)).tasks.length).toBe(before + 1); await expect.poll(async () => (await state(r.panel)).tasks[0].status).toBe('failed');
    expect((await state(r.panel)).tasks[0].error).toMatch(/não está liberada/); expect(files(r.box)).toEqual(['foto.jpg', 'nota.pdf']);
  });
  test('IPC: avatar não aprova nem executa; canal inexistente e dado inválido são recusados', async () => {
    expect(await r.avatar.evaluate(() => typeof (window as any).nexus + typeof (window as any).require + typeof (window as any).process)).toBe('undefinedundefinedundefined');
    expect((await req(r.panel, 'shell.run', { cmd: 'x' })).ok).toBe(false); expect((await req(r.panel, 'constructor')).ok).toBe(false); expect((await req(r.panel, 'task.run', { op: 'folder.organize', path: r.box, mode: 'type', approved: true })).ok).toBe(false);
    const forged = await r.app.evaluate(async ({ BrowserWindow, ipcMain }) => { const h = (ipcMain as any)._invokeHandlers.get('nexus:request'); const wc = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('avatar'))!.webContents; return h({ sender: wc, senderFrame: wc.mainFrame }, 'approval.answer', { taskId: 'x', approve: true }); });
    expect(forged).toEqual({ ok: false, error: 'Pedido recusado.' });
  });
  test('janelas isoladas: sem navegação externa, sem popup, sem rede', async () => {
    const out = await r.panel.evaluate(async () => { const pop = window.open('https://example.com'); let net = 'ok'; try { await fetch('https://example.com'); } catch { net = 'bloqueado'; } const ev = await new Promise((ok) => setTimeout(() => { try { (0, eval)('1'); ok('ok'); } catch { ok('bloqueado'); } }, 0)); return { pop: pop === null, net, ev }; });
    expect(out).toEqual({ pop: true, net: 'bloqueado', ev: 'bloqueado' });
    await r.panel.evaluate(() => { location.href = 'https://example.com'; }); await r.panel.waitForTimeout(200); expect(r.panel.url()).toBe('nexus://app/panel.html');
  });
  test('abrir Claude: endereço certo no navegador padrão', async () => {
    await r.app.evaluate(({ shell }) => { (globalThis as any).urls = []; (shell as any).openExternal = async (u: string) => { (globalThis as any).urls.push(u); }; });
    await req(r.panel, 'settings.set', { clickAction: 'tab' }); await r.avatar.evaluate(() => (window as any).nexusAvatar.click());
    const t0 = Date.now();await expect.poll(() => r.app.evaluate(() => (globalThis as any).urls)).toEqual(['https://claude.ai/new']); if (process.env.CI) console.log(`clique até o Claude em ${Date.now() - t0} ms`);
    const d = await req(r.panel, 'task.run', { op: 'claude.open', target: 'desktop' }); await expect.poll(async () => (await state(r.panel)).tasks.find((t: any) => t.id === d.value).error).toMatch(/não foi encontrado/); await req(r.panel, 'settings.set', { clickAction: 'panel' });
  });
  test('bloqueio da sessão pausa e encerra aprovação; desbloqueio retoma; pausa manual permanece', async () => {
    await req(r.panel, 'task.run', { op: 'folder.organize', path: r.box, mode: 'type' }); await expect.poll(async () => (await state(r.panel)).avatar).toBe('approval');
    const emit = (e: string) => r.app.evaluate(({ powerMonitor }, n) => { powerMonitor.emit(n as any); }, e);
    await emit('lock-screen'); await expect.poll(async () => (await state(r.panel)).pauseReason).toBe('lock'); await expect.poll(async () => (await state(r.panel)).tasks[0].status).toBe('cancelled');
    await req(r.panel, 'task.run', { op: 'apps.list' }); expect((await state(r.panel)).tasks[0].status).toBe('denied');
    await emit('unlock-screen'); expect((await state(r.panel)).paused).toBe(false);
    await req(r.panel, 'app.pause', true); await emit('lock-screen'); await emit('unlock-screen'); expect((await state(r.panel)).pauseReason).toBe('user'); await req(r.panel, 'app.pause', false); expect(files(r.box)).toEqual(['foto.jpg', 'nota.pdf']);
  });
  test('memória desligada por padrão; editar, excluir', async () => {
    expect((await req(r.panel, 'memory.save', { kind: 'preferencia', text: 'x' })).ok).toBe(false); await req(r.panel, 'settings.set', { memoryEnabled: true }); await req(r.panel, 'memory.save', { kind: 'preferencia', text: 'respostas curtas' });
    const [m] = (await req(r.panel, 'memory.list')).value; await req(r.panel, 'memory.save', { id: m.id, kind: 'preferencia', text: 'respostas longas' }); expect((await req(r.panel, 'memory.list')).value).toMatchObject([{ id: m.id, text: 'respostas longas' }]); await req(r.panel, 'memory.delete', m.id); expect((await req(r.panel, 'memory.list')).value).toEqual([]);
  });
  test('tamanho muda dentro dos limites', async () => { await req(r.panel, 'settings.set', { avatarSize: 400 }); await expect.poll(async () => (await bounds(r.app)).height).toBe(600); expect((await req(r.panel, 'settings.set', { avatarSize: 9999 })).ok).toBe(false); await req(r.panel, 'settings.set', { avatarSize: 260 }); });
  test('janela que cai se recupera', async () => {
    // A marca some com a janela antiga: sem ela, a resposta só pode ter vindo da janela nova.
    await r.avatar.evaluate(() => { (window as any).antiga = true; });
    await r.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('avatar'))!.webContents.forcefullyCrashRenderer());
    // Uma pergunta feita no instante da queda nunca é respondida; por isso cada tentativa tem prazo próprio.
    await expect.poll(() => r.app.evaluate(({ BrowserWindow }) => { const c = BrowserWindow.getAllWindows().find((x) => x.isAlwaysOnTop())!.webContents; return c.isCrashed() ? 'caiu' : Promise.race([c.executeJavaScript('window.antiga ? "antiga" : String(document.documentElement.dataset.mode)').catch(() => 'sem resposta'), new Promise((ok) => setTimeout(ok, 1500, 'sem resposta'))]); }), { timeout: 15_000 }).toBe('3d');
  });
  test('log não tem texto da conversa nem segredos', async () => {
    await req(r.panel, 'chat.send', { text: 'minha senha: segredo123 e sk-ant-api03-XXXXXXXXXX', mode: 'talk' }); await expect.poll(async () => (await state(r.panel)).chatBusy).toBe(false);
    const log = fs.readFileSync(path.join(r.data, 'logs/nexus.log'), 'utf8'); for (const s of ['segredo123', 'sk-ant', 'segredo@exemplo.com']) expect(log).not.toContain(s); const db = fs.readFileSync(path.join(r.data, 'nexus.db-wal')); expect(db.includes('segredo123')).toBe(false);
  });
});

