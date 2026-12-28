/** Consultas ao Windows por scripts fixos do PowerShell. O texto do script nunca recebe dados: parâmetros vão por variável de ambiente. */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import type { AppEntry } from '../shared/contract';
import { START_APP } from '../core/ops';

const PRE = "$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); $ProgressPreference='SilentlyContinue'\n";
export const SCRIPTS = {
  apps: `${PRE}Get-StartApps | Select-Object Name,AppID | ConvertTo-Json -Compress`,
  /** Procura a aba do Claude pela acessibilidade do Windows, só na moldura do navegador: o conteúdo das páginas não é lido. */
  tab: `${PRE}Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
$ids=@{}; Get-Process chrome,msedge,brave,opera,vivaldi,firefox -ErrorAction SilentlyContinue | ForEach-Object { $ids[$_.Id]=1 }
$A=[Windows.Automation.AutomationElement]; $T=[Windows.Automation.ControlType]; $w=[Windows.Automation.TreeWalker]::ControlViewWalker
$tabs=New-Object Collections.ArrayList; $clock=[Diagnostics.Stopwatch]::StartNew()
if($ids.Count){ $top=$w.GetFirstChild($A::RootElement); while($top){ try { if($ids.ContainsKey($top.Current.ProcessId)){
  $q=New-Object Collections.Queue; $q.Enqueue(@($top,0)); $h=$top.Current.NativeWindowHandle; $seen=0
  while($q.Count -and $clock.ElapsedMilliseconds -lt 6000 -and $seen -lt 900){ $e,$d=$q.Dequeue(); $c=$w.GetFirstChild($e)
    while($c){ $seen++; try { $k=$c.Current.ControlType
      if($k -eq $T::TabItem){ [void]$tabs.Add(@($c,$h,$c.Current.Name)) } elseif($k -ne $T::Document -and $d -lt 14){ $q.Enqueue(@($c,($d+1))) } } catch {}
      $c=$w.GetNextSibling($c) } } } } catch {}
  $top=$w.GetNextSibling($top) } }
$end='( ?[-\\u2013\\u2014].*([MGK]B|gru?po?|inativ|suspens|sleeping).*)?$'; $code='(^|[-\\u2013\\u2014|\\u00b7] ?)Claude Code'+$end; $chat='(^|[-\\u2013\\u2014|\\u00b7] ?)Claude'+$end
$order=switch($env:NEXUS_ALVO){ 'code' {,$code} 'chat' {,$chat} default {$chat,$code} }
$hit=$null; foreach($re in $order){ foreach($t in $tabs){ if($t[2] -match $re){ $hit=$t; break } }; if($hit){break} }
if($hit){ $p=$null; if($hit[0].TryGetCurrentPattern([Windows.Automation.SelectionItemPattern]::Pattern,[ref]$p)){ $p.Select() } elseif($hit[0].TryGetCurrentPattern([Windows.Automation.InvokePattern]::Pattern,[ref]$p)){ $p.Invoke() } else { $hit=$null } }
if($hit){ @{found=$true;title=$hit[2];hwnd=$hit[1];tabs=$tabs.Count} | ConvertTo-Json -Compress } else { @{found=$false;tabs=$tabs.Count} | ConvertTo-Json -Compress }`,
} as const;
export function ps(script: keyof typeof SCRIPTS, env: Record<string, string> = {}, timeoutMs = 15_000): Promise<unknown> {
  if (process.platform !== 'win32') return Promise.reject(new Error('Disponível somente no Windows.'));
  const exe = `${process.env.SystemRoot ?? 'C:\\Windows'}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`;
  return new Promise((ok, no) => {
    const c = spawn(exe, ['-NoProfile', '-NonInteractive', '-Command', SCRIPTS[script]], { env: { ...process.env, ...env }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = ''; const t = setTimeout(() => c.kill(), timeoutMs);
    c.stdout.setEncoding('utf8').on('data', (d) => { if (out.length < 2_000_000) out += d; }); c.stderr.setEncoding('utf8').on('data', (d) => { if (err.length < 2000) err += d; });
    c.on('error', (e) => { clearTimeout(t); no(e); }); c.on('close', () => { clearTimeout(t); try { ok(JSON.parse(out)); } catch { no(new Error(`Consulta "${script}" sem resposta. ${err.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 200)}`)); } });
  });
}
export interface TabHit { found: boolean; title?: string; hwnd?: number; tabs: number }
export const findClaudeTab = (target: 'tab' | 'chat' | 'code') => ps('tab', { NEXUS_ALVO: target }) as Promise<TabHit>;
/** Tudo o que aparece no menu Iniciar, incluindo os apps da Microsoft Store. */
export async function startApps(): Promise<AppEntry[]> {
  const r = await ps('apps', {}, 30_000); const list = (Array.isArray(r) ? r : [r]) as { Name?: unknown; AppID?: unknown }[]; const seen = new Set<string>();
  return list.flatMap((a) => {
    const name = String(a.Name ?? '').trim(), id = String(a.AppID ?? ''); if (!name || !id || /[\r\n"\0]/.test(id) || /^https?:/i.test(id) || /\b(uninstall|desinstalar|readme|leia-?me|release notes)\b/i.test(name) || seen.has(name.toLowerCase())) return [];
    seen.add(name.toLowerCase()); return [{ id: 's' + createHash('sha1').update(id).digest('hex').slice(0, 14), name: name.slice(0, 100), path: START_APP + id }];
  }).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}
