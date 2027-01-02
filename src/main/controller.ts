import { app, BrowserWindow, dialog, net, Notification, powerMonitor, powerSaveBlocker, shell, type IpcMainInvokeEvent } from 'electron';
import { randomUUID } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { AVATAR_CHANNELS, REQUESTS, type Activity, type Alert, type AppEntry, type AppState, type AvatarState, type ClaudeStatus, type Operation, type Origin, type Pushed, type Reply, type RemoteStatus, type RequestInput, type RequestName, type TaskView } from '../shared/contract';
import { findClaude, probe, run } from '../core/claude';
import * as input from './input';
import { Tabs } from './tabs';
import { hasHooks, setHooks, type Notice } from '../core/hooks';
import { Logger } from '../core/log';
import { createPreparer, describe, START_APP } from '../core/ops';
import { blockedAppReason, blockedFolderReason } from '../core/paths';
import { TaskQueue } from '../core/queue';
import { Store } from '../core/store';
import * as native from './native';
import { openConsole } from './console';
import { asUser, grant, revoke, urlAsUser } from './admin';
import { runCommand } from './shell';
import { Central } from './central';
import { Orders, type Stage } from './orders';
import { Notices } from './notices';
import { Updater } from './updater';
import { leaveRescue, rescueScript } from './rescue';
import { Studio } from './studio';
import { openTabHelper, startApps } from './win';
import news from '../../NOVIDADES.json';

export interface Ui { push: (m: Pushed) => void; openPanel: (section?: string) => void; panel: () => BrowserWindow | null; role: (e: IpcMainInvokeEvent) => 'avatar' | 'panel' | null; settingsChanged: () => void; /** Fecha e abre de novo, como administrador ou do jeito comum. */ relaunch: (admin: boolean) => void; stage: Stage; /** Páginas e opções das janelas do estúdio. */ page: (name: string) => string; prefs: () => Electron.WebPreferences; hideFace: (on: boolean) => void; showFace: (on: boolean) => void; stopKey: () => void }
const LINKS = {
  'claude-code': 'https://code.claude.com/docs/en/setup', 'claude-desktop': 'https://claude.com/download',
  'remote-docs': 'https://code.claude.com/docs/en/remote-control', mobile: 'https://code.claude.com/docs/en/mobile',
} as const;
const SETTINGS = { inicio: '', wifi: 'network-wifi', bluetooth: 'bluetooth', som: 'sound', tela: 'display', energia: 'powersleep', aplicativos: 'appsfeatures', papel_de_parede: 'personalization-background', atualizacao: 'windowsupdate', impressoras: 'printers', idioma: 'regionlanguage', data_hora: 'dateandtime', privacidade: 'privacy', armazenamento: 'storagesense', mouse: 'mousetouchpad', notificacoes: 'notifications' } as const;
type Handlers = { [K in RequestName]: (input: RequestInput<K>) => unknown };

export class Controller {
  readonly store: Store; readonly log: Logger; readonly queue: TaskQueue; readonly studio: Studio;
  readonly notices: Notices; readonly updater: Updater; readonly orders: Orders; readonly central: Central;
  private installed: AppEntry[] = []; private folders: string[] = []; private alerts: Alert[] = []; private speaking = false; private drives: string[] = [];
  private doing: { act: Activity; text: string; title: string; until: number } | null = null; private doingTimer?: NodeJS.Timeout; private settingsFile: string;
  private approvals = new Map<string, (ok: boolean) => void>();
  private picked = new Set<string>();
  private tabs: Tabs | null = null;
  private claude: ClaudeStatus = { installed: false, version: null, path: null, loggedIn: null, desktop: false, detail: 'Verificando…' };
  private remote: RemoteStatus = { running: false, folder: null, startedAt: null, note: '' };
  private remoteProc: ChildProcess | null = null; private blocker: number | null = null;
  private paused: 'user' | 'lock' | null = null;
  private online = true; private context: string | null = null; private booting = true;
  private flash: { state: AvatarState; detail: string } | null = null; private flashTimer?: NodeJS.Timeout; private pushTimer?: NodeJS.Timeout;
  private timers: NodeJS.Timeout[] = [];
  private work: string;

