/**
 * Gera assets/avatar.glb: máscara de porcelana em placas (kintsugi). Geometria original, calculada aqui; nenhum ativo de terceiros.
 * Nós: placa_0..N, olho_L/R, iris_L/R, palpebra_L/R (morph fechar), sobrancelha_L/R, boca (morphs), nucleo, anel.
 */
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
globalThis.FileReader ??= class { readAsArrayBuffer(b) { b.arrayBuffer().then((r) => { this.result = r; this.onloadend?.(); this.onload?.(); }); } readAsDataURL(b) { b.arrayBuffer().then((r) => { this.result = `data:${b.type};base64,${Buffer.from(r).toString('base64')}`; this.onloadend?.(); this.onload?.(); }); } };

const g = (x, s) => Math.exp(-(x * x) / (2 * s * s));
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const EYE = { x: 0.4, y: 0.16 };
/** Relevo do rosto: profundidade em cada ponto (x, y). */
export function depth(x, y) {
  const w = halfWidth(y) * 1.05, r = Math.min(1, Math.abs(x) / w), v = Math.min(1, Math.abs((y - 0.02) / 1.52));
  let z = 0.98 * Math.pow(Math.max(0, 1 - Math.pow(r, 2.3)), 0.5) * Math.pow(Math.max(0, 1 - Math.pow(v, 2.6)), 0.5);
  const ax = Math.abs(x);
  z += 0.17 * g(x, 0.075 + 0.03 * smooth(0.3, -0.2, y)) * smooth(0.5, 0.1, y) * smooth(-0.3, -0.17, y); // dorso do nariz
  z += 0.13 * g(x, 0.1) * g(y + 0.15, 0.09); // ponta
  z += 0.05 * g(ax - 0.13, 0.055) * g(y + 0.2, 0.055); // asas do nariz
  z -= 0.17 * g(ax - EYE.x, 0.19) * g(y - EYE.y, 0.12); // órbitas
  z += 0.075 * g(ax - 0.4, 0.28) * g(y - 0.42, 0.09); // arcada
  z += 0.07 * g(ax - 0.52, 0.17) * g(y + 0.17, 0.17); // maçãs
  z += 0.06 * g(x, 0.3) * g(y + 0.56, 0.17); // base dos lábios
  z -= 0.05 * g(x, 0.22) * g(y + 0.82, 0.06); // sulco do queixo
  z += 0.09 * g(x, 0.2) * g(y + 1.03, 0.13); // queixo
  return z;
}
function halfWidth(y) {
  const t = Math.max(0, 1 - Math.pow(Math.abs((y - 0.12) / (y > 0.12 ? 1.24 : 1.42)), 2.35));
  return Math.pow(t, 0.5) * (1 - 0.17 * smooth(0.1, -0.95, y)) * 1.0;
}
const N = (x, y) => { const e = 0.012; return new THREE.Vector3(depth(x - e, y) - depth(x + e, y), depth(x, y - e) - depth(x, y + e), 2 * e).normalize(); };

// contorno convexo do rosto
const outline = [];
for (let i = 0; i <= 90; i++) { const y = -1.27 + (2.6 * i) / 90; outline.push([halfWidth(y) * 0.975, y]); }
for (let i = 90; i >= 0; i--) { const y = -1.27 + (2.6 * i) / 90; outline.push([-halfWidth(y) * 0.975, y]); }

const clip = (poly, px, py, nx, ny) => { // mantém (p - P)·n <= 0
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], da = (a[0] - px) * nx + (a[1] - py) * ny, db = (b[0] - px) * nx + (b[1] - py) * ny;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
};
// Sementes escolhidas à mão: as rachaduras evitam olhos e boca e são assimétricas de propósito.
const SEEDS = [[0.0, -0.17], [0.37, 0.2], [-0.35, 0.15], [0.24, 0.86], [-0.42, 0.78], [0.02, -0.74], [0.66, -0.46], [-0.64, -0.52], [0.8, 0.72], [-0.92, 0.5]];
const GAP = 0.011, STEP = 0.03, THICK = 0.075;
const mat = (name, color, o = {}) => Object.assign(new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0, ...o }), { name });
const M = {
  porcelana: mat('porcelana', '#bfd3c6'), ouro: mat('ouro', '#d8a64a', { metalness: 1, roughness: 0.28 }), lente: mat('lente', '#0d1f3f', { roughness: 0.08 }),
  iris: mat('iris', '#f2c46b', { emissive: '#f2c46b' }), labio: mat('labio', '#8fb0a0'), interior: mat('interior', '#0f1f1d', { side: THREE.DoubleSide }), nucleo: mat('nucleo', '#12302c'), anel: mat('anel', '#d8a64a', { metalness: 1, roughness: 0.25 }),
};
const mesh = (pos, idx, material, uv) => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (uv) b.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); if (idx) b.setIndex(idx); b.computeVertexNormals(); return new THREE.Mesh(b, material); };
const uvOf = (x, y) => [(x + 1.2) / 2.4, (y + 1.35) / 2.75];

