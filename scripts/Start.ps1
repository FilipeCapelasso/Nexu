<#
.SYNOPSIS
  Abre o Claude Nexus instalado. Com -Desenvolvimento, abre a versão compilada nesta pasta.
#>
[CmdletBinding()] param([switch]$Desenvolvimento)
Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'
if ($Desenvolvimento) {
  Push-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
  try { & npm.cmd start } finally { Pop-Location }
  return
}
$item = Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall' | Get-ItemProperty |
  Where-Object { $_.PSObject.Properties['DisplayName'] -and $_.DisplayName -like 'Claude Nexus*' } | Select-Object -First 1
if (-not $item) { throw 'O Claude Nexus não está instalado para este usuário. Execute o instalador da pasta release.' }
$exe = Join-Path (Split-Path -Parent ($item.UninstallString -replace '^"([^"]+)".*$', '$1')) 'Claude Nexus.exe'
if (-not (Test-Path -LiteralPath $exe)) { throw "O executável não foi encontrado em $exe" }
Start-Process -FilePath $exe
