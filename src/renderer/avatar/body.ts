/** Corpo do Nexus, feito por código: porcelana celadon, pintura cobalto, emendas de ouro, rosto de laca e cachecol. */
import * as THREE from 'three';

const CELADON = '#9bcab4', COBALT = '#1d3f9e', GOLD = '#e0a93f';
export const headShape = (d: THREE.Vector3, k = 1) => { const y = d.y, cheek = 1 + 0.1 * Math.max(0, -y) - 0.05 * Math.max(0, y); return new THREE.Vector3(d.x * 0.94 * cheek, y * 0.8, d.z * 0.84 * cheek).multiplyScalar(k); };
const dir = (az: number, el: number) => new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));

type Pt = [number, number];
/** Pinta cor, metal e brilho juntos, para o ouro das emendas reagir à luz de verdade. */
function paint(w: number, h: number, draw: (leaf: (x: number, y: number, r: number, l: number) => void, stroke: (p: Pt[], w: number) => void, seam: (p: Pt[], w: number) => void) => void, shift = 0) {
  const mk = (bg: string) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d')!; x.fillStyle = bg; x.fillRect(0, 0, w, h); return x; };
  const col = mk(CELADON), rm = mk('rgb(0,82,0)'), em = mk('#000');
  const leaf = (px: number, py: number, r: number, l: number) => { col.save(); col.translate(px, py); col.rotate(r); const g = col.createLinearGradient(0, 0, l, 0); g.addColorStop(0, 'rgba(18,42,120,.95)'); g.addColorStop(1, 'rgba(70,120,205,.75)'); col.fillStyle = g; col.beginPath(); col.moveTo(0, 0); col.quadraticCurveTo(l * 0.42, -l * 0.3, l, 0); col.quadraticCurveTo(l * 0.42, l * 0.3, 0, 0); col.fill(); col.restore(); };
  const stroke = (p: Pt[], lw: number) => { const c = new THREE.CatmullRomCurve3(p.map(([a, b]) => new THREE.Vector3(a, b, 0))); col.fillStyle = 'rgba(24,56,146,.92)'; for (let i = 0; i <= 220; i++) { const t = i / 220, q = c.getPoint(t); col.beginPath(); col.arc(q.x, q.y, Math.max(0.5, lw * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.06)), 0.7)), 0, 7); col.fill(); } };
  const seam = (p: Pt[], lw: number) => { for (const [x, c, k] of [[col, GOLD, 1], [rm, 'rgb(0,66,255)', 1], [em, '#8a5a12', 0.8]] as const) { x.strokeStyle = c; x.lineWidth = lw * k; x.lineJoin = 'miter'; x.lineCap = 'round'; x.beginPath(); p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); } };
  draw(leaf, stroke, seam);
  const tx = (x: CanvasRenderingContext2D, srgb: boolean) => { const t = new THREE.CanvasTexture(x.canvas); t.wrapS = THREE.RepeatWrapping; t.offset.x = shift; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  return { map: tx(col, true), rm: tx(rm, false), em: tx(em, true) };
}
const porcelain = (t: ReturnType<typeof paint>) => new THREE.MeshPhysicalMaterial({ map: t.map, roughnessMap: t.rm, metalnessMap: t.rm, roughness: 1, metalness: 1, emissiveMap: t.em, emissive: '#ffffff', emissiveIntensity: 0.5, clearcoat: 1, clearcoatRoughness: 0.1 });

