import type { AppState, AvatarState, Life, Pushed } from '../../shared/contract';
import { AvatarScene } from './scene';
import { FlatFace } from './flat';

interface Bridge { state(): Promise<{ ok: true; value: AppState } | { ok: false }>; onPush(f: (m: Pushed) => void): void; onGaze(f: (g: [number, number]) => void): void; onLife(f: (l: Life) => void): void; click(): void; menu(): void; hit(on: boolean): void; onCursor(f: (p: [number, number] | null) => void): void; press(x: number, y: number): void; drag(on: boolean): void; wheel(d: number): void }
declare const nexusAvatar: Bridge;
const LABEL: Record<AvatarState, string> = { starting: 'Iniciando', idle: '', listening: 'Ouvindo', thinking: 'Pensando', working: 'Trabalhando', approval: 'Esperando você', done: 'Concluído', error: 'Não deu certo', offline: 'Sem internet', paused: 'Pausado' };
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const rec = $('#rec'); let tick = 0;
const tag = $('#tag'), title = $('#tag b'), detail = $('#tag span');
let scene: AvatarScene | null = null, flat: FlatFace | null = null, last: AppState | null = null, life: Life = { act: 'none', vx: 0, vy: 0, side: -1, text: '' };
const media = matchMedia('(prefers-reduced-motion: reduce)');

function apply(s: AppState) {
  last = s; scene?.setState(s.avatar, s.activity, s.activityText); flat?.set(s.avatar, s.activity !== 'none' ? s.activity : s.avatar === 'idle' ? life.act : 'none');
  if (scene) { const reduced = s.settings.motion === 'reduced' || (s.settings.motion === 'system' && media.matches); scene.reduced = reduced; if (scene.economy !== s.settings.economy) { scene.economy = s.settings.economy; scene.resize(); } }
  const app = s.context && s.avatar === 'idle' ? `Em uso: ${s.context}` : ''; const main = app || LABEL[s.avatar];
  const r = s.studio.recording; rec.hidden = !r; clearInterval(tick); if (r) { const show = () => { const t = Math.max(0, Math.floor((Date.now() - r.since) / 1000)); rec.querySelector('b')!.textContent = `${r.what === 'screen' ? 'Gravando' : 'Gravando som'} ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; }; show(); tick = window.setInterval(show, 1000); }
  tag.hidden = !main; tag.dataset.state = s.avatar; title.textContent = main;
  detail.textContent = ['working', 'approval', 'done', 'error'].includes(s.avatar) && s.avatarDetail !== main && s.avatar !== 'approval' ? s.avatarDetail.replace(/^Concluído: /, '') : '';
  if (s.avatar === 'approval') detail.textContent = s.tasks.find((t) => t.status === 'approval')?.title ?? '';
  // De guarda ele diz o que está acontecendo, e muda de tom quando está segurando o mouse.
  const got = life.act === 'hold';
  if (s.guard.on && (got || s.activity === 'none')) { title.textContent = got ? 'Solta o mouse!' : 'De guarda'; detail.textContent = got ? 'Só até a segunda ordem' : 'Mouse e teclado travados'; }
  document.documentElement.dataset.state = s.avatar;
}
async function boot() {
  const canvas = $<HTMLCanvasElement>('#face');
  try {
    if (new URLSearchParams(location.search).has('2d')) throw new Error('2D pedido');
    const sc = new AvatarScene(canvas); await sc.load(); scene = sc;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); scene?.stop(); scene = null; canvas.hidden = true; flat = new FlatFace($('#flat')); if (last) apply(last); });
    addEventListener('resize', () => sc.resize()); document.addEventListener('visibilitychange', () => (document.hidden ? sc.stop() : sc.start())); sc.start();
  } catch (e) { console.warn('Usando rosto 2D:', e); canvas.hidden = true; flat = new FlatFace($('#flat')); }
  document.documentElement.dataset.mode = scene ? '3d' : '2d';
  Object.assign(window, { __avatar: scene });
}
nexusAvatar.onPush((m) => { if (m.type === 'state') apply(m.state); else if (m.type === 'viseme') { scene?.setViseme(m.on, m.viseme); flat?.setViseme(m.on, m.viseme); } });
nexusAvatar.onLife((l) => { life = l; scene?.setLife(l); if (last && (flat || last.guard.on)) apply(last); });
nexusAvatar.onGaze((g) => scene?.setGaze(g));
media.addEventListener('change', () => last && apply(last));

// Só o rosto e a etiqueta recebem o mouse; o resto da janela transparente deixa o clique passar.
let over = false, down: { x: number; y: number } | null = null, dragging = false;
const inside = (e: { clientX: number; clientY: number }) => { const w = innerWidth, h = innerHeight, prop = (last?.activity && last.activity !== 'none') || ['screen', 'tabs', 'search', 'files', 'guard', 'hold'].includes(life.act); const cx = w * (0.5 - (prop ? life.side * 0.167 : 0)); const oval = (cy: number, rx: number, ry: number) => ((e.clientX - cx) / (w * rx)) ** 2 + ((e.clientY - h * cy) / (h * ry)) ** 2 < 1; if (oval(0.57, 0.215, 0.34) || oval(0.27, 0.13, 0.14)) return true; if (tag.hidden) return false; const r = tag.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; };
const hover = (now: boolean) => { if (now !== over) { over = now; nexusAvatar.hit(over); } };
nexusAvatar.onCursor((p) => hover(dragging || down !== null || (p !== null && inside({ clientX: p[0], clientY: p[1] }))));
addEventListener('pointermove', (e) => { hover(dragging || inside(e)); document.body.style.cursor = dragging ? 'grabbing' : over ? 'pointer' : 'default'; if (down && !dragging && Math.hypot(e.screenX - down.x, e.screenY - down.y) > 5) { dragging = true; scene?.setHeld(true); nexusAvatar.drag(true); } });
addEventListener('pointerdown', (e) => { if (e.button !== 0 || !inside(e)) return; down = { x: e.screenX, y: e.screenY }; nexusAvatar.press(e.clientX, e.clientY); document.body.setPointerCapture(e.pointerId); });
const up = (click: boolean) => { scene?.setHeld(false); if (dragging) nexusAvatar.drag(false); else if (down && click) nexusAvatar.click(); down = null; dragging = false; };
addEventListener('pointerup', (e) => { if (e.button === 0) up(true); }); addEventListener('pointercancel', () => up(false)); addEventListener('blur', () => up(false));
addEventListener('contextmenu', (e) => { e.preventDefault(); if (inside(e)) nexusAvatar.menu(); });
addEventListener('wheel', (e) => { if (inside(e)) nexusAvatar.wheel(e.deltaY); }, { passive: true });
void boot().then(async () => { const r = await nexusAvatar.state(); if (r.ok) apply(r.value); });
