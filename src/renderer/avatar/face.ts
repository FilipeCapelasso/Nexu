/** Rosto do Nexus, esculpido por código: placas de titânio polido e laca vermelha sobre um núcleo de energia. As placas se movem e fazem a expressão. */
import * as THREE from 'three';

type Pt = readonly [number, number];
const G = (v: number, c: number, w: number) => Math.exp(-(((v - c) / w) ** 2)), smooth = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp;
/** Perfil da cabeça: altura, meia largura, frente e nuca. */
const PROFILE = [[-1.12, 0.08, 0.5, 0.1], [-1.04, 0.34, 0.66, 0.2], [-0.9, 0.52, 0.74, 0.34], [-0.68, 0.68, 0.78, 0.5], [-0.4, 0.77, 0.8, 0.66], [0, 0.82, 0.82, 0.8], [0.3, 0.86, 0.82, 0.86], [0.6, 0.81, 0.74, 0.82], [0.85, 0.65, 0.56, 0.68], [1.02, 0.43, 0.35, 0.46], [1.13, 0.05, 0.04, 0.06]] as const;
function section(y: number) {
  const n = PROFILE.length; if (y <= PROFILE[0]![0]) return PROFILE[0]!.slice(1); if (y >= PROFILE[n - 1]![0]) return PROFILE[n - 1]!.slice(1);
  let i = 0; while (y > PROFILE[i + 1]![0]) i++; const a = PROFILE[Math.max(0, i - 1)]!, b = PROFILE[i]!, c = PROFILE[i + 1]!, d = PROFILE[Math.min(n - 1, i + 2)]!, t = (y - b[0]) / (c[0] - b[0]);
  return [1, 2, 3].map((k) => { const m0 = (c[k]! - a[k]!) / (c[0] - a[0]) * (c[0] - b[0]), m1 = (d[k]! - b[k]!) / (d[0] - b[0]) * (c[0] - b[0]), t2 = t * t, t3 = t2 * t; return Math.max(0.02, (2 * t3 - 3 * t2 + 1) * b[k]! + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[k]! + (t3 - t2) * m1); });
}
/** Ponto da cabeça no ângulo `u` (0 = frente) e altura `y`, afastado `off` da superfície. */
export function surf(u: number, y: number, off: number, armor = true): THREE.Vector3 {
  const [w, f, b] = section(y) as [number, number, number], s = Math.sin(u), c = Math.cos(u), d = c > 0 ? f : b, x = w * s, ax = Math.abs(x), front = smooth(c, 0.05, 0.6);
  let z = d * c;
  z += front * (-0.13 * G(ax, 0.35, 0.2) * G(y, 0.1, 0.14) + 0.075 * G(y, 0.37, 0.11) * (1 - G(x, 0, 0.07) * 0.5) + 0.07 * G(ax, 0.5, 0.17) * G(y, -0.13, 0.13) - (armor ? 0.035 : 0.1) * G(x, 0, 0.42) * G(y, -0.6, 0.16) + (armor ? 0.1 : -0.05) * G(x, 0, 0.19) * G(y, -0.93, 0.13) + 0.05 * G(x, 0, 0.16) * smooth(y, 0.4, 0.75));
  if (armor) z += front * (0.2 * G(x, 0, 0.105 - 0.03 * smooth(y, -0.2, 0.3)) * smooth(-y, -0.34, 0.17) * (1 - smooth(-y, 0.2, 0.33)));
  const [w2] = section(y + 0.03) as [number], ny = (w - w2) / 0.03 * 0.55, n = new THREE.Vector3(s / Math.max(0.2, w), ny, c / Math.max(0.2, d)).normalize();
  return new THREE.Vector3(x, y, z).addScaledVector(n, off);
}
function along(p: readonly Pt[], s: number, round: boolean): Pt {
  const L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1]! + Math.hypot(p[i]![0] - p[i - 1]![0], p[i]![1] - p[i - 1]![1])); const d = s * L.at(-1)!; let i = 0; while (i < p.length - 2 && d > L[i + 1]!) i++;
  const t = (d - L[i]!) / (L[i + 1]! - L[i]! || 1), b = p[i]!, c = p[i + 1]!; if (!round) return [lerp(b[0], c[0], t), lerp(b[1], c[1], t)];
  const a = p[i - 1] ?? b, e = p[i + 2] ?? c, k = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - e[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + e[j]) * t ** 3); return [k(0), k(1)];
}
interface PlateOpts { lift?: number; th?: number; bevel?: number; round?: boolean; n?: number; m?: number; ridge?: number; flip?: boolean }
/** Placa entre uma borda de cima e uma de baixo, com chanfro; `edge` marca a borda, que recebe a luz do núcleo. */
function plate(top: readonly Pt[], bot: readonly Pt[], mat: THREE.Material, o: PlateOpts = {}) {
  const { lift = 0.045, th = 0.05, bevel = 0.045, round = true, n = 44, m = 16, ridge = 0, flip = false } = o, pos: number[] = [], edge: number[] = [], idx: number[] = [], sx = flip ? -1 : 1;
  // Mais pontos perto das bordas, onde o chanfro curva.
  const grid = (k: number) => { const a = [0, 0]; for (let i = 1; i < k; i++) { const t = i / k; a.push(t * 0.35 + 0.65 * (0.5 - 0.5 * Math.cos(Math.PI * t))); } a.push(1, 1); return a; };
  const S = grid(n), T = grid(m), P = (s: number, t: number): Pt => { const a = along(top, s, round), b = along(bot, s, round); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; };
  const dist = (a: Pt, b: Pt) => Math.hypot((a[0] - b[0]) * 0.8, a[1] - b[1]);
  T.forEach((t, j) => S.forEach((s, i) => {
    const q = P(s, t), wall = i === 0 || j === 0 || i === S.length - 1 || j === T.length - 1;
    const d = Math.min(dist(q, P(0, t)), dist(q, P(1, t)), dist(q, P(s, 0)), dist(q, P(s, 1))), k = Math.min(1, d / bevel), h = wall ? -0.07 : lift + th * Math.sqrt(1 - (1 - k) ** 2) + ridge * (1 - Math.abs(t * 2 - 1)) * k;
    const p = surf(q[0], q[1], h); pos.push(p.x * sx, p.y, p.z); edge.push(wall ? 0.9 : Math.exp(-d / 0.011));
  }));
  const W = S.length; for (let j = 0; j < T.length - 1; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i, b = a + W; if (flip) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1)); g.setIndex(idx); g.computeVertexNormals();
  // O eixo fica no meio da placa, para ela girar e saltar no próprio lugar.
  g.computeBoundingBox(); const c = g.boundingBox!.getCenter(new THREE.Vector3()); g.translate(-c.x, -c.y, -c.z); const mesh = new THREE.Mesh(g, mat); mesh.position.copy(c); mesh.userData.home = c.clone(); return mesh;
}

