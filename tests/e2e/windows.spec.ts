/** Só no Windows real: menu Iniciar, reaproveitar a aba do Claude já aberta e o aviso pelo PowerShell. */
import { test, expect } from '@playwright/test';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path';
import { calm, launch, ready, req, state, type Rig } from './helpers';
test.skip(process.platform !== 'win32', 'somente no Windows');
test.describe('Windows', () => {
  let r: Rig; const page = (n: string, t: string) => { const f = path.join(r.data, n + '.html'); fs.writeFileSync(f, `<!doctype html><meta charset="utf-8"><title>${t}</title><h1>${t}</h1>`); return 'file:///' + f.replace(/\\/g, '/'); };
  test.beforeAll(async () => { r = await launch({ free: true }); await ready(r.panel); await calm(r); await r.app.evaluate(({ shell }) => { (globalThis as any).urls = []; (shell as any).openExternal = async (u: string) => { (globalThis as any).urls.push(u); }; }); });
  test.afterAll(async () => {
    // O Nexus precisa sair mesmo com um programa que ele abriu ainda na tela. Esse programa herda a saída do teste, por isso é fechado antes do close().
    const p = r.app.process(), out = new Promise<boolean>((ok) => { p.once('exit', () => ok(true)); setTimeout(() => ok(false), 20_000); }); const t0 = Date.now();
    await r.app.evaluate(({ app }) => { setTimeout(() => app.quit(), 50); }); const left = await out; console.log(`saiu: ${left}, em ${Date.now() - t0} ms`);
    if (process.env.CI) spawnSync('taskkill', ['/im', 'notepad.exe', '/f']); if (!left) await r.app.close(); expect(left).toBe(true);
  });
  const urls = () => r.app.evaluate(() => (globalThis as any).urls as string[]);
  const open = async (target: string) => { const t = await req(r.panel, 'task.run', { op: 'claude.open', target }); await expect.poll(async () => (await state(r.panel)).tasks.find((x: any) => x.id === t.value)?.finishedAt, { timeout: 40_000 }).toBeTruthy(); return (await state(r.panel)).tasks.find((x: any) => x.id === t.value); };

  test('programas do menu Iniciar aparecem e abrem', async () => {
    await expect.poll(async () => (await state(r.panel)).apps.length, { timeout: 30_000 }).toBeGreaterThan(5); const apps = (await state(r.panel)).apps; console.log(apps.length, 'programas, por exemplo:', apps.slice(0, 8).map((a: any) => a.name).join(', '));
    const pad = apps.find((a: any) => /^(notepad|bloco de notas|paint|calculator|calculadora|file explorer)$/i.test(a.name)) ?? apps[0]; const t = await req(r.panel, 'task.run', { op: 'app.open', appId: pad.id }); await expect.poll(async () => (await state(r.panel)).tasks.find((x: any) => x.id === t.value).status).toBe('done');
  });
  test('sem aba do Claude abre uma nova; com aba aberta volta para ela', async () => {
    test.setTimeout(120_000); expect((await open('chat')).result).toMatch(/abri uma nova/); expect(await urls()).toEqual(['https://claude.ai/new']);
    const edge = ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].find((f) => fs.existsSync(f))!; const prof = path.join(r.data, 'navegador');
    const p = spawn(edge, [`--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check', '--force-renderer-accessibility=basic', page('d', 'Notícias do dia'), page('a', 'Motos clássicas - Claude'), page('b', 'Loja nova | Claude Code'), page('c', 'Claude Code Docs')], { stdio: 'ignore' });
    try {
      const titles = async () => ((await req(r.panel, 'task.run', { op: 'window.list' })), await r.panel.waitForTimeout(700), String((await state(r.panel)).tasks[0].result)); await expect.poll(titles, { timeout: 30_000 }).toMatch(/Notícias do dia (and|e) (mais )?3/);
      const a = await open('chat'); console.log('chat:', a.result); expect(a.result).toMatch(/já estava aberta/); await expect.poll(titles).toMatch(/Motos clássicas - Claude/);
      // Com outra aba à vista, o clique precisa achar e trocar de aba: é o caminho mais longo.
      const b = await open('code'); const c = await open('chat'); for (const [n, x] of [['primeira', a], ['code', b], ['chat de novo', c]] as const) console.log(`${n}: ${x.finishedAt - x.createdAt} ms`); expect(c.result).toMatch(/já estava aberta/); expect(c.finishedAt - c.createdAt).toBeLessThan(1000); await open('code'); expect(b.result).toMatch(/já estava aberta/); await expect.poll(titles).toMatch(/Loja nova \| Claude Code/); expect(await urls()).toHaveLength(1);
    } finally { spawnSync('taskkill', ['/pid', String(p.pid), '/T', '/F']); }
  });
  test('aviso do Claude Code passa pelo PowerShell com acentos e chega ao Nexus', async () => {
    await req(r.panel, 'settings.set', { claudeNotices: true }); const s = JSON.parse(fs.readFileSync(path.join(r.data, 'casa/.claude/settings.json'), 'utf8')), { command, args } = s.hooks.PermissionRequest[0].hooks[0];
    const local = path.join(r.data, 'local'), box = path.join(local, 'ClaudeNexus/avisos'), run = () => spawnSync(command, args, { input: JSON.stringify({ hook_event_name: 'PermissionRequest', session_id: 'x', cwd: 'C:\\projetos\\Ação', tool_name: 'Edit', tool_input: { file_path: 'C:\\a\\preço.txt' } }), env: { ...process.env, LOCALAPPDATA: local } });
    expect(run().status).toBe(0); expect(fs.existsSync(box)).toBe(false); fs.mkdirSync(box, { recursive: true }); expect(run().status).toBe(0); const f = fs.readdirSync(box); expect(f).toHaveLength(1); fs.renameSync(path.join(box, f[0]!), path.join(r.data, 'avisos', f[0]!));
    await expect.poll(async () => (await state(r.panel)).alerts[0]).toMatchObject({ kind: 'permission', project: 'Ação', what: 'editar um arquivo: preço.txt' });
  });
});
