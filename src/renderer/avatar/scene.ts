import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Activity, AvatarState, Life } from '../../shared/contract';
import { buildBody, type Body } from './body';
import { Props } from './props';
import { ACTS, LOOKS, type Hands, type Look } from './states';

const damp = THREE.MathUtils.damp;
type V = 'rest' | 'a' | 'e' | 'o' | 'm';
/** posição (x para fora), rotação e curvatura dos dedos de uma mão */
interface Pose { x: number; y: number; z: number; rx: number; ry: number; rz: number; curl: number; point?: number }
const P = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, curl = 0.35, point = 0): Pose => ({ x, y, z, rx, ry, rz, curl, point });

/** Sem placa de vídeo o Chromium desenha pelo processador; aí o avatar precisa pedir bem menos. */
function softwareGl() {
  const g = document.createElement('canvas').getContext('webgl2'); if (!g) return false; const x = g.getExtension('WEBGL_debug_renderer_info'); const n = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext(); return /swiftshader|basic render|llvmpipe|softpipe|warp/i.test(n);
}
export class AvatarScene {
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(20, 1.2, 0.1, 40); private b!: Body; private props = new Props(); private rig = new THREE.Group(); private light = new THREE.PointLight('#ffd27a', 0, 5);
  private motes!: THREE.Points; private moteMat = new THREE.PointsMaterial({ size: 0.05, color: '#f0c25e', transparent: true, opacity: 0, depthWrite: false });
  private state: AvatarState = 'starting'; private act: Activity = 'none'; private life: Life = { act: 'none', vx: 0, vy: 0, side: -1, text: '' }; private since = 0; private t = 0; private last = 0; private frame = 0; private raf = 0; private acc = 0;
  private c = { open: 0, happy: 0, slant: 0, wide: 1, smile: 0.3, mouth: 0, mouthW: 0.4, blush: 0, tilt: 0, pitch: 0, ears: 0, yaw: 0, nod: 0, gx: 0, gy: 0, pulse: 0, motes: 0, bob: 1, bodyYaw: 0, shift: 0, lean: 0, vx: 0, vy: 0, spin: 0 };
  private hands = [0, 1].map(() => ({ ...P(0.6, -0.3, 0.2) })); private hv = [new THREE.Vector3(), new THREE.Vector3()]; private blinkAt = 2.5; private blink = 0; private saccade: [number, number] = [0, 0]; private saccadeAt = 0; private cursor: [number, number] = [0, 0]; private viseme: V | null = null; private wind = new THREE.Vector3();
  economy = false; reduced = false; fps = 0;
  /** 0 normal, 1 placa fraca, 2 sem placa. Sobe sozinho quando os quadros não acompanham. */
  private strain = 0; private slow = 0;

