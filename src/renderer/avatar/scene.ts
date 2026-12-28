import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { AvatarState } from '../../shared/contract';
import { LOOKS, type Mouth } from './states';

/** Pintura azul-cobalto sob o esmalte: traços de pincel nas têmporas, na testa e no queixo. */
function underglaze(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1172; const x = c.getContext('2d')!;
  x.fillStyle = '#c4d8cb'; x.fillRect(0, 0, c.width, c.height);
  const P = (u: number, v: number): [number, number] => [((u + 1.2) / 2.4) * c.width, (1 - (v + 1.35) / 2.75) * c.height];
  const stroke = (pts: [number, number][], w: number, a = 0.85) => { // traço que afina nas pontas
    const curve = new THREE.CatmullRomCurve3(pts.map(([u, v]) => new THREE.Vector3(u, v, 0))); x.fillStyle = `rgba(24,56,138,${a})`;
    for (let i = 0; i <= 160; i++) { const t = i / 160, p = curve.getPoint(t), [px, py] = P(p.x, p.y); x.beginPath(); x.arc(px, py, Math.max(0.4, w * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08)), 0.8)), 0, 7); x.fill(); }
  };
  const leaf = (u: number, v: number, r: number, l: number) => { const [px, py] = P(u, v); x.save(); x.translate(px, py); x.rotate(-r); const g = x.createLinearGradient(0, 0, l, 0); g.addColorStop(0, 'rgba(20,48,128,.95)'); g.addColorStop(1, 'rgba(48,96,180,.7)'); x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.45, -l * 0.3, l, 0); x.quadraticCurveTo(l * 0.45, l * 0.3, 0, 0); x.fill(); x.restore(); };
  for (const s of [-1, 1]) {
    stroke([[s * 0.84, 0.0], [s * 0.8, 0.36], [s * 0.64, 0.68], [s * 0.36, 0.9]], 8, 0.95);
    for (const [u, v, r] of [[0.82, 0.16, 2.3], [0.81, 0.34, 0.9], [0.75, 0.5, 2.6], [0.68, 0.63, 1.1], [0.56, 0.76, 2.9], [0.45, 0.85, 1.5], [0.36, 0.9, 2.6]] as const) leaf(s * u, v, s > 0 ? r : Math.PI - r, 84);
    stroke([[s * 0.12, -1.08], [s * 0.24, -1.0], [s * 0.3, -0.9]], 5, 0.85);
  }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; leaf(Math.cos(a) * 0.02, 0.7 + Math.sin(a) * 0.02, a, 74); }
  const [dx, dy] = P(0, 0.7); x.fillStyle = '#d8a64a'; x.beginPath(); x.arc(dx, dy, 13, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.flipY = true; return t;
}
const damp = THREE.MathUtils.damp;
interface Plate { o: THREE.Object3D; home: THREE.Vector3; dir: THREE.Vector3; axis: THREE.Vector3; phase: number; k: number; from: THREE.Vector3 }

