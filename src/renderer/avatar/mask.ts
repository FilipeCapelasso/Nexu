/** O rosto do Nexus, feito por código: uma máscara de pedra lascada, com órbitas fundas, luz nas rachaduras e dentes demais. */
import * as THREE from 'three';

/** Sorteio com semente: a máscara é sempre a mesma. */
const seeded = (s: number) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const SPAN = 1.45, SIZE = 768;

/** Lascas: cada ponto guarda o caminho até o centro da sua lasca (RG), a distância da quina (B) e um número da lasca (A). */
function chipTexture() {
  const N = 17, rnd = seeded(41), px = new Float32Array(N * N), py = new Float32Array(N * N), id = new Float32Array(N * N), cell = (2 * SPAN) / N;
  for (let i = 0; i < N * N; i++) { px[i] = ((i % N) + 0.08 + rnd() * 0.84) * cell - SPAN; py[i] = (Math.floor(i / N) + 0.08 + rnd() * 0.84) * cell - SPAN; id[i] = rnd(); }
  const d = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const u = ((x + 0.5) / SIZE) * 2 * SPAN - SPAN, v = ((y + 0.5) / SIZE) * 2 * SPAN - SPAN, cx = Math.floor((u + SPAN) / cell), cy = Math.floor((v + SPAN) / cell); let a = 9, b = 9, best = 0;
    for (let j = Math.max(0, cy - 2); j <= Math.min(N - 1, cy + 2); j++) for (let i = Math.max(0, cx - 2); i <= Math.min(N - 1, cx + 2); i++) { const k = j * N + i, e = Math.hypot(px[k]! - u, (py[k]! - v) * 0.8); if (e < a) { b = a; a = e; best = k; } else if (e < b) b = e; }
    const o = (y * SIZE + x) * 4; d[o] = 128 + ((px[best]! - u) / 0.4) * 127; d[o + 1] = 128 + ((py[best]! - v) / 0.4) * 127; d[o + 2] = Math.min(255, ((b - a) / 0.12) * 255); d[o + 3] = id[best]! * 255;
  }
  return finish(new THREE.DataTexture(d, SIZE, SIZE));
}
/** Rachaduras (R) e poros (G). */
function wearTexture() {
  const c = document.createElement('canvas'); c.width = c.height = SIZE; const x = c.getContext('2d', { willReadFrequently: true })!, rnd = seeded(7); x.fillStyle = '#000'; x.fillRect(0, 0, SIZE, SIZE); x.globalCompositeOperation = 'lighter'; x.lineCap = 'round';
  const at = (u: number, v: number) => [((u + SPAN) / (2 * SPAN)) * SIZE, ((v + SPAN) / (2 * SPAN)) * SIZE] as const;
  const crack = (u: number, v: number, a: number, len: number, w: number) => { let n = Math.ceil(len / 0.045); const N = n; while (n-- > 0) { const b = a + (rnd() - 0.5) * 1.5, nu = u + Math.cos(b) * 0.045, nv = v + Math.sin(b) * 0.045; x.strokeStyle = '#f00'; x.lineWidth = Math.max(0.8, w * (n / N)); x.beginPath(); x.moveTo(...at(u, v)); x.lineTo(...at(nu, nv)); x.stroke(); u = nu; v = nv; if (rnd() < 0.13 && w > 2.5) crack(u, v, a + (rnd() < 0.5 ? 1 : -1) * (0.6 + rnd() * 0.5), len * 0.4, w * 0.6); } };
  crack(0.42, 0.24, 1.25, 1.1, 7); crack(0.5, -0.05, -0.9, 0.6, 5); crack(-0.3, 1.2, -1.35, 0.75, 5); crack(-0.45, -0.08, -1.9, 0.8, 5.5); crack(0.1, -0.75, -1.2, 0.5, 4); crack(-0.85, 0.5, -0.2, 0.35, 4);
  for (let i = 0; i < 900; i++) { const r = 0.6 + Math.pow(rnd(), 5) * 7; x.fillStyle = `rgba(0,255,0,${0.25 + rnd() * 0.6})`; x.beginPath(); x.arc(rnd() * SIZE, rnd() * SIZE, r, 0, 7); x.fill(); }
  const t = new THREE.DataTexture(new Uint8Array(x.getImageData(0, 0, SIZE, SIZE).data.buffer), SIZE, SIZE); return finish(t);
}
function finish(t: THREE.DataTexture) { t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }

