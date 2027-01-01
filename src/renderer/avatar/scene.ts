import * as THREE from 'three';
import type { Activity, AvatarState, Life } from '../../shared/contract';
import { Glitch } from './glitch';
import { Mask } from './mask';
import { ACTS, LOOKS, SCARES, type Look, type Scare } from './states';

const damp = THREE.MathUtils.damp, clamp = THREE.MathUtils.clamp;
type V = 'rest' | 'a' | 'e' | 'o' | 'm';
const MUSCLES = ['open', 'happy', 'slant', 'wide', 'smile', 'skew', 'tilt', 'pitch', 'pulse', 'bob', 'decay', 'echo', 'slab', 'beam', 'shake'] as const;

/** Sem placa de vídeo o Chromium desenha pelo processador; aí o avatar precisa pedir bem menos. */
function softwareGl() {
  const g = document.createElement('canvas').getContext('webgl2'); if (!g) return false; const x = g.getExtension('WEBGL_debug_renderer_info'); const n = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext(); return /swiftshader|basic render|llvmpipe|softpipe|warp/i.test(n);
}
export class AvatarScene {
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(20, 1.2, 0.1, 40); private mask!: Mask; private glitch = new Glitch();
  private state: AvatarState = 'starting'; private act: Activity = 'none'; private life: Life = { act: 'none', vx: 0, vy: 0, side: -1, text: '' }; private since = 0; private t = 0; private last = 0; private frame = 0; private raf = 0; private acc = 0;
  private c = { open: 0, happy: 0, slant: 0, wide: 1, smile: 0.1, mouth: 0, mouthW: 0.4, skew: 0, tilt: 0, pitch: 0, pulse: 0, bob: 1, decay: 0.9, echo: 0, slab: 0, beam: 0, shake: 0, melt: 0, yaw: 0, nod: 0, gx: 0, gy: 0, vx: 0, vy: 0 };
  private blinkAt = 2.5; private blink = [0, 0]; private saccade: [number, number] = [0, 0]; private saccadeAt = 0; private cursor: [number, number] = [0, 0]; private viseme: V | null = null;
  private fx: { kind: Scare; t0: number } | null = null; private fxAt = 6; private bag: Scare[] = []; private burst = 0;
  economy = false; reduced = false; fps = 0;
  /** 0 normal, 1 placa fraca, 2 sem placa. Sobe sozinho quando os quadros não acompanham. */
  private strain = 0; private slow = 0;

