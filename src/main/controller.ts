import { app, BrowserWindow, dialog, net, Notification, powerSaveBlocker, shell, type IpcMainInvokeEvent } from 'electron';
import { randomUUID } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { AVATAR_CHANNELS, REQUESTS, type AppState, type AvatarState, type ChatMessage, type ClaudeStatus, type Operation, type Origin, type Pushed, type Reply, type RemoteStatus, type RequestInput, type RequestName, type TaskView } from '../shared/contract';
import { ask, ClaudeError, findClaude, parseProposal, probe, taskPrompt } from '../core/claude';
import { Logger } from '../core/log';
import { createPreparer, describe } from '../core/ops';
import { blockedAppReason, blockedFolderReason } from '../core/paths';
import { TaskQueue } from '../core/queue';
import { Store } from '../core/store';
import * as native from './native';
import { openConsole } from './console';
import { Voice } from './voice';

export interface Ui { push: (m: Pushed) => void; openPanel: (section?: string) => void; panel: () => BrowserWindow | null; role: (e: IpcMainInvokeEvent) => 'avatar' | 'panel' | null; settingsChanged: () => void }
const LINKS = {
  'claude-code': 'https://code.claude.com/docs/en/setup', 'claude-desktop': 'https://claude.com/download',
  'remote-docs': 'https://code.claude.com/docs/en/remote-control', mobile: 'https://code.claude.com/docs/en/mobile',
} as const;
type Handlers = { [K in RequestName]: (input: RequestInput<K>) => unknown };

export class Controller {
  readonly store: Store; readonly log: Logger; readonly queue: TaskQueue; readonly voice: Voice;
  private approvals = new Map<string, (ok: boolean) => void>();
  private picked = new Set<string>();
  private chatAbort: AbortController | null = null;
  private session: string | null = null;
  private claude: ClaudeStatus = { installed: false, version: null, path: null, loggedIn: null, desktop: false, detail: 'Verificando…' };
  private remote: RemoteStatus = { running: false, folder: null, startedAt: null, note: '' };
  private remoteProc: ChildProcess | null = null; private blocker: number | null = null;
  private paused: 'user' | 'lock' | null = null;
  private online = true; private context: string | null = null; private listening = false; private booting = true;
  private flash: { state: AvatarState; detail: string } | null = null; private flashTimer?: NodeJS.Timeout; private pushTimer?: NodeJS.Timeout;
  private timers: NodeJS.Timeout[] = [];
  private work: string;

  constructor(private ui: Ui, dataDir: string, resources: { extension: string; voiceWorker: string }) {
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
    this.extension = resources.extension;
    this.voice = new Voice(path.join(dataDir, 'voz'), resources.voiceWorker, () => this.changed());
    this.queue = new TaskQueue({
      prepare: createPreparer({ store: this.store, pickedFiles: this.picked, platform: {
        launch: (exe) => new Promise((ok, no) => { const c = spawn(exe, [], { detached: true, stdio: 'ignore', shell: false, cwd: path.dirname(exe) }); c.once('error', (e) => no(new Error(`O Windows não abriu o programa (${(e as NodeJS.ErrnoException).code ?? e.message}).`))); c.once('spawn', () => { c.unref(); ok(); }); }),
        openFile: async (p) => { const e = await shell.openPath(p); if (e) throw new Error(e); },
        listWindows: async () => native.listWindows(), focusWindow: async (t) => native.focusWindow(t),
        openClaude: (t) => this.openClaude(t),
      } }),
      approve: (t, signal) => new Promise((resolve) => {
        const done = (ok: boolean) => { this.approvals.delete(t.id); resolve(ok); };
        this.approvals.set(t.id, done); signal.addEventListener('abort', () => done(false), { once: true });
        this.notify('Aprovação necessária', t.title); this.ui.openPanel('tarefas');
      }),
      isPaused: () => this.paused !== null,
      onChange: (t) => this.onTask(t),
    });
    if (process.platform === 'win32' && !this.store.meta('semeado')) {
      const sys = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32');
      for (const [n, f] of [['Bloco de Notas', 'notepad.exe'], ['Calculadora', 'calc.exe']] as const) if (fs.existsSync(path.join(sys, f))) this.store.addApp(n, path.join(sys, f));
      this.store.setMeta('semeado', '1');
    }
    this.timers.push(setInterval(() => this.tick(), 4000));
    this.tick(); void this.refreshClaude();
    setTimeout(() => { this.booting = false; this.changed(); }, 2600);
    this.log.info(`Iniciado ${app.getVersion()} em ${process.platform} ${process.arch}`);
  }
  private extension: string;

