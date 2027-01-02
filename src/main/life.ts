/** Vida própria: quando a pessoa para de mexer no computador, o avatar passeia e brinca; quando ela volta, ele volta para o lugar. */
import { screen, type BrowserWindow, type Rectangle } from 'electron';
import type { Activity, Life } from '../shared/contract';

interface Deps { window: () => BrowserWindow | null; size: () => { width: number; height: number }; home: () => { x: number; y: number }; idle: () => number; allowed: () => boolean; /** Ouvindo, falando ou trabalhando: fica onde está, prestando atenção. */ occupied: () => boolean; canFly: () => boolean; send: (l: Life) => void }
type Pt = { x: number; y: number };
/** Centro do laço de luz da pose “hold”, em alturas de janela: a partir do centro na horizontal e do topo na vertical. */
export const LASSO = { x: 0.196, y: 0.561 };
const SHOW: Activity[] = ['screen', 'tabs', 'search', 'files', 'dance', 'wave', 'bored'];
const QUERIES = ['ideias para o fim de semana', 'como as abelhas dançam', 'receita de pão de queijo', 'mapa das estrelas de hoje', 'motos clássicas', 'música para relaxar', 'por que o céu é azul'];
export class LifeEngine {
  private life: Life = { act: 'none', vx: 0, vy: 0, side: -1, text: '' }; private timer: NodeJS.Timeout; private fly: { a: Pt; b: Pt; c: Pt; t0: number; ms: number; then: () => void } | null = null; private flyTimer: NodeJS.Timeout | null = null; private until = 0; private away = false; private bag: Activity[] = []; private started = 0;
  constructor(private d: Deps) { this.timer = setInterval(() => this.tick(), 250); }
  dispose() { clearInterval(this.timer); this.halt(); }
  get isAway() { return this.away; }
  private set(p: Partial<Life>) { const n = { ...this.life, ...p }; if (n.act === this.life.act && n.side === this.life.side && Math.abs(n.vx - this.life.vx) < 0.04 && Math.abs(n.vy - this.life.vy) < 0.04 && n.text === this.life.text) return; this.life = n; this.d.send(n); }
  /** As telas de luz abrem para o lado com mais espaço. */
  private side() { const w = this.d.window(); if (!w) return -1; const b = w.getBounds(), a = screen.getDisplayMatching(b).workArea; return b.x + b.width / 2 > a.x + a.width / 2 ? -1 : 1; }
  /** Interrompe tudo e assume a posição atual, por exemplo quando a pessoa arrasta o avatar. */
  release() { if (this.guarding) return; this.directed = 0; this.halt(); this.away = false; this.until = 0; this.set({ act: 'none', vx: 0, vy: 0 }); }
  private directed = 0;
  /** A pessoa mandou: vai até o lugar, faz a cara pedida e segura por um tempo. O lugar passa a ser a casa dele. */
  pose(act: Activity, ms: number, to?: Pt, arrived: () => void = () => {}) {
    if (this.guarding) return; const show = () => { arrived(); this.away = false; this.home = false; this.directed = Date.now() + ms; this.set({ act, vx: 0, vy: 0, side: this.side() }); this.until = this.directed; };
    this.halt(); this.directed = Date.now() + 8000; if (to) this.goTo(to, show, 1.6); else show();
  }
  private guarding = false; private holdUntil = 0; private rounds = 0;
  /** De guarda, a vida própria para: ele fica no posto, faz ronda e corre quando alguém mexe. */
  guard(on: boolean) { this.halt(); this.home = false; this.guarding = on; this.holdUntil = 0; this.away = true; if (on) { this.rounds = Date.now() + 9000; this.set({ act: 'guard', vx: 0, vy: 0, side: this.side() }); } else this.goHome(); }
  /** Corre até o cursor e fecha o laço nele. */
  grab() {
    const w = this.d.window(); if (!w || !this.guarding) return; const first = this.holdUntil < Date.now(); this.holdUntil = Date.now() + 3500; if (!first && (this.fly || this.life.act === 'hold')) return;
    const p = screen.getCursorScreenPoint(), s = this.d.size(), a = screen.getDisplayNearestPoint(p).workArea, side = p.x > a.x + a.width / 2 ? 1 : -1;
    this.goTo({ x: p.x - s.width / 2 - side * LASSO.x * s.height, y: p.y - LASSO.y * s.height }, () => { this.holdUntil = Date.now() + 3500; this.set({ act: 'hold', vx: 0, vy: 0, side }); }, 1, 480);
  }
  private halt() { if (this.flyTimer) clearInterval(this.flyTimer); this.flyTimer = null; this.fly = null; }
  private near(px: number) { const w = this.d.window(); if (!w) return false; const b = w.getBounds(), p = screen.getCursorScreenPoint(); return Math.hypot(p.x - b.x - b.width / 2, p.y - b.y - b.height / 2) < px; }

