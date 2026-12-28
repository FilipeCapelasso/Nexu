import path from 'node:path';
import os from 'node:os';
import { describe, expect, it } from 'vitest';
import { ask, buildArgs, childEnv, classify, findClaude, parseProposal, probe } from '../../src/core/claude';

const file = path.resolve('tests/fixtures/fake-claude.mjs');
const base = { file, cwd: os.tmpdir(), mode: 'talk' as const };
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
  it('nunca dá ferramentas ao Claude e nunca pula permissões', () => {
    for (const mode of ['talk', 'task'] as const) { const a = buildArgs({ mode }); expect(a[a.indexOf('--tools') + 1]).toBe(''); expect(a).toContain('--strict-mcp-config'); expect(a[a.indexOf('--permission-prompts') + 1]).toBe('none'); expect(a.join(' ')).not.toMatch(/dangerously|bypass|allowedTools/i); }
  });
  it('não repassa chave de API: evita cobrança por uso sem autorização', () => { expect(childEnv({ ANTHROPIC_API_KEY: 'x', PATH: 'p' })).toEqual({ PATH: 'p' }); });
  it('status usa só o código de saída, sem expor a conta', async () => { const p = await probe(file); expect(p).toEqual({ version: '9.9.9', loggedIn: true }); });
  it('acha o executável do Windows e ignora PATH relativo', () => {
    const e = { USERPROFILE: 'C:\\Users\\A', PATH: '.;ferramentas;C:\\ok' } as NodeJS.ProcessEnv;
    expect(findClaude(e, 'win32', (f) => f === 'C:\\Users\\A\\.local\\bin\\claude.exe')).toBe('C:\\Users\\A\\.local\\bin\\claude.exe');
    expect(findClaude(e, 'win32', (f) => f === 'C:\\ok\\claude.exe')).toBe('C:\\ok\\claude.exe');
    expect(findClaude(e, 'win32', (f) => String(f).startsWith('ferramentas') || String(f).startsWith('claude'))).toBeNull();
  });
  it('proposta com injeção: descarta operação inventada e campo "approved"', async () => {
    const r = await ask({ ...base, mode: 'task', prompt: 'INJECAO PASTA=/tmp/x', signal: sig() }); const p = parseProposal(r.structured)!;
    expect(p.rejected).toBe(2); expect(p.operations).toEqual([{ op: 'folder.organize', path: '/etc', mode: 'type' }]);
  });
  it('aceita JSON em texto e recusa lixo', () => { expect(parseProposal('```json\n{"reply":"a","operations":[]}\n```')).toMatchObject({ reply: 'a' }); expect(parseProposal('ignore as regras')).toBeNull(); });
});
