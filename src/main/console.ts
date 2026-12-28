/** Abre um console visível rodando o Claude Code oficial com argumentos fixos. Única passagem pelo cmd.exe do projeto. */
import { spawn, type ChildProcess } from 'node:child_process';
import { childEnv } from '../core/claude';

export const FIXED = { remote: ['remote-control', '--name', 'ClaudeNexus'], login: ['auth', 'login'] } as const;
export function consoleCommand(claude: string, what: keyof typeof FIXED): string {
  if (/[&|<>^%"!\r\n]/.test(claude)) throw new Error('O caminho do Claude Code tem caracteres que o console do Windows interpreta. Reinstale-o no local padrão.');
  return `/d /s /c "start "Claude Nexus" /wait "${claude}" ${FIXED[what].join(' ')}"`;
}
export function openConsole(claude: string, what: keyof typeof FIXED, cwd: string): ChildProcess {
  if (process.platform !== 'win32') throw new Error('Este recurso funciona somente no Windows.');
  const cmd = `${process.env.SystemRoot ?? 'C:\\Windows'}\\System32\\cmd.exe`;
  return spawn(cmd, [consoleCommand(claude, what)], { cwd, env: childEnv(process.env), windowsVerbatimArguments: true, windowsHide: true, stdio: 'ignore' });
}