const u = () => ({
  /** sorriso, abertura, meia largura, torto */ uMouth: { value: new THREE.Vector4(0.6, 0.1, 0.5, 0) }, /** raiva da sobrancelha, abertura das pálpebras */ uBrow: { value: new THREE.Vector2(0.3, 0.7) },
  uGlow: { value: new THREE.Color('#ff3b22') }, uPower: { value: 0.5 }, uDecay: { value: 0 }, uDull: { value: 1 }, uChip: { value: null as THREE.Texture | null }, uWear: { value: null as THREE.Texture | null },
});
export type MaskUniforms = ReturnType<typeof u>;

const FORM = /* glsl */ `
uniform vec4 uMouth; uniform vec2 uBrow; uniform vec3 uGlow; uniform float uPower, uDecay, uDull;
// Aceita as pontas em qualquer ordem, o que o smoothstep da linguagem não garante.
float ss(float a, float b, float x){ float t = clamp((x - a) / (b - a), 0., 1.); return t * t * (3. - 2. * t); }
float sq(float a){ return a * a; }
float gs(vec2 q, vec2 r){ q /= r; return exp(-dot(q, q)); }
float halfW(float y){ return mix(.66, .97, ss(-1.2, .05, y)) - .1 * ss(.5, 1.3, y); }
float rim(vec2 p){ return length(vec2(p.x / halfW(p.y), p.y / 1.27)); }
float dome(vec2 p){ float r = min(rim(p), 1.05); return .78 * sqrt(max(0., 1. - r * r * .88)); }
float mid(float x){ float k = x / uMouth.z; return -.52 + uMouth.x * .3 * (min(k * k, 1.5) - .4) + uMouth.w * x * .22; }
float gape(float x){ float k = clamp(x / uMouth.z, -1., 1.); return uMouth.y * pow(max(0., 1. - k * k), .55); }
float lips(vec2 p){ float m = mid(p.x), g = gape(p.x); return max(max(p.y - m - g * .35, m - g * .65 - p.y), (abs(p.x) - uMouth.z) * .8); }
float relief(vec2 p){
  float s = abs(p.x), y = p.y, z = dome(p), w = uMouth.z;
  float by = .37 + uBrow.x * (s - .36) * .55 + sign(p.x) * .025;
  z += .2 * exp(-sq((y - by) / .095)) * ss(.92, .5, s) * (.75 + .25 * ss(.02, .12, s));
  z -= .36 * ss(1.2, .4, length((vec2(s, y) - vec2(.36, .1)) / vec2(.27, .215)));
  float t = clamp((.24 - y) / .46, 0., 1.), nx = p.x - .035 * sin(y * 9. + 1.);
  z += ss(.34, .12, y) * ss(-.3, -.21, y) * (.06 + .25 * t) * exp(-sq(nx / (.055 + .085 * t)));
  z -= .12 * gs(vec2(s - .07, y + .245), vec2(.04, .03));
  z += (.11 + .09 * max(uMouth.x, 0.)) * gs(vec2(s - .6, y + .14), vec2(.19, .13));
  z -= .17 * gs(vec2(s - .62, y + .55), vec2(.15, .26));
  z -= .1 * gs(vec2(s - .82, y - .4), vec2(.13, .25));
  z += .06 * gs(vec2(s - .28, y - .78), vec2(.24, .2));
  float d = lips(p); z += .085 * exp(-sq((d - .05) / .05)) - .08 * ss(.02, -.02, d);
  z += .07 * gs(vec2(s - w - .1, y - mid(sign(p.x) * w)), vec2(.05, .15));
  return z + .17 * gs(vec2(s - .1, y + 1.03), vec2(.24, .15));
}
vec3 place(vec2 p){ return vec3(p.x, p.y - uMouth.y * .42 * ss(-.5, -1., p.y), relief(p)); }
vec3 lit(vec3 n, vec3 base, float ao){
  float key = max(0., dot(n, normalize(vec3(-.62, .62, .5)))), under = max(0., dot(n, normalize(vec3(.1, -.85, .45)))), back = max(0., dot(n, normalize(vec3(.95, .15, .1))));
  return base * ao * uDull * (vec3(.085, .08, .085) + vec3(1.28, 1.2, 1.1) * key * key + key * .25 + vec3(.34, .4, .5) * back * .8 + uGlow * under * uPower * .34);
}`;
const MASK_V = /* glsl */ `varying vec2 vP; ${FORM}
void main(){ vP = position.xy;
#ifdef BACK
  vec3 q = vec3(position.xy * .95, dome(position.xy) - .34); q.y -= uMouth.y * .42 * ss(-.5, -1., position.y);
#else
  vec3 q = place(position.xy);
#endif
  gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.); }`;
