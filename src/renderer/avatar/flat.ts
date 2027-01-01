import type { Activity, AvatarState } from '../../shared/contract';
import { ACTS, LOOKS } from './states';
/** O mesmo rosto em SVG, para computadores sem WebGL. Não usa a placa de vídeo. */
export class FlatFace {
  private svg: SVGSVGElement; private mouth = '';
  constructor(host: HTMLElement) {
    host.hidden = false; const two = (f: (s: number) => string) => f(-1) + f(1), q = (s: number, d: string) => d.replace(/X(-?\d+)/g, (_, n) => String(Number(n) * s));
    host.innerHTML = `<svg viewBox="-150 -212 300 344" aria-hidden="true"><defs><linearGradient id="st" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2f4f8"/><stop offset=".5" stop-color="#7c8290"/><stop offset=".55" stop-color="#3c404b"/><stop offset="1" stop-color="#b9becb"/></linearGradient><linearGradient id="rd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff5a4a"/><stop offset=".5" stop-color="#c20a16"/><stop offset="1" stop-color="#5c0208"/></linearGradient></defs>
${two((s) => `<path d="${q(s, 'MX92-20LX112-118X100-30Z')}" fill="#3c404b"/>`)}<path d="M0-108C60-108 92-70 92-10 92 50 58 118 0 122-58 118-92 50-92-10-92-70-60-108 0-108Z" fill="#0b0b0f"/>
<g id="plates" stroke="#ff2a1f" stroke-width="2.5" stroke-linejoin="round">${two((s) => `<path d="${q(s, 'MX10-104CX50-104 X80-84 X88-50LX52-58 X14-50Z')}" fill="url(#st)"/><path d="${q(s, 'MX18 8LX48 14 X90-14 X86 42 X72 62 X28 34Z')}" fill="url(#st)"/><path d="${q(s, 'MX74 68LX88 46 X70 92 X52 106Z')}" fill="url(#st)"/>`)}<path d="M-50 70 0 72 50 70 40 108 0 118-40 108Z" fill="url(#st)"/><path d="M-9-28 0-32 9-28 20 22 0 30-20 22Z" fill="url(#st)"/></g>
<g id="crown">${two((s) => `<path d="${q(s, 'MX4-62LX128-132 X8-46Z')}" fill="url(#rd)"/><path d="${q(s, 'MX2-76LX98-186 X10-54Z')}" fill="url(#st)"/>`)}</g><path d="M0-76 9-58 0-36-9-58Z" fill="#ff2a1f"/>
<g id="eyes">${two((s) => `<g class="eye"><path d="${q(s, 'MX16-6QX38-30 X64-16QX42 6 X16-6Z')}"/><circle cx="${s * 39}" cy="-12" r="8" fill="#e0101a"/><circle cx="${s * 39}" cy="-12" r="3.4" fill="#100204"/></g>`)}</g><g id="shut" fill="none" stroke-width="4" stroke-linecap="round">${two((s) => `<path d="${q(s, 'MX20-8QX40 0 X62-14')}"/>`)}</g>
<g id="brows" fill="url(#rd)">${two((s) => `<path d="${q(s, 'MX12-36LX46-50 X90-42 X86-30 X46-36 X14-26Z')}"/>`)}</g><path id="m" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path id="t" stroke="#14060a" stroke-width="2"/></svg>`;
    this.svg = host.querySelector('svg')!; this.set('starting');
  }
  set(s: AvatarState, act: Activity = 'none') {
    const L = { ...LOOKS[s], ...(act === 'none' ? {} : ACTS[act]) }, q = (x: string) => this.svg.querySelector<SVGElement>(x)!, shut = L.open < 0.2;
    q('#eyes').setAttribute('fill', L.eye); q('#eyes').style.display = shut ? 'none' : ''; q('#shut').setAttribute('stroke', L.eye); q('#shut').style.display = shut ? '' : 'none'; q('#plates').setAttribute('stroke', L.line); q('#plates').setAttribute('stroke-width', String(1.5 + L.power * 1.6));
    this.svg.querySelectorAll('.eye').forEach((e) => e.setAttribute('transform', `translate(0 ${-12 * (1 - L.open)}) scale(1 ${(0.25 + L.open * 0.85).toFixed(2)})`));
    this.svg.querySelectorAll('#brows path').forEach((e, i) => { const k = i ? 1 : -1; e.setAttribute('transform', `translate(0 ${(-L.brow * 9 - k * L.cocked * 9).toFixed(1)}) rotate(${(-k * L.frown * 13).toFixed(1)} ${k * 48} -40)`); });
    q('#crown').setAttribute('transform', `translate(0 ${(-L.crown * 4).toFixed(1)}) scale(1 ${(1 + L.crown * 0.08).toFixed(2)})`);
    const w = 12 + L.mouthW * 30, c = L.smile * 9, o = L.mouth * 20, y = 46; this.mouth = o > 3 ? `M${-w} ${y - c}Q0 ${y + c * 0.6} ${w} ${y - c}Q0 ${y + c * 0.6 + o * 2.2} ${-w} ${y - c}Z` : `M${-w} ${y + 4 - c - L.skew * 3}Q0 ${y + 4 + c} ${w} ${y + 4 - c + L.skew * 3}`;
    const m = q('#m'); m.setAttribute('stroke', L.eye); m.setAttribute('d', this.mouth); m.setAttribute('fill', o > 3 ? L.eye : 'none'); q('#t').setAttribute('d', L.teeth > 0.9 ? 'M-26 54H26M-18 47V61M-9 46V65M0 45V66M9 46V65M18 47V61' : '');
  }
  setViseme(on: boolean, v: string) { if (on) this.svg.querySelector('#t')!.setAttribute('d', ''); this.svg.querySelector('#m')!.setAttribute('d', !on ? this.mouth : v === 'm' ? 'M-14 50H14' : v === 'o' ? 'M-8 50a8 9 0 1 0 16 0a8 9 0 1 0-16 0' : 'M-18 44Q0 72 18 44Z'); }
}