  constructor(private canvas: HTMLCanvasElement) {
    if (softwareGl()) this.strain = 2;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: this.strain < 2, powerPreference: 'low-power', failIfMajorPerformanceCaveat: false });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1; this.camera.position.set(0, 0.2, 10.2); this.camera.lookAt(0, 0.2, 0);
  }
  async load() {
    const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = 0.42; pm.dispose();
    const key = new THREE.DirectionalLight('#fff2dc', 2.3); key.position.set(-2.6, 3.4, 4.2); const rim = new THREE.DirectionalLight('#8fb8ff', 2.2); rim.position.set(3.2, 1.6, -2.4); const fill = new THREE.DirectionalLight('#ffd9b0', 0.4); fill.position.set(2, -2, 3); this.scene.add(key, rim, fill);
    this.b = buildBody(); this.light.position.set(0, -0.4, 0.75); this.b.root.add(this.light); this.rig.add(this.b.root, this.props.group); this.scene.add(this.rig);
    const n = 40, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); this.motes = new THREE.Points(g, this.moteMat); this.motes.frustumCulled = false; this.rig.add(this.motes); this.resize();
  }
  resize() { const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(this.strain === 2 ? 0.75 : this.economy || this.strain ? 1 : Math.min(devicePixelRatio, 2)); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  setState(s: AvatarState, act: Activity = 'none', text = '') { if (s !== this.state || act !== this.act) this.since = this.t; this.state = s; this.act = act; if (text) this.life.text = text; if (!this.raf) this.draw(0.016); }
  setLife(l: Life) { if (l.act !== this.life.act) this.since = this.t; this.life = { ...l, text: l.text || this.life.text }; }
  setGaze(g: [number, number]) { this.cursor = g; }
  setViseme(on: boolean, v: V) { this.viseme = on ? v : null; }
  private look(): Look & { cur: Activity } { const L = LOOKS[this.state]; const mine = this.life.act, cur: Activity = mine === 'hold' || mine === 'fly' ? mine : this.act !== 'none' ? this.act : mine === 'guard' ? mine : this.state === 'idle' ? this.life.act : L.act; return { ...L, ...(cur !== 'none' && this.state !== 'paused' ? ACTS[cur] : {}), cur }; }
  start() {
    if (this.raf) return; this.last = performance.now();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop); const dt = (now - this.last) / 1000, moving = this.life.act !== 'none' && this.life.act !== 'sleep'; const active = this.viseme || moving || this.t - this.since < 2 || !['idle', 'paused', 'offline'].includes(this.state);
      const target = this.strain === 2 ? (active ? 12 : 6) : this.economy ? 15 : this.state === 'paused' && this.t - this.since > 3 ? 10 : active ? (this.strain ? 30 : 60) : this.strain ? 20 : 30; if (dt < 1 / target - 0.004) return;
      this.last = now; this.draw(Math.min(dt, 0.1)); this.acc += dt; this.frame++; if (this.acc >= 1) { this.fps = this.frame / this.acc; this.acc = 0; this.frame = 0; this.slow = active && !this.economy && this.fps < target * 0.55 ? this.slow + 1 : 0; if (this.slow >= 4 && this.strain < 2) { this.strain++; this.slow = 0; this.resize(); } }
    }; this.raf = requestAnimationFrame(loop);
  }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }
  /** Avança e desenha de uma vez; usado nos testes e nas capturas. */
  step(seconds: number) { for (let i = 0; i < seconds * 30; i++) this.advance(1 / 30); this.renderer.render(this.scene, this.camera); }
  private draw(dt: number) { this.advance(dt); this.renderer.render(this.scene, this.camera); }

  private pose(kind: Hands, i: number, s: number, near: boolean, t: number, age: number, m: number): Pose {
    const f = this.props.focus, S = (h: number, a = 1) => Math.sin(t * h + i * 2.1) * a * m;
    switch (kind) {
      case 'ear': return near ? P(0.78, 0.82, 0.32, 0, s * -0.5, s * -0.35, 0.18) : P(0.62, -0.42, 0.24, 0, 0, s * -0.5, 0.4);
      case 'chin': return near ? P(0.2, 0.06, 0.92, -0.35, 0, s * 0.35 + S(1.1, 0.05), 0.8, 1) : P(0.34, -0.42, 0.62, 0.2, s * -0.5, s * 1.2, 0.5);
      case 'type': return P(0.36, -0.3 + Math.max(0, Math.sin(t * 9 + i * 3.1)) * 0.07 * m, 0.78, -1.1, 0, s * 0.12, 0.45);
      case 'raise': return near ? P(0.86, 0.72 + S(5, 0.05), 0.4, 0, 0, s * -0.12, 0.05, 1) : P(0.6, -0.46, 0.24, 0, 0, s * -0.4, 0.35);
      case 'cheer': return P(0.86, 0.66 + Math.abs(Math.sin(t * 5.5 + i * 0.6)) * 0.16 * m, 0.34, 0, 0, s * -0.38 + S(5.5, 0.12), 0);
      case 'sad': return P(0.42, -0.66, 0.42, 0.6, 0, s * 0.5, 0.65);
      case 'sleep': return P(0.24, -0.34, 0.62, -0.2, s * -0.4, s * 1.0, 0.7);
      case 'wave': return near ? P(0.92, 0.86, 0.34, 0, 0, s * -0.1 + Math.sin(t * 8.5) * 0.42 * m, 0) : P(0.6, -0.44, 0.24, 0, 0, s * -0.4, 0.35);
      case 'fly': return P(0.56, -0.62, -0.12, 0.7, 0, s * -0.7 + S(3, 0.08), 0.35);
      case 'swipe': { const v = (age * 0.36) % 1, e = v < 0.35 ? Math.sin((v / 0.35) * Math.PI) : 0; return near ? P(s * f.x - s * s * 0.12 + e * 0.34, f.y - 0.12, 0.95, -0.25, s * -0.5, s * -0.2 - s * e * 0.5, 0.12, 0.4) : P(0.5, -0.4 + S(1, 0.02), 0.5, 0, s * -0.4, s * 0.7, 0.4); }
      case 'tap': { const tap = Math.pow(Math.max(0, Math.sin(t * 5.2)), 6) * 0.12 * m; return near ? P(s * f.x - 0.06, f.y - 0.2, 0.86 - tap, -0.35, s * -0.3, s * -0.05, 0.75, 1) : P(0.6, -0.36 + S(1.2, 0.03), 0.3, 0, 0, s * -0.4, 0.3); }
      case 'lens': return near ? P(s * f.x + 0.2, f.y - 0.42, 0.78, 0, s * -0.3, s * 0.42, 0.95) : P(0.34, 0.0, 0.9, -0.3, 0, s * 0.5, 0.75, 1);
      // As duas mãos fecham em volta do cursor, uma por cima e outra por baixo, e balançam com a força.
      case 'hold': { const e = Math.sin(t * 17) * 0.018 * m; return near ? P(s * f.x + 0.1 + e, f.y + 0.1, 0.9, -0.5, s * -0.5, s * 0.5, 0.85) : P(s * f.x + 0.1 - e, f.y - 0.12, 0.92, -0.5, s * 0.3, s * 0.9, 0.85); }
      case 'sort': return near ? P(0.92 + S(2.4, 0.22), 0.36 + Math.cos(t * 2.4) * 0.16 * m, 0.72, -0.2, s * -0.4, s * -0.35, 0.15) : P(0.42 + S(2.4, 0.1), 0.42 + S(1.9, 0.1), 0.72, -0.2, 0, s * 0.3, 0.2);
      default: return P(0.64 + S(0.7, 0.015), -0.32 + S(1.25, 0.045), 0.26, 0.1, s * -0.35, s * -0.32 + S(0.9, 0.06), 0.36);
    }
  }
  private advance(dt: number) {
    this.t += dt; const t = this.t, c = this.c, b = this.b, L = this.look(), m = this.reduced ? 0 : 1, age = t - this.since, side = this.life.side, quick = this.reduced ? 30 : 1, d = (k: keyof typeof c, v: number, l = 6) => { c[k] = damp(c[k], v, l * quick, dt); };
    d('vx', this.life.act === 'fly' ? this.life.vx * m : 0, 7); d('vy', this.life.act === 'fly' ? this.life.vy * m : 0, 7); const speed = Math.min(1, Math.hypot(c.vx, c.vy));
    this.props.update(L.cur, side, t, dt, this.life.text); const f = this.props.focus, prop = L.gaze === 'prop';
    // olhar e cabeça
    if (t > this.saccadeAt) { this.saccadeAt = t + 1.2 + Math.random() * 2.6; this.saccade = [(Math.random() - 0.5) * 0.3 * m, (Math.random() - 0.5) * 0.2 * m]; }
    const sc = this.saccade, look: [number, number] = L.gaze === 'cursor' ? [this.cursor[0] + sc[0], -this.cursor[1] + sc[1]] : L.gaze === 'up' ? [-0.5 + sc[0], 0.7] : L.gaze === 'down' ? [sc[0], -0.65] : prop ? [side * 0.62 + sc[0] * 0.8, THREE.MathUtils.clamp((f.y - 0.3) * 1.6, -0.8, 0.8)] : L.cur === 'fly' ? [c.vx * 0.9, c.vy * 0.6] : [0, 0];
    d('gx', look[0], 12); d('gy', look[1], 12);
    d('yaw', prop ? side * 0.56 : L.cur === 'fly' ? c.vx * 0.7 : c.gx * 0.34, 5); d('nod', prop ? (f.y - 0.4) * 0.22 : c.gy * 0.18, 5);
    d('bodyYaw', prop ? side * 0.36 : L.cur === 'fly' ? c.vx * 0.55 : c.gx * 0.1, 4); d('lean', L.cur === 'fly' ? -c.vx * 0.42 : 0, 5);
    for (const k of ['open', 'happy', 'slant', 'wide', 'smile', 'blush', 'tilt', 'pitch', 'pulse', 'motes', 'bob'] as const) d(k, k === 'motes' && (this.economy || this.reduced) ? 0 : L[k], k === 'open' ? 11 : 7);
    const talk = this.viseme && ({ rest: [0.1, 0.45], a: [1, 0.55], e: [0.45, 0.9], o: [0.95, 0.15], m: [0, 0.35] } as const)[this.viseme]; d('mouth', talk ? talk[0] : L.mouth, talk ? 24 : 8); d('mouthW', talk ? talk[1] : L.mouthW, talk ? 24 : 8);
    if (L.open > 0.2 && t > this.blinkAt) { this.blink = 1; this.blinkAt = t + 2 + Math.random() * 4 - (Math.random() < 0.18 ? 1.8 : 0); }
    this.blink = Math.max(0, this.blink - dt * 7); const bl = Math.sin(this.blink * Math.PI) * (1 - c.happy);
    const u = b.face; u.uGlow.value.lerp(new THREE.Color(L.glow), 1 - Math.exp(-7 * dt)); u.uEye.value.set(c.open, c.happy, c.slant, c.wide); u.uMouth.value.set(c.smile, c.mouth, c.mouthW, c.blush); u.uGaze.value.set(c.gx * 0.13, c.gy * 0.085, 0, 0); u.uBlink.value.set(bl, bl); u.uTime.value = t * m;
    // corpo: flutua, inclina no voo e arrasta a cauda
    if (L.cur === 'dance' && m) c.spin += dt * (age % 4 > 2.6 ? 8.976 * 0.5 : 0); else c.spin = damp(c.spin, Math.round(c.spin / (Math.PI * 2)) * Math.PI * 2, 6, dt);
    const br = Math.sin(t * 1.55) * m * c.bob, hop = L.cur === 'dance' || this.state === 'done' ? Math.abs(Math.sin(t * 5.5)) * 0.09 * m : 0;
    d('shift', prop ? -side * 0.42 : 0, 4); this.rig.position.x = c.shift;
    this.rig.position.y = -0.03 + br * 0.045 + hop; b.root.rotation.set(L.cur === 'fly' ? speed * 0.12 - c.vy * 0.18 : 0, c.bodyYaw + c.spin, c.lean + Math.sin(t * 0.8) * 0.02 * m);
    b.head.rotation.set(-(c.nod + c.pitch) + Math.sin(t * 1.55 - 0.6) * 0.012 * m, c.yaw - c.bodyYaw * 0.35, c.tilt * (prop ? 1 : 1) + Math.sin(t * 0.63) * 0.018 * m - c.lean * 0.35); b.head.position.y = 0.78 + Math.sin(t * 1.55 - 0.5) * 0.014 * m;
    const talkNod = this.viseme ? Math.sin(t * 6) * 0.02 : 0; b.head.rotation.x += talkNod;
    d('ears', L.ears, 6); b.ears.forEach((e, i) => { const s = i ? 1 : -1, tw = Math.pow(Math.max(0, Math.sin(t * 0.9 + i * 2.4)), 40) * 0.25 * m; e.rotation.set(-0.1 - speed * 0.5 + Math.sin(t * 1.55 - 1 + i * 0.3) * 0.03 * m, 0, s * -(0.24 + (c.ears < 0 ? -c.ears * 0.95 : -c.ears * 0.16) + tw)); });
    b.bend.value.x = damp(b.bend.value.x, -c.vx * 0.55 + Math.sin(t * 1.2) * 0.09 * m, 5, dt); b.bend.value.y = damp(b.bend.value.y, -speed * 0.35 - 0.08 + Math.cos(t * 0.9) * 0.05 * m, 5, dt);
    // mãos com mola, para chegar com peso
    b.hands.forEach((h, i) => {
      const s = i ? 1 : -1, near = L.hands === 'chin' ? s !== side : L.gaze === 'prop' || L.hands === 'wave' || L.hands === 'raise' || L.hands === 'ear' ? s === side : s === 1, q = this.pose(L.hands, i, s, near, t, age, m), o = this.hands[i]!, v = this.hv[i]!;
      const stiff = m ? 90 : 900, dampK = m ? 14 : 60, st = Math.min(dt, 1 / 30); v.x += ((q.x * s - o.x) * stiff - v.x * dampK) * st; v.y += ((q.y - o.y) * stiff - v.y * dampK) * st; v.z += ((q.z - o.z) * stiff - v.z * dampK) * st; o.x += v.x * st; o.y += v.y * st; o.z += v.z * st;
      for (const k of ['rx', 'ry', 'rz', 'curl', 'point'] as const) o[k] = damp(o[k] ?? 0, q[k] ?? 0, 9 * quick, dt);
      h.o.position.set(o.x, o.y, o.z); h.o.rotation.set(o.rx, o.ry, o.rz); h.fingers.forEach((g, j) => { const idx = i ? j === 0 : j === 2; g.rotation.x = -(idx ? o.curl * (1 - (o.point ?? 0)) : o.curl) * 1.9; }); h.thumb.rotation.x = -o.curl * 0.6;
    });
    // As mãos ficam no espaço dos objetos quando mexem neles; o giro do corpo não as arrasta.
    if (prop) { const y = b.root.rotation.y; for (const h of b.hands) { const p = h.o.position, x = p.x * Math.cos(-y) + p.z * Math.sin(-y), z = -p.x * Math.sin(-y) + p.z * Math.cos(-y); p.x = x; p.z = z; h.o.rotation.y -= y; } }
    // Uma brisa constante sopra o cachecol para o lado livre, longe das telas.
    this.wind.set(-c.vx * 34 - side * (1 - speed) * (4.6 + Math.sin(t * 0.7) * 1.3) * (0.35 + 0.65 * m), -c.vy * 14, -speed * 12); b.ribbons.forEach((r, i) => r.update(new THREE.Vector3(-side * (i ? 0.2 : 0.3), -0.05 - i * 0.05, -0.27), this.wind, t, dt, m));
    // luz do peito
    const beat = 0.5 + 0.5 * Math.sin(t * (this.state === 'approval' ? 5 : 2.6)) * m; this.light.color.copy(u.uGlow.value); this.light.intensity = 0.6 + c.pulse * 1.8 * beat; for (const g of b.seams) { g.emissive.copy(u.uGlow.value); g.emissiveIntensity = 0.35 + c.pulse * 1.7 * beat; }
    const dull = this.state === 'offline' || this.state === 'paused' ? 0.72 : 1; for (const g of b.glazes) g.color.setScalar(damp(g.color.r, dull, 4, dt));
    this.moteMat.opacity = c.motes * 0.95; this.motes.visible = c.motes > 0.02;
    if (this.motes.visible) { const a = this.motes.geometry.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < a.count; i++) { const k = i / a.count, v = (t * (0.16 + 0.12 * ((i * 7) % 5)) + k * 9) % 1, r = 0.75 + 0.35 * Math.sin(i * 12.9), w = i * 2.4 + t * 0.5; a.setXYZ(i, Math.cos(w) * r - c.vx * v * 1.6, -1.1 + v * 2.6 - c.vy * v, Math.sin(w) * r * 0.7); } a.needsUpdate = true; }
  }
  info() { return { strain: this.strain, tris: this.renderer.info.render.triangles, calls: this.renderer.info.render.calls, fps: this.fps }; }
}
