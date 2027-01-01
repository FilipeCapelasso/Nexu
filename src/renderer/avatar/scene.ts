import * as THREE from 'three';
import type { Activity, AvatarState, Life } from '../../shared/contract';
import { buildFace, type Face, type Part } from './face';
import { Props } from './props';
import { ACTS, LOOKS, MOODS, type Look } from './states';

const damp = THREE.MathUtils.damp, clamp = THREE.MathUtils.clamp;
type V = 'rest' | 'a' | 'e' | 'o' | 'm';
/** O que a cara acompanha com mola, para chegar com peso. */
const MUSCLES = ['open', 'happy', 'slant', 'size', 'brow', 'frown', 'cocked', 'smile', 'teeth', 'skew', 'iris', 'focus', 'lazy', 'tilt', 'pitch', 'crown', 'power', 'spread', 'pulse', 'spin', 'shake', 'bob', 'sparks'] as const;

/** Sem placa de vídeo o Chromium desenha pelo processador; aí o avatar precisa pedir bem menos. */
function softwareGl() {
  const g = document.createElement('canvas').getContext('webgl2'); if (!g) return false; const x = g.getExtension('WEBGL_debug_renderer_info'); const n = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext(); return /swiftshader|basic render|llvmpipe|softpipe|warp/i.test(n);
}
/** Estúdio de fotos para o metal refletir: faixas brancas em cima e dos lados, vermelho por baixo. */
function studio() {
  const s = new THREE.Scene(); s.background = new THREE.Color('#343843'); const box = (c: string, k: number, w: number, h: number, p: [number, number, number]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); s.add(m); };
  box('#ffffff', 8, 8, 2.6, [0, 7, 4]); box('#eef3ff', 6, 2.2, 8, [-7, 2, 4.5]); box('#ffffff', 4, 1.4, 7, [7, 2.5, 4]); box('#ff2a1c', 3, 1, 3, [7, -3, -5]); box('#ff2a1c', 3, 1, 3, [-7, -3, -5]); box('#8d94a8', 1.1, 16, 6, [0, 2.5, 10]); box('#8088a0', 1.3, 14, 3, [0, -6, 7]); return s;
}
export class AvatarScene {
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(20, 1.2, 0.1, 40); private f!: Face; private props = new Props(); private rig = new THREE.Group(); private light = new THREE.PointLight('#ff2a1c', 0, 6);
  private sparks!: THREE.Points; private sparkMat = new THREE.PointsMaterial({ size: 0.05, color: '#ff6a3a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  private state: AvatarState = 'starting'; private act: Activity = 'none'; private life: Life = { act: 'none', vx: 0, vy: 0, side: -1, text: '' }; private since = 0; private t = 0; private last = 0; private frame = 0; private raf = 0; private acc = 0;
  private c: Record<(typeof MUSCLES)[number] | 'mouth' | 'mouthW' | 'yaw' | 'nod' | 'gx' | 'gy' | 'shift' | 'lean' | 'grow' | 'vx' | 'vy', number> = { ...Object.fromEntries(MUSCLES.map((k) => [k, 0])) as Record<(typeof MUSCLES)[number], number>, size: 1, iris: 1, mouth: 0, mouthW: 0.4, yaw: 0, nod: 0, gx: 0, gy: 0, shift: 0, lean: 0, grow: 1.1, vx: 0, vy: 0 };
  private eyeCol = new THREE.Color('#fff'); private tmp = new THREE.Color(); private blinkAt = 2.5; private blink = 0; private saccade: [number, number] = [0, 0]; private saccadeAt = 0; private cursor: [number, number] = [0, 0]; private viseme: V | null = null; private held = 0; private jolt = 0;
  economy = false; reduced = false; fps = 0;
  /** 0 normal, 1 placa fraca, 2 sem placa. Sobe sozinho quando os quadros não acompanham. */
  private strain = 0; private slow = 0;

  constructor(private canvas: HTMLCanvasElement) {
    if (softwareGl()) this.strain = 2;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: this.strain < 2, powerPreference: 'low-power', failIfMajorPerformanceCaveat: false });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05; this.camera.position.set(0, 0.2, 10.2); this.camera.lookAt(0, 0.2, 0);
  }
  async load() {
    const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromScene(studio(), 0.02).texture; this.scene.environmentIntensity = 0.85; pm.dispose();
    const key = new THREE.DirectionalLight('#ffffff', 2.4); key.position.set(-2.4, 3.6, 4.4); const rimL = new THREE.DirectionalLight('#ff3a2a', 0.5), rimR = new THREE.DirectionalLight('#ff3a2a', 0.5); rimL.position.set(-4, 0.4, -2); rimR.position.set(4, 0.4, -2); this.scene.add(key, rimL, rimR);
    this.f = buildFace(); this.light.position.set(0, -0.5, 1.5); this.f.root.add(this.light); this.rig.add(this.f.root, this.props.group); this.scene.add(this.rig);
    const n = 44, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); this.sparks = new THREE.Points(g, this.sparkMat); this.sparks.frustumCulled = false; this.rig.add(this.sparks); this.resize();
  }
  resize() { const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(this.strain === 2 ? 0.75 : this.economy || this.strain ? 1 : Math.min(devicePixelRatio, 2)); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  setState(s: AvatarState, act: Activity = 'none', text = '') { if (s !== this.state || act !== this.act) { this.since = this.t; this.jolt = 1; } this.state = s; this.act = act; if (text) this.life.text = text; if (!this.raf) this.draw(0.016); }
  setLife(l: Life) { if (l.act !== this.life.act) { this.since = this.t; if (l.act !== 'fly' && l.act !== 'none') this.jolt = 1; } this.life = { ...l, text: l.text || this.life.text }; }
  setGaze(g: [number, number]) { this.cursor = g; }
  setViseme(on: boolean, v: V) { this.viseme = on ? v : null; }
  /** Segurado pelo mouse: estranha no começo e fica bravo se demora. */
  setHeld(on: boolean) { this.held = on ? this.t || 0.001 : 0; }
  private look(): Look & { cur: Activity } {
    const L = LOOKS[this.state]; if (this.held && !['approval', 'listening', 'paused'].includes(this.state)) { const mad = this.t - this.held > 1.6; return { ...(mad ? MOODS.raiva : { ...MOODS.neutro, open: 1, size: 1.1, brow: 0.8, frown: -0.3, mouth: 0.4, mouthW: 0.2, skew: 0, crown: 0.9 }), gaze: 'user', cur: 'none' }; }
    const mine = this.life.act, cur: Activity = mine === 'hold' || mine === 'fly' ? mine : this.act !== 'none' ? this.act : mine === 'guard' ? mine : this.state === 'idle' ? this.life.act : L.act; return { ...L, ...(cur !== 'none' && this.state !== 'paused' ? ACTS[cur] : {}), cur };
  }
  start() {
    if (this.raf) return; this.last = performance.now();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop); const dt = (now - this.last) / 1000, moving = !['none', 'sleep', 'bored'].includes(this.life.act); const active = this.viseme || this.held || moving || this.t - this.since < 2 || !['idle', 'paused', 'offline'].includes(this.state);
      const target = this.strain === 2 ? (active ? 12 : 6) : this.economy ? 15 : this.state === 'paused' && this.t - this.since > 3 ? 10 : active ? (this.strain ? 30 : 60) : this.strain ? 20 : 30; if (dt < 1 / target - 0.004) return;
      this.last = now; this.draw(Math.min(dt, 0.1)); this.acc += dt; this.frame++; if (this.acc >= 1) { this.fps = this.frame / this.acc; this.acc = 0; this.frame = 0; this.slow = active && !this.economy && this.fps < target * 0.55 ? this.slow + 1 : 0; if (this.slow >= 4 && this.strain < 2) { this.strain++; this.slow = 0; this.resize(); } }
    }; this.raf = requestAnimationFrame(loop);
  }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }
  /** Avança e desenha de uma vez; usado nos testes e nas capturas. */
  step(seconds: number) { for (let i = 0; i < seconds * 30; i++) this.advance(1 / 30); this.renderer.render(this.scene, this.camera); }
  private draw(dt: number) { this.advance(dt); this.renderer.render(this.scene, this.camera); }

  private advance(dt: number) {
    this.t += dt; const t = this.t, c = this.c, f = this.f, L = this.look(), m = this.reduced ? 0 : 1, side = this.life.side, quick = this.reduced ? 30 : 1, d = (k: keyof typeof c, v: number, l = 6) => { c[k] = damp(c[k], v, l * quick, dt); };
    const flying = L.cur === 'fly'; d('vx', flying ? this.life.vx * m : 0, 7); d('vy', flying ? this.life.vy * m : 0, 7); const speed = Math.min(1, Math.hypot(c.vx, c.vy));
    this.props.update(L.cur, side, t, dt, this.life.text); const at = this.props.focus, prop = L.gaze === 'prop', lifted = prop || ['tabs', 'screen', 'search', 'files'].includes(L.cur);
    // Olhar e cabeça
    if (t > this.saccadeAt) { const bored = L.gaze === 'bored'; this.saccadeAt = t + (bored ? 2 : 1.1) + Math.random() * 2.6; const k = bored ? 0.9 : 0.3; this.saccade = [(Math.random() - 0.5) * k * m, (Math.random() - 0.5) * (bored ? 0.5 : 0.2) * m]; }
    const sc = this.saccade, roll = L.gaze === 'bored' && m ? Math.max(0, Math.sin(t * 0.55)) ** 12 : 0;
    const look: [number, number] = L.gaze === 'cursor' ? [this.cursor[0] + sc[0], -this.cursor[1] + sc[1]] : L.gaze === 'up' ? [-0.55 + sc[0], 0.75] : L.gaze === 'down' ? [sc[0], -0.6] : L.gaze === 'bored' ? [sc[0] + Math.cos(t * 2.6) * roll, -0.1 + sc[1] + roll * 0.9] : prop ? [side * 0.75 + sc[0] * 0.8, clamp((at.y - 0.1) * 1.3, -0.8, 0.8)] : flying ? [c.vx * 0.9, c.vy * 0.6] : [0, 0];
    d('gx', look[0], L.gaze === 'bored' ? 5 : 14); d('gy', look[1], L.gaze === 'bored' ? 5 : 14);
    d('yaw', lifted ? side * 0.5 : flying ? c.vx * 0.7 : c.gx * 0.36, 5); d('nod', lifted ? (at.y - 0.1) * 0.2 : c.gy * 0.2, 5); d('lean', flying ? -c.vx * 0.38 : 0, 5); d('shift', lifted ? -side * 0.78 : 0, 5); d('grow', lifted ? 0.95 : 1.08 - L.shake * 0.05, 5);
    for (const k of MUSCLES) d(k, k === 'sparks' && (this.economy || this.reduced) ? 0 : k === 'shake' ? L[k] * m : L[k], k === 'open' ? 13 : k === 'brow' || k === 'frown' ? 11 : 8);
    const talk = this.viseme && ({ rest: [0.1, 0.4], a: [1, 0.5], e: [0.45, 0.75], o: [0.9, 0.12], m: [0, 0.3] } as const)[this.viseme]; d('mouth', talk ? talk[0] : L.mouth, talk ? 24 : 9); d('mouthW', talk ? talk[1] : L.mouthW, talk ? 24 : 9);
    if (L.open > 0.2 && t > this.blinkAt) { this.blink = 1; this.blinkAt = t + 2 + Math.random() * 4 - (Math.random() < 0.18 ? 1.8 : 0); }
    this.blink = Math.max(0, this.blink - dt * (L.gaze === 'bored' ? 2.6 : 7)); const bl = Math.sin(this.blink * Math.PI) * (1 - c.happy * 0.6); this.jolt = Math.max(0, this.jolt - dt * 3.2); const pop = Math.sin(this.jolt * Math.PI) * m;
    // Energia: bate devagar, treme na raiva e dá um clarão a cada mudança.
    const beat = 0.5 + 0.5 * Math.sin(t * (this.state === 'approval' ? 5 : 2.6)) * m, flick = c.shake * 0.14 * Math.sin(t * 37) * Math.sin(t * 23), power = c.power * (1 - c.pulse * 0.28 + c.pulse * 0.5 * beat) + pop * 0.7 + flick + (this.viseme ? c.mouth * 0.3 : 0);
    const u = f.u, k = 1 - Math.exp(-8 * dt); this.eyeCol.lerp(this.tmp.set(L.eye), k); u.uEyeCol.value.copy(this.eyeCol); u.uLine.value.lerp(this.tmp.set(L.line), k); u.uPower.value = power; u.uTime.value = t * m;
    u.uEye.value.set(c.open, c.happy, c.slant, c.size); u.uMouth.value.set(c.smile, c.mouth, c.mouthW, c.teeth); u.uGaze.value.set(c.gx * 0.062, c.gy * 0.034, 0, 0); u.uMore.value.set(c.skew, c.iris, c.focus, c.lazy); u.uBlink.value.set(bl, bl);
    this.light.color.copy(u.uLine.value); this.light.intensity = Math.max(0, power - 0.9) * 0.16;
    for (const h of f.halos) { h.material.color.copy(u.uLine.value).lerp(this.eyeCol, 0.25).multiplyScalar(0.5 + power * 0.35); h.material.opacity = Math.min(1, c.open * 1.3) * (1 - bl) * clamp(0.1 + power * 0.35, 0, 1); h.scale.set(0.8 + c.shake * 0.6, 0.5 - c.shake * 0.12, 1); }
    // Corpo todo: flutua, pula de alegria e treme de raiva.
    const br = Math.sin(t * 1.55) * m * c.bob, party = L.cur === 'dance' || L.cur === 'wave' || this.state === 'done', hop = party ? Math.abs(Math.sin(t * 5.5)) * 0.12 * m : 0, jig = L.cur === 'dance' ? Math.sin(t * 5.5) * m : 0, sh = c.shake * (0.5 + 0.5 * Math.sin(t * 2.1));
    this.rig.position.set(c.shift, (c.grow - 0.95) * -0.25 - 0.05 + br * 0.04 + hop, 0); f.root.scale.setScalar(c.grow * (1 + pop * 0.05));
    f.root.rotation.set(flying ? speed * 0.1 - c.vy * 0.2 : 0, 0, c.lean + jig * 0.16);
    f.head.position.set(Math.sin(t * 41) * 0.012 * sh, Math.sin(t * 53) * 0.01 * sh, c.shake * 0.12);
    f.head.rotation.set(-(c.nod + c.pitch) + Math.sin(t * 1.55 - 0.6) * 0.015 * m + (this.viseme ? Math.sin(t * 6) * 0.02 : 0), c.yaw + jig * 0.22, c.tilt + Math.sin(t * 0.63) * 0.018 * m - c.lean * 0.3 + Math.sin(t * 47) * 0.008 * sh);
    // Placas
    const put = (p: Part, x = 0, y = 0, z = 0, rz = 0) => { const h = p.userData.home as THREE.Vector3; p.position.set(h.x + x, h.y + y, h.z + z); p.rotation.z = rz; }, s2 = [-1, 1] as const, gapK = c.spread * (1 + 0.25 * Math.sin(t * 9) * m) + pop * 0.5, breathe = (i: number) => Math.sin(t * 1.55 - i * 0.7) * 0.004 * m;
    s2.forEach((s, i) => {
      const up = c.brow * 0.085 + s * c.cocked * 0.075 + bl * -0.012;
      put(f.brows[i]!, -s * Math.max(0, c.frown) * 0.03, up - Math.max(0, c.frown) * 0.012, 0.012 + gapK * 0.025, s * (c.frown * 0.2 + s * c.cocked * 0.05));
      put(f.cheeks[i]!, s * gapK * 0.035, Math.max(0, c.smile) * 0.022 + c.happy * 0.04 - c.mouth * 0.012 + breathe(1), gapK * 0.03 + c.happy * 0.015, s * (c.happy * 0.05 - gapK * 0.03));
      put(f.foreheads[i]!, s * gapK * 0.035, gapK * 0.045 + Math.max(0, c.brow) * 0.03 + breathe(2), gapK * 0.02, -s * gapK * 0.04); put(f.temples[i]!, s * gapK * 0.05, breathe(3));
      f.blades[i]!.forEach((b, j) => { const h = b.userData.home as THREE.Vector3, flap = Math.sin(t * (1.55 + c.sparks * 2) - j * 0.8) * (0.02 + c.sparks * 0.03) * m; b.position.copy(h); b.rotation.set(-0.12 + (c.crown < 0 ? c.crown * 0.55 : c.crown * 0.14) - speed * 0.5, 0, s * (-c.crown * 0.07 * (1 - j * 0.3) + flap * 0.6 - (c.crown < 0 ? c.crown * 0.22 : 0) - pop * 0.08)); });
      const tb = f.turbines[i]!; tb.spin.rotation.y += dt * (0.3 + c.spin * 3.2) * m; tb.o.position.x = s * (0.84 + gapK * 0.04);
    });
    put(f.crest, 0, gapK * 0.03 + breathe(2), gapK * 0.04); put(f.gem, 0, gapK * 0.03, gapK * 0.04); f.gem.rotation.y = Math.sin(t * 0.9) * 0.25 * m; (f.gem.material as THREE.MeshPhysicalMaterial).emissiveIntensity = 0.25 + power * 0.5;
    put(f.nose, 0, Math.max(0, c.frown) * 0.012, 0); put(f.lip, 0, Math.max(0, c.smile) * 0.012 + c.mouth * 0.012 + gapK * 0.01, gapK * 0.01, c.skew * 0.02); f.jaw.rotation.x = c.mouth * 0.16; f.jaw.position.y = -0.1 - c.mouth * 0.05 - gapK * 0.02;
    // Apagado ou pausado, o metal perde o brilho.
    const dull = this.state === 'offline' || this.state === 'paused' ? 0.45 : 1; for (const g of f.metals) g.envMapIntensity = damp(g.envMapIntensity, dull, 4, dt);
    this.sparkMat.opacity = c.sparks; this.sparks.visible = c.sparks > 0.02;
    if (this.sparks.visible) { const a = this.sparks.geometry.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < a.count; i++) { const q = i / a.count, v = (t * (0.2 + 0.13 * ((i * 7) % 5)) + q * 9) % 1, r = 0.95 + 0.3 * Math.sin(i * 12.9), w = i * 2.4 + t * 0.5; a.setXYZ(i, Math.cos(w) * r - c.vx * v * 1.8, -1.15 + v * 2.7 - c.vy * v, Math.sin(w) * r * 0.7); } a.needsUpdate = true; }
  }
  info() { return { strain: this.strain, tris: this.renderer.info.render.triangles, calls: this.renderer.info.render.calls, fps: this.fps }; }
}