  dispose() { this.timers.forEach(clearInterval); clearTimeout(this.pushTimer); clearTimeout(this.flashTimer); this.chatAbort?.abort(); this.queue.cancelAll(); this.voice.stop(); if (this.blocker !== null) powerSaveBlocker.stop(this.blocker); this.log.info('Encerrado'); this.store.close(); }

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
    return { version: app.getVersion(), avatar, avatarDetail, paused: this.paused !== null, pauseReason: this.paused, online: this.online, settings: this.store.settings(), tasks: this.queue.list(), apps: this.store.apps(), folders: this.store.folders(), routines: this.store.routines(), claude: this.claude, remote: this.remote, voice: this.voice.status(), context: this.context, platform: process.platform, chatBusy: this.chatAbort !== null };
  }
  private avatar(): [AvatarState, string] {
    if (this.booting) return ['starting', 'Iniciando'];
    if (this.paused) return ['paused', this.paused === 'lock' ? 'Pausado: sessão bloqueada' : 'Pausado'];
    const tasks = this.queue.list();
    const wait = tasks.find((t) => t.status === 'approval'); if (wait) return ['approval', 'Esperando sua aprovação'];
    if (this.listening) return ['listening', 'Ouvindo'];
    const run = tasks.find((t) => t.status === 'running'); if (run) return ['working', run.title];
    if (this.chatAbort) return ['thinking', 'Pensando'];
    if (this.flash) return [this.flash.state, this.flash.detail];
    if (!this.online) return ['offline', 'Sem internet. Tarefas locais funcionam'];
    return ['idle', 'Pronto'];
  }
  /** Junta mudanças próximas em um envio só. */
  changed() { if (this.pushTimer) return; this.pushTimer = setTimeout(() => { this.pushTimer = undefined; this.ui.push({ type: 'state', state: this.state() }); }, 40); }
  private flashState(state: AvatarState, detail: string) { this.flash = { state, detail }; clearTimeout(this.flashTimer); this.flashTimer = setTimeout(() => { this.flash = null; this.changed(); }, 4500); this.changed(); }
  private notify(title: string, body: string) {
    if (!this.store.settings().notifications || !Notification.isSupported()) return;
    const n = new Notification({ title, body }); n.on('click', () => this.ui.openPanel('tarefas')); n.show();
  }
  private onTask(t: TaskView) {
    if (t.finishedAt) {
      this.store.addHistory(t); this.log.info(`Tarefa ${t.op} (${t.origin}): ${t.status}${t.error ? ' - ' + t.error : ''}`);
      if (t.status === 'done') { this.flashState('done', `Concluído: ${t.title}`); if (t.startedAt && t.finishedAt - t.startedAt > 3000 || t.risk === 'high') this.notify('Tarefa concluída', t.result ?? t.title); }
      if (t.status === 'failed') { this.flashState('error', t.error ?? 'A tarefa falhou'); this.notify('A tarefa falhou', t.error ?? t.title); }
    }
    this.changed();
  }
  submit(op: Operation, origin: Origin) { return this.queue.submit(op, origin, describe(op, this.store)); }

  setPaused(on: boolean, reason: 'user' | 'lock') {
    if (on) { if (this.paused === 'user') return; this.paused = reason; this.listening = false; this.chatAbort?.abort(); this.queue.cancelAll(); }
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
  private async openClaude(t: 'tab' | 'desktop'): Promise<string> {
    if (t === 'desktop') {
      if (!app.getApplicationNameForProtocol('claude://')) throw new Error('O Claude Desktop não foi encontrado neste computador.');
      await shell.openExternal('claude://code/new'); return 'Claude Desktop aberto.';
    }
    await shell.openExternal('https://claude.ai/#nexus-focus'); return 'Claude aberto no navegador.';
  }
  /** Clique no avatar. */
  click() { const a = this.store.settings().clickAction; if (a === 'panel' || this.paused || this.approvals.size) this.ui.openPanel(this.approvals.size ? 'tarefas' : undefined); else this.submit({ op: 'claude.open', target: a }, 'user'); }

  private say(role: ChatMessage['role'], text: string, taskIds?: string[]) { const m: ChatMessage = { id: randomUUID(), role, text, at: Date.now(), ...(taskIds?.length ? { taskIds } : {}) }; this.store.addChat(m); this.ui.push({ type: 'chat.message', message: m }); return m; }
  private async chat(text: string, mode: 'talk' | 'task') {
    if (this.chatAbort) throw new Error('Espere a resposta atual terminar ou interrompa-a.');
    if (this.paused) throw new Error('O Nexus está pausado. Retome para conversar.');
    if (!this.claude.installed || !this.claude.path) throw new Error('O Claude Code não está instalado. Veja como instalar em Ajustes.');
    this.say('user', text);
    const abort = (this.chatAbort = new AbortController()); this.changed();
    const s = this.store.settings(); const memory = s.memoryEnabled ? this.store.memory().slice(0, 15).map((m) => m.text.slice(0, 400)) : undefined;
    const live = randomUUID();
    try {
      const r = await ask({ file: this.claude.path, cwd: this.work, prompt: text, mode, signal: abort.signal, ...(memory ? { memory } : {}), resume: this.session,
        ...(mode === 'task' ? { system: taskPrompt({ apps: this.store.apps(), folders: this.store.folders() }) } : { onDelta: (t: string) => this.ui.push({ type: 'chat.delta', id: live, text: t }) }) });
      if (abort.signal.aborted) throw new ClaudeError('Resposta interrompida.', 'cancelled');
      if (mode === 'talk') { this.session = r.sessionId; this.say('claude', r.text); return; }
      const p = parseProposal(r.structured ?? r.text);
      if (!p) throw new Error('O Claude respondeu fora do formato esperado. Nada foi executado. Tente reformular.');
      const ids = p.operations.map((o) => this.submit(o, 'claude').id);
      this.say('claude', p.reply, ids);
      if (p.rejected) this.say('system', `${p.rejected} ${p.rejected === 1 ? 'operação proposta foi descartada' : 'operações propostas foram descartadas'} por não existir no Nexus.`);
    } catch (e) {
      const kind = e instanceof ClaudeError ? e.kind : 'other'; const msg = e instanceof Error ? e.message : String(e);
      this.say('system', msg); this.log.warn(`Conversa: ${kind}`);
      if (kind !== 'cancelled') this.flashState('error', msg);
      if (kind === 'login') void this.refreshClaude();
      if (this.session && kind === 'other') this.session = null;
    } finally { this.chatAbort = null; this.changed(); }
  }
  private async pick(o: Electron.OpenDialogOptions) { const p = this.ui.panel(); const r = p ? await dialog.showOpenDialog(p, o) : await dialog.showOpenDialog(o); return r.canceled ? null : r.filePaths[0] ?? null; }
  private requireClaude() { if (!this.claude.path) throw new Error('O Claude Code não está instalado.'); return this.claude.path; }

  private handlers: Handlers = {
    'state.get': () => this.state(),
    'task.run': (op) => this.submit(op, 'user').id,
    'task.cancel': (id) => this.queue.cancel(id),
    'approval.answer': ({ taskId, approve }) => { const f = this.approvals.get(taskId); if (!f) throw new Error('Esse pedido de aprovação já foi encerrado.'); f(approve); },
    'chat.send': ({ text, mode }) => { void this.chat(text, mode).catch((e) => { this.say('system', e instanceof Error ? e.message : String(e)); }); },
    'chat.stop': () => this.chatAbort?.abort(),
    'chat.reset': () => { this.chatAbort?.abort(); this.session = null; this.store.clearChat(); },
    'history.list': () => ({ tasks: this.store.history(), chat: this.store.chat() }),
    'history.clear': () => this.store.clearHistory(),
    'settings.set': (p) => {
      this.store.setSettings(p);
      if (p.autoStart !== undefined && app.isPackaged) app.setLoginItemSettings({ openAtLogin: p.autoStart, name: 'ClaudeNexus' });
      if (p.contextEnabled !== undefined) this.tick();
      this.syncPower(); this.ui.settingsChanged(); this.changed();
    },
    'folder.add': async () => { const p = await this.pick({ title: 'Escolha a pasta que o Nexus pode organizar', properties: ['openDirectory'] }); if (!p) return null; const why = blockedFolderReason(p); if (why) throw new Error(why); this.store.addFolder(p); this.changed(); return p; },
    'folder.remove': (p) => { this.store.removeFolder(p); this.changed(); },
    'app.add': async () => { const p = await this.pick({ title: 'Escolha o programa que o Nexus pode abrir', properties: ['openFile'], filters: [{ name: 'Programas', extensions: ['exe'] }] }); if (!p) return null; const real = fs.realpathSync(p); const why = blockedAppReason(real); if (why) throw new Error(why); const a = this.store.addApp(path.basename(real).replace(/\.exe$/i, ''), real); this.changed(); return a.name; },
    'app.remove': (id) => { this.store.removeApp(id); this.changed(); },
    'file.pickOpen': async () => { const p = await this.pick({ title: 'Escolha o arquivo para abrir', properties: ['openFile'] }); if (!p) return null; this.picked.add(p); return this.submit({ op: 'file.open', path: p }, 'user').id; },
    'memory.list': () => this.store.memory(),
    'memory.save': (m) => { if (!this.store.settings().memoryEnabled) throw new Error('A memória está desligada. Ligue-a antes de salvar.'); this.store.saveMemory(m); },
    'memory.delete': (id) => this.store.deleteMemory(id),
    'memory.clear': () => this.store.clearMemory(),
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
    'voice.install': () => this.voice.install(),
    'voice.cancel': () => this.voice.stop(),
    'voice.remove': () => this.voice.remove(),
    'voice.transcribe': ({ sampleRate, samples }) => { if (this.paused) throw new Error('O Nexus está pausado.'); return this.voice.transcribe(sampleRate, samples); },
    'app.pause': (on) => this.setPaused(on, 'user'),
    'app.openExtensionFolder': () => shell.openPath(this.extension),
    'link.open': (k) => shell.openExternal(LINKS[k]),
    'ui.listening': (on) => { this.listening = on && !this.paused; this.changed(); },
    'ui.speaking': (v) => this.ui.push({ type: 'viseme', ...v }),
  };
  private syncPower() {
    const want = this.remote.running && this.store.settings().keepAwakeRemote;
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
