/** Processo da guarda: trava o mouse e o teclado físicos. Avisa só que houve uma tentativa; nunca diz, guarda ou registra qual tecla foi.
 * Fica separado do app de propósito: se ele cair ou o app parar de responder, o Windows devolve o mouse e o teclado na hora. */
import fs from 'node:fs';
import os from 'node:os';

const port = (process as any).parentPort as { postMessage(m: unknown): void; on(e: 'message', f: (e: { data: { type: 'beat' | 'stop' } }) => void): void };
/** Marca das ações do próprio Nexus, para uma ordem do celular funcionar durante a guarda. */
const OURS = 0x4e585553;
const strict = process.argv.includes('--tudo');
/** Trava com hora para acabar: pode valer só para um dos dois, e Ctrl+Alt+Espaço solta. Na guarda nada disso existe. */
const onlyKeys = process.argv.includes('--so-teclado'), onlyMouse = process.argv.includes('--so-mouse'), exit = process.argv.includes('--saida');
let beat = Date.now(), lastSent = { key: 0, mouse: 0 }; const quit = () => process.exit(0);
port.on('message', ({ data }) => { if (data.type === 'beat') beat = Date.now(); else quit(); });
const tried = (what: 'key' | 'mouse', always = false) => { const now = Date.now(); if (!always && now - lastSent[what] < 150) return; lastSent[what] = now; port.postMessage({ type: 'try', what }); };

function hold() {
  // O Windows desliga em silêncio um gancho que demora a responder. Com o computador ocupado, a prioridade evita a demora e a troca periódica religa o que cair.
  try { os.setPriority(os.constants.priority.PRIORITY_HIGH); } catch { /* segue na prioridade normal */ }
  const koffi = require('koffi') as typeof import('koffi'); const user = koffi.load('user32.dll'), kernel = koffi.load('kernel32.dll');
  const Hook = koffi.proto('intptr_t __stdcall NexusHook(int code, uintptr_t wparam, void *lparam)');
  const Set_ = user.func('void * __stdcall SetWindowsHookExW(int id, NexusHook *fn, void *mod, uint32_t thread)'), Unset = user.func('bool __stdcall UnhookWindowsHookEx(void *h)'), Next = user.func('intptr_t __stdcall CallNextHookEx(void *h, int code, uintptr_t w, void *l)');
  const Peek = user.func('bool __stdcall PeekMessageW(_Out_ uint8_t *msg, void *hwnd, uint32_t min, uint32_t max, uint32_t remove)'), Wait = user.func('uint32_t __stdcall MsgWaitForMultipleObjects(uint32_t n, void *handles, bool all, uint32_t ms, uint32_t mask)');
  const Cursor = user.func('bool __stdcall GetCursorPos(_Out_ int32_t *pt)'); const mod = kernel.func('void * __stdcall GetModuleHandleW(void *name)')(null);
  const Six = koffi.array('uint32_t', 6), Eight = koffi.array('uint32_t', 8); const down = new Set<number>(), at = [0, 0];
  const pass = (injected: boolean, extra: number) => extra === OURS || (injected && !strict);
  const key = koffi.register((code: number, w: number, l: unknown) => {
    if (code === 0) try {
      const [vk, , flags, , extra] = koffi.decode(l, Six) as number[];
      if (!pass((flags! & 0x10) !== 0, extra!)) {
        // Uma tecla que já estava apertada quando a guarda começou precisa subir, senão ficaria presa.
        if (flags! & 0x80) { if (down.delete(vk!)) return 1; } else { const again = down.has(vk!); down.add(vk!); if (exit && vk === 32 && [17, 162, 163].some((k) => down.has(k)) && [18, 164, 165].some((k) => down.has(k))) port.postMessage({ type: 'out' }); if (!again) tried('key'); return 1; }
      }
    } catch { /* na dúvida, bloqueia */ return 1; }
    return Next(null, code, w, l);
  }, koffi.pointer(Hook));
  const UP: Record<number, number> = { 0x202: 0x201, 0x205: 0x204, 0x208: 0x207, 0x20c: 0x20b };
  const mouse = koffi.register((code: number, w: number, l: unknown) => {
    if (code === 0) try {
      const m = koffi.decode(l, Eight) as number[], msg = Number(w);
      if (!pass((m[3]! & 1) !== 0, m[6]!)) {
        if (UP[msg]) { if (down.delete(-UP[msg])) return 1; return Next(null, code, w, l); }
        if (msg === 0x200) { Cursor(at); if (Math.abs((m[0]! | 0) - at[0]!) + Math.abs((m[1]! | 0) - at[1]!) > 2) tried('mouse'); } else { if (msg !== 0x20a && msg !== 0x20e) down.add(-msg); tried('mouse'); }
        return 1;
      }
    } catch { return 1; }
    return Next(null, code, w, l);
  }, koffi.pointer(Hook));
  const set = () => [onlyMouse ? null : Set_(13, key, mod, 0), onlyKeys ? null : Set_(14, mouse, mod, 0)];
  let hooks = set(), since = Date.now();
  // O novo entra antes de o velho sair: não há instante destravado.
  const renew = () => { const n = set(); hooks = hooks.map((h, i) => { if (!n[i]) return h; if (h) Unset(h); return n[i]; }); since = Date.now(); };
  if ((!onlyMouse && !hooks[0]) || (!onlyKeys && !hooks[1])) { port.postMessage({ type: 'failed', error: 'O Windows não deixou travar o mouse e o teclado.' }); setTimeout(quit, 200); return; }
  port.postMessage({ type: 'ready' }); const msg = new Uint8Array(64);
  // Os ganchos só são atendidos enquanto este laço pede mensagens; as pausas curtas deixam o Node cuidar do resto.
  let turn = Date.now();
  const pump = () => { const now = Date.now(); if (now - turn > 4000) beat = now; /* o computador dormiu */ turn = now; if (now - beat > 12_000) quit(); Wait(0, null, false, 20, 0x04ff); for (let i = 0; i < 200 && Peek(msg, null, 0, 0, 1); i++) { /* só esvazia */ } if (now - since > 1000) renew(); setImmediate(pump); }; pump();
}
/** Fora do Windows só existe nos testes: um arquivo faz o papel de alguém mexendo. */
function pretend(file: string) { port.postMessage({ type: 'ready' }); setInterval(() => { if (Date.now() - beat > 12_000) quit(); try { const t = fs.readFileSync(file, 'utf8').trim(); if (t === 'key' || t === 'mouse') { fs.writeFileSync(file, ''); tried(t, true); } else if (t === 'out' && exit) { fs.writeFileSync(file, ''); port.postMessage({ type: 'out' }); } } catch { /* ainda não existe */ } }, 60); }
try { if (process.platform === 'win32') hold(); else if (process.env.NEXUS_TEST_GUARD) pretend(process.env.NEXUS_TEST_GUARD); else throw new Error('A guarda funciona somente no Windows.'); }
catch (e) { port.postMessage({ type: 'failed', error: e instanceof Error ? e.message : String(e) }); setTimeout(quit, 200); }