const CHIP = /* glsl */ `
uniform sampler2D uChip, uWear; varying vec2 vP;
vec2 st(vec2 p){ return p / ${(2 * SPAN).toFixed(3)} + .5; }
// A borda é feita de lascas inteiras; quando o sinal cai, elas somem de fora para dentro.
bool gone(vec2 c, float id){ return rim(c) + (id - .5) * .11 + .2 * gs(c - vec2(-.06, 1.2), vec2(.13, .1)) + .3 * gs(c - vec2(.72, .92), vec2(.3, .28)) + .16 * gs(c - vec2(-.86, -.35), vec2(.2, .16)) > 1.0 - uDecay * (.35 + .9 * id); }`;
const MASK_F = /* glsl */ `${FORM} ${CHIP}
uniform mat3 uTurn;
vec3 slope(vec2 p){ const float e = .012; vec3 a = place(p); return normalize(cross(place(p + vec2(e, 0.)) - a, place(p + vec2(0., e)) - a)); }
void main(){
  vec4 ch = texture2D(uChip, st(vP)); vec2 c = vP + (ch.rg - .502) * .8032 * .5; 
  if (gone(c, ch.a)) discard; 
  float d = lips(vP); if (d < 0.) discard;
  vec2 w = texture2D(uWear, st(vP)).rg; float e = 1. / 400.;
  vec2 g = vec2(texture2D(uWear, st(vP + vec2(e, 0.))).g, texture2D(uWear, st(vP + vec2(0., e))).g) - w.g;
  float s = abs(vP.x);
  // Cada lasca é um plano só; perto da boca e dos olhos a forma manda mais.
  vec2 eye = (vec2(s, vP.y) - vec2(.36, .1)) / vec2(.27, .215); float pit = ss(1.12, .5, length(eye)), soft = max(ss(.14, .03, d), ss(1.5, 1.1, length(eye)));
  vec3 n = normalize(mix(slope(c), slope(vP), .28 + .5 * soft) + vec3((ch.a - .5) * .5, (fract(ch.a * 7.3) - .5) * .5, 0.) * (1. - soft)); n = normalize(uTurn * normalize(n - vec3(g * .55, 0.)));
  float cut = ss(.0, .16, ch.b + .1 * step(.45, fract(ch.a * 13.7)) + .05), drip = ss(.06, .0, abs(s - .36 - .03 * sin(vP.y * 17.))) * ss(.02, -.15, vP.y) * ss(-.95, -.25, vP.y);
  vec3 base = mix(vec3(.60, .575, .545), vec3(.76, .73, .675), ch.a) * (1. - .3 * w.g); base *= mix(.6, 1., cut); base = mix(base, vec3(.05, .035, .035), max(drip * .72, ss(.06, .0, d) * .8));
  float crack = ss(.25, .8, w.r), ao = (1. - .96 * pit) * (1. - .93 * crack) * mix(1., .5, ss(.82, 1.02, rim(vP)));
  vec3 col = lit(n, base, ao);
  col += uGlow * (pit * .2 * exp(-length(eye) * 1.3) * step(.02, uBrow.y) * uPower * 2. + ss(.45, 1., w.r) * uPower * uPower * 1.1 + exp(-max(d, 0.) * 22.) * uPower * .2);
  gl_FragColor = vec4(col, 1.);
}`;
const BACK_F = /* glsl */ `${FORM} ${CHIP}
void main(){ vec4 ch = texture2D(uChip, st(vP)); if (gone(vP + (ch.rg - .502) * .8032 * .5, ch.a) || rim(vP) > .97) discard; float m = exp(-sq((vP.y - mid(vP.x)) / .2)) * ss(uMouth.z, 0., abs(vP.x)); gl_FragColor = vec4(vec3(.012, .008, .01) + uGlow * m * uPower * .38 * ss(.1, .5, uMouth.y), 1.); }`;
const TOOTH_V = /* glsl */ `varying vec3 vN; varying float vY; varying float vId; uniform mat3 uTurn; attribute float aId;
void main(){ vY = position.y; vId = aId; vN = uTurn * normalize(mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`;
const TOOTH_F = /* glsl */ `${FORM} varying vec3 vN; varying float vY; varying float vId;
void main(){ vec3 base = mix(vec3(.74, .67, .50), vec3(.93, .88, .74), vId); base = mix(base, vec3(.24, .07, .05), ss(-.22, .0, vY)); base *= .78 + .22 * sin(vY * 21. + vId * 40.) * step(.7, vId) + .1;
  gl_FragColor = vec4(lit(normalize(vN), base, .92) + base * .1, 1.); }`;