const CORE = /* glsl */ `
uniform vec3 uEyeCol; uniform vec3 uLine; uniform vec4 uEye; uniform vec4 uMouth; uniform vec4 uGaze; uniform vec4 uMore; uniform vec2 uBlink; uniform float uTime; uniform float uPower;
// uEye: abertura, sorriso dos olhos, inclinação, tamanho · uMouth: sorriso, abertura, largura, dentes · uMore: torto, íris, foco, assimetria
float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
// Olho amendoado: dois arcos que se cruzam, com o canto de fora mais alto.
float eyeShape(vec2 p, float blink, float lazy){
  p.y -= p.x * (.16 + uEye.z * .42); p /= uEye.w * 1.18;
  float open = clamp(uEye.x * (1. - blink) - lazy, 0., 1.), x = p.x / .215, k = 1. - x * x;
  float up = mix(-.045, .15, open) * (k * .75 + .25 * sqrt(max(k, 0.))), low = mix(-.07 * k, .06 * k - .014, uEye.y);
  return max(max(p.y - up, low - .004 - p.y), abs(p.x) - .212) * uEye.w * 1.18;
}
float mouthShape(vec2 p, out float v){
  float w = .09 + uMouth.z * .38, x = clamp(p.x / w, -1., 1.), q = x * x, c = uMouth.x * .085 * (q - .4) + uMore.x * .05 * x;
  float o = uMouth.y * .25 * pow(max(0., 1. - q * q), .6), top = c + .022 + o * .18 * (1. - uMouth.x * .5), bot = c - .022 - o; v = (p.y - bot) / max(.001, top - bot);
  return max(max(p.y - top, bot - p.y), abs(p.x) - w);
}
vec3 core(vec3 P){
  vec2 p = P.xy; float aa = max(fwidth(p.x), fwidth(p.y)) * .9, side = sign(p.x), front = smoothstep(0., .25, P.z);
  // Energia que corre por baixo das placas.
  float flow = noise(vec2(p.x * 5., p.y * 5. - uTime * 1.3)) * .6 + noise(vec2(p.x * 11. + uTime * .5, p.y * 11.)) * .4;
  float socket = smoothstep(.05, -.08, length((vec2(abs(p.x), p.y) - vec2(.36, .09)) / vec2(.4, .21)) * .2 - .2), well = smoothstep(.05, -.06, length((p - vec2(0., -.6 - uMouth.y * .08)) / vec2(.6, .19 + uMouth.y * .1)) * .2 - .2);
  float dark = front * max(socket, well);
  float vein = smoothstep(.1, .0, abs(flow - .5)); vec3 col = uLine * (.1 + .9 * vein * vein) * min(uPower * uPower, 1.5) * (1. - dark) * .9 * smoothstep(-.96, -.8, p.y);
  // Olhos
  vec2 e = vec2(abs(p.x) - .355, p.y - .085), g = vec2(uGaze.x * side, uGaze.y), lazy = vec2(max(0., uMore.w), max(0., -uMore.w));
  float d = eyeShape(e, side > 0. ? uBlink.y : uBlink.x, side > 0. ? lazy.y : lazy.x), in_ = smoothstep(aa, -aa, d) * front;
  vec2 q = e - g - vec2(-.005, .03); float r = length(q * vec2(1., .94)) / uMore.y;
  float iris = smoothstep(.083 + aa, .083 - aa, r), pupil = smoothstep(.034 + aa, .034 - aa, r), ring = exp(-pow((r - .072) / .012, 2.)), rays = .65 + .35 * sin(atan(q.y, q.x) * 22. + uTime * uMore.z * 3.);
  vec3 white = uEyeCol * (1.15 - .55 * smoothstep(-.02, .12, e.y) ) * (1. - .45 * smoothstep(.1, .2, abs(e.x)));
  vec3 ir = uLine * (.18 + 1.1 * smoothstep(.03, .083, r) * rays) + uLine * ring * 1.5 + uEyeCol * uMore.z * exp(-pow((r - .05) / .006, 2.));
  vec3 eye = mix(white, ir, iris); eye = mix(eye, vec3(.01, .0, .002), pupil); eye += vec3(1.) * smoothstep(aa, -aa, length(q - vec2(.03 * side, .035)) - .019) * 1.3 + vec3(.8) * smoothstep(aa, -aa, length(q - vec2(-.028 * side, -.03)) - .009);
  col = mix(col, eye, in_); col += (uEyeCol * .06 + uLine * .6) * exp(-max(d, 0.) * 24.) * (1. - in_) * socket * front * min(1., uEye.x * 2. + .35);
  // De olhos fechados fica um risco de luz.
  float shut = smoothstep(.2, .04, uEye.x) * front; col += (uEyeCol * .55 + uLine * .7) * shut * smoothstep(.013 + aa, .013 - aa, abs(e.y + .045 - .9 * e.x * e.x)) * step(abs(e.x), .19);
  // Boca
  float v, md = mouthShape(p - vec2(0., -.58), v), mi = smoothstep(aa, -aa, md) * front * step(p.y, -.3), o = smoothstep(.06, .2, uMouth.y);
  float tx = abs(fract(p.x / .075 + .5) - .5) * .075, gap = smoothstep(.002, .008, tx), rows = mix(step(.56, v), smoothstep(.02, .05, abs(v - .5)), step(.6, uMouth.w)), teeth = gap * rows * smoothstep(0., .5, uMouth.w);
  vec3 throat = uLine * (.12 + .9 * smoothstep(.55, 0., v)) , inside = mix(uEyeCol * 1.05, mix(throat, uEyeCol * (.8 + .3 * v), teeth), o);
  col = mix(col, inside, mi); col += uLine * exp(-max(md, 0.) * 30.) * .75 * (1. - mi) * well * front;
  return col;
}`;
export interface FaceUniforms { uEyeCol: { value: THREE.Color }; uLine: { value: THREE.Color }; uEye: { value: THREE.Vector4 }; uMouth: { value: THREE.Vector4 }; uGaze: { value: THREE.Vector4 }; uMore: { value: THREE.Vector4 }; uBlink: { value: THREE.Vector2 }; uTime: { value: number }; uPower: { value: number } }

