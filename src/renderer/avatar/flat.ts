import type { AvatarState } from '../../shared/contract';
import { LOOKS } from './states';
/** Rosto em SVG para computadores sem WebGL. Mesmos estados, sem uso de GPU. */
export class FlatFace {
  private svg: SVGSVGElement;
  constructor(private host: HTMLElement) {
    host.hidden = false;
    host.innerHTML = `<svg viewBox="-130 -140 260 290" aria-hidden="true"><g id="r" fill="none" stroke="#d8a64a" stroke-width="3"><path d="M-112-40A120 120 0 0 1 60-104M112 10A120 120 0 0 1-20 118"/></g>
<path id="b" d="M0-122C62-122 92-70 90-8 88 58 48 124 0 130-48 124-88 58-90-8-92-70-62-122 0-122Z"/><g fill="#bfd3c6"><path d="M-6-118C-50-116-84-78-86-22L-38-10 0-58Z"/><path d="M4-118C52-114 84-74 86-20L48-30 5-60Z"/><path d="M-34-6 1-52 46-26 40 22 0 44-32 26Z"/><path d="M-86-14-40-4-38 30-60 80C-76 54-86 20-86-14Z"/><path d="M86-12 51-22 45 26 60 80C76 54 86 20 86-12Z"/><path d="M-34 33 0 50 41 29 55 86C38 112 18 125 0 126-20 124-40 110-55 87Z"/></g>
<g fill="#234696" opacity=".75"><path d="M0-96q7 12 0 24q-7-12 0-24M-12-84q12-7 24 0q-12 7-24 0"/><path d="M-76-40q10-26 30-44M76-40q-10-26-30-44" fill="none" stroke="#234696" stroke-width="2.5"/></g>
<g id="eyes"><path d="M-56-14Q-38-30-18-13-38-2-56-14ZM56-14Q38-30 18-13 38-2 56-14Z" fill="#0d1f3f"/><circle class="i" cx="-37" cy="-15" r="5"/><circle class="i" cx="37" cy="-15" r="5"/></g><g id="shut" fill="none" stroke="#17302c" stroke-width="3" stroke-linecap="round"><path d="M-56-13Q-38-2-18-12M56-13Q38-2 18-12"/></g><path id="m" fill="none" stroke="#3f6457" stroke-width="5" stroke-linecap="round"/></svg>`;
    this.svg = host.querySelector('svg')!; this.set('starting');
  }
  set(s: AvatarState) { const L = LOOKS[s], q = (x: string) => this.svg.querySelector<SVGElement>(x)!; this.svg.style.setProperty('color', L.glow); q('#b').setAttribute('fill', L.glow); q('#r').setAttribute('stroke', L.glow); this.svg.querySelectorAll('.i').forEach((e) => e.setAttribute('fill', L.glow)); const shut = L.lid > 0.9; q('#eyes').style.display = shut ? 'none' : ''; q('#shut').style.display = shut ? '' : 'none'; const k = (L.mouth.sorriso ?? 0) - (L.mouth.triste ?? 0) + 0.3; q('#m').setAttribute('d', L.mouth.redonda ? 'M-7 66a7 6 0 1 0 14 0a7 6 0 1 0-14 0' : `M-22 66Q0 ${66 + k * 15} 22 66`); }
  setViseme(on: boolean, v: string) { if (on) this.svg.querySelector('#m')!.setAttribute('d', v === 'm' ? 'M-20 66H20' : v === 'o' ? 'M-8 66a8 9 0 1 0 16 0a8 9 0 1 0-16 0' : 'M-20 63Q0 84 20 63Z'); }
}
