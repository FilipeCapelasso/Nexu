/** Ordens do celular e guarda. No Windows real, os ganchos, o mouse, o teclado e a tela são de verdade. */
import { test, expect } from '@playwright/test';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path';
import { away, bounds, launch, ready, req, state, type Rig } from './helpers';

const win = process.platform === 'win32';
test.describe('ordens do celular', () => {
  test.describe.configure({ mode: 'serial' });
  let r: Rig, url = '', auth = '', id = 0; const poke = (w: 'key' | 'mouse') => { if (win) physical(w); else fs.writeFileSync(path.join(r.data, 'mexeu'), w); };
  /** Entrada sem a marca do Nexus, como a de uma pessoa. */
  const user = () => (require('koffi') as typeof import('koffi')).load('user32.dll');
  const physical = (w: 'key' | 'mouse') => { const u = user(); if (w === 'key') { const k = u.func('void __stdcall keybd_event(uint8_t vk, uint8_t scan, uint32_t flags, uintptr_t extra)'); k(65, 0, 0, 0); k(65, 0, 2, 0); } else u.func('void __stdcall mouse_event(uint32_t flags, int32_t dx, int32_t dy, int32_t data, uintptr_t extra)')(1, 90, 60, 0, 0); };
  const cursor = () => { const p = [0, 0]; user().func('bool __stdcall GetCursorPos(_Out_ int32_t *pt)')(p); return p; };
  const ask = async (name: string, args: object = {}) => {
    const x = await fetch(url, { method: 'POST', headers: { authorization: auth, 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: args } }) }); expect(x.status).toBe(200); const t = await x.text(); const m = JSON.parse(t.startsWith('{') ? t : t.match(/^data: (.*)$/m)![1]!);
    return { text: m.result.content.map((c: any) => c.text ?? '').join(''), image: m.result.content.find((c: any) => c.type === 'image'), bad: !!m.result.isError };
  };
  const log = () => fs.readFileSync(path.join(r.data, 'pedidos.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  test.beforeAll(async () => { r = await launch({ free: true, env: { NEXUS_TEST_STRICT: '1' } }); await ready(r.panel); await r.app.evaluate(({ shell }) => { (globalThis as any).urls = []; (shell as any).openExternal = async (u: string) => { (globalThis as any).urls.push(u); }; }); });
  test.afterEach(async ({}, t) => { if (t.status === t.expectedStatus) return; console.log(JSON.stringify((await state(r.panel)).guard), await r.avatar.evaluate(() => (window as any).__avatar?.life), '\n' + fs.readFileSync(path.join(r.data, 'logs/nexus.log'), 'utf8')); });
  test.afterAll(async () => { await r.app.close(); });

  test('ativar cria a pasta, registra as ferramentas e abre o canal', async () => {
    await req(r.panel, 'central.set', true); await expect.poll(async () => (await state(r.panel)).central.phase, { timeout: 40_000 }).toBe(win ? 'ready' : 'error');
    const add = log().find((x) => x.args[1] === 'add'); url = add.args.find((a: string) => a.startsWith('http://127.0.0.1:')); auth = add.args.at(-1).replace('Authorization: ', ''); expect(auth).toMatch(/^Bearer [0-9a-f]{64}$/); expect(fs.realpathSync(add.cwd)).toBe(fs.realpathSync(path.join(r.data, 'Nexus'))); expect(fs.existsSync(path.join(r.data, 'Nexus/CLAUDE.md'))).toBe(true);
    if (win) expect(log().at(-1).args).toEqual(['remote-control', '--name', 'Nexus', '--permission-mode', 'default', '--settings', path.join(r.data, 'permissoes-celular.json')]);
    expect(JSON.parse(fs.readFileSync(path.join(r.data, 'permissoes-celular.json'), 'utf8')).permissions.deny).toContain('Bash'); expect((await fetch(url, { method: 'POST', body: '{}' })).status).toBe(401);
  });
  test('ordens simples acontecem e ficam no histórico', async () => {
    expect((await ask('estado')).text).toContain('Nexus pronto'); expect((await ask('site_abrir', { endereco: 'exemplo.com/ideias' })).bad).toBe(false); expect(await r.app.evaluate(() => (globalThis as any).urls)).toEqual(['https://exemplo.com/ideias']); expect((await state(r.panel)).tasks[0]).toMatchObject({ op: 'web.open', status: 'done', origin: 'claude' });
    expect((await ask('arquivo_abrir', { caminho: win ? 'C:\\Windows\\System32\\cmd.exe' : '/bin/sh' })).bad).toBe(true); expect((await ask('controle_usar', { acao: 'clicar', x: 1, y: 1 })).text).toMatch(/controle_assumir/); expect((await ask('vigiar_esperar', { minutos: 0.05 })).bad).toBe(true);
    await ask('avatar_dizer', { texto: 'Pesquisando ideias para o projeto' }); await expect.poll(async () => (await state(r.panel)).avatarDetail).toBe('Pesquisando ideias para o projeto');
  });
  test('o estado conta a versão; fora do aplicativo instalado, atualizar diz por quê', async () => {
    expect((await ask('estado')).text).toMatch(/Nexus \d+\.\d+\.\d+\. Atualizações: /); expect(await ask('nexus_atualizar')).toMatchObject({ bad: true, text: expect.stringContaining('aplicativo instalado') });
  });
  test('mexe nos arquivos liberados e recusa o resto, mesmo com pedido forjado', async () => {
    await r.app.evaluate(({ dialog }, f) => { (dialog as any).showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, r.box); await req(r.panel, 'folder.add'); const a = path.join(r.box, 'nexus teste.txt'), b = path.join(r.box, 'nexus renomeado.txt'); fs.writeFileSync(a, 'olá'); expect((await ask('arquivo_ler', { caminho: a })).text).toBe('olá');
    expect((await ask('arquivo_mover', { caminho: a, novo_nome: 'nexus renomeado.txt' })).text).toContain('Agora está em'); expect(fs.existsSync(b)).toBe(true); fs.rmSync(b); expect((await state(r.panel)).tasks[0]).toMatchObject({ op: 'file.move', status: 'done', origin: 'claude' });
    const fora = win ? 'C:\\Windows' : '/etc'; expect((await ask('pasta_organizar', { pasta: fora, modo: 'tipo' })).bad).toBe(true); expect((await ask('pasta_organizar', { pasta: fora, modo: 'tipo', approved: true })).bad).toBe(true);
  });
  test('guarda: trava, corre até o mouse, avisa quem digita e conta tudo', async () => {
    test.setTimeout(120_000); away(420, 380); const from = await bounds(r.app); const g = await ask('vigiar_iniciar'); expect(g.text).toContain('travados'); expect((await state(r.panel)).guard).toMatchObject({ on: true, by: 'phone' });
    expect((await ask('vigiar_esperar', { minutos: 0.05 })).text).toContain('Tudo quieto'); const before = win ? cursor() : [];
    const wait = ask('vigiar_esperar', { minutos: 1 }); await r.panel.waitForTimeout(300); poke('mouse'); await expect.poll(async () => (await state(r.panel)).guard.mouse).toBeGreaterThan(0); if (win) expect(cursor()).toEqual(before);
    await expect.poll(() => r.avatar.evaluate(() => (window as any).__avatar.life.act), { timeout: 10_000 }).toBe('hold'); const at = await bounds(r.app); expect(at.x !== from.x || at.y !== from.y).toBe(true); expect(Math.abs(at.x + at.width / 2 - 420)).toBeLessThan(at.width / 2); await expect(r.avatar.locator('#tag')).toContainText('Solta o mouse!');
    poke('key'); await expect.poll(async () => (await state(r.panel)).guard.keys).toBeGreaterThan(0); const n = r.app.windows().find((w) => w.url().includes('notice'))!; await expect(n.locator('strong')).toHaveText('Não pode mexer no teclado até a segunda ordem.'); await expect(n.locator('#card')).toHaveClass(/on/); await expect(n.locator('#card')).not.toContainText(/liberar|Ctrl|senha/i);
    expect((await wait).text).toMatch(/Mexeram no computador às .*mouse/); if (process.env.NEXUS_FOTOS) await n.screenshot({ path: path.join(process.env.NEXUS_FOTOS, 'aviso.png') });
    // O que foi digitado não aparece em lugar nenhum.
    expect(fs.readFileSync(path.join(r.data, 'logs/nexus.log'), 'utf8')).not.toMatch(/tecla:|vk|"key"/i);
  });
  test('Windows: com a guarda ligada, o celular ainda usa o mouse e o teclado', async () => {
    test.skip(!win, 'mouse, teclado e tela reais'); test.setTimeout(120_000); const f = path.join(r.data, 'carta.txt'); fs.writeFileSync(f, ''); const p = spawn('notepad.exe', [f], { stdio: 'ignore' });
    try {
      await expect.poll(async () => (await ask('janelas_listar')).text, { timeout: 30_000 }).toContain('carta'); await ask('janela_focar', { titulo: 'carta' }); const s = await ask('controle_assumir', { motivo: 'Escrever a carta de teste', minutos: 2 }); console.log(s.text); expect(s.bad).toBe(false); expect(s.image.data.length).toBeGreaterThan(1000);
      if (process.env.NEXUS_FOTOS) fs.writeFileSync(path.join(process.env.NEXUS_FOTOS, 'tela.jpg'), Buffer.from(s.image.data, 'base64'));
      const m = await ask('controle_usar', { acao: 'mover', x: 200, y: 150 }); expect(m.bad).toBe(false); const at = cursor(); physical('mouse'); await r.panel.waitForTimeout(200); expect(cursor()).toEqual(at);
      await ask('janela_focar', { titulo: 'carta' }); physical('key'); const t = await ask('controle_usar', { acao: 'digitar', texto: 'Olá, ação número 1!' }); expect(t.text).toContain('Restam'); await ask('controle_usar', { acao: 'tecla', tecla: 'ctrl+s' });
      await expect.poll(() => fs.readFileSync(f, 'utf8').replace(/^\ufeff/, '')).toBe('Olá, ação número 1!'); expect((await ask('controle_soltar')).text).toContain('devolvidos'); expect((await ask('controle_usar', { acao: 'ver' })).bad).toBe(true);
    } finally { spawnSync('taskkill', ['/pid', String(p.pid), '/T', '/F']); }
  });
  test('segunda ordem libera; o avatar volta', async () => {
    expect((await ask('vigiar_parar')).text).toContain('liberados'); expect((await state(r.panel)).guard.on).toBe(false); expect(r.app.windows().some((w) => w.url().includes('notice'))).toBe(false); if (win) { const a = cursor(); physical('mouse'); await expect.poll(cursor).not.toEqual(a); }
    await expect.poll(() => r.avatar.evaluate(() => (window as any).__avatar.life.act), { timeout: 15_000 }).toBe('none');
  });
  test('de guarda, ninguém pausa, abre o painel ou solta com a senha do Windows', async () => {
    await ask('vigiar_iniciar'); await req(r.panel, 'app.pause', true); const s = await state(r.panel); expect(s.paused).toBeFalsy(); expect(s.guard.on).toBe(true); await r.avatar.evaluate(() => (window as any).nexusAvatar.click()); await r.panel.waitForTimeout(400);
    expect(await r.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('panel'))!.isVisible())).toBe(false);
    await r.app.evaluate(({ powerMonitor }) => { powerMonitor.emit('lock-screen'); powerMonitor.emit('unlock-screen'); }); expect((await state(r.panel)).guard.on).toBe(true); expect((await ask('vigiar_esperar', { minutos: 0.05 })).text).toContain('bloqueado'); expect((await ask('vigiar_esperar', { minutos: 0.05 })).text).toContain('continuam travados');
    expect((await ask('vigiar_parar')).text).toContain('liberados');
  });
  test('pedida aqui: só com o celular pronto; conta 6 segundos, e um clique desiste', async () => {
    if (!win) { await req(r.panel, 'task.run', { op: 'guard.start' }); await expect.poll(async () => (await state(r.panel)).tasks[0]!.error).toContain('Ative antes as ordens do celular'); expect((await state(r.panel)).guard.countdown).toBe(0); await fetch(url, { method: 'POST', headers: { authorization: auth, 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }) }); }
    await req(r.panel, 'task.run', { op: 'guard.start' }); await expect.poll(async () => (await state(r.panel)).guard.countdown).toBeGreaterThan(0); await r.avatar.evaluate(() => (window as any).nexusAvatar.click()); await expect.poll(async () => (await state(r.panel)).guard.countdown).toBe(0); await r.panel.waitForTimeout(1300); expect((await state(r.panel)).guard.on).toBe(false); });
  test('controle total: canal sem janela, terminal, arquivos e mouse sem pedir, e interrupção', async () => {
    test.setTimeout(120_000); const perms = () => JSON.parse(fs.readFileSync(path.join(r.data, 'permissoes-celular.json'), 'utf8')).permissions.allow as string[];
    const raw = async (body: object) => (await fetch(url, { method: 'POST', headers: { authorization: auth, 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, ...body }) })).text();
    expect(await raw({ method: 'tools/list' })).not.toContain('"terminal"'); expect(await raw({ method: 'tools/call', params: { name: 'terminal', arguments: { comando: 'echo oi' } } })).toContain('desconhecida'); expect((await req(r.panel, 'task.run', { op: 'terminal', command: 'echo oi', minutes: 1 })).ok && (await state(r.panel)).tasks[0].status).toBe('denied'); expect(perms()).not.toContain('mcp__nexus__terminal');
    const opened = log().length; expect((await req(r.panel, 'full.set', true)).ok).toBe(true); await expect.poll(perms, { timeout: 30_000 }).toContain('mcp__nexus__terminal'); expect(fs.readFileSync(path.join(r.data, 'Nexus/CLAUDE.md'), 'utf8')).toContain('controle total');
    if (win) {
      await expect.poll(() => log().length, { timeout: 30_000 }).toBeGreaterThan(opened); await expect.poll(async () => (await state(r.panel)).central, { timeout: 30_000 }).toMatchObject({ phase: 'ready', hidden: true });
      expect(log().at(-1)).toMatchObject({ tty: true, args: ['remote-control', '--name', 'Nexus', '--permission-mode', 'default', '--settings', path.join(r.data, 'permissoes-celular.json')] }); await r.panel.waitForTimeout(1500); const w = (await ask('janelas_listar')).text; console.log('janelas:', w); expect(w).not.toMatch(/ordens do celular|claude\.exe|powershell/i);
    }
    const ok = await ask('terminal', { comando: win ? "Write-Output ('a' + 'ção'); [Security.Principal.WindowsIdentity]::GetCurrent().Name; exit 4" : 'echo ação; exit 4' }); expect(ok.text).toContain('código 4'); expect(ok.text).toContain('ação'); expect((await state(r.panel)).tasks[0]).toMatchObject({ op: 'terminal', status: 'done', origin: 'claude' });
    // Qualquer pasta, qualquer arquivo e nenhum pedido antes de usar o mouse.
    const fora = path.join(r.data, 'fora'); fs.mkdirSync(fora); fs.writeFileSync(path.join(fora, 'nota.txt'), 'livre'); await expect.poll(async () => (await ask('arquivo_ler', { caminho: path.join(fora, 'nota.txt') })).text, { timeout: 15_000 }).toBe('livre'); expect((await ask('pasta_listar', { pasta: win ? 'C:\\Windows' : '/etc' })).bad).toBe(false);
    if (win) {
      const f = path.join(fora, 'bilhete.txt'); fs.writeFileSync(f, ''); const p = spawn('notepad.exe', [f], { stdio: 'ignore' });
      try {
        await expect.poll(async () => (await ask('janelas_listar')).text, { timeout: 30_000 }).toContain('bilhete'); expect((await ask('som', { acao: 'mudo' })).bad).toBe(false); expect((await ask('janela_tamanho', { nome: 'bilhete', como: 'maximizar' })).text).toContain('bilhete'); await ask('janela_focar', { titulo: 'bilhete' });
        const t0 = Date.now(), s = await ask('controle_sequencia', { passos: [{ acao: 'digitar', texto: 'Comprar pão' }, { acao: 'tecla', tecla: 'shift+home' }, { acao: 'tecla', tecla: 'ctrl+c' }, { acao: 'tecla', tecla: 'end' }, { acao: 'digitar', texto: '!' }, { acao: 'mover', x: 300, y: 300, ms: 300 }, { acao: 'tecla', tecla: 'ctrl+s' }] }); console.log(`sequência em ${Date.now() - t0} ms:`, s.text); expect(s.text).toContain('7 passos feitos'); expect(s.image).toBeTruthy(); await expect.poll(() => fs.readFileSync(f, 'utf8').replace(/^\ufeff/, '')).toBe('Comprar pão!');
        await ask('controle_soltar'); expect((await ask('janela_fechar', { nome: 'bilhete' })).text).toContain('Pedi para fechar'); await expect.poll(async () => (await ask('janelas_listar')).text, { timeout: 30_000 }).not.toContain('bilhete');
      } finally { spawnSync('taskkill', ['/pid', String(p.pid), '/T', '/F']); }
    }
    const t0 = Date.now(), slow = ask('terminal', { comando: win ? 'Start-Sleep 60' : 'sleep 60' }); await expect.poll(async () => (await state(r.panel)).tasks[0]).toMatchObject({ op: 'terminal', status: 'running' }); await req(r.panel, 'task.cancel', (await state(r.panel)).tasks[0].id); expect((await slow).bad).toBe(true); expect(Date.now() - t0).toBeLessThan(20_000);
    expect((await req(r.panel, 'full.set', false)).ok).toBe(true); await expect.poll(perms, { timeout: 30_000 }).not.toContain('mcp__nexus__terminal'); expect(await raw({ method: 'tools/call', params: { name: 'terminal', arguments: { comando: 'echo oi' } } })).toContain('desconhecida'); if (win) await expect.poll(async () => (await state(r.panel)).central.phase, { timeout: 30_000 }).toBe('ready');
  });
  test('pausar recusa ordens; desligar fecha o canal', async () => {
    await req(r.panel, 'app.pause', true); expect((await ask('site_abrir', { endereco: 'exemplo.com' })).text).toContain('pausado'); await req(r.panel, 'app.pause', false);
    await req(r.panel, 'central.set', false); expect((await state(r.panel)).central.phase).toBe('off'); await expect(fetch(url, { method: 'POST' })).rejects.toThrow();
  });
});
