/** Abre um console visível rodando o Claude Code oficial com argumentos fixos. Única passagem pelo cmd.exe do projeto. */
import { spawn, type ChildProcess } from 'node:child_process';
import { childEnv } from '../core/claude';
import { powershellPath } from './shell';

export const FIXED = { remote: ['remote-control', '--name', 'ClaudeNexus'], login: ['auth', 'login'] } as const;
const UNSAFE = /[&|<>^%"!\r\n]/;
/** Central: o mesmo Remote Control oficial, com o arquivo de permissões do Nexus, em uma janela à vista. */
export function centralCommand(claude: string, settings: string): string {
  if (UNSAFE.test(claude) || UNSAFE.test(settings)) throw new Error('O caminho do Claude Code ou da pasta do usuário tem caracteres que o console do Windows interpreta.');
  return `/d /s /c "start "Nexus - ordens do celular" /wait "${claude}" remote-control --name Nexus --permission-mode default --settings "${settings}""`;
}
const HIDDEN = `$ErrorActionPreference='Stop'; $p = Start-Process -FilePath $env:NEXUS_EXE -ArgumentList $env:NEXUS_ARGS -WindowStyle Hidden -PassThru; $null = $p.Handle; $p.WaitForExit(); exit $p.ExitCode`;
/** O mesmo canal em um console de verdade, mas que nunca aparece. Só depois que a pessoa já respondeu às perguntas da primeira vez. */
export function centralHidden(claude: string, settings: string, cwd: string): ChildProcess {
  if (UNSAFE.test(claude) || UNSAFE.test(settings)) throw new Error('O caminho do Claude Code ou da pasta do usuário tem caracteres que o console do Windows interpreta.');
  return spawn(powershellPath(), ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', HIDDEN], { cwd, env: { ...childEnv(process.env), NEXUS_EXE: claude, NEXUS_ARGS: `remote-control --name Nexus --permission-mode default --settings "${settings}"` }, windowsHide: true, stdio: 'ignore' });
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