  constructor(private ui: Ui, private dataDir: string, resources: { guardWorker: string }) {
    this.log = new Logger(path.join(dataDir, 'logs', 'nexus.log'));
    const db = path.join(dataDir, 'nexus.db');
    try { this.store = new Store(db); }
    catch (e) {
      // Banco corrompido: guarda uma cópia e recomeça, em vez de impedir o app de abrir.
      this.log.error('Banco de dados ilegível; cópia preservada', e);
      const stamp = Date.now();
      for (const s of ['', '-wal', '-shm']) if (fs.existsSync(db + s)) fs.renameSync(db + s, `${db}.danificado-${stamp}${s}`);
      this.store = new Store(db);
    }
    this.work = path.join(dataDir, 'conversa'); fs.mkdirSync(this.work, { recursive: true });
    const test = !app.isPackaged ? process.env.NEXUS_TEST_HOME : undefined, claudeDir = test ? path.join(test, '.claude') : process.env.CLAUDE_CONFIG_DIR || path.join(app.getPath('home'), '.claude');
    this.settingsFile = path.join(claudeDir, 'settings.json');
    this.chatsFile = path.join(dataDir, 'chats-importados.json');
    // O módulo de voz saiu na 0.5. São arquivos baixados pelo próprio Nexus, cerca de 200 MB, que não servem para mais nada.
    void fs.promises.rm(path.join(dataDir, 'voz'), { recursive: true, force: true }).catch((e) => this.log.warn('Módulo de voz antigo: ' + String(e)));
    this.studio = new Studio({ log: this.log, worker: resources.guardWorker, page: ui.page, prefs: ui.prefs, changed: () => this.changed(), hideFace: ui.hideFace, showFace: ui.showFace, stopKey: ui.stopKey });
    this.notices = new Notices(path.join(dataDir, 'avisos'), (n) => void this.onNotice(n));
    this.updater = new Updater({ log: this.log, changed: () => this.changed(), ready: (v) => this.notify('Atualização pronta', `A versão ${v} entra sozinha quando você se afastar.`, 'ajustes'), auto: () => this.store.settings().autoUpdate,
      // Na tela de senha não há ninguém usando.
      quiet: () => (this.paused === 'lock' || powerMonitor.getSystemIdleTime() > 120) && !this.busyNow() && !this.orders.busy && !this.studio.busy,
      get: (k) => this.store.meta(k) || null, set: (k, v) => this.store.setMeta(k, v),
      before: async (v) => { this.store.setMeta('volta', JSON.stringify({ at: Date.now(), from: app.getVersion(), to: v, paused: this.paused === 'user', guard: this.orders.guard.on ? this.orders.words : null })); await this.studio.halt('o Nexus foi atualizado'); await leaveRescue(rescueScript(process.execPath, process.pid)); } });
    this.queue = new TaskQueue({ onFault: (e) => this.log.error('Falha interna em uma tarefa', e),
      isFree: () => this.store.settings().freeMode, isFull: () => this.store.settings().fullControl,
      prepare: createPreparer({ store: this.store, pickedFiles: this.picked, full: () => this.store.settings().fullControl, free: () => (this.store.settings().freeMode ? { apps: this.installed, folders: [...this.folders, ...this.openDrives()] } : { apps: [], folders: [] }), platform: {
        capture: (op) => this.studio.capture(op), record: (op) => this.studio.record(op), recordStop: () => this.studio.recordStop(), effect: (op) => this.studio.effect(op), effectStop: () => this.studio.effectStop(), lockInput: (op) => this.studio.lock(op), unlockInput: () => this.studio.unlock(),
        terminal: (command, minutes, signal) => runCommand(command, app.getPath('home'), minutes, signal),
        launch: (target) => this.lifted && !target.startsWith(START_APP) ? asUser(target) : new Promise((ok, no) => { const menu = target.startsWith(START_APP), exe = menu ? path.join(process.env.SystemRoot ?? 'C:\\Windows', 'explorer.exe') : target; const c = spawn(exe, menu ? [target] : [], { detached: true, stdio: 'ignore', shell: false, cwd: path.dirname(exe) }); c.once('error', (e) => no(new Error(`O Windows não abriu o programa (${(e as NodeJS.ErrnoException).code ?? e.message}).`))); c.once('spawn', () => { c.unref(); ok(); }); }),
        openFile: async (p) => { if (this.lifted) return asUser(p); const e = await shell.openPath(p); if (e) throw new Error(e); },
        listWindows: async () => native.listWindows(), focusWindow: async (t) => native.focusWindow(t),
        openClaude: (t) => this.openClaude(t), openUrl: (u) => this.openUrl(u), startGuard: () => this.orders.guardHere(),
        closeWindows: async (t) => native.closeWindows(t), showWindow: async (t, s) => native.showWindow(t, s), media: async (k, n) => input.media(k, n), power: (a) => this.power(a),
        openSettings: async (p) => { if (process.platform !== 'win32') throw new Error('As configurações do Windows só existem no Windows.'); await shell.openExternal('ms-settings:' + SETTINGS[p]); }, trash: (p) => shell.trashItem(p),
      } }),
      approve: (t, signal) => new Promise((resolve) => {
        const done = (ok: boolean) => { this.approvals.delete(t.id); resolve(ok); };
        this.approvals.set(t.id, done); signal.addEventListener('abort', () => done(false), { once: true });
        this.notify('Aprovação necessária', t.title); this.ui.openPanel('tarefas');
      }),
      isPaused: () => this.paused !== null,
      onChange: (t) => this.onTask(t),
    });
    this.orders = new Orders(resources.guardWorker, { log: this.log, queue: this.queue, stage: ui.stage, phone: () => this.central.status.phase === 'ready' && this.online, settings: () => this.store.settings(), paused: () => this.paused, apps: () => this.allApps(), folders: () => this.allFolders(), act: (op) => this.act(op, 'claude', op.op === 'terminal' || /^(screen|record|effect|input)\./.test(op.op)), show: (a, x, t, ms) => this.show(a, x, t, ms), speak: (t) => this.speak(t), changed: () => this.changed(),
      news: () => (this.updater.status.phase === 'ready' ? this.updater.status.version : null), update: () => this.updater.now(),
      extra: () => `Nexus ${app.getVersion()}${this.back ? `. ${this.back}` : ''}. Atualizações: ${this.store.settings().autoUpdate ? '' : 'automáticas desligadas. '}${this.updater.status.detail}${this.updater.status.phase === 'ready' && this.busyNow() ? ' Antes ela espera o que está em andamento: uma tarefa, uma aprovação ou a sessão de Programar pelo celular. Para instalar já, use nexus_atualizar.' : ''} ` + (this.alerts.length ? `Avisos do Claude Code: ${this.alerts.slice(0, 5).map((a) => `${a.project} (${a.kind === 'permission' ? 'pede permissão' : a.kind === 'question' ? 'fez uma pergunta' : 'terminou'})`).join(', ')}.` : '') });
    this.central = new Central({ folder: path.join(test ? dataDir : app.getPath('documents'), 'Nexus'), dataDir, version: app.getVersion(), hands: this.orders, log: this.log, claude: () => this.claude, refresh: () => this.refreshClaude(), full: () => this.store.settings().fullControl, online: () => this.online, get: (k) => this.store.meta(k) || null, set: (k, v) => this.store.setMeta(k, v), changed: () => this.changed(), onOrder: () => { this.orders.lastOrder = Date.now(); } });
    if (process.platform === 'win32') { this.tabs = new Tabs({ open: openTabHelper, warn: (s) => this.log.warn(s) }); if (!this.store.settings().economy) this.tabs.warm(); }
    if (process.platform === 'win32' && !this.store.meta('semeado')) {
      const sys = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32');
      for (const [n, f] of [['Bloco de Notas', 'notepad.exe'], ['Calculadora', 'calc.exe']] as const) if (fs.existsSync(path.join(sys, f))) this.store.addApp(n, path.join(sys, f));
      this.store.setMeta('semeado', '1');
    }
    this.timers.push(setInterval(() => this.tick(), 4000));
    if (process.platform === 'win32' || process.env.NEXUS_TEST_HOME) for (const k of ['downloads', 'documents', 'desktop', 'pictures', 'videos', 'music'] as const) { try { const f = app.getPath(k); if (fs.existsSync(f) && !blockedFolderReason(f)) this.folders.push(f); } catch { /* pasta que não existe neste usuário */ } }
    this.tick(); void this.refreshClaude().then(() => { if (this.store.settings().remoteOrders) { this.syncPower(); void this.central.start(); } }); void this.refreshApps();
    this.countOld(); void this.refreshDrives(); this.timers.push(setInterval(() => void this.refreshApps(), 30 * 60_000));
    // A pasta de avisos também serve de sinal para o Claude Code: sem ela, o aviso não faz nada.
    this.store.setSettings({ claudeNotices: hasHooks(this.settingsFile) }); if (this.store.settings().claudeNotices) this.notices.start();
    if (app.isPackaged && process.platform === 'win32') this.updater.start((require('electron-updater') as typeof import('electron-updater')).autoUpdater, app.getVersion()); this.greet(); this.comeBack();
    setTimeout(() => { this.booting = false; this.changed(); }, 900);
    this.log.info(`Iniciado ${app.getVersion()} em ${process.platform} ${process.arch}${native.isAdmin() ? ' como administrador' : ''}`); const nf = native.loadFailure(); if (nf) this.log.error('A ligação com o Windows não carregou: ' + nf);
  }
  private chatsFile: string;

