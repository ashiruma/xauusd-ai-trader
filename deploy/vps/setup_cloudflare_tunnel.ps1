# ==============================================================================
# VELARION MARKETS - CLOUDFLARE TUNNEL AUTOMATION FOR WINDOWS VPS
# ==============================================================================
# Installs and configures Cloudflare Tunnel as a persistent Windows Service.
# This exposes http://127.0.0.1:8000 as a secure HTTPS endpoint (e.g. https://gateway.velarionmarkets.com)
# with zero open firewall ports.
#
# Usage (run from elevated PowerShell on the VPS):
#   powershell -ExecutionPolicy Bypass -File deploy\vps\setup_cloudflare_tunnel.ps1
# The script prompts for the token without displaying it.
# ==============================================================================

[CmdletBinding()]
param()

Write-Host "======================================================================" -ForegroundColor Cyan
Write-Host "  VELARION MARKETS - CLOUDFLARE TUNNEL VPS SERVICE SETUP" -ForegroundColor Cyan
Write-Host "======================================================================" -ForegroundColor Cyan
$TunnelToken = ""

# Installing the Windows service and optional MSI requires elevation.
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Write-Host "[ERROR] Run this script from an elevated PowerShell window on the VPS." -ForegroundColor Red
    exit 1
}

# Never replace or stop a pre-existing connector implicitly.
$existingService = Get-Service -Name "cloudflared" -ErrorAction SilentlyContinue
$existingProcess = Get-Process -Name "cloudflared" -ErrorAction SilentlyContinue
if ($existingService -or $existingProcess) {
    $serviceState = if ($existingService) { $existingService.Status } else { "not installed" }
    $processState = if ($existingProcess) { "running" } else { "not running" }
    Write-Host "[STOP] A Cloudflare connector already exists (service: $serviceState; process: $processState)." -ForegroundColor Yellow
    Write-Host "Inspect its current tunnel in Cloudflare before changing it. No connector was stopped or replaced." -ForegroundColor Yellow
    exit 2
}
# 1. Check if cloudflared is installed
$cloudflaredCmd = Get-Command cloudflared -ErrorAction SilentlyContinue
$cloudflaredPath = "C:\Program Files (x86)\cloudflared\cloudflared.exe"

if (-not $cloudflaredCmd -and -not (Test-Path $cloudflaredPath)) {
    Write-Host "cloudflared not detected. Downloading official 64-bit Windows binary..." -ForegroundColor Cyan
    $downloadUrl = "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.msi"
    $msiPath = "$env:TEMP\cloudflared.msi"

    Invoke-WebRequest -Uri $downloadUrl -OutFile $msiPath
    Write-Host "Installing cloudflared MSI..." -ForegroundColor Cyan
    Start-Process msiexec.exe -ArgumentList "/i `"$msiPath`" /qn" -Wait
    Remove-Item $msiPath -Force -ErrorAction SilentlyContinue
}

if (Test-Path $cloudflaredPath) {
    $cloudflaredBin = $cloudflaredPath
} elseif ($cloudflaredCmd) {
    $cloudflaredBin = $cloudflaredCmd.Source
} else {
    Write-Host "[ERROR] Could not install cloudflared. Please download manually from Cloudflare." -ForegroundColor Red
    exit 1
}

$cfVersion = & $cloudflaredBin --version 2>&1
Write-Host "[OK] Detected: $cfVersion" -ForegroundColor Green

# 2. Configure the service with a remotely-managed tunnel token.
if (-not $TunnelToken) {
    Write-Host "In Cloudflare, create a remotely-managed tunnel and copy its Windows connector token." -ForegroundColor Gray
    Write-Host "The token is a credential. Enter it only here on the VPS; do not paste it into chat or commit it." -ForegroundColor Yellow
    $secureTunnelToken = Read-Host "Cloudflare tunnel token" -AsSecureString
    if ($secureTunnelToken.Length -eq 0) {
        Write-Host "[ERROR] No tunnel token was entered." -ForegroundColor Red
        exit 1
    }
    $tokenPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureTunnelToken)
    try {
        $TunnelToken = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($tokenPointer)
    } finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($tokenPointer)
        $secureTunnelToken.Dispose()
    }
}

try {
    Write-Host "Installing cloudflared as a Windows Service..." -ForegroundColor Cyan
    $installOutput = & $cloudflaredBin service install $TunnelToken 2>&1
    $installExitCode = $LASTEXITCODE
    foreach ($line in $installOutput) {
        $safeLine = ([string]$line) -replace [regex]::Escape($TunnelToken), "[REDACTED]"
        Write-Host $safeLine
    }
    if ($installExitCode -ne 0) {
        Write-Host "[ERROR] Cloudflare service installation failed with exit code $installExitCode." -ForegroundColor Red
        exit 1
    }

    Start-Service -Name "cloudflared" -ErrorAction Stop
    $service = Get-Service -Name "cloudflared" -ErrorAction Stop
    if ($service.Status -ne "Running") {
        Write-Host "[ERROR] Cloudflare service did not reach Running state." -ForegroundColor Red
        exit 1
    }
    Write-Host "[OK] Cloudflare Tunnel is installed as a Windows service and is running." -ForegroundColor Green
    Write-Host "Add a Cloudflare published-application route to http://127.0.0.1:8000 for the chosen hostname." -ForegroundColor Green
} catch {
    $safeError = ([string]$_) -replace [regex]::Escape($TunnelToken), "[REDACTED]"
    Write-Host "[ERROR] Could not install or start the Cloudflare service: $safeError" -ForegroundColor Red
    exit 1
} finally {
    $TunnelToken = $null
}
