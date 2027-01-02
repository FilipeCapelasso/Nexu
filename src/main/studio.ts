/** Estúdio: captura e grava a tela e o som, cobre a tela com efeitos e trava o mouse e o teclado com hora para acabar. */
import { app, BrowserWindow, desktopCapturer, ipcMain, powerSaveBlocker, type IpcMainEvent } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Operation, StudioStatus } from '../shared/contract';
import type { Logger } from '../core/log';
import { display, displays, fresh, grab, physical, save, stamp } from './eyes';
import { Guard } from './guard';
import * as input from './input';

type Op<K extends Operation['op']> = Extract<Operation, { op: K }>;
interface Deps { log: Logger; worker: string; page: (name: string) => string; prefs: () => Electron.WebPreferences; changed: () => void; /** O rosto some das imagens, mas continua na tela. */ hideFace: (on: boolean) => void; /** O rosto aparece com a marca de gravação. */ showFace: (on: boolean) => void; /** Mantém Ctrl+Alt+Espaço valendo. */ stopKey: () => void }
interface Tape { win: BrowserWindow; status: NonNullable<StudioStatus['recording']>; out: fs.WriteStream | null; size: number; timer?: NodeJS.Timeout; watch?: NodeJS.Timeout; blocker: number; started: (e: Error | null) => void; done: Promise<string>; finish: (why: string) => void; end: (failed: string) => void }
const SOUND = { pc: 'o som do computador', mic: 'o microfone', both: 'o som do computador e o microfone', none: '' } as const;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** Antes desta versão do Windows, esconder uma janela da captura a deixaria como um retângulo preto. */
const canHide = process.platform === 'win32' && Number(os.release().split('.')[2] ?? 0) >= 19041;
const span = (ms: number) => (ms < 60_000 ? `${Math.max(1, Math.round(ms / 1000))} s` : `${Math.floor(Math.round(ms / 1000) / 60)} min${Math.round(ms / 1000) % 60 ? ` ${Math.round(ms / 1000) % 60} s` : ''}`);
export class Studio {
  private tape: Tape | null = null; private fx: { kind: Op<'effect.start'>['kind']; until: number; wins: BrowserWindow[]; timer: NodeJS.Timeout; guard: Guard | null } | null = null; private held: { what: Op<'input.lock'>['what']; until: number; timer: NodeJS.Timeout; guard: Guard } | null = null; private ears = new Map<Electron.WebContents, (m: any) => void>();
  constructor(private d: Deps) { ipcMain.on('studio:tell', this.tell); ipcMain.on('studio:chunk', this.chunk); }
  private tell = (e: IpcMainEvent, m: unknown) => { if (m && typeof m === 'object') this.ears.get(e.sender)?.(m); };
  private chunk = (e: IpcMainEvent, b: unknown) => { const t = this.tape; if (!t || e.sender !== t.win.webContents || !(b instanceof Uint8Array) || !t.out) return; t.size += b.length; t.out.write(b); };
  /** Janelas do estúdio podem abrir a captura da tela e o microfone; nenhuma outra pode. */
  owns(c: Electron.WebContents | null) { return !!c && this.ears.has(c); }
  status(): StudioStatus { return { recording: this.tape?.out ? this.tape.status : null, effect: this.fx ? { kind: this.fx.kind, until: this.fx.until } : null, lock: this.held ? { what: this.held.what, until: this.held.until } : null }; }
  get busy() { return !!(this.tape || this.fx || this.held); }
  /** Há algo que Ctrl+Alt+Espaço precisa conseguir parar. */
  get covering() { return !!(this.fx || this.held); }
  private changed() { this.d.stopKey(); this.d.changed(); }
  private open(page: string, o: Electron.BrowserWindowConstructorOptions, hear: (m: any) => void) { const w = new BrowserWindow({ show: false, ...o, webPreferences: { ...this.d.prefs(), backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' } }), c = w.webContents; this.ears.set(c, hear); w.once('closed', () => this.ears.delete(c)); void w.loadURL(this.d.page(page)).catch(() => {}); return w; }

  // ---------- captura ----------
  async capture(op: Op<'screen.capture'>): Promise<string> {
    const hide = !op.face && canHide && !this.tape; if (hide) { this.d.hideFace(true); await wait(120); }
    try { const f = await save(path.join(app.getPath('pictures'), 'Nexus'), op.monitor, op.window); return `Salvei em ${f.join(' e ')}.`; } finally { if (hide) this.d.hideFace(false); }
  }

  // ---------- gravação ----------
  async record(op: Op<'record.start'>): Promise<string> {
    if (this.tape) throw new Error('Já estou gravando. Pare a gravação atual antes de começar outra.'); if (op.what === 'audio' && op.sound === 'none') throw new Error('Diga qual som gravar: o do computador, o microfone ou os dois.');
    const d = display(op.monitor), size = physical(d), all = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } }), source = (all.find((s) => s.display_id === String(d.id)) ?? all[0])?.id; if (!source) throw new Error('Não consegui ver a tela. Ela pode estar bloqueada ou desligada.'); if (this.tape) throw new Error('Já estou gravando.');
    const dir = path.join(app.getPath(op.what === 'screen' ? 'videos' : 'music'), 'Nexus'); fs.mkdirSync(dir, { recursive: true }); this.room(dir, 1);
    let finish!: Tape['finish'], text!: (s: string) => void; const done = new Promise<string>((ok) => (text = ok)); let asked = '';
    const first = new Promise<void>((ok, no) => {
      const started = (e: Error | null) => (e ? no(e) : ok());
      const win = this.open('studio', { width: 200, height: 120, skipTaskbar: true }, (m) => {
        if (m.type === 'loaded') win.webContents.send('studio:order', { type: 'start', what: op.what, sound: op.sound, source, ...size });
        else if (m.type === 'started') {
          const ext = /^video\/mp4/.test(m.mime) ? 'mp4' : /^audio\/mp4/.test(m.mime) ? 'm4a' : 'webm', file = fresh(dir, `${op.what === 'screen' ? 'Gravação' : 'Áudio'} ${stamp()}`, ext), now = Date.now();
          tape.out = fs.createWriteStream(file); tape.out.on('error', (e) => tape.finish(`o disco recusou o arquivo (${e.message})`)); tape.status = { ...tape.status, file, since: now, until: now + op.minutes * 60_000, note: String(m.note ?? '') };
          tape.timer = setTimeout(() => tape.finish(''), op.minutes * 60_000); tape.watch = setInterval(() => { try { this.room(dir, 0.5); } catch { tape.finish('o disco ficou quase cheio'); } }, 10_000);
          this.d.log.info(`Gravando ${op.what === 'screen' ? `${m.width} por ${m.height}` : 'áudio'} em ${m.mime}${m.note ? ` (${m.note})` : ''}`); this.d.showFace(true); this.changed(); started(null);
        } else if (m.type === 'failed') { tape.end(''); started(new Error(`A gravação não começou. ${String(m.error)}`)); } else if (m.type === 'stopped') tape.end(String(m.failed ?? ''));
      });
      finish = (why) => { asked ||= why; win.webContents.send('studio:order', { type: 'stop' }); setTimeout(() => tape.end('o gravador não respondeu a tempo'), 8000); };
      const end = (failed: string) => {
        if (this.tape !== tape) return; this.tape = null; clearTimeout(tape.timer); clearInterval(tape.watch); powerSaveBlocker.stop(tape.blocker); if (!win.isDestroyed()) win.destroy(); this.d.hideFace(false); this.d.showFace(false); const why = failed || asked, { file, since, note } = tape.status;
        if (!tape.out) { text('A gravação foi encerrada antes de começar.'); this.changed(); return; }
        tape.out.end(() => { const r = `${why ? `A gravação parou porque ${why}. O que já havia foi salvo` : 'Gravação salva'} em ${file} (${span(Date.now() - since)}, ${(tape.size / 1e6).toFixed(1).replace('.', ',')} MB)${note ? `. Ficou ${note}` : ''}.`; this.d.log.info(`Gravação encerrada, ${tape.size} bytes${why ? `: ${why}` : ''}`); this.last = r; text(r); this.changed(); });
      };
      const tape: Tape = (this.tape = { win, status: { what: op.what, sound: SOUND[op.sound], since: 0, until: 0, file: '', note: '' }, out: null, size: 0, blocker: powerSaveBlocker.start('prevent-display-sleep'), started, done, finish: (w) => finish(w), end });
      win.webContents.once('render-process-gone', () => { const was = tape.out; tape.end('o gravador caiu'); if (!was) started(new Error('O gravador caiu antes de começar.')); });
      setTimeout(() => { if (this.tape === tape && !tape.out) { tape.end(''); started(new Error('O Windows demorou demais para abrir a gravação.')); } }, 20_000);
      if (!op.face && canHide) this.d.hideFace(true);
    });
    await first; const s = (this.tape as Tape | null)?.status; return `Gravando ${op.what === 'screen' ? 'a tela' : 'o som'}${op.what === 'screen' ? (op.sound === 'none' ? ', sem som' : `, com ${SOUND[op.sound]}`) : `: ${SOUND[op.sound]}`}, por até ${span(op.minutes * 60_000)}.${s?.note ? ` Atenção: ${s.note}.` : ''} O arquivo fica em ${s?.file ?? dir}.`;
  }
  private last = '';
  async recordStop(why = ''): Promise<string> { const t = this.tape; if (!t) { const l = this.last; this.last = ''; if (l) return l; throw new Error('Não há gravação em andamento.'); } if (!t.out) { t.end(''); t.started(new Error('Gravação cancelada.')); return 'A gravação nem chegou a começar.'; } t.finish(why); const r = await t.done; this.last = ''; return r; }
  private room(dir: string, gb: number) { let free = Infinity; try { const s = fs.statfsSync(dir); free = s.bavail * s.bsize; } catch { return; } if (free < gb * 1e9) throw new Error('Há pouco espaço no disco para gravar.'); }

  // ---------- efeitos ----------
  async effect(op: Op<'effect.start'>): Promise<string> {
    this.effectStop(); const plain = op.kind === 'black' || op.kind === 'blue', moving = op.kind === 'glitch' || op.kind === 'static' || op.kind === 'matrix' || op.kind === 'shake';
    // Ao vivo, o que acontece embaixo continua aparecendo. Gravando, o efeito precisa sair no vídeo, e aí a imagem é uma foto.
    const live = moving && canHide && !this.tape, sources = live ? await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } }) : [];
    const ready: Promise<void>[] = [], mine: NonNullable<Studio['fx']> = { kind: op.kind, until: Date.now() + op.seconds * 1000, wins: [], timer: setTimeout(() => this.effectStop(), 30_000), guard: null }; this.fx = mine;
    try {
      const loaded: Promise<void>[] = [], all = displays();
      for (const d of all) {
        // O sistema encolhe em 1 ponto a janela transparente do tamanho exato da tela, e sobraria uma linha descoberta.
        const area = { ...d.bounds, width: d.bounds.width + 1, height: d.bounds.height + 1 };
        let isLoaded!: () => void, isReady!: () => void, bad!: (e: Error) => void; loaded.push(new Promise((ok) => (isLoaded = ok))); ready.push(new Promise((ok, no) => { isReady = ok; bad = no; }));
        const w = this.open('effect', { ...area, title: 'Efeito do Nexus', transparent: true, frame: false, hasShadow: false, resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, focusable: false, alwaysOnTop: true, enableLargerThanScreen: true, backgroundColor: '#00000000' }, (m) => { if (m.type === 'loaded') isLoaded(); else if (m.type === 'ready') isReady(); else if (m.type === 'failed') bad(new Error(String(m.error))); });
        mine.wins.push(w); w.setAlwaysOnTop(true, 'screen-saver'); w.setIgnoreMouseEvents(true); if (live) w.setContentProtection(true); w.webContents.once('render-process-gone', () => { bad(new Error('O efeito caiu.')); if (this.fx === mine) this.effectStop(); });
      }
      await this.soon(Promise.all(loaded)); const shots = plain || live ? [] : await Promise.all(all.map((d) => grab(d))); if (this.fx !== mine) throw new Error('O efeito foi cancelado.');
      all.forEach((d, i) => { const w = mine.wins[i]!, img = shots[i], size = img?.getSize() ?? physical(d); w.setBounds({ ...d.bounds, width: d.bounds.width + 1, height: d.bounds.height + 1 }); w.showInactive(); w.moveTop(); w.webContents.send('studio:order', { kind: op.kind, strength: op.strength, seconds: op.seconds, noise: op.noise && i === 0, ...size, cssWidth: d.bounds.width, cssHeight: d.bounds.height, source: live ? (sources.find((s) => s.display_id === String(d.id)) ?? sources[0])?.id ?? null : null, image: img ? new Uint8Array(img.toBitmap()) : null }); });
      await this.soon(Promise.all(ready)); if (this.fx !== mine) throw new Error('O efeito foi cancelado.');
      if (op.block) {
        for (const w of mine.wins) w.setIgnoreMouseEvents(false); if (plain && process.platform === 'win32') try { const p = input.cursor(); input.moveTo(p.x + 1, p.y); input.moveTo(p.x, p.y); } catch { /* o cursor só fica à vista */ }
        const g = (mine.guard = new Guard(this.d.worker, { tried: () => {}, out: () => this.effectStop(), lost: () => this.effectStop() }, ['--saida'])); await g.start(); if (this.fx !== mine) { g.stop(); throw new Error('O efeito foi cancelado.'); }
      }
      clearTimeout(mine.timer); mine.until = Date.now() + op.seconds * 1000; mine.timer = setTimeout(() => { if (this.fx === mine) this.effectStop(); }, op.seconds * 1000); this.d.log.info(`Efeito ${op.kind}${live ? ' ao vivo' : ''}`); this.changed();
      return `Efeito na tela por ${span(op.seconds * 1000)}${op.block ? ', com o mouse e o teclado travados' : ''}. Termina sozinho, com efeito_parar ou com Ctrl+Alt+Espaço no computador.`;
    } catch (e) { if (this.fx === mine) this.effectStop(); throw e; }
  }
  private soon<T>(p: Promise<T>): Promise<T> { let t: NodeJS.Timeout; return Promise.race([p, new Promise<never>((_ok, no) => { t = setTimeout(() => no(new Error('A tela demorou demais para responder.')), 12_000); })]).finally(() => clearTimeout(t)); }
  effectStop(): string { const f = this.fx; if (!f) return 'Não havia efeito na tela.'; this.fx = null; clearTimeout(f.timer); f.guard?.stop(); for (const w of f.wins) if (!w.isDestroyed()) w.destroy(); this.d.log.info('Efeito encerrado'); this.changed(); return 'A tela voltou ao normal.'; }

  // ---------- travas com hora para acabar ----------
  async lock(op: Op<'input.lock'>): Promise<string> {
    this.unlock(); const what = { keyboard: 'O teclado está travado', mouse: 'O mouse está travado', both: 'O mouse e o teclado estão travados' }[op.what]; const g = new Guard(this.d.worker, { tried: () => {}, out: () => this.unlock(), lost: () => this.unlock() }, ['--saida', ...(op.what === 'keyboard' ? ['--so-teclado'] : op.what === 'mouse' ? ['--so-mouse'] : [])]); await g.start(); if (this.held) this.unlock();
    const mine = { what: op.what, until: Date.now() + op.minutes * 60_000, guard: g, timer: setTimeout(() => { if (this.held === mine) this.unlock(); }, op.minutes * 60_000) }; this.held = mine; this.d.log.info(`Trava: ${op.what}`); this.changed(); return `${what} por ${span(op.minutes * 60_000)}. Solta sozinho, com entrada_liberar ou com Ctrl+Alt+Espaço no computador.`;
  }
  unlock(): string { const h = this.held; if (!h) return 'Não havia trava.'; this.held = null; clearTimeout(h.timer); h.guard.stop(); this.d.log.info('Trava encerrada'); this.changed(); return 'Mouse e teclado liberados.'; }

  /** Para tudo. A gravação é salva. */
  halt(why: string) { this.effectStop(); this.unlock(); return this.tape ? this.recordStop(why).catch(() => '') : Promise.resolve(''); }
  dispose() { this.effectStop(); this.unlock(); this.tape?.end('o Nexus foi fechado'); ipcMain.removeListener('studio:tell', this.tell); ipcMain.removeListener('studio:chunk', this.chunk); }
}
