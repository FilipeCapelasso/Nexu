/** Atualização automática pelas versões publicadas no repositório. O pacote só é aceito se o SHA-512 conferir com o do índice, lido por HTTPS.
 * Feita para funcionar sem ninguém por perto: procura, baixa, instala, reabre e, se algo falhar no meio, volta com a versão que tinha. */
import type { AppUpdater } from 'electron-updater';
import type { UpdateStatus } from '../shared/contract';
import type { Logger } from '../core/log';

const MIN = 60_000, EVERY = 15 * MIN, RETRY = 5 * MIN, STUCK = 10 * MIN, TRIES = 3, REST = 12 * 60 * MIN;
interface Deps {
  log: Logger; changed: () => void; ready: (version: string) => void;
  /** Não há ninguém usando nem nada em andamento. */ quiet: () => boolean; auto: () => boolean;
  /** Guarda o que precisa voltar depois e deixa um vigia que reabre o Nexus se a instalação falhar. */ before: (version: string) => Promise<void>;
  get: (k: string) => string | null; set: (k: string, v: string) => void;
}
const why = (e: unknown) => { const m = String((e as Error)?.message ?? e); return /404|No published versions|Unable to find latest/i.test(m) ? 'O canal de atualizações não respondeu. O repositório Nexu pode não estar público.' : 'Não consegui verificar agora. Tento de novo em 5 minutos.'; };
const clock = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
export class Updater {
  status: UpdateStatus = { phase: 'off', version: null, progress: 0, detail: 'As atualizações funcionam no aplicativo instalado.' };
  private up: AppUpdater | null = null; private timer?: NodeJS.Timeout; private moved = 0; private last = 0; private failed = false; private cancel: (() => void) | null = null; private going = false; private asked = false;
  constructor(private d: Deps) {}
  private set(p: Partial<UpdateStatus>) { this.moved = Date.now(); this.status = { ...this.status, ...p }; this.d.changed(); }
  start(u: AppUpdater, current: string) {
    this.up = u; u.autoDownload = true; u.autoInstallOnAppQuit = true; u.allowDowngrade = false; u.logger = null;
    if (this.tries().v === current) this.d.set('tentativas', '');
    u.on('checking-for-update', () => this.set({ phase: 'checking', detail: 'Procurando uma versão nova.' }));
    u.on('update-not-available', () => { this.failed = false; this.asked = false; this.set({ phase: 'idle', version: null, detail: `Você está na versão mais recente. Última busca às ${clock()}.` }); });
    u.on('update-available', (i) => { this.d.log.info(`Baixando a versão ${i.version}`); this.set({ phase: 'downloading', version: i.version, progress: 0, detail: `Baixando a versão ${i.version}.` }); });
    u.on('download-progress', (p) => { this.moved = Date.now(); if (p.percent / 100 - this.status.progress > 0.02) this.set({ progress: p.percent / 100 }); });
    u.on('update-downloaded', (i) => { this.failed = false; this.d.log.info(`Atualização ${i.version} pronta`); this.set({ phase: 'ready', version: i.version, progress: 1, detail: this.tired(i.version) ? `A versão ${i.version} não instalou em ${TRIES} tentativas. Tento de novo em algumas horas.` : `Versão ${i.version} pronta. Ela entra sozinha quando você se afastar do computador.` }); if (this.asked) this.later(); else this.d.ready(i.version); });
    u.on('error', (e) => { this.d.log.warn('Atualização: ' + String(e?.message ?? e).slice(0, 200)); this.failed = true; this.going = false; this.set({ phase: 'error', detail: why(e) }); });
    this.status = { phase: 'idle', version: null, progress: 0, detail: 'Ainda não procurei desde que abri.' }; this.last = Date.now() - EVERY + 20_000; this.timer = setInterval(() => this.tick(), 5000);
  }
  /** Um só relógio: assim um computador que dormiu, ficou sem internet ou travou um download retoma sozinho. */
  private tick() {
    const now = Date.now(), { phase, version } = this.status;
    if ((phase === 'checking' || phase === 'downloading') && now - this.moved > STUCK) { this.d.log.warn('A atualização parou no meio. Começo de novo.'); this.cancel?.(); this.cancel = null; this.failed = true; this.last = now - RETRY; this.set({ phase: 'idle', detail: 'O download parou no meio. Tento de novo.' }); return; }
    if (!this.d.auto()) return;
    if (phase === 'ready') { if (!this.going && !this.tired(version!) && this.d.quiet()) void this.install().catch((e) => this.d.log.warn('Atualização: ' + String(e))); return; }
    if (phase !== 'checking' && phase !== 'downloading' && now - this.last >= (this.failed ? RETRY : EVERY)) this.check();
  }
  private tries(): { v: string; n: number; at: number } { try { return JSON.parse(this.d.get('tentativas') || '') as { v: string; n: number; at: number }; } catch { return { v: '', n: 0, at: 0 }; } }
  /** Uma versão que não instala não pode ficar reabrindo o Nexus sem parar. */
  private tired(v: string) { const t = this.tries(); return t.v === v && t.n >= TRIES && Date.now() - t.at < REST; }
  check() {
    if (!this.up) throw new Error(this.status.detail); if (['checking', 'downloading', 'ready'].includes(this.status.phase)) return; this.last = Date.now(); this.set({ phase: 'checking', detail: 'Procurando uma versão nova.' });
    this.up.checkForUpdates().then((r) => { this.cancel = r?.cancellationToken ? () => r.cancellationToken!.cancel() : null; r?.downloadPromise?.catch(() => { /* o evento "error" já informou */ }); }, () => { /* idem */ });
  }
  async install() {
    if (this.status.phase !== 'ready' || !this.up) throw new Error('Nenhuma atualização pronta.'); if (this.going) return; this.going = true; const v = this.status.version!, t = this.tries();
    this.d.set('tentativas', JSON.stringify({ v, n: t.v === v && Date.now() - t.at < REST ? t.n + 1 : 1, at: Date.now() })); this.d.log.info('Instalando a atualização');
    try { await this.d.before(v); } catch (e) { this.d.log.warn('Antes de atualizar: ' + String(e)); } this.up.quitAndInstall(true, true);
  }
  /** Dá tempo de a resposta chegar ao celular antes de o canal fechar. */
  private later() { this.asked = false; setTimeout(() => void this.install().catch((e) => this.d.log.warn('Atualização: ' + String(e))), 25_000); }
  /** Ordem direta da pessoa: procura, baixa e instala agora, sem esperar que ela se afaste. */
  async now(wait = 4 * MIN): Promise<string> {
    if (!this.up) throw new Error(this.status.detail); if (this.going) return 'Já estou instalando a atualização.'; this.asked = true; if (this.status.phase !== 'ready') this.check();
    const end = Date.now() + wait; while (Date.now() < end && ['checking', 'downloading'].includes(this.status.phase)) await new Promise((r) => setTimeout(r, 400));
    const { phase, version, detail, progress } = this.status;
    if (phase === 'ready') { if (this.asked) this.later(); return `A versão ${version} está pronta. Em menos de meio minuto o Nexus fecha, instala e reabre sozinho, e leva cerca de 1 minuto. Esta sessão vai cair: depois abra a sessão Nexus mais nova na lista do app. Se algo falhar, ele volta com a versão atual.`; }
    if (phase === 'downloading') return `Estou baixando a versão ${version} (${Math.round(progress * 100)} %). Instalo assim que terminar, sem precisar de outra ordem. Esta sessão vai cair nessa hora.`;
    this.asked = false; if (phase === 'error') throw new Error(detail); return detail;
  }
  /** O Nexus vai fechar e reabrir por outro motivo: o instalador não pode entrar no meio. */
  hold() { if (this.up) this.up.autoInstallOnAppQuit = false; }
  stop() { clearInterval(this.timer); }
}
