import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import { Updater } from '../../src/main/updater';
import { rescueScript } from '../../src/main/rescue';

const MIN = 60_000;
/** Canal de mentira: cada busca devolve o que `next` mandar. */
class Fake extends EventEmitter { checks = 0; installs = 0; cancelled = 0; autoInstallOnAppQuit = false; next: 'none' | 'new' | 'fail' | 'stall' = 'none'; version = '2.0.0';
  async checkForUpdates() { this.checks++; if (this.next === 'fail') { const e = new Error('net::ERR_INTERNET_DISCONNECTED'); this.emit('error', e); throw e; } if (this.next === 'none') { this.emit('update-not-available', {}); return null; } this.emit('update-available', { version: this.version }); if (this.next === 'new') setTimeout(() => this.emit('update-downloaded', { version: this.version }), 3000); return { cancellationToken: { cancel: () => this.cancelled++ } }; }
  quitAndInstall() { this.installs++; } }
const rig = (o: { quiet?: boolean; auto?: boolean; kept?: Map<string, string>; current?: string } = {}) => {
  const s = { quiet: o.quiet ?? false, auto: o.auto ?? true }, kept = o.kept ?? new Map<string, string>(), before = vi.fn(async () => {}), ready = vi.fn(), f = new Fake();
  const u = new Updater({ log: { info() {}, warn() {}, error() {} } as any, changed() {}, ready, quiet: () => s.quiet, auto: () => s.auto, before, get: (k) => kept.get(k) || null, set: (k, v) => void kept.set(k, v) }); u.start(f as any, o.current ?? '1.0.0'); return { u, f, s, kept, before, ready };
};
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
beforeEach(() => void vi.useFakeTimers({ now: new Date('2027-01-02T12:00:00Z') })); afterEach(() => void vi.useRealTimers());

describe('atualização sem ninguém por perto', () => {
  it('procura logo ao abrir e depois a cada 15 minutos', async () => { const { f } = rig(); await pass(15_000); expect(f.checks).toBe(0); await pass(10_000); expect(f.checks).toBe(1); await pass(16 * MIN); expect(f.checks).toBe(2); });
  it('baixa na hora, espera a pessoa se afastar e só então instala, uma vez', async () => {
    const { f, s, before, ready } = rig(); f.next = 'new'; await pass(40_000); expect(ready).toHaveBeenCalledWith('2.0.0'); await pass(60 * MIN); expect(f.installs).toBe(0); s.quiet = true; await pass(30_000); expect(before).toHaveBeenCalledOnce(); expect(f.installs).toBe(1);
  });
  it('sem internet tenta de novo em 5 minutos, não em 15', async () => { const { f, u } = rig(); f.next = 'fail'; await pass(25_000); expect(u.status.phase).toBe('error'); f.next = 'none'; await pass(5 * MIN + 5000); expect(f.checks).toBe(2); expect(u.status.phase).toBe('idle'); });
  it('download parado recomeça sozinho', async () => { const { f } = rig({ quiet: true }); f.next = 'stall'; await pass(25_000); f.next = 'new'; await pass(11 * MIN); expect(f.cancelled).toBe(1); expect(f.checks).toBe(2); expect(f.installs).toBe(1); });
  it('desligada, não procura nem instala; a ordem do celular ainda vale', async () => { const { f, u } = rig({ auto: false, quiet: true }); f.next = 'new'; await pass(60 * MIN); expect(f.checks).toBe(0); const r = u.now(); await pass(5000); expect(await r).toContain('2.0.0'); await pass(25_000); expect(f.installs).toBe(1); });
  it('versão que não instala é tentada 3 vezes e descansa 12 horas', async () => {
    const kept = new Map<string, string>(); let n = 0; const open = async () => { const r = rig({ quiet: true, kept }); r.f.next = 'new'; await pass(60_000); n += r.f.installs; r.u.stop(); }; for (let i = 0; i < 6; i++) await open(); expect(n).toBe(3); await pass(12 * 60 * MIN); await open(); expect(n).toBe(4);
  });
  it('a contagem de tentativas zera quando a versão entra', () => { const kept = new Map([['tentativas', JSON.stringify({ v: '2.0.0', n: 2, at: Date.now() })]]); rig({ kept, current: '2.0.0' }); expect(kept.get('tentativas')).toBe(''); });
  it('se o vigia falha, instala do mesmo jeito', async () => { const { f, before } = rig({ quiet: true }); before.mockRejectedValue(new Error('sem PowerShell')); f.next = 'new'; await pass(40_000); expect(f.installs).toBe(1); });
});
describe('ordem do celular', () => {
  it('responde antes de fechar e instala mesmo com a pessoa por perto', async () => { const { f, u, ready } = rig(); f.next = 'new'; const r = u.now(); await pass(4000); expect(await r).toMatch(/2\.0\.0 está pronta/); expect(f.installs).toBe(0); expect(ready).not.toHaveBeenCalled(); await pass(26_000); expect(f.installs).toBe(1); });
  it('serve também para a versão que já estava pronta', async () => { const { f, u } = rig(); f.next = 'new'; await pass(40_000); expect(await u.now()).toContain('está pronta'); await pass(26_000); expect(f.installs).toBe(1); });
  it('sem versão nova, diz isso; com erro, avisa', async () => { const { f, u } = rig(); const a = u.now(); await pass(500); expect(await a).toContain('mais recente'); f.next = 'fail'; const b = expect(u.now()).rejects.toThrow('Não consegui'); await pass(500); await b; });
  it('download demorado: responde a tempo e instala quando terminar', async () => { const { f, u } = rig(); f.next = 'stall'; const r = u.now(); await pass(4 * MIN + 500); expect(await r).toContain('Estou baixando'); f.emit('update-downloaded', { version: '2.0.0' }); await pass(26_000); expect(f.installs).toBe(1); });
});
it('o vigia trata o caminho como texto e prefere a tarefa do administrador', () => { const s = rescueScript("C:\\Users\\D'Avila\\Claude Nexus.exe", 42); expect(s).toContain("$exe = 'C:\\Users\\D''Avila\\Claude Nexus.exe'"); expect(s).toContain("$name = 'Claude Nexus'"); expect(s).toContain('-Id 42'); expect(s).toContain('/Run /TN ClaudeNexus'); });
