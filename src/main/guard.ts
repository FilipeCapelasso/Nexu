import { app, utilityProcess, type UtilityProcess } from 'electron';

export interface GuardEvents { tried: (what: 'key' | 'mouse') => void; /** Caiu sem ninguém mandar parar. */ lost: (why: string) => void; /** Apertaram Ctrl+Alt+Espaço, quando isso solta. */ out?: () => void }
/** Liga e desliga o processo que segura o mouse e o teclado. */
export class Guard {
  private proc: UtilityProcess | null = null; private beat?: NodeJS.Timeout;
  constructor(private worker: string, private on: GuardEvents, private args: string[] = []) {}
  get active() { return this.proc !== null; }
  start(): Promise<void> {
    if (this.proc) return Promise.resolve();
    const p = (this.proc = utilityProcess.fork(this.worker, [...this.args, ...(!app.isPackaged && process.env.NEXUS_TEST_STRICT ? ['--tudo'] : [])], { serviceName: 'nexus-guarda', stdio: 'ignore' }));
    return new Promise((ok, no) => {
      let ready = false, why = ''; const late = setTimeout(() => { why = 'A guarda demorou demais para começar.'; p.kill(); }, 15_000);
      p.on('message', (m: any) => {
        if (m.type === 'ready') { ready = true; clearTimeout(late); ok(); } else if (m.type === 'failed') why = String(m.error); else if (m.type === 'out' && this.proc === p) this.on.out?.(); else if (m.type === 'try' && this.proc === p) this.on.tried(m.what === 'key' ? 'key' : 'mouse');
      });
      p.once('exit', () => { clearTimeout(late); const mine = this.proc === p; if (mine) { this.proc = null; clearInterval(this.beat); } if (!ready) no(new Error(why || 'A guarda não começou.')); else if (mine) this.on.lost(why || 'O processo da guarda parou.'); });
      this.beat = setInterval(() => p.postMessage({ type: 'beat' }), 3000);
    });
  }
  stop() { const p = this.proc; this.proc = null; clearInterval(this.beat); if (p) { p.postMessage({ type: 'stop' }); setTimeout(() => p.kill(), 400); } }
}
