/** Falha de sinal: o rosto é desenhado numa imagem e passa por aqui antes de chegar à tela, com a transparência junto. */
import * as THREE from 'three';

const FRAG = /* glsl */ `
uniform sampler2D tFace; uniform vec2 uRes; uniform vec3 uGlow; uniform vec2 uVel; uniform float uTime, uSeed, uAmp, uEcho, uSlab, uBeam, uMelt, uSide; varying vec2 vUv;
float h(float n){ return fract(sin(n * 127.1 + 3.7) * 43758.5453); }
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 bend(vec2 v){
  // Fatias fora de ordem, que se ajeitam uma a uma.
  float b = floor(v.y * 9. + .5), k = fract(uTime * .22) * 9.; v.x += uSlab * (h(b + floor(uTime * .22) * 13.) - .5) * .42 * smoothstep(0., 1., b + 1. - k);
  // Rasgos: faixas de alturas desiguais pulam de lado.
  float n = mix(7., 46., h(uSeed * .37)), r = floor(v.y * n), q = h(r * 1.7 + uSeed); if (q > 1. - uAmp * .42) v.x += (h(r + uSeed * 2.3) - .5) * (.06 + .34 * uAmp);
  // Blocos perdidos repetem um pedaço vizinho.
  vec2 c = floor(v * vec2(15., 11.)); if (h2(c + uSeed) > 1. - uAmp * .13) v += (vec2(h2(c + uSeed + 5.), h2(c + uSeed + 9.)) - .5) * .22;
  // No voo o rosto fica para trás, linha por linha.
  float lag = h(floor(v.y * 60.) + floor(uTime * 24.)); v += uVel * vec2(.085, .06) * lag * lag;
  // Escorre: cada coluna puxa a cor de cima.
  float col = floor(v.x * 64.), line = .62 - .34 * h(col * 3.1) * uMelt; if (uMelt > .01 && v.y < line) v.y = mix(v.y, line, uMelt * (.45 + .5 * h(col)));
  return v;
}
vec4 tap(vec2 v){ return texture2D(tFace, clamp(v, 0., 1.)); }
vec4 split(vec2 v, float s){ vec4 a = tap(v + vec2(s, 0.)), b = tap(v), c = tap(v - vec2(s, s * .25)); return vec4(a.r, b.g, c.b, max(b.a, max(a.a, c.a) * .85)); }
void main(){
  vec2 v = bend(vUv); float burst = step(1. - uAmp * .5, h(uSeed * 5.1)); vec4 o = split(v, .0022 + uAmp * .012 + burst * .014 + length(uVel) * .005);
  // Cópias empilhadas, como janelas que travaram.
  for (int i = 1; i <= 3; i++) { if (uEcho < .01) break; float f = float(i); vec4 e = tap(v - vec2(uSide * .07, .028) * f * uEcho); float l = dot(e.rgb, vec3(.4)); o += vec4(mix(e.rgb, uGlow * l * 1.5, .75) , e.a) * (.8 - .2 * f) * uEcho * (1. - o.a); }
  float line = vUv.y * uRes.y; o.rgb *= .93 + .07 * sin(line * 2.1);
  float beam = abs(vUv.y - (.5 + .42 * sin(uTime * 1.7))); o.rgb += uGlow * uBeam * o.a * (smoothstep(.006, .0, beam) * .9 + exp(-beam * 16.) * .28);
  o.rgb += (h2(floor(vUv * uRes * .5) + uSeed) - .5) * (.05 + .42 * uAmp) * o.a;
  // Linhas que somem por completo.
  if (h(floor(vUv.y * 90.) + uSeed * 1.9) > 1. - uAmp * .16) o *= .12;
  o.a = clamp(o.a, 0., 1.); o.rgb = clamp(o.rgb, 0., o.a); gl_FragColor = o;
}`;
export class Glitch {
  u = { tFace: { value: null as THREE.Texture | null }, uRes: { value: new THREE.Vector2(1, 1) }, uGlow: { value: new THREE.Color() }, uVel: { value: new THREE.Vector2() }, uTime: { value: 0 }, uSeed: { value: 0 }, uAmp: { value: 0 }, uEcho: { value: 0 }, uSlab: { value: 0 }, uBeam: { value: 0 }, uMelt: { value: 0 }, uSide: { value: 1 } };
  private target = new THREE.WebGLRenderTarget(4, 4); private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: FRAG, depthTest: false, depthWrite: false, blending: THREE.NoBlending })); private cam = new THREE.OrthographicCamera();
  constructor() { this.u.tFace.value = this.target.texture; this.quad.frustumCulled = false; }
  /** O rosto é desenhado maior que a tela, para as quinas da pedra saírem lisas. */
  resize(w: number, h: number, over: number) { this.target.setSize(Math.round(w * over), Math.round(h * over)); this.u.uRes.value.set(w, h); }
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera) { r.setRenderTarget(this.target); r.clear(); r.render(scene, cam); r.setRenderTarget(null); r.render(this.quad, this.cam); }
}