  dispose() { this.orders.halt('quit'); this.central.stop(); this.timers.forEach(clearInterval); clearTimeout(this.pushTimer); clearTimeout(this.flashTimer); this.studio.dispose(); this.tabs?.stop(); this.queue.cancelAll(); this.notices.stop(); this.updater.stop(); clearTimeout(this.doingTimer); if (this.blocker !== null) powerSaveBlocker.stop(this.blocker); this.log.info('Encerrado'); this.store.close(); }

  private tick() {
    const online = !app.isPackaged && process.env.NEXUS_TEST_OFFLINE ? false : net.isOnline();
    let ctx: string | null = null;
    if (this.store.settings().contextEnabled && !this.paused) {
      try { const f = native.foregroundApp()?.toLowerCase(); ctx = f ? this.store.apps().find((a) => path.win32.basename(a.path).toLowerCase() === f)?.name ?? null : null; } catch (e) { this.log.warn('Contexto indisponível: ' + String(e)); }
    }
    if (online !== this.online || ctx !== this.context) { this.online = online; this.context = ctx; this.changed(); }
  }

  state(): AppState {
    const [avatar, avatarDetail] = this.avatar();
    return { version: app.getVersion(), avatar, avatarDetail, paused: this.paused !== null, pauseReason: this.paused, online: this.online, settings: this.store.settings(), tasks: this.queue.list(), apps: this.allApps(), folders: this.allFolders(), routines: this.store.routines(), claude: this.claude, remote: this.remote, studio: this.studio.status(), context: this.context, platform: process.platform,
      activity: this.doing?.act ?? 'none', activityText: this.doing?.text ?? '', update: this.updater.status, alerts: this.alerts, central: this.central.status, guard: this.orders.guard, control: this.orders.control?.until ?? null, old: this.old, setupDone: this.store.meta('preparado') === '1', ownFolders: this.store.folders(), admin: native.isAdmin() };
  }
  private allApps() { return this.store.settings().freeMode ? [...this.store.apps(), ...this.installed] : this.store.apps(); }
  private allFolders() { return this.store.settings().freeMode ? [...new Set([...this.store.folders(), ...this.folders, ...this.openDrives()])] : this.store.folders(); }
  /** O que ele abre não pode herdar o administrador. Fora do aplicativo instalado, quem testa já roda com privilégio e isso não se aplica. */
  private get lifted() { return app.isPackaged && native.isAdmin(); }
  private busyNow() { return this.remote.running || this.approvals.size > 0 || this.queue.list().some((t) => !t.finishedAt); }
  /** Livre para passear: nada em andamento e ninguém falando com ele. */
  get isIdle() { return !this.paused && !this.booting && !this.doing && !this.speaking && !this.flash && !this.queue.list().some((t) => !t.finishedAt); }
  /** No controle total, os discos inteiros contam como liberados. */
  private openDrives() { return this.store.settings().fullControl ? this.drives : []; }
  private async refreshDrives() { if (process.platform !== 'win32') { this.drives = process.env.NEXUS_TEST_HOME ? ['/'] : []; return; } const l = await Promise.all([...'CDEFGHIJKLMNOPQRSTUVWXYZ'].map(async (c) => { const d = `${c}:\\`; return (await fs.promises.access(d).then(() => true, () => false)) ? d : ''; })); this.drives = l.filter(Boolean); this.changed(); }
  /** O que sobrou da Conversa, da memória e dos chats importados. */
  private old = 0; private countOld() { try { this.old = this.store.oldCount() + (fs.existsSync(this.chatsFile) ? 1 : 0); } catch (e) { this.log.warn('Dados antigos: ' + String(e)); } }
  private retries = 0;
  private async refreshApps() { if (process.platform !== 'win32') return; try { this.installed = await startApps(); this.changed(); } catch (e) { this.log.warn('Lista de programas: ' + (e instanceof Error ? e.message : String(e))); if (!this.installed.length && this.retries++ < 5) this.timers.push(setTimeout(() => void this.refreshApps(), 60_000)); } }
  /** Mostra com as mãos o que está sendo feito, mesmo quando a ação termina em um instante. */
  private show(act: Activity, text: string, title: string, ms = 3200) { this.doing = { act, text, title, until: Date.now() + ms }; clearTimeout(this.doingTimer); this.doingTimer = setTimeout(() => { this.doing = null; this.changed(); }, ms); this.changed(); }
  private avatar(): [AvatarState, string] {
    if (this.booting) return ['starting', 'Iniciando'];
    if (this.paused) return ['paused', this.paused === 'lock' ? 'Pausado: sessão bloqueada' : 'Pausado'];
    const tasks = this.queue.list();
    const wait = tasks.find((t) => t.status === 'approval'); if (wait) return ['approval', 'Esperando sua aprovação'];
    const run = tasks.find((t) => t.status === 'running'); if (run) return ['working', run.title];
    if (this.doing) return ['working', this.doing.title];
    if (this.orders.guard.countdown) return ['approval', `De guarda em ${this.orders.guard.countdown}. Clique em mim para desistir`];
    if (this.orders.control) return ['working', 'Seguindo suas ordens do celular'];
    if (this.flash) return [this.flash.state, this.flash.detail];
    if (this.orders.guard.on) return ['working', 'De guarda: mouse e teclado travados'];
    if (!this.online) return ['offline', 'Sem internet. Tarefas locais funcionam'];
    return ['idle', 'Pronto'];
  }
  /** Junta mudanças próximas em um envio só. */
  changed() { if (this.pushTimer) return; this.pushTimer = setTimeout(() => { this.pushTimer = undefined; this.ui.push({ type: 'state', state: this.state() }); }, 40); }
  private flashState(state: AvatarState, detail: string) { this.flash = { state, detail }; clearTimeout(this.flashTimer); this.flashTimer = setTimeout(() => { this.flash = null; this.changed(); }, 4500); this.changed(); }
  private notify(title: string, body: string, go: string | (() => void) = 'tarefas') {
    if (!this.store.settings().notifications || !Notification.isSupported()) return;
    const n = new Notification({ title, body }); n.on('click', () => (typeof go === 'string' ? this.ui.openPanel(go) : go())); this.live.add(n); n.on('close', () => this.live.delete(n)); if (this.live.size > 20) this.live.clear(); n.show();
  }
  /** Sem esta referência o aviso pode ser descartado antes do clique. */
  private live = new Set<Notification>();
  private onTask(t: TaskView) {
    if (t.finishedAt) {
      this.store.addHistory(t); this.log.info(`Tarefa ${t.op} (${t.origin}): ${t.status}${t.error ? ' - ' + t.error : ''}`);
      if (t.status === 'done') { this.flashState('done', `Concluído: ${t.title}`); if (t.startedAt && t.finishedAt - t.startedAt > 3000 || t.risk === 'high') if (t.op !== 'terminal') this.notify('Tarefa concluída', t.result ?? t.title); }
      if (t.status === 'failed') { this.flashState('error', t.error ?? 'A tarefa falhou'); if (t.op !== 'terminal') this.notify('A tarefa falhou', t.error ?? t.title); }
    }
    this.changed();
  }
  submit(op: Operation, origin: Origin, now = false) { return this.queue.submit(op, origin, describe(op, this.allApps()), now); }
  private act(op: Operation, origin: Origin, now = false) {
    const t = this.submit(op, origin, now); if (t.status === 'denied') return t;
    const kind: Activity = op.op === 'web.search' ? 'search' : op.op.startsWith('folder.') || op.op.startsWith('file.') || op.op === 'document.create' ? 'files' : op.op.startsWith('window.') || op.op === 'guard.start' || op.op === 'terminal' || /^(screen|record|effect|input)\./.test(op.op) ? 'screen' : 'tabs'; this.show(kind, op.op === 'web.search' ? op.query : '', t.title, op.op === 'claude.open' ? 1200 : 2400); return t;
  }

