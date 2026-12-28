/** Atualização automática pelas versões publicadas no repositório. O pacote só é aceito se o SHA-512 conferir com o do índice, lido por HTTPS. */
import { app } from 'electron';
import type { UpdateStatus } from '../shared/contract';
import type { Logger } from '../core/log';
export class Updater {
  status: UpdateStatus = { phase: 'off', version: null, progress: 0, detail: 'As atualizações funcionam no aplicativo instalado.' };
  private up: import('electron-updater').AppUpdater | null = null; private timers: NodeJS.Timeout[] = [];
  constructor(private log: Logger, private changed: () => void, private ready: (version: string) => void, private quiet: () => boolean, private auto: () => boolean) {}
  private set(p: Partial<UpdateStatus>) { this.status = { ...this.status, ...p }; this.changed(); }
  start() {
    if (!app.isPackaged || process.platform !== 'win32') return;
    const { autoUpdater: u } = require('electron-updater') as typeof import('electron-updater'); this.up = u;
    u.autoDownload = true; u.autoInstallOnAppQuit = true; u.allowDowngrade = false; u.logger = null;
    u.on('checking-for-update', () => { this.log.info('Procurando atualização'); this.set({ phase: 'checking', detail: 'Procurando uma versão nova.' }); });
    u.on('update-not-available', () => this.set({ phase: 'idle', version: null, detail: `Você está na versão mais recente. Última busca às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.` }));
    u.on('update-available', (i) => { this.log.info(`Baixando a versão ${i.version}`); this.set({ phase: 'downloading', version: i.version, progress: 0, detail: `Baixando a versão ${i.version}.` }); });
    u.on('download-progress', (p) => { if (p.percent / 100 - this.status.progress > 0.02) this.set({ progress: p.percent / 100 }); });
    u.on('update-downloaded', (i) => { this.log.info(`Atualização ${i.version} pronta`); this.set({ phase: 'ready', version: i.version, progress: 1, detail: `Versão ${i.version} pronta. Ela entra sozinha quando você se afastar do computador.` }); this.ready(i.version); });
    u.on('error', (e) => { const m = String(e?.message ?? e); this.log.warn('Atualização: ' + m.slice(0, 200)); this.set({ phase: 'error', detail: /404|No published versions|Unable to find latest/i.test(m) ? 'O canal de atualizações não respondeu. O repositório Nexu ainda não está público ou não tem versões publicadas.' : 'Não consegui verificar agora. Tento de novo mais tarde.' }); });
    this.status = { phase: 'idle', version: null, progress: 0, detail: 'Ainda não procurei desde que abri.' };
    this.timers.push(setTimeout(() => this.auto() && this.check(), 20_000), setInterval(() => this.auto() && this.status.phase !== 'ready' && this.check(), 60 * 60_000), setInterval(() => { if (this.status.phase === 'ready' && this.auto() && this.quiet()) this.install(); }, 15_000));
  }
  check() { if (!this.up) throw new Error(this.status.detail); if (this.status.phase === 'checking' || this.status.phase === 'downloading') return; this.up.checkForUpdates().catch(() => { /* o evento "error" já informou */ }); }
  install() { if (this.status.phase !== 'ready' || !this.up) throw new Error('Nenhuma atualização pronta.'); this.log.info('Instalando a atualização'); this.up.quitAndInstall(true, true); }
  stop() { this.timers.forEach((t) => clearTimeout(t)); }
}
