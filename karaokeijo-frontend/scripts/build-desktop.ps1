<#
.SYNOPSIS
    Script de build facilitado para o Karaokeijo Desktop (Tauri v2 - Windows).

.EXAMPLE
    .\scripts\build-desktop.ps1
    .\scripts\build-desktop.ps1 -Bundles "nsis,msi" -ApiUrl "http://192.168.0.10:8000"
    .\scripts\build-desktop.ps1 -Dev
#>

param(
    [switch]$Dev,
    [switch]$DebugBuild,
    [string]$Bundles = "",
    [string]$ApiUrl = "",
    [switch]$RefreshIcons,
    [switch]$SkipInstall
)

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$FrontendDir = Resolve-Path (Join-Path $ScriptDir "..")

Write-Host "==> Verificando ferramentas necessárias..." -ForegroundColor Cyan
foreach ($cmd in @("node", "npm", "cargo", "rustc")) {
    if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
        Write-Error "Erro: '$cmd' não encontrado no PATH."
        exit 1
    }
}

Write-Host ("    Node:  " + (node --version))
Write-Host ("    npm:   " + (npm --version))
Write-Host ("    Rust:  " + (rustc --version))

Set-Location $FrontendDir

if (-not $SkipInstall -and -not (Test-Path "node_modules")) {
    Write-Host "==> Instalando dependências Node (npm install)..." -ForegroundColor Cyan
    npm install
}

if ($RefreshIcons -or -not (Test-Path "src-tauri\icons\icon.ico")) {
    if (Test-Path "public\icon.jpg") {
        Write-Host "==> Gerando ícones nativos a partir de public\icon.jpg..." -ForegroundColor Cyan
        npx tauri icon public\icon.jpg
    }
}

if ($ApiUrl -ne "") {
    $env:VITE_API_URL = $ApiUrl
    Write-Host "==> VITE_API_URL definida para: $ApiUrl" -ForegroundColor Cyan
}

if ($Dev) {
    Write-Host "==> Iniciando Karaokeijo Desktop em modo desenvolvimento..." -ForegroundColor Cyan
    npx tauri dev
    exit $LASTEXITCODE
}

$tauriArgs = @("tauri", "build")
if ($DebugBuild) {
    $tauriArgs += "--debug"
}
if ($Bundles -ne "") {
    $tauriArgs += @("--bundles", $Bundles)
}

Write-Host "==> Iniciando build nativo Tauri..." -ForegroundColor Cyan
npx @tauriArgs

$profile = if ($DebugBuild) { "debug" } else { "release" }
$bundleDir = Join-Path $FrontendDir "src-tauri\target\$profile\bundle"

Write-Host ""
Write-Host "==============================================================================" -ForegroundColor Green
Write-Host " Build concluído com sucesso!" -ForegroundColor Green
Write-Host "==============================================================================" -ForegroundColor Green

if (Test-Path $bundleDir) {
    Write-Host "Instaladores gerados em ${bundleDir}:"
    Get-ChildItem -Path $bundleDir -Recurse -Include *.msi, *.exe |
        Select-Object FullName, @{Name="Tamanho(MB)";Expression={[math]::Round($_.Length / 1MB, 2)}} |
        Format-Table -AutoSize
}