const EYE_V = /* glsl */ `varying vec3 vO; varying vec3 vN; uniform mat3 uTurn; void main(){ vO = normal; vN = uTurn * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
/** Bola preta e molhada, com uma brasa pequena no fundo. A pálpebra é de pedra. */
const EYE_F = /* glsl */ `${FORM} varying vec3 vO; varying vec3 vN; uniform vec2 uGaze; uniform vec4 uLid; uniform float uSide;
void main(){
  vec2 q = vO.xy; float aa = fwidth(q.x) * 1.5; vec2 g = q - uGaze * .5; float r = length(g), R = .3 * uLid.w;
  float top = mix(-.95, 1.05, uLid.x) + uLid.z * (-q.x * uSide) * -.62, lid = ss(-aa, aa, q.y - top);
  // Rindo, a pálpebra de baixo sobe e espreme a íris.
  float low = mix(-1.2, -.06, uLid.y) + .35 * q.x * q.x; lid = max(lid, ss(aa, -aa, q.y - low)); float edge = min(abs(q.y - top), abs(q.y - low));
  float ang = atan(g.y, g.x), torn = .6 + .4 * sin(ang * 9. + 2. * sin(ang * 4.)), ring = ss(aa, -aa, abs(r - R) - .035 * torn - .025 * uLid.w) * torn, dot_ = ss(aa, -aa, r - .085);
  float fire = max(ring, dot_) + .4 * exp(-max(0., r - R) * 5.) + .3 * ss(R, 0., r);
  vec3 n = normalize(vN); float wet = pow(max(0., dot(n, normalize(vec3(-.42, .5, .76)))), 70.);
  vec3 ball = vec3(.015) + uGlow * fire * 1.25 + vec3(1.) * dot_ * .55 + wet * .55;
  vec3 stone = lit(n, vec3(.3, .28, .265), .6) * (.7 + .3 * ss(.0, .12, edge));
  gl_FragColor = vec4(mix(ball, stone, lid), 1.);
}`;

interface Eye { mesh: THREE.Mesh; gaze: { value: THREE.Vector2 }; /** abertura, riso, raiva, íris */ lid: { value: THREE.Vector4 } }
const TEETH = 15;
export class Mask {
  group = new THREE.Group(); u = u(); eyes: Eye[]; private turn = { value: new THREE.Matrix3() }; private teeth: THREE.InstancedMesh; private bite: { x: number; w: number; l: number; r: number; z: number }[] = []; private tmp = new THREE.Object3D();
  constructor() {
    this.u.uChip.value = chipTexture(); this.u.uWear.value = wearTexture(); const uniforms = { ...this.u, uTurn: this.turn };
    const g = new THREE.PlaneGeometry(2.3, 2.7, 110, 130); const face = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms, vertexShader: MASK_V, fragmentShader: MASK_F, side: THREE.DoubleSide })), back = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms, vertexShader: MASK_V, fragmentShader: BACK_F, defines: { BACK: '' }, side: THREE.DoubleSide }));
    this.eyes = [-1, 1].map((s) => { const gaze = { value: new THREE.Vector2() }, lid = { value: new THREE.Vector4(0, 0, 0, 1) }; const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.185, 40, 28), new THREE.ShaderMaterial({ uniforms: { ...uniforms, uGaze: gaze, uLid: lid, uSide: { value: s } }, vertexShader: EYE_V, fragmentShader: EYE_F })); mesh.position.set(s * 0.36, 0.09, 0.3); return { mesh, gaze, lid }; });
    // Dente: caixa arredondada que afina; a raiz fica em y = 0 e a ponta em y = -1.
    const t = new THREE.BoxGeometry(1, 1, 1, 6, 8, 4), p = t.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const y = p.getY(i) - 0.5, k = 1 - 0.3 * Math.pow(-y, 3), x = p.getX(i) * 2, z = p.getZ(i) * 2, r = Math.pow(Math.pow(Math.abs(x), 4) + Math.pow(Math.abs(z), 4), -0.25) * Math.max(Math.abs(x), Math.abs(z)) || 1; p.setXYZ(i, x * 0.5 * k * r, y + 0.14 * x * x * Math.pow(-y, 4), z * 0.5 * k * r); } t.computeVertexNormals();
    const rnd = seeded(19), n = TEETH * 2; t.setAttribute('aId', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, rnd), 1));
    for (let row = 0; row < 2; row++) { const ws = Array.from({ length: TEETH }, () => 0.72 + rnd() * 0.56), sum = ws.reduce((a, b) => a + b); let x = -1; for (const w of ws) { const k = (2 * w) / sum; this.bite.push({ x: x + k / 2, w: k * 0.94, l: 0.84 + rnd() * 0.3, r: (rnd() - 0.5) * 0.16, z: (rnd() - 0.5) * 0.035 }); x += k; } }
    this.teeth = new THREE.InstancedMesh(t, new THREE.ShaderMaterial({ uniforms, vertexShader: TOOTH_V, fragmentShader: TOOTH_F, side: THREE.DoubleSide }), n); this.teeth.frustumCulled = false;
    this.group.add(back, face, this.teeth, ...this.eyes.map((e) => e.mesh)); for (const m of this.group.children) m.frustumCulled = false;
  }
  /** Acompanha a boca: as mesmas curvas do shader, para os dentes nascerem na gengiva. */
  update() {
    const [smile, open, w, skew] = this.u.uMouth.value.toArray() as [number, number, number, number], o = this.tmp; this.group.updateMatrixWorld(); this.turn.value.getNormalMatrix(this.group.matrixWorld);
    this.bite.forEach((b, i) => {
      const up = i < TEETH, x = b.x * w * 0.97, k = b.x, mid = -0.52 + smile * 0.3 * (k * k - 0.4) + skew * x * 0.22, gap = open * Math.pow(Math.max(0, 1 - k * k), 0.55), y = up ? mid + gap * 0.35 + 0.03 : mid - gap * 0.65 - 0.03, jaw = open * 0.42 * THREE.MathUtils.smoothstep(-y, 0.5, 1), hw = 0.66 + 0.31 * THREE.MathUtils.smoothstep(y, -1.2, 0.05), r = Math.min(1.05, Math.hypot(x / hw, y / 1.27)), len = (Math.min(0.19, gap * 0.5) + 0.03) * b.l;
      o.position.set(x, y - jaw, 0.78 * Math.sqrt(Math.max(0, 1 - r * r * 0.88)) - 0.045 + b.z); o.rotation.set(0, Math.atan2(x, 0.75) * 0.9, b.r + (up ? 0 : Math.PI)); o.scale.set(b.w * w, Math.max(0.001, len), 0.075); o.updateMatrix(); this.teeth.setMatrixAt(i, o.matrix);
    }); this.teeth.instanceMatrix.needsUpdate = true;
  }
}
