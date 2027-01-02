/**
 * Nexus como administrador. Uma tarefa do Windows, criada com uma única confirmação da pessoa, abre o programa com privilégio alto.
 * Dali em diante ele volta sozinho como administrador: aberto do jeito comum, passa a vez para a tarefa e sai.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { powershellPath } from './shell';

export const TASK = 'ClaudeNexus', FLAG = '--admin';
const system = (f: string) => path.join(process.env.SystemRoot ?? 'C:\\Windows', f), mark = (dir: string) => path.join(dir, 'administrador');
const quote = (s: string) => s.replace(/['\u2018\u2019\u201a\u201b]/g, "$&$&");
/** Roda já com privilégio. __SID__ é trocado pela conta de quem pediu, que pode não ser a que confirmou. */
export const createScript = (exe: string) => `$ErrorActionPreference='Stop'
$a = New-ScheduledTaskAction -Execute '"${quote(exe)}"' -Argument '${FLAG}'
$p = New-ScheduledTaskPrincipal -UserId '__SID__' -LogonType Interactive -RunLevel Highest
$s = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances Parallel -Priority 5
Register-ScheduledTask -TaskName '${TASK}' -InputObject (New-ScheduledTask -Action $a -Principal $p -Settings $s -Description 'Abre o Claude Nexus como administrador. Criada quando voce ligou o controle total.') -Force | Out-Null`;
export const REMOVE = `$ErrorActionPreference='Stop'
if (Get-ScheduledTask -TaskName '${TASK}' -ErrorAction SilentlyContinue) { Unregister-ScheduledTask -TaskName '${TASK}' -Confirm:$false }`;
const OUTER = `$ErrorActionPreference='Stop'
$in = $env:NEXUS_TAREFA.Replace('__SID__', [Security.Principal.WindowsIdentity]::GetCurrent().User.Value)
if ($env:NEXUS_JA -eq '1') { & ([scriptblock]::Create($in)); exit 0 }
$b = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($in))
$p = Start-Process -FilePath $env:NEXUS_PS -Verb RunAs -WindowStyle Hidden -Wait -PassThru -ArgumentList "-NoProfile -NonInteractive -ExecutionPolicy Bypass -EncodedCommand $b"
exit $p.ExitCode`;
/** Sem privilégio, o Windows pergunta à pessoa. */
function privileged(script: string, already: boolean): Promise<boolean> {
  return new Promise((ok) => {
    const c = spawn(powershellPath(), ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', OUTER], { env: { ...process.env, NEXUS_TAREFA: script, NEXUS_JA: already ? '1' : '0', NEXUS_PS: powershellPath() }, windowsHide: true, stdio: 'ignore' });
    c.once('error', () => ok(false)); c.once('exit', (code) => ok(code === 0));
  });
}
export async function grant(dir: string, exe: string, already: boolean): Promise<void> {
  if (!(await privileged(createScript(exe), already))) throw new Error('O Windows não liberou o administrador. Tente de novo e responda Sim quando ele perguntar.');
  fs.writeFileSync(mark(dir), exe);
}
export async function revoke(dir: string, already: boolean): Promise<void> {
  if (!(await privileged(REMOVE, already))) throw new Error('O Windows não deixou retirar o administrador. Tente de novo e responda Sim quando ele perguntar.');
  fs.rmSync(mark(dir), { force: true });
}
/** Chama a tarefa. Quem chama precisa já ter soltado a trava de instância única. */
export const runTask = () => spawnSync(system('System32\\schtasks.exe'), ['/Run', '/TN', TASK], { windowsHide: true, stdio: 'ignore', timeout: 15_000 }).status === 0;
/** Verdadeiro se este processo deve passar a vez. Com a marca da tarefa nos argumentos nunca passa, para não entrar em círculo. */
export function shouldHandOff(dir: string, exe: string, argv: string[], elevated: () => boolean): boolean {
  if (argv.includes(FLAG) || argv.includes('--autoteste')) return false;
  try { return fs.readFileSync(mark(dir), 'utf8') === exe && !elevated(); } catch { return false; }
}
/** Abre pelo Explorador, que já roda com a permissão comum: navegador, programas e documentos não herdam o administrador. */
export function asUser(target: string): Promise<void> {
  if (target.includes('"')) return Promise.reject(new Error('Caminho inválido.'));
  return new Promise((ok, no) => { const c = spawn(system('explorer.exe'), [`"${target}"`], { detached: true, stdio: 'ignore', windowsVerbatimArguments: true }); c.once('error', no); c.once('spawn', () => { c.unref(); ok(); }); });
}
let turn = 0;
/** O Explorador separa argumentos por vírgula; um atalho de internet leva o endereço inteiro. */
export async function urlAsUser(dir: string, url: string): Promise<void> {
  if (!/^https:\/\/[^\s\u0000-\u001f]+$/.test(url)) throw new Error('Só abro endereços https.');
  const f = path.join(dir, `abrir-${(turn = (turn + 1) % 8)}.url`); fs.writeFileSync(f, `[InternetShortcut]\r\nURL=${url}\r\n`); await asUser(f);
}