export class AvatarScene {
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(24, 1 / 1.24, 0.1, 30);
  private face!: THREE.Object3D; private plates: Plate[] = []; private get: Record<string, THREE.Object3D> = {};
  private glow = new THREE.Color(LOOKS.starting.glow); private coreMat = new THREE.ShaderMaterial({ uniforms: { glow: { value: this.glow }, power: { value: 1 }, time: { value: 0 } }, vertexShader: 'varying vec3 n;varying vec3 p;void main(){n=normalize(normalMatrix*normal);vec4 m=modelViewMatrix*vec4(position,1.);p=position;gl_Position=projectionMatrix*m;}', fragmentShader: 'uniform vec3 glow;uniform float power;uniform float time;varying vec3 n;varying vec3 p;void main(){float v=.5+.5*sin(p.y*7.-time*1.6+sin(p.x*5.+time)*1.4);gl_FragColor=vec4(glow*(.35+.65*v)*power+vec3(.012,.03,.028),1.);\n#include <colorspace_fragment>\n}' });
  private iris!: THREE.MeshStandardMaterial; private ring!: THREE.MeshStandardMaterial; private glaze!: THREE.MeshPhysicalMaterial; private light = new THREE.PointLight('#f2c46b', 0, 6);
  private motes!: THREE.Points; private moteMat = new THREE.PointsMaterial({ size: 0.06, color: '#e8c069', transparent: true, opacity: 0, depthWrite: false });
  private state: AvatarState = 'starting'; private since = 0; private t = 0; private last = 0; private frame = 0; private raf = 0; private acc = 0;
  private cur = { gap: 0.9, lid: 1, brow: 0, browTilt: 0, tilt: 0, spin: 0, gx: 0, gy: 0, pulse: 0, parts: 0, sat: 1, mouth: { aberta: 0, larga: 0, redonda: 0, sorriso: 0, triste: 0, fechada: 0 } as Record<Mouth, number> };
  private blinkAt = 2.5; private blink = 0; private saccade: [number, number] = [0, 0]; private saccadeAt = 0; private cursor: [number, number] = [0, 0]; private visemes: Partial<Record<Mouth, number>> | null = null;
  economy = false; reduced = false; fps = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power', failIfMajorPerformanceCaveat: false });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.camera.position.set(0, -0.06, 9.2);
  }
  async load(url: string) {
    const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = 0.55; pm.dispose();
    const key = new THREE.DirectionalLight('#fff4e0', 2.1); key.position.set(-2.4, 3, 4); const rim = new THREE.DirectionalLight('#9fc4ff', 1.3); rim.position.set(3, 1, -1.5); this.light.position.set(0, 0, 0.2); this.scene.add(key, rim);
    const { scene } = await new GLTFLoader().loadAsync(url); this.face = scene.getObjectByName('rosto') ?? scene; this.scene.add(this.face); this.face.add(this.light);
    this.glaze = new THREE.MeshPhysicalMaterial({ map: underglaze(), roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.2 });
    const lid = new THREE.MeshPhysicalMaterial({ color: '#a9c4b5', roughness: 0.4, clearcoat: 0.9, clearcoatRoughness: 0.15, side: THREE.DoubleSide });
    this.face.traverse((o) => { this.get[o.name] = o; const m = o as THREE.Mesh; if (!m.isMesh) return; const n = (m.material as THREE.Material).name; if (n === 'porcelana') m.material = o.name.startsWith('palpebra') ? lid : this.glaze; if (n === 'nucleo') m.material = this.coreMat; if (n === 'iris') { this.iris = m.material as THREE.MeshStandardMaterial; this.iris.emissiveIntensity = 0.95; } if (n === 'ouro') (m.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide; if (n === 'anel') this.ring = m.material as THREE.MeshStandardMaterial; if (n === 'labio') m.material = new THREE.MeshPhysicalMaterial({ color: '#7fa594', roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.15 }); });
    for (const o of this.face.children) if (/^placa_/.test(o.name)) { const i = this.plates.length, h = o.position.clone(), dir = new THREE.Vector3(h.x, h.y * 0.9, 0.35).normalize(); this.plates.push({ o, home: h, dir, axis: new THREE.Vector3(-dir.y, dir.x, 0.3).normalize(), phase: i * 1.7, k: 0.75 + ((i * 37) % 10) / 18, from: new THREE.Vector3() }); }
    // Olhos, sobrancelhas e boca acompanham a placa em que estão.
    this.scene.updateMatrixWorld(true); for (const [plate, parts] of [['placa_1', ['olho_R', 'sobrancelha_R']], ['placa_2', ['olho_L', 'sobrancelha_L']], ['placa_5', ['boca', 'boca_interior']]] as const) for (const n of parts) this.get[plate]?.attach(this.get[n]!);
    const n = 46, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) p.set([0, 0, 0], i * 3); const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(p, 3)); this.motes = new THREE.Points(mg, this.moteMat); this.motes.frustumCulled = false; this.face.add(this.motes);
    this.resize();
  }
  resize() { const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(this.economy ? 1 : Math.min(devicePixelRatio, 2)); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  setState(s: AvatarState) { if (s === this.state) return; this.state = s; this.since = this.t; if (!this.raf) this.draw(0.016); }
  setGaze(g: [number, number]) { this.cursor = g; }
  setViseme(on: boolean, v: 'rest' | 'a' | 'e' | 'o' | 'm') { this.visemes = on ? ({ rest: { aberta: 0.12 }, a: { aberta: 0.9 }, e: { larga: 0.8, aberta: 0.15 }, o: { redonda: 0.9 }, m: { fechada: 0.9 } } as const)[v] : null; }
  start() { if (this.raf) return; this.last = performance.now(); const loop = (now: number) => { this.raf = requestAnimationFrame(loop); const dt = (now - this.last) / 1000; const active = this.visemes || this.t - this.since < 2 || !['idle', 'paused', 'offline'].includes(this.state); const target = this.economy ? 15 : this.state === 'paused' && !active ? 12 : active ? 60 : 30; if (dt < 1 / target - 0.004) return; this.last = now; this.draw(Math.min(dt, 0.1)); this.acc += dt; this.frame++; if (this.acc > 1) { this.fps = this.frame / this.acc; this.acc = 0; this.frame = 0; } }; this.raf = requestAnimationFrame(loop); }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }
  /** Avança e desenha de uma vez; usado nos testes e nas capturas. */
  step(seconds: number) { for (let i = 0; i < seconds * 30; i++) this.advance(1 / 30); this.renderer.render(this.scene, this.camera); }
  private draw(dt: number) { this.advance(dt); this.renderer.render(this.scene, this.camera); }

  private advance(dt: number) {
    this.t += dt; const t = this.t, L = LOOKS[this.state], c = this.cur, calm = this.reduced ? 0 : 1, age = t - this.since, k = this.reduced ? 30 : 5;
    const d = (a: number, b: number, l = k) => damp(a, b, l, dt);
    c.gap = d(c.gap, L.gap, this.state === 'starting' ? 1.2 : 4); c.brow = d(c.brow, L.brow); c.browTilt = d(c.browTilt, L.browTilt); c.tilt = d(c.tilt, L.tilt, 3.5); c.spin = d(c.spin, L.spin * calm, 2.5); c.pulse = d(c.pulse, L.pulse); c.parts = d(c.parts, this.economy || this.reduced ? 0 : L.particles, 2.5); c.sat = d(c.sat, L.saturation, 3);
    this.glow.lerp(new THREE.Color(L.glow), 1 - Math.exp(-6 * dt));
    // olhar
    if (t > this.saccadeAt) { this.saccadeAt = t + 1.4 + Math.random() * 2.8; this.saccade = [(Math.random() - 0.5) * 0.25, (Math.random() - 0.5) * 0.18]; }
    const goal: [number, number] = L.gaze === 'cursor' ? [this.cursor[0] + this.saccade[0] * calm, -this.cursor[1] + this.saccade[1] * calm] : L.gaze === 'up' ? [-0.55 + this.saccade[0] * calm, 0.6] : L.gaze === 'down' ? [this.saccade[0] * 2 * calm, -0.55] : [0, 0];
    c.gx = d(c.gx, goal[0], 11); c.gy = d(c.gy, goal[1], 11);
    for (const s of ['L', 'R']) { const i = this.get[`iris_${s}`]; if (i) { const k = Number(this.get[`olho_${s}`]?.userData.inclinacao ?? 0); i.position.set(c.gx * 0.085, 0.012 + c.gy * 0.03, 0.05 + k * c.gx * 0.085); i.rotation.y = -Math.atan(k) * 0.85; const w = this.state === 'listening' || this.state === 'approval' ? 1.12 : 1; i.scale.setScalar(damp(i.scale.x, w, 8, dt)); } }
    // piscadas
    if (L.lid < 0.9 && t > this.blinkAt) { this.blink = 1; this.blinkAt = t + 2.2 + Math.random() * 4 + (Math.random() < 0.15 ? -2 : 0); }
    this.blink = Math.max(0, this.blink - dt * 6.5); const bl = Math.sin(Math.min(1, this.blink) * Math.PI);
    c.lid = d(c.lid, L.lid, 7); const shut = Math.min(1, c.lid + bl * (1 - c.lid));
    for (const s of ['L', 'R']) { const p = this.get[`palpebra_${s}`] as THREE.Mesh | undefined; if (p?.morphTargetInfluences) p.morphTargetInfluences[0] = shut; const b = this.get[`sobrancelha_${s}`]; if (b) { b.userData.y ??= b.position.y; b.position.y = b.userData.y + c.brow - bl * 0.008; b.rotation.z = (s === 'L' ? 1 : -1) * c.browTilt * 0.9; } }
    // boca: a fala tem prioridade sobre a expressão
    const want = this.visemes ?? L.mouth; for (const m of Object.keys(c.mouth) as Mouth[]) c.mouth[m] = d(c.mouth[m], want[m] ?? 0, this.visemes ? 20 : 7);
    for (const n of ['boca', 'boca_interior']) { const m = this.get[n] as THREE.Mesh | undefined; if (m?.morphTargetDictionary && m.morphTargetInfluences) for (const key of Object.keys(c.mouth) as Mouth[]) m.morphTargetInfluences[m.morphTargetDictionary[key]!] = c.mouth[key]; }
    // placas
    const err = this.state === 'error' ? Math.min(1, age * 2) : 0;
    for (const [i, p] of this.plates.entries()) {
      const wob = calm * c.gap * (0.35 * Math.sin(t * 1.3 + p.phase)); const g = c.gap * p.k * 1.5 + wob;
      p.o.position.copy(p.home).addScaledVector(p.dir, g); p.o.quaternion.setFromAxisAngle(p.axis, (c.gap * 0.55 * Math.sin(t * 0.8 * calm + p.phase)));
      if (i === 8 || i === 6) { p.o.position.y -= err * (i === 6 ? 0.05 : 0.03); p.o.rotation.z -= err * (i === 6 ? 0.1 : -0.06); }
    }
    // cabeça, anel e luz interna
    const br = Math.sin(t * 1.5) * calm * L.breathe, beat = 0.5 + 0.5 * Math.sin(t * (this.state === 'approval' ? 4.2 : 6)) * calm;
    this.face.position.y = br * 0.022; this.face.scale.setScalar(0.985 + br * 0.004 + (this.state === 'done' && !this.reduced ? 0.04 * Math.exp(-age * 5) * Math.sin(age * 16) : 0));
    this.face.rotation.set(-c.gy * 0.1 + (this.state === 'paused' ? 0.13 : 0) + (this.state === 'approval' ? 0.03 * Math.sin(Math.min(age, 1) * Math.PI * 4) * calm : 0), c.gx * 0.3 + Math.sin(t * 0.45) * 0.045 * calm, c.tilt * 0.8 + Math.sin(t * 0.6) * 0.008 * calm);
    const ring = this.get.anel; if (ring) { ring.children.forEach((a, i) => { a.rotation.z += dt * c.spin * [1, -0.7, 1.5][i]!; }); ring.scale.setScalar(1 + c.pulse * 0.035 * beat); }
    if (this.ring) { this.ring.emissive.copy(this.glow); this.ring.emissiveIntensity = 0.35 + 0.9 * c.pulse * beat; }
    if (this.iris) { this.iris.color.copy(this.glow).multiplyScalar(0.15); this.iris.emissive.copy(this.glow); }
    this.coreMat.uniforms.time!.value = t * calm; this.coreMat.uniforms.power!.value = 0.55 + c.gap * 3 + c.pulse * 0.6 * beat; this.light.color.copy(this.glow); this.light.intensity = c.gap * 14;
    this.glaze.color.setScalar(0.72 + 0.28 * c.sat); this.scene.environmentIntensity = 0.4 + 0.15 * c.sat;
    // lascas de ouro que circulam pelas frestas
    this.moteMat.opacity = c.parts * 0.9; this.motes.visible = c.parts > 0.02;
    if (this.motes.visible) { const a = this.motes.geometry.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < a.count; i++) { const f = i / a.count, u = t * (0.25 + 0.3 * ((i * 7) % 5) / 5) + f * 40, r = 1.12 + 0.24 * Math.sin(i * 12.9) + c.gap; a.setXYZ(i, Math.cos(u) * r, Math.sin(i * 4.1 + t * 0.35) * 1.15, Math.sin(u) * r * 0.6); } a.needsUpdate = true; }
  }
  info() { return { tris: this.renderer.info.render.triangles, calls: this.renderer.info.render.calls, fps: this.fps }; }
}