const FACE_GLSL = /* glsl */ `
uniform vec3 uGlow; uniform vec4 uEye; uniform vec4 uMouth; uniform vec4 uGaze; uniform vec2 uBlink; uniform float uTime;
float ell(vec2 p, vec2 r){ float k = length(p / r); return (k - 1.) * min(r.x, r.y); }
// Olho: elipse alta, cortada pela pálpebra (abertura e inclinação) e por baixo quando sorri.
float eye(vec2 p, float s, float blink){
  float open = clamp(uEye.x * (1. - blink), 0., 1.); vec2 r = vec2(.165, .225) * uEye.w;
  float d = ell(p, r);
  float lid = p.y - mix(-r.y * .72, r.y * 1.2, open) + s * p.x * uEye.z * 1.6;
  d = max(d, lid);
  float shut = abs(length(vec2(p.x, p.y - .16)) - .2) - .017; shut = max(shut, p.y + .0); shut = max(shut, abs(p.x) - .13);
  float arc = abs(length(vec2(p.x, p.y + .1)) - .155) - .046; arc = max(arc, -p.y - .03);
  d = mix(d, shut, smoothstep(.16, .02, open));
  return mix(d, arc, smoothstep(.3, .7, uEye.y));
}
float mouth(vec2 p){
  float w = .06 + uMouth.z * .16, x = clamp(p.x / w, -1., 1.), c = uMouth.x * .06 * (x * x - .45);
  float o = uMouth.y * .11 * (1. - x * x); float top = p.y - c - .013, bot = c - o * (1. + .4 * uMouth.x) - .013 - p.y;
  return max(max(top, bot), abs(p.x) - w);
}
vec3 face(vec2 uv, inout float mask){
  vec2 p = uv * vec2(1., .7); vec2 g = uGaze.xy;
  float dl = eye(p - vec2(-.35, .0) - g, 1., uBlink.x), dr = eye(p - vec2(.35, .0) - g, -1., uBlink.y), dm = mouth(p - vec2(0., -.27) - g * .55);
  float e = min(dl, dr), aa = fwidth(uv.x) * .9;
  float me = smoothstep(aa, -aa, e), mm = smoothstep(aa, -aa, dm);
  vec2 q = p - g - vec2(p.x < 0. ? -.35 : .35, .0);
  float live = (1. - smoothstep(.3, .7, uEye.y)) * smoothstep(.12, .3, uEye.x);
  vec2 pp = q - g * .42; float pupil = smoothstep(aa * 1.6, -aa * 1.6, ell(pp - vec2(0., .012), vec2(.098, .142) * uEye.w)) * live;
  float spark = max(smoothstep(aa, -aa, length(pp - vec2(.038, .078)) - .036), smoothstep(aa, -aa, length(pp - vec2(-.042, -.055)) - .018)) * live;
  float iris = smoothstep(.14, -.1, pp.y) * pupil;
  float halo = exp(-max(e, 0.) * 13.) * .42 + exp(-max(dm, 0.) * 26.) * .2;
  float blush = uMouth.w * exp(-dot((vec2(abs(p.x), p.y) - vec2(.58, -.22)) * vec2(6., 10.), (vec2(abs(p.x), p.y) - vec2(.58, -.22)) * vec2(6., 10.)));
  float scan = .94 + .06 * sin(p.y * 150. + uTime * 2.);
  mask = clamp(me + mm, 0., 1.);
  return uGlow * (me * (1. - pupil * .97) * (1.02 + 1.1 * q.y) + mm + halo * (1. - me)) * scan + uGlow * iris * me * .13 + vec3(1., .98, .92) * spark * me * 1.15 + vec3(1., .42, .45) * blush * .55;
}`;
export interface FaceUniforms { uGlow: { value: THREE.Color }; uEye: { value: THREE.Vector4 }; uMouth: { value: THREE.Vector4 }; uGaze: { value: THREE.Vector4 }; uBlink: { value: THREE.Vector2 }; uTime: { value: number } }

