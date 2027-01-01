/** Consultas ao Windows por scripts fixos do PowerShell. O texto do script nunca recebe dados: parâmetros vão por variável de ambiente. */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import type { AppEntry } from '../shared/contract';
import { START_APP } from '../core/ops';
import { TAB_SCRIPT } from './tabs';

const PRE = "$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); $ProgressPreference='SilentlyContinue'\n";
export const SCRIPTS = {
  apps: `${PRE}Get-StartApps | Select-Object Name,AppID | ConvertTo-Json -Compress`,
} as const;
const POWERSHELL = () => `${process.env.SystemRoot ?? 'C:\\Windows'}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`;
/** O ajudante que procura as abas: conversa pela entrada e pela saída e termina quando a entrada fecha. */
export const openTabHelper = () => spawn(POWERSHELL(), ['-NoProfile', '-NonInteractive', '-Command', TAB_SCRIPT], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
export function ps(script: keyof typeof SCRIPTS, env: Record<string, string> = {}, timeoutMs = 15_000): Promise<unknown> {
  if (process.platform !== 'win32') return Promise.reject(new Error('Disponível somente no Windows.'));
  const exe = POWERSHELL();
  return new Promise((ok, no) => {
    const c = spawn(exe, ['-NoProfile', '-NonInteractive', '-Command', SCRIPTS[script]], { env: { ...process.env, ...env }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = ''; const t = setTimeout(() => c.kill(), timeoutMs);
    c.stdout.setEncoding('utf8').on('data', (d) => { if (out.length < 2_000_000) out += d; }); c.stderr.setEncoding('utf8').on('data', (d) => { if (err.length < 2000) err += d; });
    c.on('error', (e) => { clearTimeout(t); no(e); }); c.on('close', () => { clearTimeout(t); try { ok(JSON.parse(out)); } catch { no(new Error(`Consulta "${script}" sem resposta. ${err.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 200)}`)); } });
  });
}
/** Tudo o que aparece no menu Iniciar, incluindo os apps da Microsoft Store. */
export async function startApps(): Promise<AppEntry[]> {
  const r = await ps('apps', {}, 60_000); const list = (Array.isArray(r) ? r : [r]) as { Name?: unknown; AppID?: unknown }[]; const seen = new Set<string>();
  return list.flatMap((a) => {
    const name = String(a.Name ?? '').trim(), id = String(a.AppID ?? ''); if (!name || !id || /[\r\n"\0]/.test(id) || /^https?:/i.test(id) || /\b(uninstall|desinstalar|readme|leia-?me|release notes)\b/i.test(name) || seen.has(name.toLowerCase())) return [];
    seen.add(name.toLowerCase()); return [{ id: 's' + createHash('sha1').update(id).digest('hex').slice(0, 14), name: name.slice(0, 100), path: START_APP + id }];
  }).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}
