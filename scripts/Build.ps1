<#
.SYNOPSIS
  Compila o Claude Nexus. Com -Instalador, gera também o instalador em release\.
#>
[CmdletBinding()] param([switch]$Instalador)
Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $raiz
try {
  if (-not (Test-Path -LiteralPath 'node_modules')) { throw 'Faltam os pacotes do projeto. Execute antes .\scripts\Setup.ps1' }
  & npm.cmd run typecheck; if ($LASTEXITCODE -ne 0) { throw 'A verificação de tipos falhou.' }
  $alvo = if ($Instalador) { 'dist:win' } else { 'build' }
  & npm.cmd run $alvo; if ($LASTEXITCODE -ne 0) { throw "A etapa $alvo falhou." }
  if ($Instalador) { Get-ChildItem -Path release -Filter '*.exe' | Get-FileHash -Algorithm SHA256 | Format-List Path, Hash }
} finally { Pop-Location }
