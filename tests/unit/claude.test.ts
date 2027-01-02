import { fakeClaude } from '../fixtures/base';
import { describe, expect, it } from 'vitest';
import { childEnv, findClaude, probe } from '../../src/core/claude';

const file = fakeClaude();
describe('Claude Code do computador', () => {
  it('não repassa chave de API: evita cobrança por uso sem autorização', () => { expect(childEnv({ ANTHROPIC_API_KEY: 'x', PATH: 'p' })).toEqual({ PATH: 'p' }); });
  it('status usa só o código de saída, sem expor a conta', async () => { const p = await probe(file); expect(p).toEqual({ version: '9.9.9', loggedIn: true }); });
  it('acha o executável do Windows e ignora PATH relativo', () => {
    const e = { USERPROFILE: 'C:\\Users\\A', PATH: '.;ferramentas;C:\\ok' } as NodeJS.ProcessEnv;
    expect(findClaude(e, 'win32', (f) => f === 'C:\\Users\\A\\.local\\bin\\claude.exe')).toBe('C:\\Users\\A\\.local\\bin\\claude.exe');
    expect(findClaude(e, 'win32', (f) => f === 'C:\\ok\\claude.exe')).toBe('C:\\ok\\claude.exe');
    expect(findClaude(e, 'win32', (f) => String(f).startsWith('ferramentas') || String(f).startsWith('claude'))).toBeNull();
  });
});
