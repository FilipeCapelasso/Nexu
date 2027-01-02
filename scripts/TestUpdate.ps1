# Prova da atualizacao automatica em um Windows de testes: instala a versao atual, oferece uma versao maior por um servidor local
# e espera o aplicativo instalado se trocar sozinho. Nao rode no computador de uso: ele instala e remove o Claude Nexus.
$ErrorActionPreference = 'Stop'
if (-not $env:CI) { throw 'Este teste roda somente na maquina de testes.' }
$v = (Get-Content package.json -Raw | ConvertFrom-Json).version
$p = $v.Split('.'); $next = "$($p[0]).$($p[1]).$([int]$p[2] + 1)"
New-Item -ItemType Directory -Force prova | Out-Null
# A copia da proxima versao difere so no numero.
npx electron-builder --win nsis --x64 --publish never "-c.extraMetadata.version=$next" "-c.directories.output=prova"
if ($LASTEXITCODE) { throw 'Falhou ao gerar a proxima versao.' }
$setup = Resolve-Path "release/ClaudeNexus-Setup-$v.exe"
Start-Process $setup -ArgumentList '/S' -Wait
$dir = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' | Where-Object DisplayName -like 'Claude Nexus*' | Select-Object -First 1).UninstallString
$dir = Split-Path ($dir -replace '^"([^"]+)".*$', '$1')
$exe = Join-Path $dir 'Claude Nexus.exe'
if (-not (Test-Path $exe)) { throw "Nao instalou em $dir" }
function Get-Installed { (Get-Item $exe -ErrorAction SilentlyContinue).VersionInfo.ProductVersion }
# As pecas nativas e a voz so sao conferidas de verdade no aplicativo empacotado.
$dados = Join-Path $env:LOCALAPPDATA 'ClaudeNexus'
$auto = Start-Process $exe -ArgumentList '--autoteste', '--com-voz', '--com-admin' -PassThru
if (-not $auto.WaitForExit(300000)) { $auto.Kill(); throw 'O autoteste nao terminou.' }
$r = Get-Content (Join-Path $dados 'autoteste.json') -Raw -Encoding utf8; Write-Host $r
if (-not ($r | ConvertFrom-Json).ok) { throw 'O aplicativo instalado falhou no autoteste.' }
Write-Host "Instalado: $(Get-Installed) em $dir"
Set-Content (Join-Path $dir 'resources/app-update.yml') "provider: generic`nurl: http://127.0.0.1:8765/`nupdaterCacheDirName: claude-nexus-updater`n"
$server = Start-Process node -ArgumentList 'tests/fixtures/update-server.mjs', 'prova', '8765' -PassThru -NoNewWindow -RedirectStandardOutput prova/servidor.log
$log = Join-Path $env:LOCALAPPDATA 'ClaudeNexus/logs/nexus.log'
try {
  # Aberto sem privilegio, como no menu Iniciar, ele precisa passar a vez para a tarefa e voltar como administrador.
  $antes = @(Select-String -Path $log -Pattern 'Iniciado .* como administrador' -ErrorAction SilentlyContinue).Count
  runas /trustlevel:0x20000 "`"$exe`""
  for ($i = 0; $i -lt 30 -and -not (Get-CimInstance Win32_Process -Filter "Name='Claude Nexus.exe'" | Where-Object CommandLine -like '*--admin*'); $i++) { Start-Sleep 1 }
  Get-CimInstance Win32_Process -Filter "Name='Claude Nexus.exe'" | Where-Object CommandLine -notlike '*--type=*' | ForEach-Object { Write-Host "Aberto: $($_.CommandLine)" }
  if (-not (Get-CimInstance Win32_Process -Filter "Name='Claude Nexus.exe'" | Where-Object CommandLine -like '*--admin*')) { throw 'Nao passou a vez para a tarefa do administrador.' }
  Start-Sleep 3
  if (@(Select-String -Path $log -Pattern 'Iniciado .* como administrador').Count -le $antes) { throw 'Abriu sem administrador.' }
  Write-Host 'Abriu como administrador sem perguntar.'
  $t = [Diagnostics.Stopwatch]::StartNew()
  while ($t.Elapsed.TotalSeconds -lt 330 -and -not ((Get-Installed) -like "$next*")) { Start-Sleep 3 }
  Get-Content $log -ErrorAction SilentlyContinue | Select-Object -Last 25
  Get-Content prova/servidor.log | Select-Object -First 12
  if (-not ((Get-Installed) -like "$next*")) { throw "Nao atualizou. Continua em $(Get-Installed)." }
  Write-Host "Atualizou sozinho para $(Get-Installed) em $([int]$t.Elapsed.TotalSeconds) s"
  for ($i = 0; $i -lt 30 -and -not (Get-Process 'Claude Nexus' -ErrorAction SilentlyContinue); $i++) { Start-Sleep 2 }
  if (-not (Get-Process 'Claude Nexus' -ErrorAction SilentlyContinue)) { throw 'Nao reabriu depois de atualizar.' }
  Write-Host 'Reabriu sozinho.'
  for ($i = 0; $i -lt 20 -and -not (Select-String -Path $log -SimpleMatch "Iniciado $next" | Where-Object Line -like '*como administrador*'); $i++) { Start-Sleep 1 }
  if (-not (Select-String -Path $log -SimpleMatch "Iniciado $next" | Where-Object Line -like '*como administrador*')) { throw 'Depois de atualizar voltou sem administrador.' }
  Write-Host 'Continuou como administrador depois de atualizar.'
} finally { if (-not $server.HasExited) { $server.Kill() } }
Get-Process 'Claude Nexus' | Stop-Process -Force; Start-Sleep 2
$un = Get-ChildItem $dir -Filter 'Uninstall*.exe' | Select-Object -First 1
Start-Process $un.FullName -ArgumentList '/S' -Wait
for ($i = 0; $i -lt 20 -and (Test-Path $exe); $i++) { Start-Sleep 1 }
if (Test-Path $exe) { throw 'O desinstalador deixou o programa.' }
if (Get-ScheduledTask -TaskName ClaudeNexus -ErrorAction SilentlyContinue) { throw 'O desinstalador deixou a tarefa do administrador.' }
if (Test-Path (Join-Path $env:LOCALAPPDATA 'ClaudeNexus/avisos')) { throw 'O desinstalador deixou a pasta de avisos.' }
if (-not (Test-Path (Join-Path $env:LOCALAPPDATA 'ClaudeNexus/nexus.db'))) { throw 'O desinstalador apagou os dados sem confirmacao.' }
Write-Host 'Desinstalou e manteve os dados.'
