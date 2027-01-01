import { fakeClaude, TMP } from '../fixtures/base';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DESK_TOOLS } from '../../src/core/tools';
import { buildArgs, childEnv, classify, ClaudeLine, findClaude, probe, type AskOptions } from '../../src/core/claude';

const file = fakeClaude();
const base = { file, cwd: TMP }; const open: ClaudeLine[] = [];
const ask = (o: AskOptions) => { const l = new ClaudeLine(); open.push(l); return l.ask(o); };
afterEach(() => open.splice(0).forEach((l) => l.close()));
const sig = () => new AbortController().signal;
describe('adaptador Claude (com simulador do CLI)', () => {
  it('transmite texto e devolve a sessão', async () => { let d = ''; const r = await ask({ ...base, prompt: 'oi', signal: sig(), onDelta: (t) => { d += t; } }); expect(d).toBe('Olá, tudo pronto.'); expect(r).toMatchObject({ text: 'Olá, tudo pronto.', sessionId: 'sess-1' }); });
  it('traduz falta de login e falta de rede', async () => {
    await expect(ask({ ...base, prompt: 'FALHA_LOGIN', signal: sig() })).rejects.toMatchObject({ kind: 'login' });
    await expect(ask({ ...base, prompt: 'FALHA_REDE', signal: sig() })).rejects.toMatchObject({ kind: 'offline' });
    expect(classify('usage limit reached').kind).toBe('limit');
  });
  it('cancela e respeita tempo limite', async () => {
    const a = new AbortController(); setTimeout(() => a.abort(), 100);
    await expect(ask({ ...base, prompt: 'DEMORA', signal: a.signal })).rejects.toMatchObject({ kind: 'cancelled' });
    await expect(ask({ ...base, prompt: 'DEMORA', signal: sig(), timeoutMs: 150 })).rejects.toMatchObject({ kind: 'timeout' });
  });
  it('executável ausente vira erro, não exceção solta', async () => { await expect(ask({ ...base, file: '/nao/existe', prompt: 'x', signal: sig() })).rejects.toBeInstanceOf(Error); });
  it('só as ferramentas do Nexus, uma a uma; terminal e pular permissões nunca', () => {
    for (const tools of [null, '/x/ferramentas.json']) { const a = buildArgs({ tools }); expect(a[a.indexOf('--tools') + 1]).toBe(''); expect(a).toContain('--strict-mcp-config'); expect(a[a.indexOf('--permission-prompts') + 1]).toBe('none'); expect(a.filter((x) => x !== a[a.indexOf('--append-system-prompt') + 1]).join(' ')).not.toMatch(/dangerously|bypass|Bash|PowerShell|\*/i); expect(a.includes('--allowedTools')).toBe(tools !== null); }
    const a = buildArgs({ tools: 'x' }), list = a[a.indexOf('--allowedTools') + 1]!.split(','); expect(list).toHaveLength(DESK_TOOLS.size); expect(list).toContain('mcp__nexus__controle_usar'); expect(list).not.toContain('mcp__nexus__vigiar_parar');
  });
  it('um processo só responde várias mensagens; outra sessão abre outro', async () => {
    const l = new ClaudeLine(); open.push(l); l.warm(base); expect(l.isWarm).toBe(true);
    const a = await l.ask({ ...base, prompt: 'TURNO', signal: sig() }); expect(a).toEqual({ text: 'turno 1', sessionId: 'sess-1' });
    expect((await l.ask({ ...base, prompt: 'TURNO', resume: a.sessionId, signal: sig() })).text).toBe('turno 2');
    expect(await l.ask({ ...base, prompt: 'TURNO', resume: 'outra', signal: sig() })).toEqual({ text: 'turno 1', sessionId: 'outra' });
    expect((await l.ask({ ...base, prompt: 'TURNO', resume: 'outra', memory: ['x'], signal: sig() })).text).toBe('turno 1');
  });
  it('depois de interromper, a próxima mensagem funciona; parado, o processo fecha', async () => {
    const l = new ClaudeLine(80); open.push(l); const c = new AbortController(); setTimeout(() => c.abort(), 60); await expect(l.ask({ ...base, prompt: 'DEMORA', signal: c.signal })).rejects.toMatchObject({ kind: 'cancelled' }); expect(l.isWarm).toBe(false);
    expect((await l.ask({ ...base, prompt: 'TURNO', signal: sig() })).text).toBe('turno 1'); expect(l.isWarm).toBe(true); await vi.waitFor(() => expect(l.isWarm).toBe(false));
  });
  it('não repassa chave de API: evita cobrança por uso sem autorização', () => { expect(childEnv({ ANTHROPIC_API_KEY: 'x', PATH: 'p' })).toEqual({ PATH: 'p' }); });
  it('status usa só o código de saída, sem expor a conta', async () => { const p = await probe(file); expect(p).toEqual({ version: '9.9.9', loggedIn: true }); });
  it('acha o executável do Windows e ignora PATH relativo', () => {
    const e = { USERPROFILE: 'C:\\Users\\A', PATH: '.;ferramentas;C:\\ok' } as NodeJS.ProcessEnv;
    expect(findClaude(e, 'win32', (f) => f === 'C:\\Users\\A\\.local\\bin\\claude.exe')).toBe('C:\\Users\\A\\.local\\bin\\claude.exe');
    expect(findClaude(e, 'win32', (f) => f === 'C:\\ok\\claude.exe')).toBe('C:\\ok\\claude.exe');
    expect(findClaude(e, 'win32', (f) => String(f).startsWith('ferramentas') || String(f).startsWith('claude'))).toBeNull();
  });
});