  setPaused(on: boolean, reason: 'user' | 'lock') {
    // De guarda, quem está na frente do computador não manda em nada.
    if (reason === 'user' && this.orders.guard.on) return;
    if (on) { if (this.paused === 'user') return; this.paused = reason; this.queue.cancelAll(); this.orders.halt(reason); void this.studio.halt(reason === 'lock' ? 'o Windows foi bloqueado' : 'o Nexus foi pausado'); }
    // Desbloquear a sessão não desfaz uma pausa escolhida pela pessoa.
    else { if (reason === 'lock' && this.paused !== 'lock') return; this.paused = null; }
    this.log.info(this.paused ? `Pausado (${this.paused})` : 'Retomado'); this.changed();
  }
  get isPaused() { return this.paused !== null; }

  async refreshClaude() {
    const file = (!app.isPackaged && process.env.NEXUS_TEST_CLAUDE) || findClaude();
    const p = await probe(file).catch(() => ({ version: null, loggedIn: null }));
    const desktop = !!app.getApplicationNameForProtocol('claude://');
    this.claude = { installed: !!file && !!p.version, version: p.version, path: file, loggedIn: p.loggedIn, desktop,
      detail: !file ? 'O Claude Code não está instalado.' : !p.version ? 'O Claude Code foi encontrado, mas não respondeu.' : p.loggedIn ? `Claude Code ${p.version}, conectado.` : `Claude Code ${p.version}, sem login.` };
    this.changed(); return this.claude;
  }
  private async openUrl(u: string) { if (!/^https:\/\//.test(u)) throw new Error('Só abro endereços https.'); if (this.lifted) return urlAsUser(this.dataDir, u); await shell.openExternal(u); }
  /** Volta para a aba do Claude que já está aberta; só cria uma nova se não achar nenhuma. */
  private async openClaude(t: 'tab' | 'chat' | 'code' | 'desktop'): Promise<string> {
    if (t === 'desktop') {
      const w = native.focusApp(/^claude\.exe$/i, /./); if (w) return 'Voltei para o Claude Desktop, que já estava aberto.';
      if (!app.getApplicationNameForProtocol('claude://')) throw new Error('O Claude Desktop não foi encontrado neste computador.');
      await shell.openExternal(t === 'desktop' ? 'claude://claude.ai/new' : 'claude://code/new'); return 'Claude Desktop aberto.';
    }
    if (process.platform === 'win32') {
      const back = 'Voltei para a aba do Claude que já estava aberta.', t0 = Date.now();
      try {
        if (native.focusClaudeWindow(t)) { this.log.info(`Aba do Claude (${t}) já à vista, em ${Date.now() - t0} ms`); return back; }
        const r = await this.tabs!.find(t); this.log.info(`Busca de aba (${t}): ${r.hit ? 'achou' : r.tabs === null ? 'sem resposta a tempo' : `não achou em ${r.tabs} abas`}, em ${Date.now() - t0} ms`);
        if (r.hit && (await r.hit.select())) { native.focusHandle(r.hit.hwnd); return back; }
      }
      catch (e) { this.log.warn('Busca de aba: ' + (e instanceof Error ? e.message : String(e))); }
      if (t === 'tab' && native.focusApp(/^claude\.exe$/i, /./)) return 'Voltei para o Claude Desktop, que já estava aberto.';
    }
    await this.openUrl(t === 'code' ? 'https://claude.ai/code' : 'https://claude.ai/new'); return 'Não achei uma aba do Claude aberta, então abri uma nova.';
  }
  /** Clique no avatar. */
  click() { if (this.orders.cancelCountdown()) { this.flashState('done', 'Guarda cancelada'); return; } const a = this.store.settings().clickAction; if (a === 'panel' || this.paused || this.approvals.size) this.ui.openPanel(this.approvals.size ? 'tarefas' : undefined); else this.act({ op: 'claude.open', target: a }, 'user', true); }
  /** O cursor chegou no avatar: adianta o que o clique vai precisar. */
  near() { if (!this.paused && this.store.settings().clickAction === 'tab') this.tabs?.look(); }
  private async power(a: 'lock' | 'sleep' | 'shutdown' | 'restart' | 'cancel') {
    if (process.platform !== 'win32') throw new Error('Isso funciona somente no Windows.'); if (a === 'lock' || a === 'sleep') return native.lockOrSleep(a);
    const r = await run(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'shutdown.exe'), a === 'cancel' ? ['/a'] : [a === 'restart' ? '/r' : '/s', '/t', '30']);
    if (r.code !== 0) throw new Error(a === 'cancel' ? 'Não havia desligamento marcado.' : 'O Windows recusou. Pode já haver um desligamento marcado.');
  }

  speak(text: string) { this.ui.push({ type: 'speak', text }); }
  private onSpeaking(on: boolean) { if (on === this.speaking) return; this.speaking = on; this.changed(); }

  // ---------- avisos do Claude Code ----------
  private async sessionPid(session: string): Promise<number | null> {
    if (!this.claude.path || !/^[0-9a-f-]{36}$/i.test(session)) return null; const r = await run(this.claude.path, ['agents', '--json', '--all'], 12_000);
    try { const e = (JSON.parse(r.out) as { sessionId?: string; pid?: number }[]).find((x) => x.sessionId === session); return typeof e?.pid === 'number' ? e.pid : null; } catch { return null; }
  }
  private async onNotice(n: Notice) {
    const pid = await this.sessionPid(n.session); let front = false; try { front = pid !== null && native.processInFront(pid); } catch { /* sem acesso às janelas */ }
    // Quem está olhando para a sessão já viu que ela terminou.
    if (n.kind === 'done' && front) return;
    const a: Alert = { ...n, id: randomUUID(), at: Date.now() }; this.alerts = [a, ...this.alerts.filter((x) => x.session !== n.session)].slice(0, 20);
    const title = n.kind === 'permission' ? `Permissão pedida em ${n.project}` : n.kind === 'question' ? `Pergunta em ${n.project}` : `Terminou em ${n.project}`;
    this.notify(title, n.what || (n.kind === 'done' ? 'A sessão concluiu a resposta.' : 'Abra a sessão para responder.'), () => void this.openAlert(a.id)); this.log.info(`Aviso ${n.kind}`);
    if (!this.paused) { this.flashState(n.kind === 'done' ? 'done' : 'approval', title); if (this.store.settings().speakReplies && n.kind !== 'done') this.speak(`${title}. Quer ${n.what.split(':')[0]}.`); } this.changed();
  }
  private async openAlert(id: string) {
    const a = this.alerts.find((x) => x.id === id); if (!a) return; this.alerts = this.alerts.filter((x) => x !== a); this.changed();
    const pid = await this.sessionPid(a.session); if (pid !== null && native.focusProcess(pid)) return;
    if (native.focusApp(/^(claude|windowsterminal|code|cursor)\.exe$/i, new RegExp(a.project.replace(/[^\w ]/g, '.') + '|claude', 'i'))) return;
    this.flashState('error', 'Não achei a janela dessa sessão'); this.notify('Sessão não encontrada', `A janela de ${a.project} pode ter sido fechada.`);
  }

  /** Conta o que mudou na primeira abertura depois de uma atualização. */
  private greet() { const before = this.store.meta('versao'), v = app.getVersion(); if (before === v) return; this.store.setMeta('versao', v); if (!before && !this.store.meta('visto')) return; const n = (news as { versao: string; itens: string[] }[]).find((x) => x.versao === v); if (!n) return; setTimeout(() => this.notify(`Fui atualizado para a ${v}`, n.itens[0] ?? '', 'ajustes'), 6000); }

  private back = '';
  /** Depois de uma atualização, tudo volta como estava: a pausa e a guarda. */
  private comeBack() {
    const raw = this.store.meta('volta'); if (!raw) return; this.store.setMeta('volta', ''); let b: { at: number; from: string; to: string; paused: boolean; guard: string | null }; try { b = JSON.parse(raw) as typeof b; } catch { return; } if (Date.now() - b.at > 30 * 60_000) return;
    const now = app.getVersion(), at = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); this.back = now === b.from ? `A atualização para a ${b.to} falhou às ${at} e o Nexus voltou com a versão que tinha` : `Atualizado da ${b.from} para a ${now} às ${at}`; this.log.info(this.back);
    if (b.paused) { this.setPaused(true, 'user'); return; } if (b.guard === null) return;
    // Com o Windows na tela de senha, a guarda espera alguém entrar.
    const words = b.guard; let busy = false; const t = setInterval(() => { if (this.orders.guard.on || this.paused === 'user') { clearInterval(t); return; } if (busy || this.paused) return; busy = true; this.orders.guardStart(words).then(() => this.log.info('A guarda voltou depois da atualização'), (e) => this.log.warn('Guarda: ' + String(e))).finally(() => { busy = false; }); }, 1500); this.timers.push(t);
  }

