/** Acesso às janelas do Windows (user32/dwmapi). Fora do Windows devolve listas vazias. */
import path from 'node:path';
import type { WindowInfo } from '../core/ops';
import { fold } from '../core/text';

interface Api { list(): (WindowInfo & { hwnd: unknown; pid: number; min: boolean })[]; focus(h: unknown): void; close(h: unknown): boolean; show(h: unknown, cmd: number): void; admin(): boolean; lock(): boolean; sleep(): boolean; handle(n: number): unknown; foreground(): WindowInfo | null; front(): WindowInfo | null; busy(): boolean; parents(): Map<number, number>; frontPid(): number }
let api: Api | null | undefined;

function load(): Api | null {
  if (process.platform !== 'win32') return null;
  const koffi = require('koffi') as typeof import('koffi');
  const user = koffi.load('user32.dll'), kernel = koffi.load('kernel32.dll'), dwm = koffi.load('dwmapi.dll');
  const Proc = koffi.proto('bool __stdcall NexusEnumProc(void *hwnd, intptr_t lparam)');
  const EnumWindows = user.func('bool __stdcall EnumWindows(NexusEnumProc *cb, intptr_t lparam)');
  const IsWindowVisible = user.func('bool __stdcall IsWindowVisible(void *hwnd)');
  const IsIconic = user.func('bool __stdcall IsIconic(void *hwnd)');
  const ShowWindow = user.func('bool __stdcall ShowWindow(void *hwnd, int cmd)');
  const SetForegroundWindow = user.func('bool __stdcall SetForegroundWindow(void *hwnd)');
  const PostMessageW = user.func('bool __stdcall PostMessageW(void *hwnd, uint32_t msg, uintptr_t w, intptr_t l)');
  const GetForegroundWindow = user.func('void * __stdcall GetForegroundWindow()');
  const GetWindowTextW = user.func('int __stdcall GetWindowTextW(void *hwnd, _Out_ uint16_t *buf, int max)');
  const GetPid = user.func('uint32_t __stdcall GetWindowThreadProcessId(void *hwnd, _Out_ uint32_t *pid)');
  const OpenProcess = kernel.func('void * __stdcall OpenProcess(uint32_t access, bool inherit, uint32_t pid)');
  const CloseHandle = kernel.func('bool __stdcall CloseHandle(void *h)');
  const QueryName = kernel.func('bool __stdcall QueryFullProcessImageNameW(void *h, uint32_t flags, _Out_ uint16_t *buf, _Inout_ uint32_t *size)');
  const DwmGet = dwm.func('int __stdcall DwmGetWindowAttribute(void *hwnd, uint32_t attr, _Out_ uint32_t *v, uint32_t size)');
  const Shell = koffi.load('shell32.dll').func('int __stdcall SHQueryUserNotificationState(_Out_ int *state)');
  const keybd = user.func('void __stdcall keybd_event(uint8_t vk, uint8_t scan, uint32_t flags, uintptr_t extra)');
  const Entry = koffi.struct('NexusProcessEntry', { dwSize: 'uint32_t', cntUsage: 'uint32_t', pid: 'uint32_t', heap: 'uintptr_t', module: 'uint32_t', threads: 'uint32_t', parent: 'uint32_t', pri: 'int32_t', flags: 'uint32_t', exe: koffi.array('uint16_t', 260) });
  const Snapshot = kernel.func('void * __stdcall CreateToolhelp32Snapshot(uint32_t flags, uint32_t pid)'), First = kernel.func('bool __stdcall Process32FirstW(void *h, _Inout_ NexusProcessEntry *e)'), Next = kernel.func('bool __stdcall Process32NextW(void *h, _Inout_ NexusProcessEntry *e)');
  const pidOf = (h: unknown) => { const p = [0]; GetPid(h, p); return p[0]!; };
  const str = (b: Uint16Array, n: number) => String.fromCharCode(...b.subarray(0, n));
  const title = (h: unknown) => { const b = new Uint16Array(512); return str(b, GetWindowTextW(h, b, 512)); };
  const app = (h: unknown): string => {
    const pid = [0]; GetPid(h, pid);
    const p = OpenProcess(0x1000 /* PROCESS_QUERY_LIMITED_INFORMATION */, false, pid[0]);
    if (!p) return '';
    try { const b = new Uint16Array(1024), n = [1024]; return QueryName(p, 0, b, n) ? path.win32.basename(str(b, n[0]!)) : ''; } finally { CloseHandle(p); }
  };
  const cloaked = (h: unknown) => { const v = [0]; return DwmGet(h, 14, v, 4) === 0 && v[0] !== 0; };
  return {
    list() {
      const out: (WindowInfo & { hwnd: unknown; pid: number; min: boolean })[] = [];
      const cb = koffi.register((h: unknown) => {
        try { if (IsWindowVisible(h) && !cloaked(h)) { const t = title(h); if (t && t !== 'Program Manager') out.push({ title: t, app: app(h), hwnd: h, pid: pidOf(h), min: IsIconic(h) }); } } catch { /* janela fechou no meio */ }
        return true;
      }, koffi.pointer(Proc));
      try { EnumWindows(cb, 0); } finally { koffi.unregister(cb); }
      return out;
    },
    // O Windows só deixa trazer uma janela à frente quem recebeu a última entrada. A tecla 0xE8 não tem função e serve só para isso.
    focus(h) { if (IsIconic(h)) ShowWindow(h, 9); keybd(0xe8, 0, 0, 0); keybd(0xe8, 0, 2, 0); SetForegroundWindow(h); },
    close: (h) => PostMessageW(h, 0x10 /* WM_CLOSE */, 0, 0),
    show(h, cmd) { ShowWindow(h, cmd); },
    admin: () => koffi.load('shell32.dll').func('bool __stdcall IsUserAnAdmin()')(),
    lock: () => user.func('bool __stdcall LockWorkStation()')(),
    sleep: () => koffi.load('powrprof.dll').func('bool __stdcall SetSuspendState(bool hibernate, bool force, bool noWake)')(false, false, false),
    handle: (n) => koffi.as(BigInt(n), 'void *'),
    frontPid() { const h = GetForegroundWindow(); return h ? pidOf(h) : 0; },
    /** Tela cheia, jogo ou apresentação. */
    busy() { const v = [0]; return Shell(v) === 0 && [2, 3, 4].includes(v[0]!); },
    parents() {
      const out = new Map<number, number>(), h = Snapshot(2, 0); if (!h) return out;
      try { const e: any = { dwSize: koffi.sizeof(Entry), cntUsage: 0, pid: 0, heap: 0, module: 0, threads: 0, parent: 0, pri: 0, flags: 0, exe: new Array(260).fill(0) }; for (let ok = First(h, e); ok; ok = Next(h, e)) out.set(e.pid, e.parent); } finally { CloseHandle(h); }
      return out;
    },
    foreground() { const h = GetForegroundWindow(); return h ? { title: '', app: app(h) } : null; },
    front() { const h = GetForegroundWindow(); return h ? { title: title(h), app: app(h) } : null; },
  };
}
let failure = '';
/** Se a ligação com o Windows não carregar, o resto do app continua: abrir o Claude, por exemplo, não depende dela. */
const get = () => { if (api === undefined) try { api = load(); } catch (e) { failure = e instanceof Error ? e.message : String(e); api = null; } return api; };
export const loadFailure = () => { get(); return failure; };
const missing = (what: string) => new Error(failure ? `${what}: a ligação com as janelas do Windows não carregou. Reinstale o Nexus.` : `${what} funciona somente no Windows.`);

