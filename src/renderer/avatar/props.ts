/** Objetos de luz: telas, abas, busca, pastas e o sono. Tudo é desenhado aqui; nenhuma tela real é capturada. */
import * as THREE from 'three';
import type { Activity } from '../../shared/contract';

const INK = '#17060a', LINE = '#ff4a3d', HOT = '#fff0ea', SOFT = 'rgba(255,120,104,.42)';
const rr = (x: CanvasRenderingContext2D, a: number, b: number, w: number, h: number, r: number) => { x.beginPath(); x.roundRect(a, b, w, h, r); };
class Pane {
  mesh: THREE.Mesh; x: CanvasRenderingContext2D; tex: THREE.CanvasTexture; private mat: THREE.MeshBasicMaterial; show = 0;
  constructor(public w: number, public h: number, sw: number, bend = 0.12) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; this.x = c.getContext('2d')!; this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    const g = new THREE.PlaneGeometry(sw, (sw * h) / w, 24, 1), p = g.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setZ(i, Math.pow((p.getX(i) / sw) * 2, 2) * bend);
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, side: THREE.DoubleSide, toneMapped: false, depthWrite: false }); this.mesh = new THREE.Mesh(g, this.mat); this.mesh.visible = false; this.mesh.renderOrder = 3;
  }
  set(v: number) { this.show = v; this.mesh.visible = v > 0.01; this.mat.opacity = Math.min(1, v * 1.4); this.mesh.scale.set(0.3 + 0.7 * v, Math.max(0.02, v), 1); }
  frame(title?: string) {
    const { x, w, h } = this; x.clearRect(0, 0, w, h); x.fillStyle = 'rgba(16,8,12,.9)'; rr(x, 6, 6, w - 12, h - 12, 26); x.fill(); x.strokeStyle = LINE; x.lineWidth = 5; x.stroke();
    if (title !== undefined) { x.fillStyle = 'rgba(255,110,94,.16)'; rr(x, 20, 20, w - 40, 48, 14); x.fill(); [0, 1, 2].forEach((i) => { x.fillStyle = i ? SOFT : HOT; x.beginPath(); x.arc(46 + i * 26, 44, 8, 0, 7); x.fill(); }); }
  }
}
const ease = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : 1 - Math.pow(1 - v, 3));
const back = (v: number) => { v = Math.max(0, Math.min(1, v)); const c = 1.6; return 1 + (c + 1) * Math.pow(v - 1, 3) + c * Math.pow(v - 1, 2); };