const root = new THREE.Group(); root.name = 'rosto';
SEEDS.forEach((s, i) => {
  let cell = outline;
  SEEDS.forEach((o, j) => { if (i === j) return; const nx = o[0] - s[0], ny = o[1] - s[1], l = Math.hypot(nx, ny); cell = clip(cell, (s[0] + o[0]) / 2 - (nx / l) * GAP, (s[1] + o[1]) / 2 - (ny / l) * GAP, nx, ny); });
  if (cell.length < 3) return;
  const xs = cell.map((p) => p[0]), ys = cell.map((p) => p[1]);
  const area = cell.reduce((a, p, k) => { const q = cell[(k + 1) % cell.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0);
  if (area < 0) cell = cell.toReversed();
  const pos = [], nor = [], uv = [], idx = [], cache = new Map();
  const vert = (x, y) => { const k = `${x.toFixed(5)},${y.toFixed(5)}`; let v = cache.get(k); if (v === undefined) { v = pos.length / 3; cache.set(k, v); pos.push(x, y, depth(x, y)); const n = N(x, y); nor.push(n.x, n.y, n.z); uv.push(...uvOf(x, y)); } return v; };
  for (let gx = Math.floor(Math.min(...xs) / STEP); gx * STEP < Math.max(...xs); gx++) for (let gy = Math.floor(Math.min(...ys) / STEP); gy * STEP < Math.max(...ys); gy++) {
    let q = [[gx, gy], [gx + 1, gy], [gx + 1, gy + 1], [gx, gy + 1]].map(([a, b]) => [a * STEP, b * STEP]);
    for (let k = 0; k < cell.length && q.length; k++) { const a = cell[k], b = cell[(k + 1) % cell.length]; q = clip(q, a[0], a[1], b[1] - a[1], -(b[0] - a[0])); }
    if (q.length < 3) continue;
    const vs = q.map(([x, y]) => vert(x, y));
    for (let k = 1; k < vs.length - 1; k++) idx.push(vs[0], vs[k], vs[k + 1]);
  }
  const front = new THREE.BufferGeometry(); front.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); front.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); front.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); front.setIndex(idx);
  // borda dourada: filete saliente que acompanha o corte e desce pela espessura
  const ring = []; for (let k = 0; k < cell.length; k++) { const a = cell[k], b = cell[(k + 1) % cell.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / STEP)); for (let t = 0; t < n; t++) ring.push([a[0] + ((b[0] - a[0]) * t) / n, a[1] + ((b[1] - a[1]) * t) / n]); }
  const cx = ring.reduce((a, p) => a + p[0], 0) / ring.length, cy = ring.reduce((a, p) => a + p[1], 0) / ring.length;
  const ep = [], ei = [];
  ring.forEach(([x, y], k) => {
    const n = N(x, y), d = Math.hypot(cx - x, cy - y) || 1, ix = ((cx - x) / d) * 0.02, iy = ((cy - y) / d) * 0.02, z = depth(x, y);
    ep.push(x + ix, y + iy, depth(x + ix, y + iy) + 0.002); ep.push(x + n.x * 0.007, y + n.y * 0.007, z + 0.009); ep.push(x - n.x * THICK, y - n.y * THICK, z - n.z * THICK);
    const o = k * 3, p = ((k + 1) % ring.length) * 3;
    ei.push(o, o + 1, p, p, o + 1, p + 1, o + 1, o + 2, p + 1, p + 1, o + 2, p + 2);
  });
  const plate = new THREE.Group(); plate.name = `placa_${i}`; plate.position.set(cx, cy, depth(cx, cy));
  const f = new THREE.Mesh(front, M.porcelana); f.name = `esmalte_${i}`; const e = mesh(ep, ei, M.ouro); e.name = `borda_${i}`;
  for (const m of [f, e]) { m.geometry.translate(-plate.position.x, -plate.position.y, -plate.position.z); plate.add(m); }
  root.add(plate);
});

