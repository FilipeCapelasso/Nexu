/** Efeitos de tela cheia. A imagem vem de uma foto ou da tela ao vivo; nada no computador é alterado. */
import type { Effect } from '../../shared/contract';

interface Go { kind: Effect; strength: number; seconds: number; noise: boolean; width: number; height: number; cssWidth: number; cssHeight: number; /** Tela ao vivo. */ source: string | null; /** Foto em BGRA. */ image: Uint8Array | null }
declare const nexusStudio: { onOrder(f: (o: Go) => void): void; tell(m: object): void };
const view = document.querySelector<HTMLCanvasElement>('#view')!, over = document.querySelector<HTMLCanvasElement>('#over')!, KINDS: Effect[] = ['glitch', 'freeze', 'static', 'matrix', 'melt', 'shake', 'black', 'blue'];
const FRAG = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D s; uniform float t, k; uniform int kind; uniform bool bgra; uniform vec2 res;
float h(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 px(vec2 p){ vec4 c = texture(s, clamp(p, 0., 1.)); return bgra ? c.bgr : c.rgb; }
void main(){
  vec2 p = uv; vec3 c;
  if (kind == 0) {
    // Rajadas irregulares: quase parado, e de repente a imagem se rasga.
    float beat = floor(t * 5.), on = step(1. - .22 - k * .05, h(beat)), hard = on * (.35 + .65 * h(beat + 9.)) * k / 5., tick = floor(t * 18.);
    float band = floor(p.y * (6. + 26. * h(beat + 2.))), tear = (h(band + tick * 1.7) - .5) * step(.62, h(band * 3.1 + tick)) * .16 * hard; p.x += tear + (h(floor(p.y * res.y / 3.) + tick) - .5) * .006 * hard;
    p.y = fract(p.y + step(.93, h(beat + 5.)) * on * (h(tick) - .5) * .1 * k / 5.);
    // Blocos que copiam outro pedaço da tela, como um vídeo corrompido.
    vec2 cell = floor(p * vec2(22., 13.)); float bad = step(1. - .1 * hard, h2(cell + tick * 7.)); p += bad * (vec2(h2(cell + 3. + tick), h2(cell + 8. + tick)) - .5) * .35;
    float split = (.0012 + .012 * hard * h(tick + 4.)) * min(1., k / 3.); c = vec3(px(p + vec2(split, 0.)).r, px(p).g, px(p - vec2(split, 0.)).b);
    c = mix(c, c.brg, bad * step(.5, h2(cell + tick))); float line = step(.985 - .02 * hard, h(floor(p.y * res.y / 2.) + tick * 3.)) * hard; c = mix(c, vec3(h2(vec2(floor(uv.x * 160.), tick)), .1, .25), line * .55);
    c *= 1. - .1 * hard * step(.5, fract(uv.y * res.y / 4.)); c += (h2(gl_FragCoord.xy + tick) - .5) * .1 * hard;
  } else if (kind == 2) {
    float a = min(1., k / 8. + .2), roll = smoothstep(.12, 0., abs(fract(uv.y + t * .13) - .5)); p.x += (h(floor(p.y * res.y / 2.) + floor(t * 30.)) - .5) * .02 * a + roll * .03 * a;
    float n = h2(floor(gl_FragCoord.xy / max(1., res.y / 700.)) + fract(t) * 917.); c = mix(px(p), vec3(n), a * (.62 + .3 * roll)); c *= .92 + .08 * sin(uv.y * res.y * 1.6);
  } else if (kind == 3) { vec3 x = px(p); c = vec3(.02, .09, .04) + vec3(.1, .55, .22) * dot(x, vec3(.3, .6, .1)) * (1.1 - k / 12.);
  } else if (kind == 4) {
    float col = floor(uv.x * res.x / 6.), wait = h(col * .37) * .5 + h(floor(col / 9.)) * .9 + .4 * sin(col * .11), go = max(0., t * (.35 + k * .09) - max(0., wait)), down = go * go * .16 + go * .05; p.y -= down; c = p.y < 0. ? vec3(0.) : px(p);
  } else if (kind == 5) {
    float a = k * .0028; vec2 d = vec2(sin(t * 47.) + sin(t * 31.3), cos(t * 53.) + sin(t * 37.7)) * a; float r = sin(t * 41.) * a * .7; p -= .5; p = mat2(cos(r), -sin(r), sin(r), cos(r)) * p / (1. + a * 3.) + .5 + d; c = px(p);
  } else c = px(p);
  o = vec4(c, 1.);
}`;
function painter(go: Go) {
  const g = view.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'high-performance' }); if (!g) return null; view.width = go.width; view.height = go.height; g.viewport(0, 0, go.width, go.height);
  const prog = g.createProgram(); for (const [type, src] of [[g.VERTEX_SHADER, '#version 300 es\nout vec2 uv; void main(){ vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; uv = vec2(p.x, 1. - p.y); gl_Position = vec4(p * 2. - 1., 0., 1.); }'], [g.FRAGMENT_SHADER, FRAG]] as const) { const sh = g.createShader(type)!; g.shaderSource(sh, src); g.compileShader(sh); if (!g.getShaderParameter(sh, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(sh) ?? 'sombreador'); g.attachShader(prog, sh); }
  g.linkProgram(prog); g.useProgram(prog); g.bindTexture(g.TEXTURE_2D, g.createTexture()); for (const [a, b] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, go.kind === 'freeze' ? g.NEAREST : g.LINEAR]] as const) g.texParameteri(g.TEXTURE_2D, a, b);
  const u = (n: string) => g.getUniformLocation(prog, n); g.uniform1i(u('kind'), KINDS.indexOf(go.kind)); g.uniform1f(u('k'), go.strength); g.uniform2f(u('res'), go.width, go.height); g.uniform1i(u('bgra'), go.image ? 1 : 0); const at = u('t');
  if (go.image) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, go.width, go.height, 0, g.RGBA, g.UNSIGNED_BYTE, go.image);
  return (t: number, video: HTMLVideoElement | null) => { if (video) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, video); g.uniform1f(at, t); g.drawArrays(g.TRIANGLES, 0, 3); };
}
/** Chuva de código por cima da imagem escurecida. */
function rain(go: Go) {
  const c = over.getContext('2d')!, size = Math.round(go.height / 48), cols = Math.ceil(go.width / size), y = Array.from({ length: cols }, () => Math.random() * 90 - 45), v = y.map(() => 0.25 + Math.random() * 0.55), set = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン0123456789ABCDEF'; over.width = go.width; over.height = go.height; c.font = `${size}px Consolas, "MS Gothic", monospace`;
  return () => { c.globalCompositeOperation = 'destination-out'; c.fillStyle = 'rgba(0,0,0,.07)'; c.fillRect(0, 0, go.width, go.height); c.globalCompositeOperation = 'source-over'; for (let i = 0; i < cols; i++) { const was = Math.floor(y[i]!); y[i]! += v[i]! * (0.5 + go.strength / 10); const now = Math.floor(y[i]!); if (now === was) continue; const ch = () => set[Math.floor(Math.random() * set.length)]!; c.fillStyle = '#3dff7e'; c.fillText(ch(), i * size, was * size); c.fillStyle = '#e9ffef'; c.fillText(ch(), i * size, now * size); if (now * size > go.height && Math.random() < 0.06) y[i] = Math.random() * -20; } };
}
/** Chiado e estalos, baixos de propósito. */
function crackle(go: Go) {
  const a = new AudioContext(), b = a.createBuffer(1, a.sampleRate, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const n = a.createBufferSource(), vol = a.createGain(), f = a.createBiquadFilter(); n.buffer = b; n.loop = true; f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.6; vol.gain.value = 0; n.connect(f).connect(vol).connect(a.destination); n.start();
  const top = 0.02 + go.strength * 0.018; if (go.kind === 'static') { vol.gain.value = top; return; } setInterval(() => { const t = a.currentTime, on = Math.random() < 0.3; vol.gain.setValueAtTime(on ? top : 0, t); f.frequency.setValueAtTime(300 + Math.random() * 4000, t); if (on) vol.gain.setValueAtTime(0, t + 0.04 + Math.random() * 0.12); }, 140);
}
async function play(go: Go) {
  for (const c of [view, over]) { c.style.width = `${go.cssWidth}px`; c.style.height = `${go.cssHeight}px`; }
  const t0 = performance.now(), blue = document.querySelector<HTMLElement>('#blue')!; if (go.kind === 'black' || go.kind === 'blue') document.documentElement.classList.add('hide');
  // Se o Nexus não fechar esta janela na hora certa, ela some sozinha.
  setTimeout(() => { document.body.hidden = true; }, go.seconds * 1000 + 3000); if (go.noise) crackle(go);
  if (go.kind === 'black') { document.body.style.background = '#000'; requestAnimationFrame(() => nexusStudio.tell({ type: 'ready' })); return; }
  if (go.kind === 'blue') { blue.hidden = false; const pct = blue.querySelector('b')!; let n = 0; setInterval(() => { n = Math.min(99, n + Math.ceil(Math.random() * Math.max(1, 180 / go.seconds))); pct.textContent = String(n); }, 1400); requestAnimationFrame(() => nexusStudio.tell({ type: 'ready' })); return; }
  let video: HTMLVideoElement | null = null;
  if (go.source) { const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: go.source, maxWidth: go.width, maxHeight: go.height, minWidth: go.width, minHeight: go.height, maxFrameRate: 60 } } } as unknown as MediaStreamConstraints); video = document.createElement('video'); video.muted = true; video.srcObject = s; await video.play(); }
  const paint = painter(go); if (!paint) throw new Error('A placa de vídeo não desenhou o efeito.'); const drops = go.kind === 'matrix' ? rain(go) : null; let first = true;
  // A tela termina de derreter perto do fim do tempo, em até 30 s, para não sobrar só preto.
  const pace = go.kind === 'melt' ? Math.min(1.6, Math.max(0.2, 5.5 / go.seconds)) * (0.98 / (0.35 + go.strength * 0.09)) ** 0.5 : 1;
  const loop = () => { paint(((performance.now() - t0) / 1000) * pace, video); drops?.(); if (first) { first = false; nexusStudio.tell({ type: 'ready' }); } if (go.kind !== 'freeze') requestAnimationFrame(loop); }; requestAnimationFrame(loop);
}
nexusStudio.onOrder((go) => void play(go).catch((e: unknown) => nexusStudio.tell({ type: 'failed', error: e instanceof Error ? e.message : String(e) })));
nexusStudio.tell({ type: 'loaded' });
