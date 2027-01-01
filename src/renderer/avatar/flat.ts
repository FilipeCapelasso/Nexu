import type { Activity, AvatarState } from '../../shared/contract';
import { ACTS, LOOKS, type Look } from './states';
/** O mesmo rosto em SVG, para o aviso da guarda e para computadores sem WebGL. Não usa a placa de vídeo. */
export class FlatFace {
  reduced = matchMedia('(prefers-reduced-motion: reduce)').matches; private svg: SVGSVGElement; private look: Look = LOOKS.starting;
  constructor(host: HTMLElement) {
    host.hidden = false;
    host.innerHTML = `<svg viewBox="-170 -150 340 330" aria-hidden="true">
<path d="M-34-142 18-150 62-132 96-94 90-70 118-44 122 2 104 30 108 58 78 92 72 124 34 148 4 170-30 158-44 138-76 112-80 76-106 50-102 24-124-6-116-52-98-60-90-102-58-112Z" fill="#a39d94"/>
<path d="M-34-142 18-150-6-92-58-112ZM-116-52-98-60-60-50-92-16-124-6ZM-12-60 8-64 20 22-16 26ZM-92 20-58 34-76 70-106 50ZM-40 120-2 112-4 140-30 158Z" fill="#d6d0c4"/>
<path d="M62-132 96-94 90-70 50-64 30-100ZM122 2 104 30 108 58 78 92 66 40 92 12ZM72 124 34 148 4 170-4 140 40 112Z" fill="#5f5953"/>
<path d="M-106-40-50-62-10-34-14 8-54 24-94 4ZM106-46 54-62 14-34 18 8 58 24 98 0ZM-14 30-4 18 0 30ZM16 30 8 18 2 30Z" fill="#0d0a0a"/>
<path id="cracks" d="M40-64 58-88 50-108 66-126M70 22 82 44 74 66M-22-146-30-122-18-104M-66 24-78 50-70 72" fill="none" stroke-width="3" stroke-linejoin="bevel"/>
<g id="eyes"><circle cx="-52" cy="-14"/><circle cx="54" cy="-14"/></g><path id="lids" fill="#3a3532"/><path id="brows" fill="#8a847b"/><path id="m" fill="#0d0a0a"/><path id="teeth" fill="#e9dfc4" stroke="#0d0a0a" stroke-width="1.5"/></svg>`;
    this.svg = host.querySelector('svg')!; this.set('starting'); this.fault();
  }
  private q(s: string) { return this.svg.querySelector<SVGElement>(s)!; }
  set(s: AvatarState, act: Activity = 'none') {
    const L = (this.look = { ...LOOKS[s], ...(act === 'none' ? {} : ACTS[act]) }); this.q('#eyes').setAttribute('fill', L.glow); this.q('#cracks').setAttribute('stroke', L.glow); this.q('#cracks').setAttribute('opacity', String(0.25 + L.pulse * 0.6));
    this.svg.querySelectorAll('#eyes circle').forEach((e, i) => e.setAttribute('r', String(L.open < 0.1 ? 0 : (i ? 9 : 6.5) * (0.5 + L.wide * 0.5))));
    this.q('#lids').setAttribute('d', L.open < 0.1 ? 'M-84-16-52-30-20-16-52 2ZM24-16 54-30 88-16 54 2Z' : ''); const b = L.slant * 15; this.q('#brows').setAttribute('d', `M-110${-52 - b}-50-66-6${-44 + b}-10${-28 + b}-56-44-104${-36 - b}ZM110${-54 - b} 54-66 6${-44 + b} 10${-28 + b} 56-42 104${-38 - b}Z`);
    this.mouth(L.mouth, L.mouthW);
  }
  /** Mesma boca da máscara: uma curva no meio, e dentes que nascem das duas bordas. */
  private mouth(open: number, wide: number) {
    const w = 24 + wide * 46, g = 7 + open * 50, N = 11, mid = (k: number) => 66 - this.look.smile * 34 * (k * k - 0.4) - this.look.skew * k * 9, gap = (k: number) => g * Math.sqrt(Math.max(0, 1 - k * k)), top = (k: number) => mid(k) - gap(k) * 0.35, low = (k: number) => mid(k) + gap(k) * 0.65, n = (v: number) => v.toFixed(1), ks = Array.from({ length: N + 1 }, (_, i) => (i / N) * 2 - 1);
    this.q('#m').setAttribute('d', `M${ks.map((k) => `${n(k * w)} ${n(top(k) - 3)}`).join('L')}L${[...ks].reverse().map((k) => `${n(k * w)} ${n(low(k) + 3)}`).join('L')}Z`);
    this.q('#teeth').setAttribute('d', ks.slice(1).map((b, i) => { const a = ks[i]!, c = (a + b) / 2, len = Math.min(17, gap(c) * 0.5) * (i % 3 ? 1 : 0.82); return `M${n(a * w)} ${n(top(a))}L${n(b * w)} ${n(top(b))} ${n(b * w - 1.5)} ${n(top(c) + len)} ${n(a * w + 1.5)} ${n(top(c) + len)}ZM${n(a * w)} ${n(low(a))}L${n(b * w)} ${n(low(b))} ${n(b * w - 1.5)} ${n(low(c) - len)} ${n(a * w + 1.5)} ${n(low(c) - len)}Z`; }).join(''));
  }
  setViseme(on: boolean, v: string) { const [o, w] = !on ? [this.look.mouth, this.look.mouthW] : v === 'm' ? [0, 0.45] : v === 'o' ? [0.85, 0.2] : v === 'e' ? [0.45, 0.95] : v === 'a' ? [0.95, 0.6] : [0.12, 0.5]; this.mouth(o!, w!); }
  /** Uma falha curta de vez em quando: a imagem salta em fatias. */
  private fault() {
    setTimeout(() => {
      if (!this.svg.isConnected) return; const cut = () => { const a = Math.random() * 70, b = a + 8 + Math.random() * 20, x = (Math.random() - 0.5) * 22; return { transform: `translateX(${x}px) skewX(${x / 3}deg)`, clipPath: `polygon(0 0,100% 0,100% ${a}%,0 ${a}%,0 ${b}%,100% ${b}%,100% 100%,0 100%)` }; };
      if (!this.reduced && !document.hidden && this.look.noise > 0) this.svg.animate([cut(), cut(), cut(), { transform: 'none', clipPath: 'none' }], { duration: 320, easing: 'steps(1)' }); this.fault();
    }, 2500 + Math.random() * 5000);
  }
}
