/** Executa as ordens do celular e cuida da guarda e do uso do mouse a distância. */
import { powerSaveBlocker } from 'electron';
import type { Activity, AppEntry, GuardStatus, Operation, Settings, TaskView } from '../shared/contract';
import { findFiles, listFolder, readText } from '../core/explore';
import type { Logger } from '../core/log';
import type { TaskQueue } from '../core/queue';
import { lookProblem, touchProblem, type Reach } from '../core/sensitive';
import { KEYS, type Hands, type Place, type Shot, type Step } from '../core/tools';
import { capture, type Look } from './eyes';
import { Guard } from './guard';
import * as input from './input';
import * as native from './native';

export interface Stage { /** Avatar em posto de guarda ou de volta à vida normal. */ guard(on: boolean): void; /** Corre até o cursor e segura. */ grab(): void; notice(text: string): void; /** Enquanto o celular usa o mouse, o avatar deixa os cliques passarem. */ handsOff(on: boolean): void; /** Leva o rosto a um lugar e muda a cara dele. */ pose(act: Activity, ms: number, place?: Place): void }
interface Deps { log: Logger; queue: TaskQueue; stage: Stage; settings: () => Settings; paused: () => 'user' | 'lock' | null; apps: () => AppEntry[]; folders: () => string[]; act: (op: Operation) => TaskView; show: (act: Activity, text: string, title: string, ms?: number) => void; speak: (t: string) => void; changed: () => void; extra: () => string; /** Versão baixada que espera a hora de entrar. */ news: () => string | null; update: () => Promise<string>; /** O celular consegue mandar a segunda ordem. */ phone: () => boolean }
export const NO_KEYS = 'Não pode mexer no teclado até a segunda ordem.';
const clock = (t: number) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class Orders implements Hands {
  guard: GuardStatus = { on: false, countdown: 0, since: null, by: 'here', keys: 0, mouse: 0 }; control: { until: number; why: string } | null = null;
  private g: Guard; private count?: NodeJS.Timeout; private message = NO_KEYS; private blocker: number | null = null; private fresh = { keys: 0, mouse: 0, at: 0 }; private ended = ''; private locked = 0; private entered = 0; private bell = new Set<() => void>(); private last: Look | null = null; private controlTimer?: NodeJS.Timeout; lastOrder = 0;
  constructor(worker: string, private d: Deps) { this.g = new Guard(worker, { tried: (w) => this.tried(w), lost: (why) => { this.d.log.error('Guarda: ' + why); this.guardEnd(`A guarda caiu: ${why} O mouse e o teclado estão livres.`); } }); }
  /** O aviso que a guarda mostra a quem mexe. */
  get words() { return this.message; }
  private told = '';
  /** Atualizar não é uma ação no Windows: vale até na tela de senha. */
  async update() { if (this.d.paused() === 'user') this.awake(); const g = this.guard.on ? ' A guarda volta sozinha, mas o mouse e o teclado ficam livres por cerca de 1 minuto.' : ''; return (await this.d.update()) + g; }
  /** Não é hora de atualizar nem de reiniciar. */
  get busy() { return this.guard.on || this.guard.countdown > 0 || this.control !== null || Date.now() - this.lastOrder < 10 * 60_000; }
  private awake() { const p = this.d.paused(); if (p) throw new Error(p === 'lock' ? 'O Windows está bloqueado na tela de senha. Não consigo agir até alguém entrar com a senha.' : 'O Nexus foi pausado neste computador. Só dá para retomar nele.'); }

  // ---------- ferramentas simples ----------
  apps() { return this.d.apps(); }
  async run(op: Operation): Promise<string> {
    this.awake(); const t = this.d.act(op); if (t.status === 'denied') throw new Error(t.error ?? 'Não deu para fazer isso agora.');
    let left: NodeJS.Timeout | undefined; const r = await Promise.race([this.d.queue.wait(t.id)!, new Promise<TaskView>((ok) => { left = setInterval(() => { const v = this.d.queue.get(t.id)!; if (v.status === 'approval' || Date.now() - v.createdAt > (op.op === 'terminal' ? op.minutes * 60_000 + 15_000 : 40_000)) ok(v); }, 300); })]); clearInterval(left);
    if (r.status === 'approval') return `“${r.title}” espera aprovação no painel do Nexus, no computador, porque o modo livre está desligado.`;
    if (!r.finishedAt) return `“${r.title}” começou e ainda está em andamento.`; if (r.status !== 'done') throw new Error(r.error ?? 'Não deu certo.'); return r.result ?? 'Feito.';
  }
  status() {
    const p = this.d.paused(), g = this.guard, q = this.d.queue.list().slice(0, 5);
    return [p === 'lock' ? 'O Windows está bloqueado na tela de senha: não consigo agir.' : p ? 'O Nexus está pausado neste computador.' : 'Computador ligado e desbloqueado. Nexus pronto.', g.on ? `De guarda desde ${clock(g.since!)}, mouse e teclado travados. Tentativas: ${g.keys} no teclado e ${g.mouse} no mouse.` : 'Sem guarda: mouse e teclado livres.', this.control ? `Usando o mouse e o teclado até ${clock(this.control.until)}.` : '', this.d.settings().freeMode ? 'Modo livre ligado.' : 'Modo livre desligado: as tarefas esperam aprovação no computador.', this.d.settings().fullControl ? 'Controle total ligado.' : '', this.d.extra(), q.length ? `Últimas tarefas:\n${q.map((t) => `- ${t.title}: ${{ queued: 'na fila', approval: 'esperando aprovação', running: 'em andamento', done: 'concluída', failed: 'falhou', cancelled: 'cancelada', denied: 'não executada' }[t.status]}`).join('\n')}` : ''].filter(Boolean).join('\n');
  }
  find(name: string, folder?: string) { this.awake(); this.d.show('search', name, `Procurando ${name}`); return findFiles(this.d.folders(), name, folder, this.full); }
  list(folder?: string) { this.awake(); if (folder) this.d.show('files', '', 'Olhando uma pasta'); return listFolder(this.d.folders(), folder, this.full); }
  read(file: string) { this.awake(); this.d.show('files', '', 'Lendo um arquivo'); return readText(this.d.folders(), file, this.full); }
  say(text: string, aloud: boolean) { this.awake(); this.d.show(/pesquis|procur|lend|busc/i.test(text) ? 'search' : 'screen', text.slice(0, 60), text, 9000); if (aloud) this.d.speak(text); return 'Mostrado na tela do computador.'; }
  pose(act: Activity, seconds: number, place?: Place) { this.awake(); if (this.guard.on) throw new Error('De guarda, ele não sai do posto. Use vigiar_parar antes.'); this.d.stage.pose(act, seconds * 1000, place); return place ? 'O rosto está indo para lá.' : 'Pronto.'; }
  private get full() { return this.d.settings().fullControl; }

  // ---------- guarda ----------
  /** Pedida no próprio computador: dá tempo de tirar as mãos ou desistir. */
  async guardHere(): Promise<string> {
    this.awake(); if (this.guard.on) return 'Já estou de guarda.'; if (this.guard.countdown) return 'Já vou começar.';
    // A guarda só termina por ordem do celular. Sem ele pronto, a pessoa ficaria presa do lado de fora.
    if (!this.d.phone()) throw new Error('Ative antes as ordens do celular, na aba Celular. É só por elas que a guarda termina.');
    this.guard = { ...this.guard, countdown: 6, by: 'here' }; this.tickDown(); return 'Começo a guarda em 6 segundos. Clique em mim para desistir.';
  }
  private tickDown() { clearTimeout(this.count); const n = this.guard.countdown; if (!n) return; this.d.changed(); this.count = setTimeout(() => { if (n > 1) { this.guard = { ...this.guard, countdown: n - 1 }; this.tickDown(); return; } this.guard = { ...this.guard, countdown: 0 }; void this.begin('here').catch((e) => { this.d.log.error('Guarda', e); this.d.show('screen', '', e instanceof Error ? e.message : 'A guarda não começou.', 6000); }); }, 1000); }
  cancelCountdown() { if (!this.guard.countdown) return false; clearTimeout(this.count); this.guard = { ...this.guard, countdown: 0 }; this.d.changed(); return true; }
  async guardStart(message?: string) { this.awake(); if (this.guard.on) { if (message) this.message = message; return 'Já estava de guarda.'; } this.cancelCountdown(); await this.begin('phone', message); return 'De guarda. O mouse e o teclado estão travados até você mandar liberar.'; }
  private async begin(by: 'phone' | 'here', message = NO_KEYS) {
    this.awake(); await this.g.start(); if (this.d.paused()) { this.g.stop(); this.awake(); }
    this.message = message; this.ended = ''; this.locked = 0; this.entered = 0; this.fresh = { keys: 0, mouse: 0, at: 0 }; this.guard = { on: true, countdown: 0, since: Date.now(), by, keys: 0, mouse: 0 };
    // Com a tela apagada, muitos computadores pedem a senha e as ordens deixariam de funcionar.
    this.blocker ??= powerSaveBlocker.start('prevent-display-sleep'); this.d.stage.guard(true); this.d.log.info(`Guarda iniciada (${by === 'phone' ? 'celular' : 'aqui'})`); this.d.changed();
  }
  private tried(what: 'key' | 'mouse') {
    if (!this.guard.on) return; const k = what === 'key' ? 'keys' : 'mouse'; this.guard = { ...this.guard, [k]: this.guard[k] + 1 }; this.fresh[k]++; this.fresh.at ||= Date.now();
    if (what === 'key') this.d.stage.notice(this.message); else this.d.stage.grab(); this.ring(); this.d.changed();
  }
  private ring() { for (const f of [...this.bell]) f(); }
  guardStop() { if (this.cancelCountdown()) return 'A guarda nem chegou a começar.'; if (!this.guard.on) return 'Não havia guarda. O mouse e o teclado estão livres.'; const g = this.guard; this.guardEnd('A guarda terminou por sua ordem.'); return `Mouse e teclado liberados. Durante a guarda houve ${g.keys} tentativas no teclado e ${g.mouse} no mouse.`; }
  guardEnd(why: string) {
    this.cancelCountdown(); if (!this.guard.on) return; this.g.stop(); this.guard = { ...this.guard, on: false, since: null }; this.ended = why; if (this.blocker !== null) { powerSaveBlocker.stop(this.blocker); this.blocker = null; }
    this.d.stage.guard(false); this.d.log.info('Guarda encerrada: ' + why); this.ring(); this.d.changed();
  }
  async guardWait(minutes: number, signal: AbortSignal): Promise<string> {
    if (!this.guard.on) { const w = this.ended; this.ended = ''; if (w) return w; throw new Error('Não estou de guarda. Use vigiar_iniciar.'); }
    if (!this.fresh.at && !this.locked && !this.entered) await new Promise<void>((ok) => { const done = () => { clearTimeout(t); this.bell.delete(done); signal.removeEventListener('abort', done); ok(); }, t = setTimeout(done, minutes * 60_000); this.bell.add(done); signal.addEventListener('abort', done, { once: true }); });
    if (signal.aborted) return ''; if (this.fresh.at && this.guard.on) await wait(2500); if (signal.aborted) return '';
    const f = this.fresh, parts = [f.keys ? `${f.keys} ${f.keys === 1 ? 'tecla apertada' : 'teclas apertadas'}` : '', f.mouse ? `${f.mouse} ${f.mouse === 1 ? 'tentativa' : 'tentativas'} com o mouse` : ''].filter(Boolean).join(' e '); this.fresh = { keys: 0, mouse: 0, at: 0 };
    const saw = f.at ? `Mexeram no computador às ${clock(f.at)}: ${parts}. ` : ''; if (!this.guard.on) { const w = this.ended || 'A guarda terminou.'; this.ended = ''; return saw + w; }
    if (this.locked) { const l = this.locked; this.locked = 0; return `${saw}O Windows foi bloqueado na tela de senha às ${clock(l)}. A guarda continua.`; }
    if (this.entered) { const l = this.entered; this.entered = 0; return `${saw}Alguém entrou com a senha do Windows às ${clock(l)}. O mouse e o teclado continuam travados.`; }
    const v = this.d.news(), tell = v && v !== this.told ? ` A versão ${v} do Nexus está pronta, mas instalar solta o mouse e o teclado por cerca de 1 minuto, e por isso espera o fim da guarda. Conte à pessoa; se ela quiser agora, use nexus_atualizar.` : ''; if (v) this.told = v;
    return (saw ? saw + 'Nada passou: o mouse e o teclado continuam travados.' : `Tudo quieto. Ninguém mexeu nos últimos ${minutes < 1 ? 'instantes' : `${Math.round(minutes)} min`}.`) + tell;
  }

  // ---------- ver a tela, mouse e teclado ----------
  private get reach(): Reach { const s = this.d.settings(); return { full: s.fullControl, everything: s.fullPrivate }; }
  private allowed() { this.awake(); if (!this.d.settings().remoteHands) throw new Error('Ver a tela e usar o mouse a distância está desligado no painel do Nexus, em Celular.'); }
  private monitor = 1;
  private async photo(note: string): Promise<Shot> {
    const why = lookProblem(native.scene().all, this.reach); if (why) throw new Error(why); const s = (this.last = await capture(this.monitor));
    // A janela proibida pode ter aberto enquanto a foto era tirada.
    const late = lookProblem(native.scene().all, this.reach); if (late) throw new Error(late); return { data: s.data, mimeType: s.mimeType, note: `${note} Imagem de ${s.width} por ${s.height}.` };
  }
  async look(monitor = 1) { this.allowed(); this.d.show('screen', '', 'Mostrando a tela para o celular', 5000); this.monitor = monitor; return this.photo(monitor > 1 ? `Monitor ${monitor} agora.` : 'Tela do computador agora.'); }
  async controlStart(minutes: number, why: string) { this.allowed(); const s = await this.photo(`Você pode usar o mouse e o teclado por ${minutes} min.`); this.take(minutes, why); return s; }
  private take(minutes: number, why: string) {
    this.control = { until: Date.now() + minutes * 60_000, why }; clearTimeout(this.controlTimer); this.controlTimer = setTimeout(() => this.controlEnd(), minutes * 60_000);
    this.d.stage.handsOff(true); this.d.log.info(`Mouse e teclado cedidos ao celular por ${minutes} min`); this.d.changed();
  }
  /** No controle total não é preciso pedir antes: a primeira ação já assume. */
  private held() { this.allowed(); const c = this.control; if (c && c.until >= Date.now()) return c; if (!this.full) throw new Error('O uso do mouse e do teclado não está liberado agora. Peça com controle_assumir.'); this.take(10, 'Controle total'); return this.control!; }
  /** Faz um passo, sem olhar a tela depois. */
  private async act(s: Step): Promise<void> {
    if (s.acao === 'ver') return; if (s.acao === 'esperar') return wait(s.ms ?? 2000);
    const { front, all } = native.scene(), why = touchProblem(front, all, this.reach); if (why) throw new Error(why); if (s.tecla && !this.full && !(KEYS as readonly string[]).includes(s.tecla)) throw new Error(`Sem o controle total, só valem estas teclas: ${KEYS.join(', ')}.`);
    if (s.x !== undefined && s.y !== undefined) { if (!this.last) await this.photo(''); const p = this.last!.point(s.x, s.y); if (s.ms && !['arrastar', 'segurar_tecla'].includes(s.acao)) await input.glide(p.x, p.y, s.ms); else input.moveTo(p.x, p.y); await wait(40); } else if (s.acao === 'mover' || s.acao === 'arrastar') throw new Error('Diga x e y.');
    const key = () => { if (!s.tecla) throw new Error('Falta a tecla.'); return s.tecla; };
    switch (s.acao) {
      case 'clicar': input.click('left', 1); break; case 'clique_duplo': input.click('left', 2); break; case 'clique_triplo': input.click('left', 3); break; case 'clique_direito': input.click('right', 1); break; case 'clique_meio': input.click('middle', 1); break;
      case 'arrastar': { if (s.para_x === undefined || s.para_y === undefined) throw new Error('Diga para_x e para_y.'); const a = this.last!.point(s.x!, s.y!), b = this.last!.point(s.para_x, s.para_y); await input.drag(a.x, a.y, b.x, b.y); break; }
      case 'apertar_botao': this.pressed = true; input.button(true); break; case 'soltar_botao': this.pressed = false; input.button(false); break; case 'rolar': input.scroll(s.quantidade ?? 3); break;
      case 'digitar': if (!s.texto) throw new Error('Falta o texto.'); await input.type(s.texto); break; case 'tecla': input.press(key()); break; case 'segurar_tecla': await input.hold(key(), s.ms ?? 1000); break;
    }
    this.d.log.info(`Mouse e teclado: ${s.acao}`);
  }
  private pressed = false;
  private left(c: { until: number }) { return `Restam ${Math.max(1, Math.round((c.until - Date.now()) / 60_000))} min.`; }
  async controlStep(s: Step): Promise<Shot> { const c = this.held(); await this.act(s); await wait(s.acao === 'ver' || s.acao === 'esperar' ? 0 : 350); return this.photo(this.left(c)); }
  async controlRun(steps: Step[], signal: AbortSignal): Promise<Shot> {
    const c = this.held(); let n = 0;
    try { for (const s of steps) { if (signal.aborted || this.control !== c) throw new Error('Interrompido no computador.'); await this.act(s); n++; await wait(s.acao === 'mover' || s.acao === 'esperar' || s.acao === 'ver' ? 0 : 90); } }
    catch (e) { throw new Error(`Parei no passo ${n + 1} de ${steps.length}: ${e instanceof Error ? e.message : String(e)}`); }
    await wait(350); return this.photo(`${n} ${n === 1 ? 'passo feito' : 'passos feitos'}. ${this.left(c)}`);
  }
  controlEnd() { if (!this.control) return 'O mouse e o teclado já estavam com a pessoa.'; clearTimeout(this.controlTimer); this.control = null; this.last = null; if (this.pressed) { this.pressed = false; try { input.button(false); } catch { /* sem acesso ao mouse */ } } this.d.stage.handsOff(false); this.d.log.info('Mouse e teclado devolvidos'); this.d.changed(); return 'Mouse e teclado devolvidos.'; }
  /** Bloqueio, pausa ou saída. A guarda sobrevive ao bloqueio do Windows. */
  halt(why: 'user' | 'lock' | 'quit') { this.controlEnd(); if (why !== 'lock') this.guardEnd(why === 'quit' ? 'O Nexus foi fechado.' : 'O Nexus foi pausado neste computador.'); else { this.cancelCountdown(); if (this.guard.on) { this.locked = Date.now(); this.ring(); } } }
  /** Saber a senha do Windows não libera: a segunda ordem vem do celular. */
  unlocked() { if (this.guard.on) { this.entered = Date.now(); this.ring(); this.d.changed(); } }
}
