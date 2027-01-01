import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';

const win = process.platform === 'win32';
const norm = (p: string) => (win ? path.resolve(p).toLowerCase() : path.resolve(p));

/** true quando child é parent ou está dentro dele. */
export function isInside(parent: string, child: string): boolean {
  const rel = path.relative(norm(parent), norm(child));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

export function isUnsafeForm(p: string, platform: NodeJS.Platform = process.platform): boolean {
  const pp = platform === 'win32' ? path.win32 : path.posix;
  if (!pp.isAbsolute(p) || p.includes('\0')) return true;
  if (platform === 'win32') {
    if (/^[\\/]{2}/.test(p)) return true; // UNC e \\?\ 
    if (!/^[A-Za-z]:[\\/]/.test(p)) return true;
    if (p.slice(2).includes(':')) return true; // fluxos alternativos (ADS)
  }
  return p.split(/[\\/]/).includes('..');
}

/** Pastas que nunca podem ser liberadas, por conter sistema, programas ou credenciais. */
export function blockedFolderReason(p: string, env = process.env, platform: NodeJS.Platform = process.platform, home = os.homedir()): string | null {
  if (isUnsafeForm(p, platform)) return 'Escolha uma pasta local, com caminho completo.';
  const pp = platform === 'win32' ? path.win32 : path.posix;
  const n = (s: string) => (platform === 'win32' ? pp.resolve(s).toLowerCase() : pp.resolve(s));
  const target = n(p);
  if (pp.parse(target).root === target) return 'A raiz do disco não pode ser liberada. Escolha uma pasta específica.';
  if (target === n(home)) return 'A pasta inteira do usuário não pode ser liberada. Escolha, por exemplo, Downloads ou Documentos.';
  const sys = platform === 'win32'
    ? [env.SystemRoot ?? 'C:\\Windows', env.ProgramFiles ?? 'C:\\Program Files', env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', env.ProgramData ?? 'C:\\ProgramData', pp.join(home, 'AppData')]
    : ['/etc', '/usr', '/bin', '/sbin', '/lib', '/boot', '/proc', '/sys', '/dev', '/var', '/root/.config'];
  const inside = (a: string, b: string) => { const r = pp.relative(a, b); return r === '' || (!r.startsWith('..') && !pp.isAbsolute(r)); };
  for (const s of sys) {
    const sn = n(s);
    if (inside(sn, target) || inside(target, sn)) return 'Essa pasta guarda arquivos do sistema ou de programas e não pode ser liberada.';
  }
  if (target.split(/[\\/]/).some((seg) => ['.ssh', '.aws', '.gnupg', '.claude'].includes(seg))) return 'Essa pasta costuma guardar credenciais e não pode ser liberada.';
  return null;
}

/** Resolve links simbólicos/junções antes de comparar, para que um atalho não escape da pasta liberada. */
export async function realInside(folders: string[], p: string): Promise<string | null> {
  if (isUnsafeForm(p)) return null;
  let real: string;
  try { real = await fs.realpath(p); } catch { return null; }
  for (const f of folders) {
    try { if (isInside(await fs.realpath(f), real)) return real; } catch { /* pasta liberada que sumiu */ }
  }
  return null;
}

const RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;
export function safeFileName(name: string, max = 80): string | null {
  const s = name.trim().replace(/[. ]+$/, '');
  if (!s || s.length > max || /[<>:"/\\|?*\u0000-\u001f]/.test(s) || RESERVED.test(s) || s.startsWith('.')) return null;
  return s;
}

/** Abrir um destes equivale a executar código: nunca pelo "abrir arquivo". */
const EXECUTABLE = new Set(['.exe','.com','.bat','.cmd','.ps1','.psm1','.vbs','.vbe','.js','.jse','.wsf','.wsh','.msi','.msp','.msix','.appx','.scr','.pif','.cpl','.hta','.lnk','.url','.reg','.jar','.inf','.dll','.sys','.msc','.application','.gadget','.chm','.scf','.settingcontent-ms','.library-ms','.search-ms','.iso','.img','.vhd','.vhdx','.sh','.py','.pyw','.rdp','.docm','.xlsm','.pptm','.dotm','.xltm','.xlam']);
export const isExecutableFile = (p: string) => EXECUTABLE.has(path.extname(p.replace(/[. ]+$/, '')).toLowerCase());

/** Interpretadores: aprovar um deles seria aprovar qualquer comando. */
const INTERPRETERS = new Set(['cmd.exe','powershell.exe','powershell_ise.exe','pwsh.exe','wscript.exe','cscript.exe','mshta.exe','rundll32.exe','regsvr32.exe','msiexec.exe','regedit.exe','reg.exe','wt.exe','wsl.exe','bash.exe','schtasks.exe','sc.exe','diskpart.exe','bcdedit.exe','taskmgr.exe','mmc.exe','certutil.exe','bitsadmin.exe','installutil.exe','python.exe','pythonw.exe','node.exe','conhost.exe','runas.exe']);
export function blockedAppReason(p: string, platform: NodeJS.Platform = process.platform): string | null {
  if (isUnsafeForm(p, platform)) return 'Escolha um programa instalado neste computador.';
  const base = (platform === 'win32' ? path.win32 : path.posix).basename(p).toLowerCase();
  if (platform === 'win32' && !base.endsWith('.exe')) return 'Escolha um arquivo .exe.';
  if (INTERPRETERS.has(base)) return 'Terminais e interpretadores não podem ser liberados: aprovar um deles liberaria qualquer comando.';
  return null;
}