  private tick() {
    const w = this.d.window(); if (!w?.isVisible()) return; const now = Date.now();
    if (this.guarding) {
      if (this.fly || now < this.holdUntil || (this.life.act !== 'hold' && (now < this.rounds || !this.d.canFly()))) return; this.rounds = now + 14_000 + Math.random() * 10_000;
      this.goTo(this.spot(), () => this.set({ act: 'guard', vx: 0, vy: 0, side: this.side() })); return;
    }
    if (now < this.directed) return; if (this.directed) { this.directed = 0; this.set({ act: 'none', vx: 0, vy: 0, side: this.side() }); }
    const idle = this.d.idle(), ok = this.d.allowed();
    if (ok && this.d.occupied()) { this.halt(); this.home = false; this.set({ act: 'none', vx: 0, vy: 0, side: this.side() }); return; }
    if (!ok) { if (this.away) { if (!this.fly || !this.home) this.goHome(); } else if (this.life.act !== 'none') { this.halt(); this.set({ act: 'none', vx: 0, vy: 0, side: this.side() }); } else this.set({ side: this.side() }); return; }
    if (idle < 1.5) {
      this.started = 0; if (this.fly && this.home) return;
      if (this.away) { if (this.near(260)) { this.halt(); this.set({ act: 'none', vx: 0, vy: 0, side: this.side() }); } else this.goHome(); }
      else if (this.life.act !== 'none') this.set({ act: 'none', side: this.side() });
      return;
    }
    if (idle < 12 || this.fly || now < this.until) return;
    // Primeiro bate o tédio; aí ele sai para passear.
    if (!this.started) { this.started = now; if (!this.away && this.life.act === 'none') { this.set({ act: 'bored', side: this.side() }); this.until = now + 6000; return; } }
    // Depois de uns minutos sozinho ele cochila, e de vez em quando acorda para dar uma volta.
    if (now - this.started > 5 * 60_000 && this.life.act !== 'sleep' && Math.random() < 0.7) { this.set({ act: 'sleep', vx: 0, vy: 0 }); this.until = now + 60_000 + Math.random() * 90_000; return; }
    if (this.life.act === 'fly' || this.life.act === 'none' || this.life.act === 'sleep' || !this.d.canFly()) { if (this.life.act === 'none' && this.d.canFly() || this.life.act === 'sleep' && this.d.canFly()) { this.goTo(this.spot(), () => this.perform()); return; } this.perform(); return; }
    this.goTo(this.spot(), () => this.perform());
  }
  private perform() { if (!this.bag.length) this.bag = [...SHOW].sort(() => Math.random() - 0.5); const act = this.bag.pop()!; this.set({ act, vx: 0, vy: 0, side: this.side(), text: act === 'search' ? QUERIES[Math.floor(Math.random() * QUERIES.length)]! : '' }); this.until = Date.now() + (act === 'wave' ? 3200 : act === 'dance' ? 6000 : 10_000 + Math.random() * 5000); }
  /** Prefere as bordas da tela, para não cobrir o que está aberto no meio. */
  private spot(): Pt {
    const w = this.d.window()!, b = w.getBounds(), a = screen.getDisplayMatching(b).workArea, s = this.d.size(); let best: Pt = { x: b.x, y: b.y }, top = -1;
    for (let i = 0; i < 9; i++) { const p = { x: a.x + Math.random() * Math.max(1, a.width - s.width), y: a.y + Math.random() * Math.max(1, a.height - s.height) }; const cx = Math.abs((p.x + s.width / 2 - a.x) / a.width - 0.5), cy = Math.abs((p.y + s.height / 2 - a.y) / a.height - 0.5), dist = Math.hypot(p.x - b.x, p.y - b.y) / Math.hypot(a.width, a.height); const v = Math.max(cx, cy) + Math.min(dist, 0.45) + Math.random() * 0.2; if (v > top) { top = v; best = p; } }
    return best;
  }
  private home = false;
  private goHome() { this.home = true; this.goTo(this.d.home(), () => { this.away = false; this.home = false; this.set({ act: 'none', vx: 0, vy: 0, side: this.side() }); }, 1.9); }
  private goTo(to: Pt, then: () => void, speed = 1, ms = 0) {
    const w = this.d.window(); if (!w) return; const { x, y } = w.getBounds(), dist = Math.hypot(to.x - x, to.y - y); this.halt();
    if (!this.d.canFly() || dist < 6) { if (dist >= 6 && this.away) w.setBounds({ ...this.d.size(), x: Math.round(to.x), y: Math.round(to.y) }); then(); return; }
    this.away = true; const a = { x, y }, lift = Math.min(170, dist * 0.22) * (Math.random() < 0.8 ? -1 : 1);
    this.fly = { a, b: { x: (x + to.x) / 2 + (Math.random() - 0.5) * dist * 0.18, y: (y + to.y) / 2 + lift }, c: to, t0: Date.now(), ms: ms ? Math.min(ms, 160 + dist) : Math.min(5200, Math.max(900, dist * 3.6)) / speed, then };
    const size = this.d.size(); let last = a;
    this.flyTimer = setInterval(() => {
      const f = this.fly, win = this.d.window(); if (!f || !win || win.isDestroyed()) { this.halt(); return; }
      const u = Math.min(1, (Date.now() - f.t0) / f.ms), e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2, q = 1 - e; const p = { x: q * q * f.a.x + 2 * q * e * f.b.x + e * e * f.c.x, y: q * q * f.a.y + 2 * q * e * f.b.y + e * e * f.c.y };
      // Largura e altura fixas a cada passo: em escala fracionada o Windows arredonda e a janela cresceria.
      win.setBounds({ x: Math.round(p.x), y: Math.round(p.y), ...size } satisfies Rectangle); const c = (v: number) => Math.max(-1, Math.min(1, v / 11)); this.set({ act: 'fly', vx: c(p.x - last.x), vy: c(last.y - p.y) }); last = p;
      if (u >= 1) { this.halt(); f.then(); }
    }, 16);
  }
}