export class Props {
  group = new THREE.Group(); private main = new Pane(640, 420, 1.35); private tabs = [0, 1, 2, 3].map(() => new Pane(360, 260, 0.74, 0.05)); private bar = new Pane(640, 420, 1.35); private folders = [0, 1, 2].map(() => new Pane(240, 200, 0.42, 0)); private sheets = [0, 1, 2, 3].map(() => new Pane(120, 150, 0.2, 0)); private zs = [0, 1, 2].map(() => new Pane(96, 96, 0.26, 0));
  lens = new THREE.Group(); private ringA = new THREE.Group(); private ringB = new THREE.Group(); private act: Activity = 'none'; private since = 0; private k = 0; private lastDraw = 0;
  /** Ponto para onde ele olha, em coordenadas do rosto. */ focus = new THREE.Vector3();
  constructor() {
    // Mira de luz: dois anéis em segmentos e um vidro. Procura na pesquisa, vigia na guarda e vira laço quando prende o mouse.
    const lit = new THREE.MeshBasicMaterial({ color: '#ff3a2c', toneMapped: false, side: THREE.DoubleSide }), hot = new THREE.MeshBasicMaterial({ color: '#fff0ea', toneMapped: false, side: THREE.DoubleSide }); const arcs = (g: THREE.Group, n: number, a: number, b: number, fill: number, m: THREE.Material) => { for (let i = 0; i < n; i++) g.add(new THREE.Mesh(new THREE.RingGeometry(a, b, 20, 1, (i / n) * Math.PI * 2, (Math.PI * 2 * fill) / n), m)); };
    arcs(this.ringA, 3, 0.2, 0.235, 0.78, lit); arcs(this.ringB, 4, 0.155, 0.17, 0.4, hot); this.lens.add(new THREE.Mesh(new THREE.CircleGeometry(0.19, 40), new THREE.MeshBasicMaterial({ color: '#ff8a78', transparent: true, opacity: 0.12, depthWrite: false })), this.ringA, this.ringB); this.lens.traverse((o) => { o.renderOrder = 4; }); this.lens.visible = false;
    this.group.add(this.main.mesh, this.bar.mesh, this.lens, ...this.tabs.map((p) => p.mesh), ...this.folders.map((p) => p.mesh), ...this.sheets.map((p) => p.mesh), ...this.zs.map((p) => p.mesh));
    this.zs.forEach((p) => { p.x.font = '700 84px "Atkinson Hyperlegible Next Variable",sans-serif'; p.x.textAlign = 'center'; p.x.textBaseline = 'middle'; p.x.lineWidth = 14; p.x.strokeStyle = INK; p.x.lineJoin = 'round'; p.x.strokeText('z', 48, 46); p.x.fillStyle = '#ffd9d2'; p.x.fillText('z', 48, 46); p.tex.needsUpdate = true; });
    this.folders.forEach((p, i) => { const x = p.x; x.fillStyle = ['#e0202a', '#aab0be', '#5c616f'][i]!; rr(x, 14, 26, 96, 60, 14); x.fill(); rr(x, 14, 48, 212, 138, 18); x.fill(); x.fillStyle = 'rgba(255,255,255,.28)'; rr(x, 14, 48, 212, 34, 16); x.fill(); x.strokeStyle = INK; x.lineWidth = 6; rr(x, 14, 48, 212, 138, 18); x.stroke(); p.tex.needsUpdate = true; });
    this.sheets.forEach((p, i) => { const x = p.x; x.fillStyle = '#f6f3f2'; rr(x, 8, 8, 104, 134, 12); x.fill(); x.strokeStyle = INK; x.lineWidth = 6; x.stroke(); x.fillStyle = ['#e0202a', '#5c616f', '#ff7a5c', '#5c616f'][i]!; rr(x, 24, 26, 72, 40, 8); x.fill(); x.fillStyle = '#b9b3b6'; for (let k = 0; k < 3; k++) x.fillRect(24, 82 + k * 16, 72 - k * 14, 7); p.tex.needsUpdate = true; });
  }
  get active() { return this.k > 0.02 || this.act !== 'none'; }
  private drawScreen(t: number) {
    const p = this.main, x = p.x; p.frame(''); const seed = Math.floor(t / 5.5), u = t - seed * 5.5, wipe = ease(u * 2.2);
    x.save(); x.globalAlpha = wipe; x.translate(0, (1 - wipe) * 26);
    if (seed % 3 === 0) { for (let i = 0; i < 9; i++) { const y = 96 + i * 34, n = Math.min(1, Math.max(0, u * 2.6 - i * 0.42)), ind = [0, 1, 2, 2, 1, 2, 1, 0, 1][i]! * 34; x.fillStyle = [LINE, HOT, '#ff9a7a'][i % 3]!; rr(x, 36 + ind, y, ([210, 280, 170, 330, 150, 260, 300, 120, 240][i]! * n) || 1, 14, 7); x.fill(); } }
    else if (seed % 3 === 1) { x.strokeStyle = SOFT; x.lineWidth = 2; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(40, 120 + i * 72); x.lineTo(600, 120 + i * 72); x.stroke(); } for (let i = 0; i < 9; i++) { const v = (0.35 + 0.6 * Math.abs(Math.sin(i * 1.7 + 0.6))) * ease(u * 1.5 - i * 0.12); x.fillStyle = i === 6 ? HOT : LINE; rr(x, 52 + i * 62, 380 - v * 260, 38, Math.max(1, v * 260), 8); x.fill(); } }
    else { x.fillStyle = 'rgba(255,110,94,.2)'; rr(x, 36, 92, 250, 290, 16); x.fill(); x.fillStyle = HOT; x.beginPath(); x.arc(161, 200, 56, 0, 7); x.fill(); x.fillStyle = LINE; x.beginPath(); x.moveTo(36, 382); x.lineTo(140, 262); x.lineTo(210, 330); x.lineTo(250, 290); x.lineTo(286, 330); x.lineTo(286, 382); x.fill(); for (let i = 0; i < 7; i++) { x.fillStyle = i ? SOFT : LINE; rr(x, 316, 100 + i * 40, [270, 240, 260, 180, 250, 220, 140][i]! * ease(u * 2 - i * 0.18), i ? 14 : 20, 7); x.fill(); } }
    x.restore(); p.tex.needsUpdate = true;
  }
  private drawSearch(t: number, text: string) {
    const p = this.bar, x = p.x; p.frame(); const u = t % 7, q = text.slice(0, 26), n = Math.min(q.length, Math.floor(u * 9));
    x.fillStyle = '#fff6f3'; rr(x, 34, 38, 572, 72, 36); x.fill(); x.strokeStyle = '#c20a16'; x.lineWidth = 7; x.beginPath(); x.arc(74, 70, 14, 0, 7); x.moveTo(84, 81); x.lineTo(96, 93); x.stroke();
    x.fillStyle = INK; x.font = '600 32px "Atkinson Hyperlegible Next Variable",sans-serif'; x.textBaseline = 'middle'; x.fillText(q.slice(0, n), 116, 76, 440); if (u % 0.9 < 0.5) x.fillRect(120 + Math.min(440, x.measureText(q.slice(0, n)).width), 54, 4, 42);
    for (let i = 0; i < 4; i++) { const v = ease((u - 1.6 - i * 0.28) * 2.4); if (!v) continue; x.globalAlpha = v; x.fillStyle = i === 1 && u > 3.4 ? 'rgba(255,240,234,.26)' : 'rgba(255,110,94,.12)'; rr(x, 34, 132 + i * 66 + (1 - v) * 16, 572, 56, 14); x.fill(); x.fillStyle = i === 1 && u > 3.4 ? HOT : LINE; rr(x, 54, 146 + i * 66, [260, 330, 210, 290][i]!, 12, 6); x.fill(); x.fillStyle = SOFT; rr(x, 54, 166 + i * 66, [460, 420, 480, 380][i]!, 9, 5); x.fill(); x.globalAlpha = 1; }
    p.tex.needsUpdate = true;
  }
  private drawTab(p: Pane, i: number) { const x = p.x; p.frame(''); x.fillStyle = [HOT, LINE, '#ff9a7a', '#c9ced9'][i]!; if (i % 2) { rr(x, 30, 88, 130, 140, 12); x.fill(); x.fillStyle = SOFT; for (let k = 0; k < 4; k++) { rr(x, 180, 92 + k * 34, 150 - k * 22, 14, 7); x.fill(); } } else { rr(x, 30, 88, 300, 56, 12); x.fill(); x.fillStyle = SOFT; for (let k = 0; k < 3; k++) { rr(x, 30, 162 + k * 28, 300 - k * 60, 13, 6); x.fill(); } } p.tex.needsUpdate = true; }
  /** side: lado do corpo em que os objetos aparecem (1 = direita da imagem). */
  update(act: Activity, side: number, t: number, dt: number, text: string) {
    const own = act === 'screen' || act === 'tabs' || act === 'search' || act === 'files' || act === 'sleep' || act === 'guard' || act === 'hold' ? act : 'none';
    if (own !== this.act) { if (this.k > 0.03) { this.k = Math.max(0, this.k - dt * 5); } else { this.act = own; this.since = t; this.lastDraw = 0; if (own === 'tabs') this.tabs.forEach((p, i) => this.drawTab(p, i)); } }
    else this.k = own === 'none' ? 0 : Math.min(1, this.k + dt * 2.6);
    const a = this.act, u = t - this.since, k = ease(this.k), fresh = t - this.lastDraw > 1 / 14; if (fresh) this.lastDraw = t;
    for (const p of [this.main, this.bar, ...this.tabs, ...this.folders, ...this.sheets, ...this.zs]) if (p.show) p.set(0);
    this.lens.visible = (a === 'search' || a === 'guard' || a === 'hold') && k > 0.05; this.ringA.rotation.z = t * (a === 'hold' ? 7 : 1.1); this.ringB.rotation.z = -t * (a === 'hold' ? 9 : 1.7); if (a === 'none') return;
    // Laço: o anel se fecha em volta do cursor. O centro dele é o ponto LASSO da vida própria.
    if (a === 'hold') { this.lens.position.set(1.45 * side, 0.05, 0.5); this.lens.rotation.set(0, 0, 0); this.lens.scale.setScalar(k * (1.5 + Math.sin(t * 17) * 0.05) + (1 - k) * 4); this.focus.copy(this.lens.position); return; }
    // Ronda: a mira varre a tela de um lado a outro, com paradas.
    if (a === 'guard') { const v = Math.sin(t * 0.8), sx = 1.5 + Math.sign(v) * Math.pow(Math.abs(v), 0.5) * 0.3, sy = 0.16 + Math.sin(t * 1.9) * 0.07; this.lens.position.set(sx * side, sy, 0.78); this.lens.rotation.set(0, -0.35 * side, 0.5 * side); this.lens.scale.setScalar(k * 1.25); this.focus.set(sx * side, sy, 0.75); return; }
    const at = (p: Pane, x: number, y: number, z: number, ry: number) => { p.mesh.position.set(x * side, y, z); p.mesh.rotation.set(0, ry * side, 0); };
    if (a === 'screen') { if (fresh) this.drawScreen(u); at(this.main, 1.56, 0.16 + Math.sin(t * 1.1) * 0.02, 0.5, -0.42); this.main.set(k); this.focus.set(1.35 * side, 0.2 + Math.sin(u * 1.7) * 0.16, 0.6); }
    if (a === 'search') { if (fresh) this.drawSearch(u, text || 'como melhorar o dia'); at(this.bar, 1.56, 0.16 + Math.sin(t * 1.1) * 0.02, 0.5, -0.42); this.bar.set(k); const v = u % 7, sx = 1.48 + Math.sin(v * 1.6) * 0.26, sy = 0.12 - Math.min(1, Math.max(0, v - 1.6) / 2.4) * 0.34 + Math.sin(v * 2.3) * 0.05; this.lens.position.set(sx * side, sy, 0.74); this.lens.rotation.set(0, -0.35 * side, 0.5 * side); this.lens.scale.setScalar(k); this.focus.set(sx * side, sy, 0.7); }
    if (a === 'tabs') { const c = u % 9; this.tabs.forEach((p, i) => { const s = back((c - 0.35 - i * 0.85) * 2.6) * (c > 8.3 ? 1 - ease((c - 8.3) * 2) : 1), act = Math.floor(Math.max(0, c - 3.9) / 1.05) === i && c > 3.9 ? 1 : 0; at(p, [1.22, 1.62, 1.24, 1.66][i]!, [0.72, 0.42, 0.02, -0.28][i]! + Math.sin(t * 1.3 + i) * 0.018, 0.34 + i * 0.05 + act * 0.18, -0.42); p.set(Math.max(0, s) * k); if (act) p.mesh.scale.multiplyScalar(1.09); }); const i = c < 3.9 ? Math.min(3, Math.floor(c / 0.85)) : Math.min(3, Math.floor((c - 3.9) / 1.05)); this.focus.copy(this.tabs[i]!.mesh.position); this.focus.z += 0.2; }
    if (a === 'files') { this.folders.forEach((p, i) => { at(p, 1.12 + i * 0.42, -0.42 + (i % 2) * 0.1, 0.4 - i * 0.08, -0.35); p.set(back(u * 2 - i * 0.25) * k); }); this.sheets.forEach((p, i) => { const v = (u * 0.55 + i * 0.25) % 1, f = [0, 1, 2, 1][i]!, x0 = 0.98, y0 = 0.72, x1 = 1.12 + f * 0.42, y1 = -0.34; at(p, x0 + (x1 - x0) * v, y0 + (y1 - y0) * v + Math.sin(v * Math.PI) * 0.42, 0.55 - v * 0.1, -0.3); p.mesh.rotation.z = Math.sin(v * 6 + i) * 0.3; p.set(Math.min(1, v * 8, (1 - v) * 6) * k * Math.min(1, u)); if (i === 0) this.focus.copy(p.mesh.position); }); }
    if (a === 'sleep') this.zs.forEach((p, i) => { const v = (u * 0.28 + i / 3) % 1; at(p, 0.72 + v * 0.42 + Math.sin(v * 7) * 0.05, 0.75 + v * 0.62, 0.9, 0); p.set(Math.min(1, v * 5, (1 - v) * 3) * k * (0.55 + 0.45 * v)); });
  }
}
