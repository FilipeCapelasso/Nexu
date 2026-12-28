import type { Activity, AvatarState } from '../../shared/contract';
import { ACTS, LOOKS } from './states';
/** O mesmo espírito em SVG, para computadores sem WebGL. Não usa a placa de vídeo. */
export class FlatFace {
  private svg: SVGSVGElement; private mouth = '';
  constructor(host: HTMLElement) {
    host.hidden = false;
    host.innerHTML = `<svg viewBox="-170 -150 340 330" aria-hidden="true">
<path d="M-34 70C-46 120-14 150 26 172 14 150 26 128 34 70Z" fill="#86ad9f"/><path d="M-16 84C-70 92-104 120-138 108-120 136-70 138-8 104Z" fill="#234696"/><ellipse cx="0" cy="74" rx="46" ry="17" fill="#2c55b0"/>
<g fill="#9bcab4"><path id="l" d="M-70-66C-128-104-138-134-116-142-88-138-58-112-46-86Z"/><path id="r" d="M70-66C128-104 138-134 116-142 88-138 58-112 46-86Z"/><path d="M0-108C62-108 100-68 100-18 100 38 56 72 0 72S-100 38-100-18C-100-68-62-108 0-108Z"/></g>
<path d="M-98-30-62-60-40-104M98-6 66 28 50 62M-62-60-22-92" fill="none" stroke="#d8a64a" stroke-width="3"/>
<path d="M0-52C22-78 82-72 82-20 82 28 40 58 0 58S-82 28-82-20C-82-72-22-78 0-52Z" fill="#14202c"/>
<g id="eyes"><rect x="-54" y="-34" width="30" height="42" rx="15"/><rect x="24" y="-34" width="30" height="42" rx="15"/><circle cx="-39" cy="-12" r="7" fill="#14202c"/><circle cx="39" cy="-12" r="7" fill="#14202c"/></g><g id="shut" fill="none" stroke-width="6" stroke-linecap="round"><path/><path/></g><path id="m" stroke-width="5" stroke-linecap="round"/>
<circle cx="-128" cy="40" r="15" fill="#9bcab4"/><circle cx="128" cy="40" r="15" fill="#9bcab4"/></svg>`;
    this.svg = host.querySelector('svg')!; this.set('starting');
  }
  set(s: AvatarState, act: Activity = 'none') {
    const L = { ...LOOKS[s], ...(act === 'none' ? {} : ACTS[act]) }, q = (x: string) => this.svg.querySelector<SVGElement>(x)!; const shut = L.open < 0.3 || L.happy > 0.6;
    q('#eyes').setAttribute('fill', L.glow); q('#eyes').style.display = shut ? 'none' : ''; q('#shut').setAttribute('stroke', L.glow); q('#shut').style.display = shut ? '' : 'none';
    const b = L.happy > 0.6 ? -20 : 14; this.svg.querySelectorAll('#shut path').forEach((e, i) => { const x = i ? 39 : -39; e.setAttribute('d', `M${x - 15}-8Q${x} ${b - 8} ${x + 15}-8`); });
    q('#m').setAttribute('stroke', L.glow); q('#l').setAttribute('transform', `rotate(${-L.ears * 12} -60 -80)`); q('#r').setAttribute('transform', `rotate(${L.ears * 12} 60 -80)`);
    this.mouth = L.mouth > 0.3 ? 'M-13 24Q0 52 13 24Z' : `M-14 28Q0 ${28 + L.smile * 14} 14 28`; const m = q('#m'); m.setAttribute('d', this.mouth); m.setAttribute('fill', L.mouth > 0.3 ? L.glow : 'none');
  }
  setViseme(on: boolean, v: string) { this.svg.querySelector('#m')!.setAttribute('d', !on ? this.mouth : v === 'm' ? 'M-10 30H10' : v === 'o' ? 'M-6 30a6 8 0 1 0 12 0a6 8 0 1 0-12 0' : 'M-12 25Q0 48 12 25Z'); }
}
