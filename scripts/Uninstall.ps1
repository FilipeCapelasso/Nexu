<#
.SYNOPSIS
  Remove o Claude Nexus deste usuário: aplicativo, atalhos e inicialização automática. Seus dados ficam, a menos que você peça.
.PARAMETER ApagarDados
  Apaga também ajustes, histórico, memória e módulo de voz, depois de confirmar.
#>
[CmdletBinding(SupportsShouldProcess, ConfirmImpact = 'High')] param([switch]$ApagarDados)
Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'
$dados = Join-Path $env:LOCALAPPDATA 'ClaudeNexus'
$item = Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall' | Get-ItemProperty |
  Where-Object { $_.PSObject.Properties['DisplayName'] -and $_.DisplayName -like 'Claude Nexus*' } | Select-Object -First 1
if ($item) {
  $desinstalador = $item.UninstallString -replace '^"([^"]+)".*$', '$1'
  if ($PSCmdlet.ShouldProcess($item.DisplayName, 'Desinstalar')) {
    $pasta = Split-Path -Parent $desinstalador
    # _?= faz o desinstalador rodar no lugar, para que -Wait espere de verdade.
    $p = Start-Process -FilePath $desinstalador -ArgumentList '/currentuser', '/S', "_?=$pasta" -Wait -PassThru
    if ($p.ExitCode -ne 0) { throw "O desinstalador terminou com o código $($p.ExitCode)." }
    if (Test-Path -LiteralPath $desinstalador) { Remove-Item -LiteralPath $desinstalador -Force }
    if ((Test-Path -LiteralPath $pasta) -and -not (Get-ChildItem -LiteralPath $pasta -Force)) { Remove-Item -LiteralPath $pasta }
    Write-Host 'Claude Nexus removido.'
  }
} else { Write-Host 'O Claude Nexus não está instalado para este usuário.' }
foreach ($chave in 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run', 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run') {
  if (Get-ItemProperty -Path $chave -Name 'ClaudeNexus' -ErrorAction SilentlyContinue) { if ($PSCmdlet.ShouldProcess("$chave\ClaudeNexus", 'Remover a inicialização automática')) { Remove-ItemProperty -Path $chave -Name 'ClaudeNexus' } }
}
if ($ApagarDados -and (Test-Path -LiteralPath $dados)) {
  if ($PSCmdlet.ShouldProcess($dados, 'Apagar permanentemente seus dados do Nexus')) { Remove-Item -LiteralPath $dados -Recurse -Force; Write-Host 'Dados apagados.' }
} elseif (Test-Path -LiteralPath $dados) { Write-Host "Seus dados continuam em $dados" }
