<#
.SYNOPSIS
  Mostra se este computador atende aos requisitos do Claude Nexus. Somente leitura: não instala, não altera e não envia nada.
.PARAMETER Json
  Devolve o resultado em JSON.
#>
[CmdletBinding()] param([switch]$Json)
Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'
$r = [ordered]@{}
function Get-Safe([scriptblock]$Block, $Default = $null) { try { & $Block } catch { $Default } }

$os = Get-Safe { Get-CimInstance Win32_OperatingSystem }
$r.Windows = if ($os) { "$($os.Caption) (compilação $($os.BuildNumber))" } else { 'não identificado' }
$r.WindowsCompativel = [bool]($os -and [int]$os.BuildNumber -ge 17763)
$r.Arquitetura = $env:PROCESSOR_ARCHITECTURE
$r.MemoriaGB = if ($os) { [math]::Round($os.TotalVisibleMemorySize / 1MB, 1) } else { $null }
$r.Processador = Get-Safe { (Get-CimInstance Win32_Processor | Select-Object -First 1).Name.Trim() }
$r.Video = @(Get-Safe { Get-CimInstance Win32_VideoController | ForEach-Object { "$($_.Name) (driver $($_.DriverVersion))" } } @())
$r.EspacoLivreGB = Get-Safe { [math]::Round((Get-PSDrive -Name $env:SystemDrive.TrimEnd(':')).Free / 1GB, 1) }

$claude = Get-Command claude.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $claude) { $local = Join-Path $env:USERPROFILE '.local\bin\claude.exe'; if (Test-Path -LiteralPath $local) { $claude = Get-Item -LiteralPath $local } }
$caminho = if ($claude) { if ($claude.PSObject.Properties['Source']) { $claude.Source } else { $claude.FullName } } else { $null }
$r.ClaudeCode = if ($caminho) { Get-Safe { (& $caminho --version | Select-Object -First 1) } 'encontrado, mas não respondeu' } else { 'não instalado' }
$r.ClaudeCodeConectado = $null
if ($caminho) {
  # Só o código de saída é usado; os dados da conta são descartados.
  $r.ClaudeCodeConectado = Get-Safe { $ErrorActionPreference = 'Continue'; & $caminho auth status *> $null; $LASTEXITCODE -eq 0 }
}
$r.ClaudeDesktop = [bool]((Test-Path 'HKCU:\Software\Classes\claude') -or (Test-Path 'Registry::HKEY_CLASSES_ROOT\claude'))
$r.Node = Get-Safe { if (Get-Command node.exe -ErrorAction SilentlyContinue) { & node.exe --version } else { 'não instalado (só é preciso para compilar)' } }
$r.Winget = Get-Safe { if (Get-Command winget.exe -ErrorAction SilentlyContinue) { & winget.exe --version } else { 'não encontrado' } }
$r.VozesPortugues = @(Get-Safe { Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -like 'pt*' } | ForEach-Object { $_.VoiceInfo.Name }; $s.Dispose() } @())
$r.NexusInstalado = Get-Safe { $n = Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall' | Get-ItemProperty | Where-Object { $_.PSObject.Properties['DisplayName'] -and $_.DisplayName -like 'Claude Nexus*' } | Select-Object -First 1; if ($n) { $n.DisplayVersion } else { 'não' } } 'não'

if ($Json) { [pscustomobject]$r | ConvertTo-Json -Depth 3; return }
foreach ($k in $r.Keys) { '{0,-20} {1}' -f $k, $(if ($null -eq $r[$k]) { '-' } elseif ($r[$k] -is [bool]) { if ($r[$k]) { 'sim' } else { 'não' } } else { $r[$k] -join '; ' }) }
if (-not $r.WindowsCompativel) { Write-Warning 'É preciso Windows 10 versão 1809 (compilação 17763) ou mais recente.' }
if ($r.Arquitetura -ne 'AMD64') { Write-Warning 'O instalador é para x64. Em ARM64 ele depende da emulação do Windows 11 e não foi testado.' }
if (-not $caminho) { Write-Warning 'Sem o Claude Code, a conversa não funciona. Execute .\scripts\Setup.ps1 -ClaudeCode' }
elseif (-not $r.ClaudeCodeConectado) { Write-Warning 'O Claude Code está instalado, mas sem login. Use "Entrar no Claude" no painel do Nexus.' }
