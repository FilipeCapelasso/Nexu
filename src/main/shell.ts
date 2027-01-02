/** Terminal do controle total: um comando por vez no PowerShell, sem janela, com prazo e com saída limitada. */
import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';

export const powershellPath = () => path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32\\WindowsPowerShell\\v1.0\\powershell.exe');
const LIMIT = 20_000;
/** Guarda o começo e o fim: o erro costuma estar no fim. */
export function clip(s: string, max = LIMIT): string { const t = s.replace(/\r\n/g, '\n').trim(); if (t.length <= max) return t; const half = Math.floor(max / 2); return `${t.slice(0, half)}\n… (${t.length - max} letras cortadas) …\n${t.slice(-half)}`; }
export const wrap = (command: string) => `$ProgressPreference='SilentlyContinue'; [Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); $OutputEncoding=[Console]::OutputEncoding\n${command}\nif ($null -ne $LASTEXITCODE) { exit $LASTEXITCODE }`;
export function killTree(pid: number | undefined) { if (!pid) return; if (process.platform === 'win32') spawnSync(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'taskkill.exe'), ['/pid', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore', timeout: 5000 }); else try { process.kill(-pid, 'SIGKILL'); } catch { /* já saiu */ } }
export function runCommand(command: string, cwd: string, minutes: number, signal: AbortSignal): Promise<{ code: number | null; out: string }> {
  return new Promise((ok, no) => {
    if (signal.aborted) return no(new Error('Comando interrompido.'));
    const win = process.platform === 'win32', c = win ? spawn(powershellPath(), ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-OutputFormat', 'Text', '-EncodedCommand', Buffer.from(wrap(command), 'utf16le').toString('base64')], { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }) : spawn('/bin/sh', ['-c', command], { cwd, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', why = ''; const add = (d: string) => { out += d; if (out.length > LIMIT * 20) out = out.slice(0, LIMIT) + '\n…\n' + out.slice(-LIMIT * 10); };
    c.stdout.setEncoding('utf8').on('data', add); c.stderr.setEncoding('utf8').on('data', add);
    const stop = (s: string) => { why ||= s; killTree(c.pid); }, halt = () => stop('Comando interrompido.'), timer = setTimeout(() => stop(`O comando passou de ${minutes} min e foi interrompido.`), minutes * 60_000);
    signal.addEventListener('abort', halt, { once: true });
    let over = false; const end = (code: number | null) => { if (over) return; over = true; clearTimeout(timer); signal.removeEventListener('abort', halt); c.stdout.destroy(); c.stderr.destroy(); if (why) no(new Error(out.trim() ? `${why} Saída até ali:\n${clip(out, 4000)}` : why)); else ok({ code, out: clip(out) }); };
    c.once('error', (e) => { over = true; clearTimeout(timer); signal.removeEventListener('abort', halt); no(e); });
    // Um programa aberto pelo comando pode segurar a saída: depois que o comando termina, espera só um instante.
    c.once('exit', (code) => setTimeout(() => end(code), 400)); c.once('close', end);
  });
}