function coreMesh(u: FaceUniforms) {
  const N = 128, M = 110, pos: number[] = [], idx: number[] = []; for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const a = ((i / N) * 2 - 1) * Math.PI, y = -0.97 + 2.09 * (j / M), p = surf(Math.sign(a) * Math.pow(Math.abs(a) / Math.PI, 1.25) * Math.PI, y, -0.035 - 0.16 * smooth(-y, 0.8, 1.06), false); pos.push(p.x, p.y, p.z); }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.MeshPhysicalMaterial({ color: '#060608', roughness: 0.5, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.35, emissive: '#ffffff', envMapIntensity: 0.3 });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP;\n${CORE}`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = core(vP);'); };
  return new THREE.Mesh(g, m);
}
/** Metal com a borda acesa pelo núcleo. */
function metal(u: FaceUniforms, color: string, roughness: number, glow = 1, more: THREE.MeshPhysicalMaterialParameters = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color, metalness: 1, roughness, clearcoat: 1, clearcoatRoughness: 0.06, emissive: '#ffffff', ...more });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uLine: u.uLine, uPower: u.uPower }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float edge; varying float vEdge;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = edge;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vEdge; uniform vec3 uLine; uniform float uPower;').replace('#include <emissivemap_fragment>', `totalEmissiveRadiance = uLine * pow(vEdge, 4.) * uPower * ${(glow * 0.9).toFixed(2)};`); };
  return m;
}
/** Lâmina da coroa: losango que afina ao longo de uma curva. */
function blade(pts: readonly (readonly [number, number, number])[], w: number, d: number, mat: THREE.Material, flip: boolean) {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(flip ? -x : x, y, z))), N = 26, pos: number[] = [], edge: number[] = [], out = new THREE.Vector3(), nor = new THREE.Vector3(0, 0, 1);
  const ring = (i: number) => { const t = i / N, p = c.getPoint(t), tan = c.getTangent(t); out.crossVectors(tan, nor).normalize(); const dep = new THREE.Vector3().crossVectors(out, tan).normalize(), k = Math.pow(1 - t, 0.72) * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, 0.25 + t * 1.3))); return [p.clone().addScaledVector(out, w * k), p.clone().addScaledVector(dep, d * k), p.clone().addScaledVector(out, -w * k), p.clone().addScaledVector(dep, -d * k)]; };
  const idx: number[] = []; for (let k = 0; k < 4; k++) for (let i = 0; i <= N; i++) { const a = ring(i); for (const [v, q] of [[a[k]!, k], [a[(k + 1) % 4]!, k + 1]] as const) { pos.push(v.x, v.y, v.z); edge.push(q % 2 ? 0 : 0.9); } if (i < N) { const b = (k * (N + 1) + i) * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1)); g.setIndex(idx); g.computeVertexNormals(); const p0 = c.getPoint(0); g.translate(-p0.x, -p0.y, -p0.z); const m = new THREE.Mesh(g, mat); m.position.copy(p0); m.userData.home = p0.clone(); return m;
}
/** Turbina da têmpora: gira quando ele trabalha. */
function turbine(s: number, steel: THREE.Material, u: FaceUniforms) {
  const o = new THREE.Group(), spin = new THREE.Group(), prof = [[0.001, 0.02], [0.07, 0.02], [0.085, 0.05], [0.1, 0.05], [0.115, 0], [0.19, 0], [0.205, 0.07], [0.235, 0.085], [0.262, 0.06], [0.27, -0.14]].map(([x, y]) => new THREE.Vector2(x, y));
  const shell = new THREE.Mesh(new THREE.LatheGeometry(prof, 56), steel); shell.geometry.setAttribute('edge', new THREE.Float32BufferAttribute(new Float32Array(shell.geometry.getAttribute('position').count), 1)); o.add(shell);
  const lit = new THREE.MeshBasicMaterial({ color: '#ff2a1f', toneMapped: false }); lit.onBeforeCompile = (x) => { Object.assign(x.uniforms, { uLine: u.uLine, uPower: u.uPower }); x.fragmentShader = x.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uLine; uniform float uPower;').replace('#include <color_fragment>', 'diffuseColor.rgb = uLine * (.35 + uPower * .8);'); };
  for (let i = 0; i < 9; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.022), lit), a = (i / 9) * Math.PI * 2; f.position.set(Math.cos(a) * 0.152, 0.02, Math.sin(a) * 0.152); f.rotation.y = -a + 0.5; spin.add(f); }
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.055, 20, 12), lit); hub.scale.y = 0.5; hub.position.y = 0.03; spin.add(hub); o.add(spin);
  o.rotation.z = -s * Math.PI / 2; const g = new THREE.Group(); g.add(o); g.position.set(s * 0.84, 0.1, 0.02); g.rotation.y = -s * 0.42; return { o: g, spin };
}
export type Part = THREE.Mesh;
export interface Face { root: THREE.Group; head: THREE.Group; brows: [Part, Part]; cheeks: [Part, Part]; temples: [Part, Part]; foreheads: [Part, Part]; crest: Part; nose: Part; lip: Part; jaw: THREE.Group; gem: THREE.Mesh; blades: [Part[], Part[]]; turbines: ReturnType<typeof turbine>[]; halos: THREE.Sprite[]; u: FaceUniforms; metals: THREE.MeshPhysicalMaterial[] }
export function buildFace(): Face {
  const u: FaceUniforms = { uEyeCol: { value: new THREE.Color('#fff') }, uLine: { value: new THREE.Color('#ff1f1a') }, uEye: { value: new THREE.Vector4(0, 0, 0, 1) }, uMouth: { value: new THREE.Vector4(0.3, 0, 0.5, 0) }, uGaze: { value: new THREE.Vector4() }, uMore: { value: new THREE.Vector4(0, 1, 0, 0) }, uBlink: { value: new THREE.Vector2() }, uTime: { value: 0 }, uPower: { value: 1 } };
  const steel = metal(u, '#dfe3ec', 0.24), dark = metal(u, '#5a5e6c', 0.2), red = metal(u, '#d80c1a', 0.22, 0.8), pair = <T>(f: (flip: boolean) => T): [T, T] => [f(true), f(false)];
  const root = new THREE.Group(), head = new THREE.Group(), jaw = new THREE.Group();
  const crest = plate([[-0.085, 1.0], [0, 1.04], [0.085, 1.0]], [[-0.11, 0.46], [0, 0.29], [0.11, 0.46]], dark, { ridge: 0.03, round: false, n: 24, m: 40 });
  const foreheads = pair((flip) => plate([[0.125, 1.0], [0.55, 0.96], [0.95, 0.86], [1.42, 0.7]], [[0.15, 0.5], [0.45, 0.58], [0.9, 0.6], [1.36, 0.48]], steel, { flip, th: 0.055 }));
  const brows = pair((flip) => plate([[0.1, 0.4], [0.3, 0.475], [0.62, 0.535], [1.02, 0.52], [1.34, 0.4]], [[0.13, 0.295], [0.3, 0.34], [0.6, 0.385], [0.92, 0.37], [1.3, 0.3]], red, { flip, lift: 0.085, th: 0.075, bevel: 0.05, ridge: 0.02 }));
  const nose = plate([[-0.085, 0.25], [0, 0.285], [0.085, 0.25]], [[-0.2, -0.2], [-0.08, -0.275], [0, -0.29], [0.08, -0.275], [0.2, -0.2]], steel, { n: 30, m: 36, bevel: 0.035, th: 0.03 });
  const cheeks = pair((flip) => plate([[0.19, -0.05], [0.42, -0.1], [0.72, -0.085], [1.0, 0.03], [1.36, 0.19]], [[0.275, -0.3], [0.46, -0.385], [0.68, -0.52], [0.98, -0.6], [1.42, -0.36]], steel, { flip, th: 0.07, bevel: 0.055, ridge: 0.02, m: 26 }));
  const temples = pair((flip) => plate([[1.34, 0.36], [1.6, 0.68], [2.4, 0.8]], [[1.44, -0.3], [1.7, -0.6], [2.4, -0.7]], dark, { flip, n: 24, m: 20 }));
  const lip = plate([[-0.44, -0.4], [-0.2, -0.38], [0, -0.395], [0.2, -0.38], [0.44, -0.4]], [[-0.56, -0.452], [-0.28, -0.482], [0, -0.497], [0.28, -0.482], [0.56, -0.452]], steel, { n: 36, m: 10, bevel: 0.03, th: 0.03 });
  const chin = plate([[-0.7, -0.64], [-0.3, -0.675], [0, -0.67], [0.3, -0.675], [0.7, -0.64]], [[-0.52, -1.0], [-0.25, -1.055], [0, -1.07], [0.25, -1.055], [0.52, -1.0]], steel, { th: 0.06, ridge: 0.015, m: 20 });
  const jaws = pair((flip) => plate([[0.745, -0.63], [0.84, -0.65], [1.0, -0.665], [1.42, -0.42], [1.7, -0.3]], [[0.57, -0.99], [0.75, -0.97], [1.0, -0.92], [1.42, -0.74], [1.7, -0.6]], steel, { flip, n: 34, m: 16 }));
  // A mandíbula gira na altura das têmporas.
  jaw.position.set(0, -0.1, -0.1); for (const p of [chin, ...jaws]) { p.position.sub(jaw.position); jaw.add(p); }
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), new THREE.MeshPhysicalMaterial({ color: '#ff1a1a', roughness: 0.04, metalness: 0.1, clearcoat: 1, emissive: '#e00008', emissiveIntensity: 0.6 })); gem.scale.set(0.85, 1.5, 0.6); gem.position.set(0, 0.6, 1.0); gem.userData.home = gem.position.clone();
  // Coroa em V que nasce na testa, e uma lâmina atrás de cada têmpora.
  const blades = pair((flip) => [
    blade([[0.05, 0.64, 0.95], [0.34, 0.93, 0.9], [0.68, 1.3, 0.68], [0.98, 1.82, 0.34]], 0.115, 0.05, steel, flip),
    blade([[0.06, 0.58, 0.95], [0.46, 0.76, 0.88], [0.88, 1.0, 0.62], [1.3, 1.34, 0.26]], 0.085, 0.045, red, flip),
    blade([[0.86, 0.2, 0.0], [1.0, 0.48, -0.14], [1.1, 0.78, -0.32], [1.16, 1.12, -0.52]], 0.13, 0.06, dark, flip),
  ]);
  const turbines = [turbine(-1, steel, u), turbine(1, steel, u)];
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!, gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,.3)'); gr.addColorStop(0.3, 'rgba(255,255,255,.1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); const tex = new THREE.CanvasTexture(c);
  const halos = [-1, 1].map((s) => { const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true })); h.position.set(s * 0.355, 0.1, 0.95); h.renderOrder = 2; return h; });
  head.add(coreMesh(u), crest, gem, ...foreheads, ...brows, nose, ...cheeks, ...temples, lip, jaw, ...blades[0], ...blades[1], ...turbines.map((t) => t.o), ...halos); root.add(head);
  return { root, head, brows, cheeks, temples, foreheads, crest, nose, lip, jaw, gem, blades, turbines, halos, u, metals: [steel, dark, red] };
}
