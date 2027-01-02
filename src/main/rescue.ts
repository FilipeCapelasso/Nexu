/** Vigia da atualização: um PowerShell escondido, fora do Nexus, que o reabre se o instalador falhar. Sem ele, uma falha deixaria quem está longe sem computador. */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { TASK } from './admin';
import { powershellPath } from './shell';

const q = (s: string) => `'${s.replace(/['\u2018\u2019\u201a\u201b]/g, '$&$&')}'`;
/** Três olhadas seguidas sem o Nexus e sem o instalador querem dizer que ninguém vai reabri-lo. */
export const rescueScript = (exe: string, pid: number, every = 10) => `# vigia-do-nexus
$exe = ${q(exe)}; $name = ${q(path.win32.basename(exe, '.exe'))}
try { Wait-Process -Id ${pid} -Timeout 120 -ErrorAction Stop } catch { }
$none = 0
for ($i = 0; $i -lt 90; $i++) {
  Start-Sleep -Seconds ${every}
  if (Get-Process -Name $name -ErrorAction SilentlyContinue | Where-Object { $_.Id -ne ${pid} }) { exit 0 }
  if (Get-Process -Name 'ClaudeNexus-Setup*' -ErrorAction SilentlyContinue) { $none = 0; continue }
  $none++
  if ($none -lt 3) { continue }
  $none = 0
  if (Test-Path -LiteralPath $exe) {
    if (Test-Path -LiteralPath (Join-Path $env:LOCALAPPDATA 'ClaudeNexus\\administrador')) { & "$env:SystemRoot\\System32\\schtasks.exe" /Run /TN ${TASK} | Out-Null; if ($LASTEXITCODE -eq 0) { continue } }
    Start-Process -FilePath $exe
  } else {
    # O instalador parou depois de tirar a versão antiga: roda de novo o que já foi baixado e conferido.
    $s = Get-ChildItem -LiteralPath (Join-Path $env:LOCALAPPDATA 'claude-nexus-updater\\pending') -Filter 'ClaudeNexus-Setup*.exe' -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($s) { Start-Process -FilePath $s.FullName -ArgumentList '--updated', '/S', '--force-run' }
  }
}`;
/** O Windows encerra os filhos diretos junto com o Nexus; por isso quem fica é o neto. */
export function leaveRescue(script: string): Promise<void> {
  const ps = powershellPath(), b = Buffer.from(script, 'utf16le').toString('base64');
  return new Promise((ok, no) => {
    const c = spawn(ps, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', `Start-Process -FilePath ${q(ps)} -WindowStyle Hidden -ArgumentList '-NoProfile -NonInteractive -ExecutionPolicy Bypass -EncodedCommand ${b}'`], { windowsHide: true, stdio: 'ignore' });
    const t = setTimeout(() => { c.kill(); no(new Error('O vigia demorou demais.')); }, 20_000); c.once('error', (e) => { clearTimeout(t); no(e); }); c.once('exit', (code) => { clearTimeout(t); if (code === 0) ok(); else no(new Error(`O vigia não começou (${code}).`)); });
  });
}
