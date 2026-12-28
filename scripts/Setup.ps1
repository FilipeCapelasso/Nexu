<#
.SYNOPSIS
  Instala dependências pela fonte oficial do winget, sempre com confirmação.
.DESCRIPTION
  Sem parâmetros: prepara o ambiente para compilar (Node.js LTS e pacotes do projeto).
  -ClaudeCode: instala somente o Claude Code, necessário para usar a conversa.
  Não altera a política de execução, o Defender, o UAC nem o firewall.
#>
[CmdletBinding(SupportsShouldProcess, ConfirmImpact = 'High')] param([switch]$ClaudeCode)
Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot

function Install-Official([string]$Id, [string]$Nome, [string]$Editor) {
  if (-not (Get-Command winget.exe -ErrorAction SilentlyContinue)) { throw "O winget não foi encontrado. Instale o 'Instalador de Aplicativo' pela Microsoft Store e tente de novo." }
  # --exact e --source winget impedem que um pacote de nome parecido ou de outra origem seja escolhido.
  # No PowerShell 5.1, texto em stderr viraria exceção; quem decide é o código de saída.
  $ErrorActionPreference = 'Continue'
  $info = & winget.exe show --id $Id --exact --source winget --accept-source-agreements 2>&1 | Out-String
  if ($LASTEXITCODE -ne 0) { throw "O pacote $Id não foi encontrado na fonte oficial do winget." }
  if ($info -notmatch [regex]::Escape($Editor)) { throw "O editor do pacote $Id não é '$Editor'. Instalação interrompida." }
  Write-Host $info
  if ($PSCmdlet.ShouldProcess("$Nome ($Id)", 'Instalar pelo winget')) {
    # O winget confere o SHA-256 publicado no manifesto antes de executar o instalador.
    & winget.exe install --id $Id --exact --source winget --accept-source-agreements
    if ($LASTEXITCODE -ne 0) { throw "A instalação de $Nome terminou com o código $LASTEXITCODE." }
  }
}

if ($ClaudeCode) {
  if (Get-Command claude.exe -ErrorAction SilentlyContinue) { Write-Host 'O Claude Code já está instalado.'; return }
  Install-Official 'Anthropic.ClaudeCode' 'Claude Code' 'Anthropic'
  Write-Host 'Pronto. Abra o Nexus e use "Entrar no Claude" em Ajustes.'
  return
}

$node = Get-Command node.exe -ErrorAction SilentlyContinue
$ok = $false
if ($node) { $v = [version]((& $node.Source --version).TrimStart('v')); $ok = $v -ge [version]'22.12.0' }
if (-not $ok) {
  Install-Official 'OpenJS.NodeJS.LTS' 'Node.js LTS' 'Node.js Foundation'
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
  $node = Get-Command node.exe -ErrorAction SilentlyContinue
  if (-not $node) { throw 'O Node.js foi instalado, mas ainda não está no PATH. Abra outro PowerShell e execute de novo.' }
}
$assinatura = Get-AuthenticodeSignature -LiteralPath $node.Source
if ($assinatura.Status -ne 'Valid') { throw "A assinatura digital do node.exe não é válida ($($assinatura.Status))." }
Write-Host "Node.js assinado por: $($assinatura.SignerCertificate.Subject)"

if ($PSCmdlet.ShouldProcess($raiz, 'Baixar os pacotes do projeto nas versões do package-lock.json')) {
  Push-Location -LiteralPath $raiz
  try { & npm.cmd ci --no-fund; if ($LASTEXITCODE -ne 0) { throw 'O npm ci falhou.' }; & npm.cmd audit --omit=dev; if ($LASTEXITCODE -ne 0) { Write-Warning 'O npm apontou vulnerabilidades nas dependências do aplicativo. Leia o relatório acima.' } }
  finally { Pop-Location }
}