export const isSupported = () => get() !== null;
export function listWindows(): WindowInfo[] {
  const a = get(); if (!a) throw missing('Listar janelas');
  return a.list().filter((w) => !/^claude nexus/i.test(w.app)).map(({ title, app }) => ({ title, app }));
}
export function focusWindow(part: string): string | null {
  const a = get(); if (!a) throw missing('Trocar de janela');
  const w = matchWindows(a.list(), part)[0];
  if (!w) return null;
  a.focus(w.hwnd); return w.title;
}
/** O Edge esconde um espaço invisível no próprio nome. */
const plain = (s: string) => fold(s).replace(/[\u200b-\u200f\u2060]/g, '').trim();
/** Pelo nome do programa vêm todas as janelas dele; por um trecho do título, só a primeira. */
export function matchWindows<T extends WindowInfo>(all: T[], part: string): T[] {
  const p = plain(part), exe = p.replace(/\s+/g, ''), wins = all.filter((w) => !/^claude nexus/i.test(w.app)); if (p.length < 2) return [];
  const app = wins.filter((w) => plain(w.app).replace(/\.exe$/, '') === exe || plain(w.title) === p || [...'-–—'].some((d) => plain(w.title).endsWith(`${d} ${p}`))); if (app.length) return app;
  return wins.filter((w) => plain(w.title).includes(p)).slice(0, 1);
}
export function closeWindows(part: string): string[] {
  const a = get(); if (!a) throw missing('Fechar janelas'); const hit = matchWindows(a.list(), part), done = hit.filter((w) => a.close(w.hwnd)).map((w) => w.title);
  if (hit.length && !done.length) throw new Error('O Windows não deixou fechar. O programa pode estar aberto como administrador.'); return done;
}
export function showWindow(part: string, state: 'minimize' | 'maximize' | 'restore'): string | null {
  const a = get(); if (!a) throw missing('Mudar janelas'); const hit = matchWindows(a.list(), part); if (!hit.length) return null;
  for (const w of state === 'minimize' ? hit : hit.slice(0, 1)) { a.show(w.hwnd, state === 'minimize' ? 6 : state === 'maximize' ? 3 : 9); if (state !== 'minimize') a.focus(w.hwnd); } return hit[0]!.title;
}
let admin: boolean | undefined;
/** Este processo tem privilégio de administrador. */
export const isAdmin = () => (admin ??= get()?.admin() ?? false);
export function lockOrSleep(what: 'lock' | 'sleep') { const a = get(); if (!a) throw missing(what === 'lock' ? 'Bloquear' : 'Suspender'); if (!(what === 'lock' ? a.lock() : a.sleep())) throw new Error(`O Windows não deixou ${what === 'lock' ? 'bloquear' : 'suspender'} o computador.`); }
const BROWSER = /^(chrome|msedge|brave|opera|vivaldi|firefox)\.exe$/i, TAIL = '( (e|and) (mais )?\\d+ [^-–—]+( [-–—] [^-–—]+)?)?( [-–—] (google chrome|microsoft edge|brave|opera|vivaldi|mozilla firefox))?$';
const CHAT = new RegExp('(^|[-–—|·] ?)claude' + TAIL), CODE = new RegExp('(^|[-–—|·] ?)claude code' + TAIL);
/** A janela do navegador leva o título da aba que está à vista: se já é a do Claude, não é preciso procurar. */
export const showsClaude = (w: WindowInfo, target: 'tab' | 'chat' | 'code') => { if (!BROWSER.test(w.app)) return false; const t = plain(w.title); return (target !== 'code' && CHAT.test(t)) || (target !== 'chat' && CODE.test(t)); };
export function focusClaudeWindow(target: 'tab' | 'chat' | 'code'): boolean { const a = get(); if (!a) return false; const w = a.list().find((x) => showsClaude(x, target)); if (!w) return false; a.focus(w.hwnd); return true; }
export function focusHandle(n: number) { const a = get(); if (a) a.focus(a.handle(n)); }
export const userBusy = (): boolean => { try { return get()?.busy() ?? false; } catch { return false; } };
/** Janela de quem abriu o processo: sobe pelos processos pais até achar uma (terminal, editor ou Claude Desktop). */
function ownerWindow(pid: number) {
  const a = get(); if (!a) return null; const up = a.parents(), wins = a.list().filter((w) => !/^(explorer|claude nexus)\.exe$/i.test(w.app));
  for (let p: number | undefined = pid, i = 0; p && i < 12; p = up.get(p), i++) { const w = wins.find((x) => x.pid === p); if (w) return w; }
  return null;
}
export function focusProcess(pid: number): string | null { const w = ownerWindow(pid); if (!w) return null; get()!.focus(w.hwnd); return w.title; }
export function processInFront(pid: number): boolean { const w = ownerWindow(pid); return !!w && w.pid === get()!.frontPid(); }
export function focusApp(exe: RegExp, title: RegExp): string | null { const a = get(); if (!a) return null; const w = a.list().find((x) => exe.test(x.app) && title.test(x.title)); if (!w) return null; a.focus(w.hwnd); return w.title; }
/** Só o nome do programa em primeiro plano. Nunca o título, que pode expor conteúdo. */
export const foregroundApp = (): string | null => get()?.foreground()?.app || null;
/** Só para decidir se é seguro olhar ou mexer a distância. O título é comparado aqui e não sai deste processo. */
export function scene(): { front: WindowInfo | null; all: (WindowInfo & { min: boolean })[] } { const a = get(); if (!a) throw missing('Ver a tela'); return { front: a.front(), all: a.list().map(({ title, app, min }) => ({ title, app, min })) }; }