// olhos: lente escura amendoada, íris luminosa, pálpebra com morph
const almond = (u, side) => { const c = Math.sqrt(Math.max(0, 1 - u * u)); return { up: 0.128 * Math.pow(c, 1.05) + 0.02 * u * side, lo: -0.088 * Math.pow(c, 1.2) + 0.02 * u * side }; };
const EW = 0.222, lensZ = (dx, dy) => 0.04 * Math.max(0, 1 - (dx / 0.26) ** 2 - (dy / 0.16) ** 2);
for (const [tag, side] of [['L', -1], ['R', 1]]) {
  const ex = EYE.x * side, base = depth(ex, EYE.y) + 0.012;
  const slope = (dx) => (depth(ex + dx, EYE.y) - depth(ex, EYE.y)) * 0.85;
  const patch = (lo, hi, lift, material, n = 26, m = 10) => { const p = [], id = [], uv = []; for (let a = 0; a <= n; a++) for (let b = 0; b <= m; b++) { const u = -1 + (2 * a) / n, L = lo(u), H = hi(u), dy = L + ((H - L) * b) / m, dx = u * EW; p.push(dx, dy, slope(dx) + lensZ(dx, dy) + lift); uv.push(a / n, b / m); if (a < n && b < m) { const o = a * (m + 1) + b; id.push(o, o + m + 1, o + 1, o + 1, o + m + 1, o + m + 2); } } return mesh(p, id, material, uv); };
  const eye = new THREE.Group(); eye.name = `olho_${tag}`; eye.position.set(ex, EYE.y, base);
  const lens = patch((u) => almond(u, side).lo, (u) => almond(u, side).up, 0, M.lente); lens.name = `lente_${tag}`; eye.add(lens);
  const iris = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.072, 40, 3), M.iris); iris.name = `iris_${tag}`; iris.position.set(0, 0.012, 0.05); eye.add(iris); eye.userData = { inclinacao: (slope(0.1) - slope(-0.1)) / 0.2 };
  const open = patch((u) => almond(u, side).up - 0.004, (u) => almond(u, side).up * 1.0 + 0.03 * Math.sqrt(Math.max(0, 1 - u * u)), 0.012, M.porcelana);
  const shut = patch((u) => almond(u, side).lo + 0.004, (u) => almond(u, side).up * 1.0 + 0.03 * Math.sqrt(Math.max(0, 1 - u * u)), 0.03, M.porcelana);
  open.geometry.morphAttributes.position = [shut.geometry.getAttribute('position')]; open.geometry.morphAttributes.normal = [shut.geometry.getAttribute('normal')];
  open.morphTargetDictionary = { fechar: 0 }; open.morphTargetInfluences = [0]; open.geometry.userData.targetNames = ['fechar']; open.name = `palpebra_${tag}`; eye.add(open);
  // contorno dourado do olho
  const pts = []; for (let a = 0; a <= 30; a++) { const u = -1 + a / 15; pts.push(new THREE.Vector3(u * EW, almond(u, side).up, slope(u * EW) + lensZ(u * EW, almond(u, side).up) + 0.008)); } for (let a = 30; a >= 0; a--) { const u = -1 + a / 15; pts.push(new THREE.Vector3(u * EW, almond(u, side).lo, slope(u * EW) + lensZ(u * EW, almond(u, side).lo) + 0.008)); }
  const rim = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 90, 0.0065, 6, true), M.ouro); rim.name = `contorno_${tag}`; eye.add(rim);
  root.add(eye);
  const bp = []; for (let a = 0; a <= 16; a++) { const x = ex + side * (-0.2 + (0.44 * a) / 16), y = 0.36 + 0.095 * Math.sin((a / 16) * 2.6); bp.push(new THREE.Vector3(x - ex, y - 0.42, depth(x, y) - depth(ex, 0.42) + 0.016)); }
  const brow = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bp), 40, 0.013, 8), M.ouro); brow.name = `sobrancelha_${tag}`; brow.position.set(ex, 0.42, depth(ex, 0.42)); root.add(brow);
}

