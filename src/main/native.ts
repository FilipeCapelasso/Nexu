/** Acesso às janelas do Windows (user32/dwmapi). Fora do Windows devolve listas vazias. */
import path from 'node:path';
import type { WindowInfo } from '../core/ops';

interface Api { list(): (WindowInfo & { hwnd: unknown })[]; focus(h: unknown): void; foreground(): WindowInfo | null }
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
      const out: (WindowInfo & { hwnd: unknown })[] = [];
      const cb = koffi.register((h: unknown) => {
        try { if (IsWindowVisible(h) && !cloaked(h)) { const t = title(h); if (t && t !== 'Program Manager') out.push({ title: t, app: app(h), hwnd: h }); } } catch { /* janela fechou no meio */ }
        return true;
      }, koffi.pointer(Proc));
      try { EnumWindows(cb, 0); } finally { koffi.unregister(cb); }
      return out;
    },
    focus(h) { if (IsIconic(h)) ShowWindow(h, 9); SetForegroundWindow(h); },
    foreground() { const h = GetForegroundWindow(); return h ? { title: '', app: app(h) } : null; },
  };
}
const get = () => (api === undefined ? (api = load()) : api);

export const isSupported = () => get() !== null;
export function listWindows(): WindowInfo[] {
  const a = get(); if (!a) throw new Error('Listar janelas funciona somente no Windows.');
  return a.list().filter((w) => !/^claude nexus/i.test(w.app)).map(({ title, app }) => ({ title, app }));
}
export function focusWindow(part: string): string | null {
  const a = get(); if (!a) throw new Error('Trocar de janela funciona somente no Windows.');
  const w = a.list().find((x) => x.title.toLowerCase().includes(part.toLowerCase()));
  if (!w) return null;
  a.focus(w.hwnd); return w.title;
}
/** Só o nome do programa em primeiro plano. Nunca o título, que pode expor conteúdo. */
export const foregroundApp = (): string | null => get()?.foreground()?.app || null;
