<#
.SYNOPSIS
  Executa os testes. Usa somente dados fictícios em pastas temporárias.
.PARAMETER PontaAPonta
  Inclui os testes que abrem o aplicativo e movem o mouse. Não use o computador enquanto rodam.
#>
[CmdletBinding()] param([switch]$PontaAPonta)
Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
try {
  & npm.cmd run typecheck; if ($LASTEXITCODE -ne 0) { throw 'A verificação de tipos falhou.' }
  & npm.cmd test; if ($LASTEXITCODE -ne 0) { throw 'Há testes de unidade falhando.' }
  if ($PontaAPonta) {
    & npm.cmd run build; if ($LASTEXITCODE -ne 0) { throw 'A compilação falhou.' }
    # O teste de arraste usa xdotool e o da extensão usa um Chromium de teste: ficam fora no Windows.
    & npx.cmd playwright test app resilience --grep-invert 'mouse real'; if ($LASTEXITCODE -ne 0) { throw 'Há testes de ponta a ponta falhando.' }
  }
  Write-Host 'Todos os testes passaram.'
} finally { Pop-Location }