// boca: dois lábios e o interior, com formas de fala e de expressão
const MY = -0.55;
function mouth(p) {
  const pos = [], idx = [[], []], A = 34, B = 10, W = 0.25 * p.wide;
  const corner = (u) => p.smile * 0.055 * u * u;
  const line = (u) => 0.012 * Math.cos(u * Math.PI * 1.0) * 0.6 + corner(u);
  for (const s of [1, -1]) {
    for (let a = 0; a <= A; a++) for (let b = 0; b < B; b++) {
      const u = -1 + (2 * a) / A, c = Math.sqrt(Math.max(0, 1 - u * u)), th = (b / B) * Math.PI * 2;
      const cupid = s > 0 ? 1 - 0.28 * g(u, 0.13) : 1;
      const rad = (s > 0 ? 0.034 : 0.042) * Math.pow(c, 0.75) * cupid + 0.002, off = s * (rad * 0.92 + p.open * 0.105 * Math.pow(c, 0.8));
      const x = u * W, y = MY + line(u) + off + Math.sin(th) * rad, z0 = depth(x, MY + line(u) + off);
      pos.push(x, y, z0 + 0.002 + p.push * 0.05 * c + Math.cos(th) * rad * 0.75);
    }
    const o0 = s > 0 ? 0 : (A + 1) * B;
    for (let a = 0; a < A; a++) for (let b = 0; b < B; b++) { const o = o0 + a * B + b, r = o0 + a * B + ((b + 1) % B), q = o + B, t = r + B; idx[0].push(o, q, r, r, q, t); }
  }
  const st = pos.length / 3;
  for (let a = 0; a <= A; a++) for (let b = 0; b <= 4; b++) { const u = -1 + (2 * a) / A, c = Math.pow(Math.max(0, 1 - u * u), 0.4), h = (0.012 + p.open * 0.11) * c, x = u * W * 0.97, y = MY + line(u) + h * (b / 2 - 1); pos.push(x, y, depth(x, y) + 0.004); if (a < A && b < 4) { const o = st + a * 5 + b; idx[1].push(o, o + 5, o + 1, o + 1, o + 5, o + 6); } }
  return { pos, idx };
}
const SHAPES = { base: { wide: 1, open: 0, smile: 0.75, push: 0 }, aberta: { wide: 0.98, open: 1, smile: 0.1, push: 0 }, larga: { wide: 1.22, open: 0.32, smile: 0.7, push: 0 }, redonda: { wide: 0.56, open: 0.62, smile: 0, push: 1 }, sorriso: { wide: 1.2, open: 0.05, smile: 1.6, push: 0 }, triste: { wide: 0.92, open: 0, smile: -1.1, push: 0 }, fechada: { wide: 0.9, open: -0.06, smile: 0, push: 0.2 } };
{
  const b = mouth(SHAPES.base), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); const all = [...b.idx[0], ...b.idx[1]]; geo.setIndex(all); geo.computeVertexNormals();
  const names = Object.keys(SHAPES).slice(1), mp = [], mn = [];
  for (const n of names) { const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(mouth(SHAPES[n]).pos, 3)); s.setIndex(all); s.computeVertexNormals(); mp.push(s.getAttribute('position')); mn.push(s.getAttribute('normal')); }
  // Lábios e interior em malhas separadas, com os mesmos morphs.
  for (const [name, material, index] of [['boca', M.labio, b.idx[0]], ['boca_interior', M.interior, b.idx[1]]]) {
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', geo.getAttribute('position')); gg.setAttribute('normal', geo.getAttribute('normal')); gg.setIndex(index); gg.morphAttributes.position = mp; gg.morphAttributes.normal = mn;
    const m = new THREE.Mesh(gg, material); m.name = name; m.morphTargetDictionary = Object.fromEntries(names.map((n, i) => [n, i])); m.morphTargetInfluences = names.map(() => 0); root.add(m);
  }
}
const core = new THREE.SphereGeometry(1, 40, 28); { const p = core.getAttribute('position'); for (let i = 0; i < p.count; i++) { const y = p.getY(i) * 1.14 + 0.05; const w = Math.max(0.02, halfWidth(Math.max(-1.2, Math.min(1.3, y)))) ; p.setXYZ(i, p.getX(i) * 0.9 * Math.min(1, w + 0.08), y, p.getZ(i) * (p.getZ(i) > 0 ? 0.72 : 0.6)); } core.computeVertexNormals(); }
const nucleo = new THREE.Mesh(core, M.nucleo); nucleo.name = 'nucleo'; root.add(nucleo);
const anel = new THREE.Group(); anel.name = 'anel'; anel.position.set(0, 0.12, -0.32);
for (let i = 0; i < 3; i++) { const a = new THREE.Mesh(new THREE.TorusGeometry(1.44, 0.015, 8, 80, [2.5, 1.6, 1.1][i]), M.anel); a.name = `arco_${i}`; a.rotation.z = [0.35, 3.15, 5.0][i]; anel.add(a); }
root.add(anel);

const out = await new GLTFExporter().parseAsync(root, { binary: true });
fs.writeFileSync(new URL('../assets/avatar.glb', import.meta.url), Buffer.from(out));
let tris = 0; root.traverse((o) => { if (o.isMesh) tris += o.geometry.index.count / 3; });
console.log(`avatar.glb: ${(out.byteLength / 1024).toFixed(0)} KB, ${tris} triângulos, ${root.children.length} nós`);
