import { randomUUID } from 'node:crypto';
import type { Operation, Origin, Plan, TaskView } from '../shared/contract';
import { decide } from './policy';

export interface RunContext { signal: AbortSignal; progress: (f: number) => void; plan: Plan }
export interface Prepared { plan: Plan; run: (ctx: RunContext) => Promise<{ text: string; undoId?: string }> }
/** Prepara sem alterar nada: devolve o plano que a pessoa verá e a função que o executa. */
export type Preparer = (op: Operation, signal: AbortSignal) => Promise<Prepared>;
export interface QueueDeps {
  prepare: Preparer;
  /** Resolve true somente por ação da pessoa. */
  approve: (t: TaskView, signal: AbortSignal) => Promise<boolean>;
  isPaused: () => boolean;
  /** Modo livre: executa sem pedir aprovação. */
  isFree?: () => boolean;
  /** Controle total: aceita comandos do terminal. */
  isFull?: () => boolean;
  /** Falha interna, para o registro. */ onFault?: (e: Error) => void; onChange: (t: TaskView) => void;
  timeoutMs?: number;
}
class Cancelled extends Error {}

/** Falha do próprio programa (módulo ausente, erro de código) não vira texto técnico na tela; o detalhe vai para o registro. */
export function readable(e: unknown): string {
  if (!(e instanceof Error)) return String(e);
  if (e instanceof TypeError || e instanceof ReferenceError || /Cannot find module|Require stack|NODE_MODULE_VERSION/.test(e.message)) return 'Uma peça interna do Nexus falhou. O detalhe ficou no registro.';
  return e.message;
}
export class TaskQueue {
  private tasks = new Map<string, { view: TaskView; op: Operation; abort: AbortController; settled: Promise<TaskView> }>();
  private tail: Promise<unknown> = Promise.resolve();
  constructor(private deps: QueueDeps) {}

  list() { return [...this.tasks.values()].map((t) => t.view).reverse().slice(0, 50); }
  get(id: string) { return this.tasks.get(id)?.view ?? null; }
  wait(id: string) { return this.tasks.get(id)?.settled ?? null; }

  /** `now`: não espera a tarefa anterior. Só para o que não mexe em arquivos, como ir para uma janela. */
  submit(op: Operation, origin: Origin, title: string, now = false): TaskView {
    const d = decide(op, origin, { paused: this.deps.isPaused(), free: this.deps.isFree?.() ?? false, full: this.deps.isFull?.() ?? false });
    const view: TaskView = { id: randomUUID(), op: op.op, origin, title, status: 'queued', risk: d.risk, progress: null, plan: null, result: null, error: null, createdAt: Date.now(), startedAt: null, finishedAt: null, undoId: null };
    const abort = new AbortController();
    const entry = { view, op, abort, settled: Promise.resolve(view) };
    this.tasks.set(view.id, entry);
    if (d.kind === 'deny') { this.finish(view, 'denied', null, d.reason); return view; }
    this.deps.onChange(view);
    entry.settled = (now ? Promise.resolve() : this.tail).then(() => this.process(entry, d.kind === 'ask'));
    if (!now) this.tail = entry.settled;
    this.trim();
    return view;
  }
  cancel(id: string): boolean {
    const t = this.tasks.get(id);
    if (!t || t.view.finishedAt) return false;
    t.abort.abort(new Cancelled('Cancelada por você.'));
    return true;
  }
  cancelAll() { for (const id of this.tasks.keys()) this.cancel(id); }

  private set(v: TaskView, p: Partial<TaskView>) { Object.assign(v, p); this.deps.onChange(v); }
  private finish(v: TaskView, status: TaskView['status'], result: string | null, error: string | null) { this.set(v, { status, result, error, finishedAt: Date.now() }); }

  private async process(t: { view: TaskView; op: Operation; abort: AbortController }, ask: boolean): Promise<TaskView> {
    const { view, abort } = t;
    const signal = abort.signal;
    let timer: NodeJS.Timeout | undefined;
    try {
      signal.throwIfAborted();
      const prepared = await this.deps.prepare(t.op, signal);
      signal.throwIfAborted();
      this.set(view, { plan: prepared.plan });
      if (ask) {
        this.set(view, { status: 'approval' });
        const ok = await this.deps.approve(view, signal);
        signal.throwIfAborted();
        if (!ok) { this.finish(view, 'denied', null, 'Você não aprovou. Nada foi alterado.'); return view; }
      }
      // A pausa pode ter chegado durante a aprovação (por exemplo, sessão bloqueada).
      if (this.deps.isPaused()) { this.finish(view, 'denied', null, 'O Nexus foi pausado antes de executar. Nada foi alterado.'); return view; }
      this.set(view, { status: 'running', startedAt: Date.now() });
      const limit = this.deps.timeoutMs ?? 10 * 60_000;
      timer = setTimeout(() => abort.abort(new Error(`Interrompida: passou do limite de ${Math.round(limit / 60_000)} min.`)), limit);
      const r = await prepared.run({ signal, plan: prepared.plan, progress: (f) => this.set(view, { progress: Math.max(0, Math.min(1, f)) }) });
      view.undoId = r.undoId ?? null;
      if (signal.aborted) this.finish(view, signal.reason instanceof Cancelled ? 'cancelled' : 'failed', r.text, (signal.reason as Error).message);
      else this.finish(view, 'done', r.text, null);
    } catch (e) {
      const why = signal.aborted ? signal.reason : e;
      if (why instanceof Error && readable(why) !== why.message) this.deps.onFault?.(why);
      this.finish(view, why instanceof Cancelled ? 'cancelled' : 'failed', null, readable(why));
    } finally { clearTimeout(timer); }
    return view;
  }
  private trim() {
    if (this.tasks.size <= 100) return;
    for (const [id, t] of this.tasks) { if (t.view.finishedAt) { this.tasks.delete(id); if (this.tasks.size <= 100) break; } }
  }
}
