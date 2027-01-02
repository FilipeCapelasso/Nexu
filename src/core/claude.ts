/** Adaptador do Claude Code oficial. Usa o login da própria pessoa; nunca lê, guarda ou repassa credenciais. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export function findClaude(env = process.env, platform: NodeJS.Platform = process.platform, exists = fs.existsSync): string | null {
  const p = platform === 'win32' ? path.win32 : path.posix;
  const bin = platform === 'win32' ? 'claude.exe' : 'claude';
  const home = platform === 'win32' ? env.USERPROFILE : env.HOME;
  const dirs = [
    ...(home ? [p.join(home, '.local', 'bin')] : []),
    ...(platform === 'win32' && env.LOCALAPPDATA ? [p.join(env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links')] : []),
    ...(env.PATH ?? env.Path ?? '').split(platform === 'win32' ? ';' : ':'),
  ];
  // Só caminhos absolutos: uma entrada relativa no PATH permitiria sequestrar o executável.
  for (const d of dirs) if (d && p.isAbsolute(d)) { const f = p.join(d, bin); if (exists(f)) return f; }
  return null;
}

/** O ambiente do filho leva só o necessário. Variáveis de API ficam de fora para não ativar cobrança por uso sem querer. */
export function childEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {};
  for (const [k, v] of Object.entries(env)) if (!/^(ANTHROPIC_|ELECTRON_|NODE_OPTIONS$|CLAUDE_CODE_USE_)/i.test(k)) out[k] = v;
  return out;
}

export function run(file: string, args: string[], timeoutMs = 15_000, cwd?: string): Promise<{ code: number | null; out: string }> {
  return new Promise((resolve) => {
    let out = '';
    const c = spawn(file, args, { env: childEnv(process.env), windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'], shell: false, ...(cwd ? { cwd } : {}) });
    const t = setTimeout(() => c.kill(), timeoutMs);
    c.stdout!.on('data', (d) => { if (out.length < 200_000) out += d; });
    c.on('error', () => { clearTimeout(t); resolve({ code: null, out: '' }); });
    c.on('close', (code) => { clearTimeout(t); resolve({ code, out }); });
  });
}
export async function probe(file: string | null): Promise<{ version: string | null; loggedIn: boolean | null }> {
  if (!file) return { version: null, loggedIn: null };
  const [v, a] = await Promise.all([run(file, ['--version']), run(file, ['auth', 'status'])]);
  // Só o código de saída importa (0 = conectado). A saída traz dados da conta e é descartada.
  return { version: v.out.match(/\d+\.\d+\.\d+/)?.[0] ?? null, loggedIn: a.code === null ? null : a.code === 0 };
}
