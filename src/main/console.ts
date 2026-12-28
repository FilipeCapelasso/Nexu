/** Abre um console visível rodando o Claude Code oficial com argumentos fixos. Única passagem pelo cmd.exe do projeto. */
import { spawn, type ChildProcess } from 'node:child_process';
import { childEnv } from '../core/claude';

export const FIXED = { remote: ['remote-control', '--name', 'ClaudeNexus'], login: ['auth', 'login'] } as const;
const UNSAFE = /[&|<>^%"!\r\n]/;
/** Central: o mesmo Remote Control oficial, com o arquivo de permissões do Nexus. Minimizado depois que a primeira conexão deu certo. */
export function centralCommand(claude: string, settings: string, min: boolean): string {
  if (UNSAFE.test(claude) || UNSAFE.test(settings)) throw new Error('O caminho do Claude Code ou da pasta do usuário tem caracteres que o console do Windows interpreta.');
  return `/d /s /c "start "Nexus - ordens do celular"${min ? ' /min' : ''} /wait "${claude}" remote-control --name Nexus --permission-mode default --settings "${settings}""`;
}
export function consoleCommand(claude: string, what: keyof typeof FIXED): string {
  if (UNSAFE.test(claude)) throw new Error('O caminho do Claude Code tem caracteres que o console do Windows interpreta. Reinstale-o no local padrão.');
  return `/d /s /c "start "Claude Nexus" /wait "${claude}" ${FIXED[what].join(' ')}"`;
}
export const openConsole = (claude: string, what: keyof typeof FIXED, cwd: string) => launch(consoleCommand(claude, what), cwd);
export function launch(command: string, cwd: string): ChildProcess {
  if (process.platform !== 'win32') throw new Error('Este recurso funciona somente no Windows.');
  const cmd = `${process.env.SystemRoot ?? 'C:\\Windows'}\\System32\\cmd.exe`;
  return spawn(cmd, [command], { cwd, env: childEnv(process.env), windowsVerbatimArguments: true, windowsHide: true, stdio: 'ignore' });
}