  /** Ctrl+Alt+Espaço: larga o mouse, tira o efeito, solta a trava, encerra os comandos e salva a gravação. */
  stopAll() { this.orders.controlEnd(); for (const t of this.queue.list()) if (t.op === 'terminal' && !t.finishedAt) this.queue.cancel(t.id); void this.studio.halt('você mandou interromper'); }
  private async pick(o: Electron.OpenDialogOptions) { const p = this.ui.panel(); const r = p ? await dialog.showOpenDialog(p, o) : await dialog.showOpenDialog(o); return r.canceled ? null : r.filePaths[0] ?? null; }
  private requireClaude() { if (!this.claude.path) throw new Error('O Claude Code não está instalado.'); return this.claude.path; }

  private handlers: Handlers = {
    'state.get': () => this.state(),
    'task.run': (op) => this.act(op, 'user').id,
    'task.cancel': (id) => this.queue.cancel(id),
    'approval.answer': ({ taskId, approve }) => { const f = this.approvals.get(taskId); if (!f) throw new Error('Esse pedido de aprovação já foi encerrado.'); f(approve); },
    'stop.all': () => this.stopAll(),
    'history.list': () => ({ tasks: this.store.history() }),
    'history.clear': () => this.store.clearHistory(),
    'settings.set': (p) => {
      this.store.setSettings(p);
      if (p.autoStart !== undefined && app.isPackaged) app.setLoginItemSettings({ openAtLogin: p.autoStart, name: 'ClaudeNexus' });
      if (p.contextEnabled !== undefined) this.tick();
      if (p.claudeNotices !== undefined) this.setNotices(p.claudeNotices);
      if (p.remoteHands === false) this.orders.controlEnd();
      this.syncPower(); this.ui.settingsChanged(); this.changed();
    },
    'full.set': async (on) => {
      const real = app.isPackaged && process.platform === 'win32', was = native.isAdmin();
      if (real) await (on ? grant(this.dataDir, process.execPath, was) : revoke(this.dataDir, was));
      this.store.setSettings(on ? { fullControl: true, freeMode: true, remoteHands: true, keepAwakeRemote: true } : { fullControl: false, fullPrivate: false });
      this.log.info(`Controle total ${on ? 'ligado' : 'desligado'}`); void this.refreshDrives(); this.syncPower(); this.ui.settingsChanged(); this.changed();
      // O privilégio é do processo inteiro: para ganhar ou largar, o Nexus reabre.
      if (real && on !== was) this.updater.hold();
      if (real && on !== was) setTimeout(() => this.ui.relaunch(on), 700); else this.central.restart();
    },
    'folder.add': async () => { const p = await this.pick({ title: 'Escolha a pasta que o Nexus pode organizar', properties: ['openDirectory'] }); if (!p) return null; const why = blockedFolderReason(p); if (why) throw new Error(why); this.store.addFolder(p); this.changed(); return p; },
    'folder.remove': (p) => { this.store.removeFolder(p); this.changed(); },
    'app.add': async () => { const p = await this.pick({ title: 'Escolha o programa que o Nexus pode abrir', properties: ['openFile'], filters: [{ name: 'Programas', extensions: ['exe'] }] }); if (!p) return null; const real = fs.realpathSync(p); const why = blockedAppReason(real); if (why) throw new Error(why); const a = this.store.addApp(path.basename(real).replace(/\.exe$/i, ''), real); this.changed(); return a.name; },
    'app.remove': (id) => { this.store.removeApp(id); this.changed(); },
    'file.pickOpen': async () => { const p = await this.pick({ title: 'Escolha o arquivo para abrir', properties: ['openFile'] }); if (!p) return null; this.picked.add(p); return this.submit({ op: 'file.open', path: p }, 'user').id; },
    'data.export': async () => { const p = this.ui.panel(); const o = { title: 'Exportar dados', defaultPath: 'nexus-dados.json', filters: [{ name: 'JSON', extensions: ['json'] }] }; const r = p ? await dialog.showSaveDialog(p, o) : await dialog.showSaveDialog(o); if (r.canceled || !r.filePath) return null; fs.writeFileSync(r.filePath, JSON.stringify(this.store.exportAll(), null, 2)); return r.filePath; },
    'routine.save': ({ name, operation }) => { this.store.saveRoutine(name, operation); this.changed(); },
    'routine.delete': (id) => { this.store.deleteRoutine(id); this.changed(); },
    'routine.run': (id) => { const r = this.store.routines().find((x) => x.id === id); if (!r) throw new Error('Rotina não encontrada.'); return this.submit(r.operation, 'user').id; },
    'claude.refresh': () => this.refreshClaude(),
    'claude.login': () => { openConsole(this.requireClaude(), 'login', this.work).once('exit', () => void this.refreshClaude()); },
    'remote.start': async () => {
      if (this.remote.running) throw new Error('O Remote Control já está aberto.');
      const exe = this.requireClaude(); const folder = await this.pick({ title: 'Escolha a pasta que ficará acessível pelo celular', properties: ['openDirectory'] }); if (!folder) return null;
      const why = blockedFolderReason(folder); if (why) throw new Error(why);
      const started = Date.now(); const c = (this.remoteProc = openConsole(exe, 'remote', folder));
      const end = (note: string) => { if (this.remoteProc !== c) return; this.remoteProc = null; this.remote = { running: false, folder, startedAt: null, note }; this.syncPower(); this.log.info('Remote Control encerrado'); this.changed(); };
      c.once('error', () => end('O console não abriu.'));
      c.once('exit', () => end(Date.now() - started < 8000 ? 'O Remote Control fechou logo após abrir. Confira se você está conectado com um plano compatível e se já abriu o Claude Code nessa pasta uma vez.' : 'A janela do Remote Control foi fechada.'));
      this.remote = { running: true, folder, startedAt: started, note: '' }; this.syncPower(); this.log.info('Remote Control aberto'); this.changed(); return folder;
    },
    'central.set': async (on) => {
      if (!on) { this.store.setSettings({ remoteOrders: false }); this.central.stop(); this.syncPower(); this.changed(); return; }
      this.requireClaude(); await this.refreshClaude();
      // Longe de casa, o computador precisa continuar acordado e o Nexus voltar sozinho depois de reiniciar.
      this.store.setSettings({ remoteOrders: true, keepAwakeRemote: true, autoStart: true }); if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: true, name: 'ClaudeNexus' }); this.syncPower(); await this.central.start(); this.changed();
    },
    'central.show': () => this.central.show(),
    'guard.cancel': () => { this.orders.cancelCountdown(); },
    'app.pause': (on) => this.setPaused(on, 'user'),
    'setup.all': () => {
      this.store.setMeta('preparado', '1'); const s: Partial<import('../shared/contract').Settings> = { freeMode: true, livingMode: true, notifications: true, autoUpdate: true, autoStart: true };
      this.store.setSettings(s); if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: true, name: 'ClaudeNexus' });
      this.ui.settingsChanged(); this.changed(); this.setNotices(true);
    },
    'setup.skip': () => { this.store.setMeta('preparado', '1'); this.changed(); },
    'update.check': () => this.updater.check(),
    'update.install': () => this.updater.install(),
    'old.clear': () => { this.store.clearOld(); fs.rmSync(this.chatsFile, { force: true }); this.countOld(); this.changed(); },
    'alert.open': (id) => this.openAlert(id),
    'alert.clear': () => { this.alerts = []; this.changed(); },
    'link.open': (k) => shell.openExternal(LINKS[k]),
    'ui.speaking': (v) => { this.ui.push({ type: 'viseme', ...v }); this.onSpeaking(v.on); },
  };
  private setNotices(on: boolean) { try { setHooks(this.settingsFile, on); } catch (e) { this.store.setSettings({ claudeNotices: hasHooks(this.settingsFile) }); throw e; } this.store.setSettings({ claudeNotices: on }); if (on) this.notices.start(); else this.notices.stop(); this.changed(); }
  private syncPower() {
    const s = this.store.settings(), want = (this.remote.running || s.remoteOrders) && s.keepAwakeRemote;
    if (want && this.blocker === null) this.blocker = powerSaveBlocker.start('prevent-app-suspension');
    if (!want && this.blocker !== null) { powerSaveBlocker.stop(this.blocker); this.blocker = null; }
  }

  /** Porta única do IPC: confere remetente, canal e formato antes de qualquer efeito. */
  async handle(e: IpcMainInvokeEvent, name: unknown, input: unknown): Promise<Reply> {
    const role = this.ui.role(e);
    if (!role || typeof name !== 'string' || !Object.hasOwn(REQUESTS, name)) { this.log.warn(`IPC recusado: ${String(name).slice(0, 40)}`); return { ok: false, error: 'Pedido recusado.' }; }
    if (role === 'avatar' && !(AVATAR_CHANNELS as readonly string[]).includes(name)) { this.log.warn(`IPC do avatar recusado: ${name}`); return { ok: false, error: 'Pedido recusado.' }; }
    const parsed = REQUESTS[name as RequestName].safeParse(input);
    if (!parsed.success) return { ok: false, error: 'Dados inválidos.' };
    try { return { ok: true, value: await (this.handlers[name as RequestName] as (i: unknown) => unknown)(parsed.data) }; }
    catch (err) { this.log.warn(`${name}: ${err instanceof Error ? err.message : String(err)}`); return { ok: false, error: err instanceof Error ? err.message : 'Falha inesperada.' }; }
  }
}