  constructor(private canvas: HTMLCanvasElement) {
    if (softwareGl()) this.strain = 2;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: false });
    this.renderer.setClearColor(0, 0); this.camera.position.set(0, 0.2, 10.2); this.camera.lookAt(0, 0.2, 0);
  }
  async load() { this.mask = new Mask(); this.mask.group.scale.setScalar(1.16); this.scene.add(this.mask.group); this.resize(); }
  resize() {
    const w = innerWidth, h = innerHeight, r = this.strain === 2 ? 0.75 : this.economy || this.strain ? 1 : Math.min(devicePixelRatio, 2); this.renderer.setPixelRatio(r); this.renderer.setSize(w, h, false);
    this.glitch.resize(w * r, h * r, this.strain || this.economy ? 1 : r > 1.5 ? 1.5 : 2); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  setState(s: AvatarState, act: Activity = 'none', text = '') { if (s !== this.state || act !== this.act) { this.since = this.t; this.jolt(); } this.state = s; this.act = act; if (text) this.life.text = text; if (!this.raf) this.draw(0.016); }
  setLife(l: Life) { if (l.act !== this.life.act) { this.since = this.t; this.jolt(); } this.life = { ...l, text: l.text || this.life.text }; }
  setGaze(g: [number, number]) { this.cursor = g; }
  setViseme(on: boolean, v: V) { this.viseme = on ? v : null; }
  /** Toda troca de expressão passa por uma falha curta. */
  private jolt() { this.burst = 0.75; this.fx = null; this.fxAt = this.t + 5 + Math.random() * 9; }
  scare(kind: Scare) { this.fx = { kind, t0: this.t }; if (!SCARES[kind].slow) this.burst = 0.8; }
  private look(): Look & { cur: Activity } {
    const L = LOOKS[this.state]; const mine = this.life.act, cur: Activity = mine === 'hold' || mine === 'fly' ? mine : this.act !== 'none' ? this.act : mine === 'guard' ? mine : this.state === 'idle' ? this.life.act : L.act;
    return { ...L, ...(cur !== 'none' && this.state !== 'paused' ? ACTS[cur] : {}), ...(this.fx ? SCARES[this.fx.kind].look : {}), cur };
  }
  start() {
    if (this.raf) return; this.last = performance.now();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop); const dt = (now - this.last) / 1000, moving = this.life.act !== 'none' && this.life.act !== 'sleep'; const active = this.viseme || moving || this.fx || this.t - this.since < 2 || !['idle', 'paused', 'offline'].includes(this.state);
      const target = this.strain === 2 ? (active ? 12 : 6) : this.economy ? 15 : this.state === 'paused' && this.t - this.since > 3 ? 10 : active ? (this.strain ? 30 : 60) : this.strain ? 20 : 30; if (dt < 1 / target - 0.004) return;
      this.last = now; this.draw(Math.min(dt, 0.1)); this.acc += dt; this.frame++; if (this.acc >= 1) { this.fps = this.frame / this.acc; this.acc = 0; this.frame = 0; this.slow = active && !this.economy && this.fps < target * 0.55 ? this.slow + 1 : 0; if (this.slow >= 4 && this.strain < 2) { this.strain++; this.slow = 0; this.resize(); } }
    }; this.raf = requestAnimationFrame(loop);
  }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }
  /** Avança e desenha de uma vez; usado nos testes e nas capturas. */
  step(seconds: number) { for (let i = 0; i < seconds * 30; i++) this.advance(1 / 30); this.glitch.render(this.renderer, this.scene, this.camera); }
  private draw(dt: number) { this.advance(dt); this.glitch.render(this.renderer, this.scene, this.camera); }

  /** Sorteia o próximo susto. Dormindo, em pausa, ouvindo ou falando ele não interrompe. */
  private haunt() {
    if (this.fx && this.t - this.fx.t0 > SCARES[this.fx.kind].secs) { this.fx = null; this.burst = 0.9; this.fxAt = this.t + 7 + Math.random() * 12; }
    const calm = this.state === 'idle' && this.act === 'none' && !['sleep', 'hold', 'fly'].includes(this.life.act);
    if (this.reduced || this.viseme || !calm) { if (this.reduced) this.fx = null; this.fxAt = Math.max(this.fxAt, this.t + 3); return; }
    if (!this.fx && this.t > this.fxAt) { if (!this.bag.length) this.bag = (Object.keys(SCARES) as Scare[]).concat('grin', 'tear').sort(() => Math.random() - 0.5); this.scare(this.bag.pop()!); }
  }
  private advance(dt: number) {
    this.t += dt; this.haunt(); const t = this.t, c = this.c, L = this.look(), m = this.reduced ? 0 : 1, age = t - this.since, side = this.life.side, quick = this.reduced ? 30 : 1, creep = this.fx && SCARES[this.fx.kind].slow ? 0.28 : 1, d = (k: keyof typeof c, v: number, l = 6) => { c[k] = damp(c[k], v, l * quick * creep, dt); };
    const flying = L.cur === 'fly'; d('vx', flying ? this.life.vx * m : 0, 7); d('vy', flying ? this.life.vy * m : 0, 7);
    // olhar: salta de um ponto a outro, nunca desliza
    if (t > this.saccadeAt) { this.saccadeAt = t + 0.9 + Math.random() * 2.8; this.saccade = [(Math.random() - 0.5) * 0.3 * m, (Math.random() - 0.5) * 0.2 * m]; }
    const sc = this.saccade, read = (t * 0.75) % 1, look: [number, number] = L.gaze === 'cursor' ? [this.cursor[0] + sc[0], -this.cursor[1] + sc[1]] : L.gaze === 'up' ? [-0.5 + sc[0], 0.25 + sc[1]] : L.gaze === 'down' ? [sc[0], -0.7] : L.gaze === 'side' ? [side * 0.7 + sc[0], sc[1]] : L.gaze === 'sweep' ? [Math.sin(t * 0.9) * 0.95 * (m || 0.3), 0.02] : L.gaze === 'read' ? [(Math.floor(read * 5) / 4 - 0.5) * 1.3 * m, 0.35 - (Math.floor(t * 0.75) % 5) * 0.2] : flying ? [c.vx * 0.9, c.vy * 0.6] : [0, 0];
    d('gx', clamp(look[0], -1, 1), 18); d('gy', clamp(look[1], -1, 1), 18); d('yaw', flying ? c.vx * 0.6 : c.gx * (L.gaze === 'sweep' ? 0.42 : 0.3), 5); d('nod', c.gy * 0.17, 5);
    const step = Math.floor(age * 2.6), dance = L.cur === 'dance' && m ? (step % 2 ? 1 : -1) * (step % 8 > 5 ? 0.5 : 0.24) : 0;
    for (const k of MUSCLES) d(k, L[k] + (k === 'tilt' ? dance : 0), k === 'open' ? 13 : k === 'tilt' && this.fx?.kind === 'snap' ? 40 : 8); d('melt', this.fx?.kind === 'melt' ? 1 : 0, 4);
    const talk = this.viseme && ({ rest: [0.12, 0.5], a: [0.95, 0.6], e: [0.45, 0.95], o: [0.85, 0.2], m: [0, 0.45] } as const)[this.viseme]; d('mouth', talk ? talk[0] : L.mouth, talk ? 24 : 9); d('mouthW', talk ? talk[1] : L.mouthW, talk ? 24 : 9);
    // Os olhos piscam fora de compasso, e às vezes só um deles.
    if (L.open > 0.2 && L.cur !== 'guard' && t > this.blinkAt) { const one = Math.random(); this.blink = [one < 0.2 ? 0 : 1, one > 0.8 ? 0 : 1.35]; this.blinkAt = t + 2.5 + Math.random() * 5; }
    const k = this.mask, u = k.u; u.uGlow.value.lerp(new THREE.Color().setStyle(L.glow, THREE.LinearSRGBColorSpace), 1 - Math.exp(-9 * dt)); const beat = 0.5 + 0.5 * Math.sin(t * (this.state === 'approval' ? 5 : 2.4)) * m; u.uPower.value = (0.42 + c.pulse * 0.6 * beat) * (c.open > 0.06 || L.cur === 'none' ? 1 : 0.4);
    const quiver = Math.sin(t * 31) * 0.018 * m * c.shake, width = 0.2 + c.mouthW * 0.4; u.uMouth.value.set(c.smile, 0.035 + c.mouth * 0.46 + quiver, width, c.skew); u.uBrow.value.set(c.slant, c.open); u.uDecay.value = c.decay; u.uDull.value = damp(u.uDull.value, this.state === 'offline' || this.state === 'paused' ? 0.62 : 1, 4, dt);
    k.eyes.forEach((e, i) => { this.blink[i] = Math.max(0, this.blink[i]! - dt * 7); const b = Math.sin(Math.min(1, this.blink[i]!) * Math.PI); e.lid.value.set(clamp(c.open * (1 - b), 0, 1), c.happy, c.slant, c.wide * (i ? 1 : 0.72)); e.gaze.value.set(c.gx * 0.75, c.gy * 0.6); });
    // cabeça: pesada, flutua pouco; dançando, quebra o pescoço no compasso
    const br = Math.sin(t * 1.3) * m * c.bob, sh = c.shake * m;
    k.group.position.set(Math.sin(t * 47) * 0.02 * sh, 0.36 + br * 0.03 + Math.sin(t * 39) * 0.016 * sh, 0); k.group.rotation.set(-(c.nod + c.pitch) + (this.viseme ? Math.sin(t * 6) * 0.02 : 0) - c.vy * 0.15, c.yaw + Math.sin(t * 0.5) * 0.06 * m, c.tilt - c.vx * 0.25 + Math.sin(t * 0.7) * 0.015 * m); k.update();
    // falha: muda em degraus, no máximo 11 vezes por segundo, e nunca pisca a imagem inteira
    this.burst = Math.max(0, this.burst - dt * 2.6); const g = this.glitch.u, tick = Math.floor(t * 11), stray = Math.sin(tick * 91.7) > 0.93 ? 0.35 : 0;
    g.uTime.value = m ? t : 0; g.uSeed.value = m ? (tick * 7.13) % 97 : 0; g.uAmp.value = m * Math.min(1.1, L.noise * (0.55 + 0.45 * Math.sin(tick * 2.7)) + this.burst + (L.noise > 0 ? stray : 0)); g.uGlow.value.copy(u.uGlow.value); g.uVel.value.set(c.vx, c.vy); g.uEcho.value = c.echo; g.uSlab.value = c.slab * m; g.uBeam.value = c.beam * m; g.uMelt.value = c.melt * m; g.uSide.value = side;
  }
  info() { return { strain: this.strain, tris: this.renderer.info.render.triangles, calls: this.renderer.info.render.calls, fps: this.fps }; }
}
