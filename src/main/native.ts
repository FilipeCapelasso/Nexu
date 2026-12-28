/** Acesso às janelas do Windows (user32/dwmapi). Fora do Windows devolve listas vazias. */
import path from 'node:path';
import type { WindowInfo } from '../core/ops';

interface Api { list(): (WindowInfo & { hwnd: unknown; pid: number; min: boolean })[]; focus(h: unknown): void; handle(n: number): unknown; foreground(): WindowInfo | null; front(): WindowInfo | null; busy(): boolean; parents(): Map<number, number>; frontPid(): number }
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
  const w = a.list().find((x) => x.title.toLowerCase().includes(part.toLowerCase()));
  if (!w) return null;
  a.focus(w.hwnd); return w.title;
}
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
