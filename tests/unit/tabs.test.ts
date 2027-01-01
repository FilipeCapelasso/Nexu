import { spawn } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import { Tabs, TAB_SCRIPT } from '../../src/main/tabs';
import { matchWindows, showsClaude } from '../../src/main/native';

/** Ajudante de mentira, com o mesmo protocolo do PowerShell. */
const helper = (body: string, boot = 0) => () => spawn(process.execPath, ['-e', `setTimeout(() => { const say = (o) => console.log(JSON.stringify(o)); say({ n: 0 }); require('readline').createInterface({ input: process.stdin }).on('line', (l) => { const [n, what, arg] = l.split(' '); (${body})(say, +n, what, arg); }); }, ${boot})`], { stdio: ['pipe', 'pipe', 'pipe'] });
const all: Tabs[] = [], mk = (open: () => any, patience = 2000, cold = 5000) => { const t = new Tabs({ open, warn: () => {}, patience, cold }); all.push(t); return t; }; afterEach(() => all.splice(0).forEach((t) => t.stop()));
describe('aba do Claude', () => {
  it('acha, escolhe e diz quando não há', async () => {
    const t = mk(helper(`(say, n, what, arg) => what === 'acha' ? say(arg === 'code' ? { n, found: false, tabs: 3 } : { n, found: true, index: 1, hwnd: 77, tabs: 3 }) : say({ n, ok: arg === '1' })`));
    const r = await t.find('tab'); expect(r.hit!.hwnd).toBe(77); expect(await r.hit!.select()).toBe(true); expect(await t.find('code')).toEqual({ hit: null, tabs: 3 });
  });
  it('navegador lento não prende o clique, e a resposta atrasada não escolhe nada', async () => {
    const t = mk(helper(`(say, n, what) => { if (what === 'acha') setTimeout(() => say({ n, found: true, index: 0, hwnd: 1, tabs: 1 }), 600); else say({ n, tabs: 1 }); }`), 150); t.warm(); await new Promise((r) => setTimeout(r, 400));
    const t0 = Date.now(); expect(await t.find('tab')).toEqual({ hit: null, tabs: null }); expect(Date.now() - t0).toBeLessThan(400);
  });
  it('ajudante que não abre ou cai não trava, e para de insistir', async () => { let n = 0; const t = mk(() => { n++; return spawn('/nao/existe/powershell', [], { stdio: ['pipe', 'pipe', 'pipe'] }); }, 300, 300); for (let i = 0; i < 8; i++) expect((await t.find('tab')).hit).toBeNull(); expect(n).toBeLessThanOrEqual(4); });
  it('o script só tem comandos fixos', () => { expect(TAB_SCRIPT).not.toMatch(/Invoke-Expression|\biex\b|Start-Process|ScriptBlock|DownloadString/i); expect(TAB_SCRIPT).toContain('\\u2013'); });
  const w = (title: string, app = 'chrome.exe') => ({ title, app });
  it.each(['Claude - Google Chrome', 'Motos clássicas - Claude - Google Chrome', 'Motos - Claude e mais 3 páginas - Pessoal - Microsoft\u200b Edge', 'Oi | Claude — Mozilla Firefox', 'Claude'])('já à vista: %s', (t) => expect(showsClaude(w(t, 'msedge.exe'), 'chat')).toBe(true));
  it.each(['Claude Code Docs - Google Chrome', 'Claude Monet – Wikipédia - Google Chrome', 'Notícias - Google Chrome', 'Claude Code - Google Chrome'])('não é o chat: %s', (t) => expect(showsClaude(w(t), 'chat')).toBe(false));
  it('Code e chat não se confundem; só navegador conta', () => { expect(showsClaude(w('Loja | Claude Code - Google Chrome'), 'code')).toBe(true); expect(showsClaude(w('Loja | Claude Code - Google Chrome'), 'tab')).toBe(true); expect(showsClaude(w('Claude', 'notepad.exe'), 'tab')).toBe(false); });
  it('pelo nome do programa vêm todas as janelas; pelo título, uma', () => {
    const l = [w('A - Google Chrome'), w('B - Google Chrome'), w('carta - Bloco de Notas', 'notepad.exe'), w('Legião', 'Spotify.exe'), w('x', 'Claude Nexus.exe')];
    expect(matchWindows(l, 'Google Chrome')).toHaveLength(2); expect(matchWindows(l, 'chrome')).toHaveLength(2); expect(matchWindows(l, 'Spotify')).toEqual([l[3]]); expect(matchWindows(l, 'carta')).toEqual([l[2]]); expect(matchWindows(l, 'x')).toEqual([]); expect(matchWindows(l, 'claude nexus')).toEqual([]);
  });
});