function facePlate(u: FaceUniforms) {
  const N = 96, R = 20, pos: number[] = [], uv: number[] = [], idx: number[] = [], rim: THREE.Vector3[] = [];
  // Contorno de coruja: dois arcos na testa que se encontram num bico, e o queixo afinado.
  const at = (a: number, r: number) => { const n = 2.35, c = Math.cos(a), s = Math.sin(a); let k = Math.pow(Math.pow(Math.abs(c), n) + Math.pow(Math.abs(s), n), -1 / n); if (s > 0) k *= 1 + 0.1 * Math.pow(Math.abs(Math.sin(2 * a)), 1.2) - 0.36 * Math.exp(-Math.pow(c / 0.2, 2)); else k *= 1 + 0.06 * Math.exp(-Math.pow(c / 0.34, 2)); return [c * k * r * (s < 0 ? 1 - 0.13 * s * s : 1), s * k * r] as const; };
  const put = (x: number, y: number, off: number) => headShape(dir(x * 0.93, y * 0.66 - 0.06), off);
  for (let j = 0; j <= R; j++) for (let i = 0; i <= N; i++) { const r = j / R, [x, y] = at((i / N) * Math.PI * 2, r), p = put(x, y, 1.004 + 0.022 * Math.sqrt(Math.max(0, 1 - Math.pow(r, 6)))); pos.push(p.x, p.y, p.z); uv.push(x, y); }
  for (let j = 0; j < R; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  for (let i = 0; i < 128; i++) { const [x, y] = at((i / 128) * Math.PI * 2, 1.0); rim.push(put(x, y, 1.008)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.MeshPhysicalMaterial({ color: '#070d26', roughness: 0.55, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.3, emissive: '#ffffff', envMapIntensity: 0.35 });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace = uv;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vFace;\n${FACE_GLSL}`).replace('#include <emissivemap_fragment>', 'float fm; totalEmissiveRadiance = face(vFace, fm);'); };
  m.defines = { ...m.defines, USE_UV: '' };
  const ring = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true), 220, 0.02, 8, true), new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.24, emissive: '#6b4208', emissiveIntensity: 0.35 }));
  const o = new THREE.Group(); o.add(new THREE.Mesh(g, m), ring); return o;
}
function headMesh() {
  const g = new THREE.SphereGeometry(1, 96, 72), p = g.getAttribute('position') as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const q = headShape(v); p.setXYZ(i, q.x, q.y, q.z); } g.computeVertexNormals();
  // u=.25 é a frente (+z) na esfera do three.
  const t = paint(2048, 1024, (leaf, stroke, seam) => {
    const F = 2048 * 0.25; // coluna da frente
    for (const s of [-1, 1]) {
      stroke([[F + s * 470, 660], [F + s * 500, 520], [F + s * 460, 380], [F + s * 360, 270]], 9);
      for (const [dx, y, r] of [[494, 600, -0.5], [498, 520, 2.6], [486, 450, -0.9], [458, 382, 2.3], [410, 318, -1.2], [366, 274, 2.0]] as const) leaf(F + s * dx, y, s > 0 ? r : Math.PI - r, 74);
      leaf(F + s * 60, 205, s > 0 ? -0.35 : Math.PI + 0.35, 120); leaf(F + s * 40, 235, s > 0 ? 0.15 : Math.PI - 0.15, 86);
    }
    seam([[F + 30, 0], [F + 60, 90], [F + 20, 150], [F + 110, 215], [F + 150, 300]], 11); seam([[F + 110, 215], [F + 250, 190], [F + 330, 240]], 8); seam([[F + 60, 90], [F + 190, 70]], 6);
    seam([[1200, 1024], [1260, 800], [1180, 640], [1330, 520], [1290, 330], [1420, 180], [1380, 0]], 12); seam([[1330, 520], [1520, 560], [1640, 460]], 9); seam([[F - 380, 1024], [F - 330, 860], [F - 420, 760]], 9);
  });
  return new THREE.Mesh(g, porcelain(t));
}
function ear(s: number) {
  const g = new THREE.SphereGeometry(1, 32, 40), p = g.getAttribute('position') as THREE.BufferAttribute, col = new Float32Array(p.count * 3), a = new THREE.Color(CELADON), b = new THREE.Color(COBALT), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), t = (p.getY(i) + 1) / 2, z = p.getZ(i), w = 0.2 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.9)), 0.75) / Math.max(0.12, Math.sqrt(1 - Math.pow(t * 2 - 1, 2)) || 0.12);
    const y = t * 0.72; p.setXYZ(i, x * Math.min(w, 0.42) + s * 0.3 * t * t, y, z * 0.085 - 0.17 * t * t - (z > 0 ? 0.035 * Math.max(0, 1 - Math.abs(x) * 1.4) : 0));
    c.copy(a).lerp(b, THREE.MathUtils.smoothstep(t, 0.42, 0.78)); col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  const o = new THREE.Group(); o.add(new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.1 })));
  const base = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.022, 10, 32), new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.25 })); base.rotation.x = Math.PI / 2; base.position.y = 0.09; base.scale.set(1, 0.62, 1); o.add(base);
  o.position.set(s * 0.47, 0.58, -0.05); return o;
}
export interface Bend { value: THREE.Vector2 }
function torso(bend: Bend) {
  const prof: Pt[] = [[0.001, 0.02], [0.2, 0.0], [0.33, -0.08], [0.42, -0.24], [0.445, -0.42], [0.41, -0.62], [0.33, -0.82], [0.235, -1.0], [0.15, -1.17], [0.075, -1.32], [0.001, -1.42]];
  const curve = new THREE.CatmullRomCurve3(prof.map(([x, y]) => new THREE.Vector3(x, y, 0)));
  const g = new THREE.LatheGeometry(curve.getPoints(72).map((q) => new THREE.Vector2(Math.max(0, q.x), q.y)), 64);
  // A pintura começa na frente; a textura é deslocada meia volta para casar com o torno.
  const t = paint(1024, 1024, (leaf, stroke, seam) => {
    for (const o of [0, 1024]) {
      // núcleo rachado no peito, de onde sai a luz
      seam([[o, 350], [o - 42, 408], [o + 26, 452], [o - 16, 540], [o + 30, 640]], 13); seam([[o - 42, 408], [o - 130, 380], [o - 190, 430]], 9); seam([[o + 26, 452], [o + 120, 430], [o + 176, 350]], 9); seam([[o - 16, 540], [o - 110, 580]], 7);
      for (const s of [-1, 1]) { stroke([[o + s * 260, 330], [o + s * 210, 520], [o + s * 120, 700], [o + s * 30, 860]], 8); for (const [dx, y] of [[250, 400], [226, 480], [192, 570], [150, 660], [104, 740]] as const) { leaf(o + s * dx, y, s > 0 ? -0.6 : Math.PI + 0.6, 62); leaf(o + s * dx, y, s > 0 ? 1.7 : Math.PI - 1.7, 48); } }
    }
    stroke([[512, 300], [470, 500], [540, 700], [512, 900]], 9); for (let i = 0; i < 7; i++) leaf(512, 380 + i * 66, i % 2 ? 0.5 : Math.PI - 0.5, 76);
  }, 0.5);
  const m = porcelain(t);
  m.onBeforeCompile = (s) => { s.uniforms.uBend = bend; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uBend;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat bt = clamp(-position.y / 1.42, 0., 1.); transformed.xz += uBend * bt * bt; transformed.y += length(uBend) * bt * bt * .25;'); };
  return new THREE.Mesh(g, m);
}
export interface Hand { o: THREE.Group; fingers: THREE.Group[]; thumb: THREE.Group; curl: number[] }
function hand(s: number): Hand {
  const m = new THREE.MeshPhysicalMaterial({ color: CELADON, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.1 }), gold = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.25 }), blue = new THREE.MeshPhysicalMaterial({ color: COBALT, roughness: 0.4, clearcoat: 1 });
  const o = new THREE.Group(), palm = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), m); palm.scale.set(0.155, 0.16, 0.1); o.add(palm);
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.024, 10, 32), gold); cuff.rotation.x = Math.PI / 2; cuff.position.y = -0.13; cuff.scale.set(1, 0.72, 1); o.add(cuff);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.036, 16, 12), blue); dot.position.set(0, 0, -0.085); dot.scale.z = 0.5; o.add(dot);
  const fingers = [-1, 0, 1].map((i) => { const f = new THREE.Group(), c = new THREE.Mesh(new THREE.CapsuleGeometry(0.047, 0.1 + (i === 0 ? 0.025 : 0), 6, 14), m); c.position.y = 0.075; f.add(c); f.position.set(i * 0.088, 0.1 - Math.abs(i) * 0.016, 0); f.rotation.z = -i * 0.13; o.add(f); return f; });
  const thumb = new THREE.Group(), tc = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.075, 6, 14), m); tc.position.y = 0.062; thumb.add(tc); thumb.position.set(-s * 0.125, -0.02, 0.02); thumb.rotation.z = s * 0.95; o.add(thumb);
  return { o, fingers, thumb, curl: [0, 0, 0] };
}

/** Fita de tecido por integração de Verlet: reage ao voo, ao vento e à gravidade. */
export class Ribbon {
  mesh: THREE.Mesh; private p: THREE.Vector3[]; private q: THREE.Vector3[]; private n = 13; private g = new THREE.BufferGeometry(); private tmp = new THREE.Vector3();
  constructor(private phase: number, private len: number, private w: number) {
    this.p = Array.from({ length: this.n }, (_, i) => new THREE.Vector3(0, -i * len / (this.n - 1), -0.2)); this.q = this.p.map((v) => v.clone());
    const idx: number[] = [], col: number[] = [], a = new THREE.Color('#2a55c4'), b = new THREE.Color('#16307f'), au = new THREE.Color('#e8b34c'); for (let i = 0; i < this.n; i++) for (const e of [0, 1]) { const c = i >= this.n - 2 ? au : a.clone().lerp(b, e * 0.5 + i / this.n * 0.3); col.push(c.r, c.g, c.b); } for (let i = 0; i < this.n - 1; i++) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    this.g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.n * 6), 3)); this.g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); this.g.setIndex(idx);
    this.mesh = new THREE.Mesh(this.g, new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.75, sheen: 1, sheenColor: new THREE.Color('#7fa5ff'), sheenRoughness: 0.4 })); this.mesh.frustumCulled = false;
  }
  update(root: THREE.Vector3, wind: THREE.Vector3, t: number, dt: number, calm: number) {
    const h = Math.min(dt, 1 / 30), seg = this.len / (this.n - 1); this.p[0]!.copy(root); this.q[0]!.copy(root);
    for (let i = 1; i < this.n; i++) { const p = this.p[i]!, q = this.q[i]!, f = i / this.n; this.tmp.copy(p); p.addScaledVector(p.clone().sub(q), 0.955); p.x += (wind.x * f + Math.sin(t * 2.1 + i * 0.55 + this.phase) * 0.9 * calm) * h * h; p.y += (-3.6 + wind.y * f + Math.sin(t * 1.4 + i * 0.4 + this.phase) * 0.8 * calm) * h * h; p.z += (-1.6 + wind.z * f + Math.cos(t * 1.7 + i * 0.5 + this.phase) * 0.9 * calm) * h * h; q.copy(this.tmp); }
    for (let k = 0; k < 7; k++) for (let i = 1; i < this.n; i++) { const a = this.p[i - 1]!, b = this.p[i]!, d = this.tmp.copy(b).sub(a), l = d.length() || 1e-4, e = (l - seg) / l; if (i > 1) a.addScaledVector(d, e * 0.5); b.addScaledVector(d, -e * (i > 1 ? 0.5 : 1));
      // não atravessa o corpo
      const r = 0.47 - Math.max(0, -b.y - 0.9) * 0.3, rad = Math.hypot(b.x, b.z); if (b.y < -0.12 && b.y > -2.1 && rad < r && rad > 1e-4) { b.x *= r / rad; b.z *= r / rad; } }
    const a = this.g.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < this.n; i++) { const p = this.p[i]!, w = this.w * (0.62 + 0.38 * Math.sin((i / (this.n - 1)) * 2.4)), tw = Math.sin(t * 1.3 + i * 0.35 + this.phase) * 0.5 * calm; const dx = Math.cos(tw + this.phase * 0.3) * w, dz = Math.sin(tw + this.phase * 0.3) * w; a.setXYZ(i * 2, p.x - dx, p.y, p.z - dz); a.setXYZ(i * 2 + 1, p.x + dx, p.y, p.z + dz); }
    a.needsUpdate = true; this.g.computeVertexNormals();
  }
}
export interface Body { root: THREE.Group; head: THREE.Group; ears: THREE.Group[]; torso: THREE.Mesh; bend: Bend; hands: Hand[]; face: FaceUniforms; ribbons: Ribbon[]; seams: THREE.MeshPhysicalMaterial[]; glazes: THREE.MeshPhysicalMaterial[] }
export function buildBody(): Body {
  const face: FaceUniforms = { uGlow: { value: new THREE.Color('#ffd27a') }, uEye: { value: new THREE.Vector4(0, 0, 0, 1) }, uMouth: { value: new THREE.Vector4(0.4, 0, 0.5, 0.2) }, uGaze: { value: new THREE.Vector4() }, uBlink: { value: new THREE.Vector2() }, uTime: { value: 0 } };
  const root = new THREE.Group(), head = new THREE.Group(), bend: Bend = { value: new THREE.Vector2() };
  const skull = headMesh(), ears = [ear(-1), ear(1)]; head.add(skull, facePlate(face), ...ears); head.position.y = 0.78;
  const body = torso(bend);
  const knit = new THREE.MeshPhysicalMaterial({ color: '#2349b2', roughness: 0.8, sheen: 1, sheenColor: new THREE.Color('#86a9ff'), sheenRoughness: 0.4 });
  const scarf = new THREE.Group(); for (const [y, r, w, z] of [[0.02, 0.33, 0.115, 0.09], [-0.09, 0.37, 0.105, -0.07]] as const) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, w, 18, 56), knit); t.rotation.set(Math.PI / 2 + z, 0, 0); t.scale.z = 0.86; t.position.y = y; scarf.add(t); }
  const pin = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.2, emissive: '#6b4208', emissiveIntensity: 0.4 })); pin.position.set(0.17, -0.07, 0.44); pin.scale.z = 0.6; scarf.add(pin);
  const hands = [hand(-1), hand(1)], ribbons = [new Ribbon(0, 1.25, 0.12), new Ribbon(1.9, 0.98, 0.105)];
  root.add(head, body, scarf, ...hands.map((h) => h.o), ...ribbons.map((r) => r.mesh));
  const seams = [skull.material, body.material] as THREE.MeshPhysicalMaterial[];
  return { root, head, ears, torso: body, bend, hands, face, ribbons, seams, glazes: seams };
}
