import { app, BrowserWindow, globalShortcut, ipcMain, Menu, nativeImage, nativeTheme, powerMonitor, protocol, screen, session, systemPreferences, Tray, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { Controller } from './controller';
import { LifeEngine } from './life';
import { FLAG, asUser, runTask, shouldHandOff } from './admin';
import { isAdmin, userBusy } from './native';
import { selfTest, wanted } from './selftest';
import type { Activity, Pushed } from '../shared/contract';
import type { Place } from '../core/tools';

const dist = path.join(__dirname, '..');
if (process.platform === 'win32' && process.env.LOCALAPPDATA) app.setPath('userData', path.join(process.env.LOCALAPPDATA, 'ClaudeNexus'));
if (process.env.NEXUS_DATA_DIR && !app.isPackaged) app.setPath('userData', process.env.NEXUS_DATA_DIR);
app.setAppUserModelId('pessoal.claude.nexus');
app.enableSandbox();
protocol.registerSchemesAsPrivileged([{ scheme: 'nexus', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
const first = app.requestSingleInstanceLock(); if (!first) app.exit(0);
/** Com o controle total ligado, quem abre é a tarefa do Windows, como administrador. Este processo passa a vez e sai. */
const passed = first && app.isPackaged && process.platform === 'win32' && shouldHandOff(app.getPath('userData'), process.execPath, process.argv, isAdmin) && (app.releaseSingleInstanceLock(), runTask());
if (passed) app.exit(0);
let reopen: 'admin' | 'comum' | null = null;

let avatar: BrowserWindow | null = null, panel: BrowserWindow | null = null, tray: Tray | null = null, ctl: Controller, quitting = false;
const ORIGIN = 'nexus://app';
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' blob:; media-src blob: mediastream:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const MIME: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.png': 'image/png' };

function serve() {
  const root = path.join(dist, 'renderer');
  protocol.handle('nexus', async (req) => {
    const u = new URL(req.url); const file = path.normalize(path.join(root, decodeURIComponent(u.pathname)));
    if (u.host !== 'app' || !file.startsWith(root + path.sep)) return new Response('', { status: 403 });
    try { return new Response(new Uint8Array(await fs.promises.readFile(file)), { headers: { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream', 'content-security-policy': CSP, 'x-content-type-options': 'nosniff' } }); }
    catch { return new Response('', { status: 404 }); }
  });
}
const roleOf = (e: IpcMainInvokeEvent | IpcMainEvent): 'avatar' | 'panel' | null => {
  const f = e.senderFrame; if (!f || f.parent || !f.url.startsWith(ORIGIN + '/')) return null;
  return e.sender === avatar?.webContents ? 'avatar' : e.sender === panel?.webContents ? 'panel' : null;
};
const prefs = (name: string): Electron.WebPreferences => ({ preload: path.join(dist, 'preload', name), contextIsolation: true, sandbox: true, nodeIntegration: false, webviewTag: false, spellcheck: false, devTools: !app.isPackaged });

/** A janela é mais larga que o rosto: sobra espaço para a coroa e para as telas de luz. */
const dims = (s: number) => { const height = Math.round(s * 1.5); return { width: Math.round(height * 1.3), height }; };
let life: LifeEngine, notice: BrowserWindow | null = null, handsOff = false;
/** Aviso da guarda: aparece no canto da tela em que o cursor está. */
function createNotice() {
  const w = (notice = new BrowserWindow({ width: 440, height: 158, title: 'Aviso do Nexus', transparent: true, frame: false, hasShadow: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, focusable: false, show: false, alwaysOnTop: true, backgroundColor: '#00000000', webPreferences: prefs('notice.cjs') }));
  w.setIgnoreMouseEvents(true); w.setAlwaysOnTop(true, 'screen-saver'); w.on('closed', () => { if (notice === w) notice = null; }); void w.loadURL(`${ORIGIN}/notice.html`);
}
const STOP = 'Control+Alt+Space';
const stage = {
  guard(on: boolean) {
    if (on && !notice) createNotice(); if (on) panel?.hide(); if (!on) { notice?.destroy(); notice = null; }
    if (!avatar) return; if (on) { avatar.setAlwaysOnTop(true, 'screen-saver'); if (!avatar.isVisible()) avatar.showInactive(); } else { avatar.setAlwaysOnTop(ctl.store.settings().alwaysOnTop); if (ctl.store.meta('oculto') === '1') avatar.hide(); } life.guard(on);
  },
  grab() { life.grab(); },
  notice(text: string) {
    const w = notice; if (!w || w.isDestroyed()) return; const a = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea; w.setBounds({ x: a.x + a.width - 440, y: a.y + a.height - 158, width: 440, height: 158 }); if (!w.isVisible()) w.showInactive();
    const send = () => { if (!w.isDestroyed()) w.webContents.send('nexus:notice', { text, since: new Date(ctl.orders.guard.since ?? Date.now()).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) }); }; if (w.webContents.isLoading()) w.webContents.once('did-finish-load', send); else send();
  },
  pose(act: Activity, ms: number, place?: Place) {
    if (!avatar) return; if (!avatar.isVisible()) toggleAvatar(); if (!place) { life.pose(act, ms); return; }
    const n = dims(ctl.store.settings().avatarSize), cur = screen.getCursorScreenPoint(), a = (place === 'cursor' ? screen.getDisplayNearestPoint(cur) : screen.getDisplayMatching(avatar.getBounds())).workArea, mid = { x: a.x + (a.width - n.width) / 2, y: a.y + (a.height - n.height) / 2 };
    const to = place === 'cursor' ? { x: cur.x - n.width / 2, y: cur.y - n.height / 2 } : { x: place.includes('esquerda') ? a.x - 20 : place.includes('direita') ? a.x + a.width - n.width + 20 : mid.x, y: place.startsWith('cima') ? a.y - 12 : place.startsWith('baixo') ? a.y + a.height - n.height - 12 : mid.y };
    life.pose(act, ms, keepVisible({ ...n, x: Math.round(to.x), y: Math.round(to.y) }), savePos);
  },
  handsOff(on: boolean) { handsOff = on; if (process.platform === 'win32') avatar?.setIgnoreMouseEvents(true, { forward: !on }); },
};
function keepVisible(b: Electron.Rectangle): Electron.Rectangle {
  const a = screen.getDisplayMatching(b).workArea;
  return { ...b, x: Math.round(Math.min(Math.max(b.x, a.x - b.width * 0.3), a.x + a.width - b.width * 0.7)), y: Math.round(Math.min(Math.max(b.y, a.y - b.height * 0.2), a.y + a.height - b.height * 0.6)) };
}
let home = { x: 0, y: 0 };
function savePos() { if (!avatar) return; const { x, y } = avatar.getBounds(); home = { x, y }; ctl.store.setMeta('posicao2', JSON.stringify([x, y])); }

function createAvatar() {
  const s = ctl.store.settings(); const { width, height } = dims(s.avatarSize); const wa = screen.getPrimaryDisplay().workArea;
  let x = wa.x + wa.width - width + 20, y = wa.y + wa.height - height - 12;
  try { const p = JSON.parse(ctl.store.meta('posicao2') ?? 'null'); if (Array.isArray(p) && p.every(Number.isFinite)) [x, y] = p; } catch { /* posição inválida volta ao canto */ }
  const at = keepVisible({ x, y, width, height }); home = { x: at.x, y: at.y };
  const w = (avatar = new BrowserWindow({ ...at, title: 'Claude Nexus', transparent: true, frame: false, hasShadow: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, focusable: false, show: false, alwaysOnTop: s.alwaysOnTop, backgroundColor: '#00000000', webPreferences: { ...prefs('avatar.cjs'), backgroundThrottling: true } }));
  if (process.platform === 'win32') w.setIgnoreMouseEvents(true, { forward: true });
  w.once('ready-to-show', () => { if (ctl.store.meta('oculto') !== '1') w.showInactive(); });
  w.webContents.on('render-process-gone', (_e, d) => { ctl.log.error(`Avatar caiu (${d.reason})`); if (!quitting && !w.isDestroyed()) setTimeout(() => !w.isDestroyed() && w.reload(), 1000); });
  w.on('closed', () => { avatar = null; });
  void w.loadURL(`${ORIGIN}/avatar.html`);
}
function createPanel() {
  const w = (panel = new BrowserWindow({ width: 470, height: 740, minWidth: 380, minHeight: 520, title: 'Claude Nexus', show: false, icon: icon(), backgroundColor: nativeTheme.shouldUseDarkColors ? '#15161b' : '#eceef2', autoHideMenuBar: true, titleBarStyle: 'hidden', titleBarOverlay: overlay(), // A fala em voz alta roda nesta janela mesmo com ela fechada.
    webPreferences: { ...prefs('panel.cjs'), autoplayPolicy: 'no-user-gesture-required' } }));
  for (const ev of ['show', 'moved', 'resized', 'maximize', 'unmaximize'] as const) w.on(ev as 'show', () => setTimeout(makeRoom, 60));
  w.on('close', (e) => { if (!quitting) { e.preventDefault(); w.hide(); } });
  w.webContents.on('render-process-gone', (_e, d) => { ctl.log.error(`Painel caiu (${d.reason})`); if (!quitting && !w.isDestroyed()) setTimeout(() => !w.isDestroyed() && w.reload(), 1000); });
  w.on('closed', () => { panel = null; });
  void w.loadURL(`${ORIGIN}/panel.html`);
}
/** Tira o avatar de cima da coluna de texto do painel. */
function makeRoom() {
  if (!avatar || !panel?.isVisible() || drag || life?.isAway) return; const b = panel.getBounds(), a = avatar.getBounds(), col = Math.min(760, b.width), left = b.x + (b.width - col) / 2, right = left + col, body = { l: a.x + a.width * 0.27, r: a.x + a.width * 0.73 };
  if (body.r <= left || body.l >= right || a.y + a.height < b.y + 40 || a.y > b.y + b.height) return; const d = screen.getDisplayMatching(b).workArea, reach = a.width * 0.73;
  const x = right + reach <= d.x + d.width + 20 ? right - a.width * 0.24 : left - reach >= d.x - 20 ? left - reach - a.width * 0.03 : null; if (x === null) return;
  avatar.setBounds({ ...keepVisible({ ...a, x: Math.round(x), ...dims(ctl.store.settings().avatarSize) }) }); savePos();
}
const overlay = () => (nativeTheme.shouldUseDarkColors ? { color: '#00000000', symbolColor: '#eceef2', height: 36 } : { color: '#00000000', symbolColor: '#17181d', height: 36 });
const icon = () => nativeImage.createFromPath(path.join(dist, 'renderer', 'icon.png'));
function openPanel(section?: string) {
  if (!panel || ctl.orders.guard.on) return;
  if (!panel.isVisible() && avatar) { const a = avatar.getBounds(), d = screen.getDisplayMatching(a).workArea, b = panel.getBounds(); const left = a.x - b.width - 8; panel.setBounds({ ...b, x: Math.round(left >= d.x ? left : Math.min(a.x + a.width + 8, d.x + d.width - b.width)), y: Math.round(Math.max(d.y, Math.min(a.y + a.height - b.height, d.y + d.height - b.height))) }); }
  if (panel.isMinimized()) panel.restore();
  panel.show(); panel.focus();
  if (section) push({ type: 'navigate', section });
}
function push(m: Pushed) {
  // A fala mexe a boca a cada 95 ms, também com o painel fechado.
  if (panel && !panel.isDestroyed() && (m.type === 'speak' || (m.type === 'viseme' && !m.on))) panel.webContents.setBackgroundThrottling(m.type !== 'speak');
  for (const w of [avatar, panel]) if (w && !w.isDestroyed()) { if (w === avatar && m.type !== 'state' && m.type !== 'viseme') continue;
  // O avatar não precisa da lista de programas nem do histórico de avisos.
  w.webContents.send('nexus:push', w === avatar && m.type === 'state' ? { ...m, state: { ...m.state, apps: [], folders: [], routines: [], alerts: [] } } : m); } }
function toggleAvatar() { if (!avatar || ctl.studio.status().recording) return; const hide = avatar.isVisible(); if (hide) avatar.hide(); else avatar.showInactive(); ctl.store.setMeta('oculto', hide ? '1' : '0'); rebuildTray(); }
function menu() {
  return Menu.buildFromTemplate([
    { label: 'Abrir painel', click: () => openPanel() },
    { label: 'Ir para o Claude no navegador', enabled: !ctl.isPaused, click: () => { ctl.submit({ op: 'claude.open', target: 'tab' }, 'user', true); } },
    { type: 'separator' },
    { label: 'Histórico', click: () => openPanel('historico') },
    { label: 'Ajustes', click: () => openPanel('ajustes') },
    { type: 'separator' },
    ...(ctl.studio.status().recording ? [{ label: 'Parar a gravação', click: () => void ctl.studio.recordStop().catch(() => {}) }] : []), ...(ctl.studio.covering ? [{ label: 'Tirar efeito e travas', click: () => { ctl.studio.effectStop(); ctl.studio.unlock(); } }] : []),
    { label: 'Pausar', type: 'checkbox', checked: ctl.isPaused, enabled: !ctl.orders.guard.on, click: () => { ctl.setPaused(!ctl.isPaused, 'user'); rebuildTray(); } },
    { label: avatar?.isVisible() ? 'Ocultar avatar' : 'Mostrar avatar', click: toggleAvatar },
    { type: 'separator' },
    { label: 'Sair', enabled: !ctl.orders.guard.on, click: () => app.quit() },
  ]);
}
let trayMark = '';
/** O estado muda várias vezes por segundo durante uma tarefa; o menu só é refeito quando algo nele muda. */
function rebuildTray() { if (!tray) return; const mark = [ctl.isPaused, ctl.orders.guard.on, !!ctl.studio.status().recording, ctl.studio.covering, avatar?.isVisible()].join(); if (mark === trayMark) return; trayMark = mark; tray.setContextMenu(menu()); tray.setToolTip(ctl.isPaused ? 'Claude Nexus (pausado)' : 'Claude Nexus'); }
/** No controle total, e sempre que a tela está coberta ou travada, há um jeito de parar. */
function syncStop() { const on = ctl.store.settings().fullControl || ctl.studio.covering; if (!on) globalShortcut.unregister(STOP); else if (!globalShortcut.isRegistered(STOP) && !globalShortcut.register(STOP, () => ctl.stopAll())) ctl.log.warn('O atalho de interromper já é de outro programa'); }
function settingsChanged() {
  syncStop();
  const s = ctl.store.settings(); nativeTheme.themeSource = s.theme;
  if (!avatar) return;
  avatar.setAlwaysOnTop(s.alwaysOnTop); const b = avatar.getBounds(), n = dims(s.avatarSize);
  if (b.width !== n.width) { avatar.setBounds(keepVisible({ x: b.x + Math.round((b.width - n.width) / 2), y: b.y + b.height - n.height, ...n })); savePos(); }
}

let drag: { timer: NodeJS.Timeout; dx: number; dy: number; w: number; h: number } | null = null;
/** Reposiciona dentro da tela com o tamanho nominal: em escala fracionada, regravar o tamanho lido faria a janela crescer. */
const settle = () => { if (avatar) { const { x, y } = avatar.getBounds(); avatar.setBounds(keepVisible({ x, y, ...dims(ctl.store.settings().avatarSize) })); } };
/** Leva o avatar até o cursor. Roda no temporizador e também no início e ao soltar, para um arraste rápido não se perder. */
const follow = () => { if (!drag || !avatar) return; const p = screen.getCursorScreenPoint(); avatar.setBounds({ x: p.x - drag.dx, y: p.y - drag.dy, width: drag.w, height: drag.h }); };
const stopDrag = () => { if (!drag) return; follow(); clearInterval(drag.timer); drag = null; settle(); savePos(); };
function wireAvatar() {
  const on = (ch: string, f: (v: unknown) => void) => ipcMain.on(ch, (e, v) => { if (roleOf(e) === 'avatar') f(v); });
  on('avatar:click', () => ctl.click());
  on('avatar:menu', () => { if (avatar) menu().popup({ window: avatar }); });
  on('avatar:hit', (v) => { if (v === true) ctl.near(); if (process.platform === 'win32' && !drag && !handsOff) avatar?.setIgnoreMouseEvents(v !== true, { forward: true }); });
  on('avatar:wheel', (v) => { if (typeof v !== 'number' || !Number.isFinite(v)) return; const s = Math.round(Math.min(520, Math.max(140, ctl.store.settings().avatarSize + Math.sign(v) * -20))); ctl.store.setSettings({ avatarSize: s }); settingsChanged(); ctl.changed(); });
  let anchor = { dx: 0, dy: 0 };
  // O ponto de pega vem do próprio clique: lido aqui, com o computador ocupado, o cursor já teria andado.
  on('avatar:press', (v) => { if (!Array.isArray(v) || v.length !== 2 || !v.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1000)) return; anchor = { dx: Math.round(v[0]), dy: Math.round(v[1]) }; });
  on('avatar:drag', (v) => {
    if (v !== true) { stopDrag(); return; }
    if (drag || !avatar) return; life.release();
    const n = dims(ctl.store.settings().avatarSize);
    // Largura e altura fixas a cada passo: em telas com escala diferente o Windows arredonda e a janela cresceria.
    drag = { ...anchor, w: n.width, h: n.height, timer: setInterval(follow, 12) }; follow();
  });
}
function gazeLoop() {
  let last = '';
  setInterval(() => {
    if (!avatar?.isVisible() || ctl.isPaused || ctl.store.settings().economy) return;
    const p = screen.getCursorScreenPoint(), b = avatar.getBounds(), k = `${p.x},${p.y}`; if (k === last) return; last = k;
    const c = (v: number) => Math.max(-1, Math.min(1, v));
    avatar.webContents.send('nexus:gaze', [c((p.x - b.x - b.width / 2) / 600), c((p.y - b.y - b.height * 0.4) / 500)]);
  }, 120);
  if (process.platform !== 'win32') return;
  // O Windows avisa o movimento sobre a janela "atravessável" por um gancho que outro programa pode bloquear.
  // Conferir a posição do cursor garante que o clique no rosto funcione mesmo assim.
  let near = '';
  setInterval(() => {
    if (!avatar?.isVisible() || drag) return;
    const p = screen.getCursorScreenPoint(), b = avatar.getBounds(), x = p.x - b.x, y = p.y - b.y;
    const spot = x >= 0 && y >= 0 && x < b.width && y < b.height ? `${x},${y}` : ''; if (spot === near) return; near = spot;
    avatar.webContents.send('nexus:cursor', spot ? [x, y] : null);
  }, 60);
}

process.on('uncaughtException', (e) => ctl?.log.error('Falha não tratada', e));
process.on('unhandledRejection', (e) => ctl?.log.error('Promessa rejeitada', e));
app.on('web-contents-created', (_e, c) => { c.setWindowOpenHandler(() => ({ action: 'deny' })); c.on('will-navigate', (e) => e.preventDefault()); c.on('will-attach-webview', (e) => e.preventDefault()); });
app.on('second-instance', () => { if (avatar && !avatar.isVisible()) toggleAvatar(); openPanel(); });
app.on('window-all-closed', () => { /* continua na bandeja */ });
app.on('before-quit', (e) => {
  // A gravação em andamento é salva antes de sair.
  if (!quitting && ctl?.studio.status().recording) { e.preventDefault(); void ctl.studio.halt('o Nexus foi fechado').finally(() => { quitting = true; app.quit(); }); return; }
  quitting = true;
});
app.on('will-quit', () => {
  life?.dispose(); stopDrag(); ctl?.dispose(); if (!reopen) return; app.releaseSingleInstanceLock();
  if (reopen === 'comum') void asUser(process.execPath); else if (!runTask()) app.relaunch({ args: [FLAG] });
});

void app.whenReady().then(() => {
  serve(); Menu.setApplicationMenu(null);
  // Sem corretor: o Chromium baixaria dicionários da rede por conta própria.
  session.defaultSession.setSpellCheckerEnabled(false); session.defaultSession.setSpellCheckerDictionaryDownloadURL('nexus://app/sem-dicionario/');
  // Só o estúdio, e só enquanto grava ou desenha um efeito, abre a tela e o microfone.
  const ok = (wc: Electron.WebContents | null, perm: string) => (perm === 'media' || perm === 'display-capture') && ctl.studio.owns(wc);
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(ok(wc, perm)));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => ok(wc, perm));
  const res = { guardWorker: path.join(dist, 'main', 'guard-worker.cjs') };
  ctl = new Controller({ push: (m) => { push(m); if (m.type === 'state') rebuildTray(); }, openPanel, panel: () => panel, role: roleOf, settingsChanged, stage, relaunch: (up) => { reopen = up ? 'admin' : 'comum'; app.quit(); },
    page: (name) => `${ORIGIN}/${name}.html`, prefs: () => prefs('studio.cjs'), stopKey: () => { if (ctl) syncStop(); }, hideFace: (on) => avatar?.setContentProtection(on),
    // Quem está por perto sempre vê que há uma gravação.
    showFace: (on) => { if (!avatar) return; if (on) { if (!avatar.isVisible()) avatar.showInactive(); } else if (ctl.store.meta('oculto') === '1' && !ctl.orders.guard.on) avatar.hide(); } }, app.getPath('userData'), res);
  // A opção mostra o que o Windows tem de fato: quem desligou no Gerenciador de Tarefas ou reinstalou não vê "ligado" sem estar.
  if (app.isPackaged && process.platform === 'win32' && ctl.store.settings().autoStart && !app.getLoginItemSettings().launchItems.some((i) => i.name === 'ClaudeNexus' && i.enabled)) ctl.store.setSettings({ autoStart: false });
  nativeTheme.themeSource = ctl.store.settings().theme;
  ipcMain.handle('nexus:request', (e, name, input) => ctl.handle(e, name, input));
  // Aberto pela atualização com o Windows na tela de senha: o aviso do bloqueio já passou.
  if (process.platform === 'win32' && powerMonitor.getSystemIdleState(60) === 'locked') ctl.setPaused(true, 'lock');
  syncStop(); wireAvatar(); createAvatar(); createPanel(); gazeLoop();
  const still = () => ctl.store.settings().motion === 'reduced' || (ctl.store.settings().motion === 'system' && systemPreferences.getAnimationSettings().prefersReducedMotion);
  life = new LifeEngine({ window: () => avatar, size: () => dims(ctl.store.settings().avatarSize), home: () => home, idle: () => (!app.isPackaged && process.env.NEXUS_TEST_IDLE ? Number(fs.readFileSync(process.env.NEXUS_TEST_IDLE, 'utf8')) : powerMonitor.getSystemIdleTime()),
    allowed: () => ctl.store.settings().livingMode && !ctl.store.settings().economy && !ctl.isPaused && !drag && !userBusy(), occupied: () => !ctl.isIdle, canFly: () => !still(), send: (l) => avatar?.webContents.send('nexus:life', l) });
  tray = new Tray(icon().resize({ width: 32, height: 32 })); tray.on('click', () => openPanel()); rebuildTray();
  powerMonitor.on('lock-screen', () => ctl.setPaused(true, 'lock')); powerMonitor.on('unlock-screen', () => { ctl.setPaused(false, 'lock'); ctl.orders.unlocked(); });
  powerMonitor.on('suspend', () => ctl.setPaused(true, 'lock')); powerMonitor.on('resume', () => { if (powerMonitor.getSystemIdleState(60) !== 'locked') ctl.setPaused(false, 'lock'); });
  for (const ev of ['display-removed', 'display-metrics-changed'] as const) screen.on(ev as 'display-removed', () => { if (!drag) settle(); });
  nativeTheme.on('updated', () => { try { panel?.setTitleBarOverlay(overlay()); } catch { /* não existe em todas as plataformas */ } });
  if (wanted()) { void selfTest(res, app.getPath('userData'), ctl.studio); return; }
  if (!ctl.store.meta('visto')) { ctl.store.setMeta('visto', '1'); panel!.once('ready-to-show', () => openPanel()); }
});
