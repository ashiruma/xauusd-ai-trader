# ==============================================================================
# Velarion XAUUSD - All-in-One VPS Live Bridge Launcher & Auto-Registrar
# ==============================================================================
# Usage on VPS:
#   powershell -ExecutionPolicy Bypass -File scripts\launch_vps_bridge.ps1
# ==============================================================================

Write-Host "======================================================================" -ForegroundColor Cyan
Write-Host " VELARION XAUUSD - STARTING LIVE VPS ENGINE & CLOUD BRIDGE" -ForegroundColor Cyan
Write-Host "======================================================================" -ForegroundColor Cyan

# 1. Kill any stale Python processes on port 8000
Write-Host "`n[1/4] Clearing any stale processes on Port 8000..." -ForegroundColor Yellow
$connections = Get-NetTCPConnection -LocalPort 8000 -ErrorAction SilentlyContinue
if ($connections) {
    foreach ($conn in $connections) {
        Stop-Process -Id $conn.OwningProcess -Force -ErrorAction SilentlyContinue
    }
    Start-Sleep -Seconds 1
}

# 2. Start Uvicorn backend in background
Write-Host "[2/4] Starting Python Trading Engine on Port 8000..." -ForegroundColor Yellow
$root = (Get-Item $PSScriptRoot).Parent.FullName
Set-Location $root

$pythonProcess = Start-Process python -ArgumentList "-m uvicorn api.app:app --host 0.0.0.0 --port 8000" -PassThru -WindowStyle Minimized
Write-Host " -> Python Uvicorn engine started (PID: $($pythonProcess.Id))" -ForegroundColor Green
Start-Sleep -Seconds 3

# 3. Ensure cloudflared.exe exists
Write-Host "`n[3/4] Ensuring Cloudflare Tunnel client is ready..." -ForegroundColor Yellow
$cloudflaredPath = Join-Path $root "cloudflared.exe"
if (-not (Test-Path $cloudflaredPath)) {
    Write-Host " -> Downloading cloudflared.exe..." -ForegroundColor Cyan
    Invoke-WebRequest -Uri "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe" -OutFile $cloudflaredPath
}

# 4. Start cloudflared and capture the tunnel URL
Write-Host "`n[4/4] Starting Cloudflare Encrypted Tunnel..." -ForegroundColor Yellow
$tunnelLog = Join-Path $root "data\tunnel.log"
if (-not (Test-Path (Join-Path $root "data"))) { New-Item -ItemType Directory -Path (Join-Path $root "data") -Force | Out-Null }
if (Test-Path $tunnelLog) { Remove-Item $tunnelLog -Force }

$tunnelProcess = Start-Process $cloudflaredPath -ArgumentList "tunnel --url http://localhost:8000" -RedirectStandardError $tunnelLog -PassThru -WindowStyle Minimized
Write-Host " -> Cloudflared tunnel launched (PID: $($tunnelProcess.Id)). Waiting for URL..." -ForegroundColor Cyan

$tunnelUrl = $null
for ($i = 0; $i -lt 25; $i++) {
    Start-Sleep -Seconds 1
    if (Test-Path $tunnelLog) {
        $content = Get-Content $tunnelLog -Raw
        if ($content -match '(https://[a-zA-Z0-9-]+\.trycloudflare\.com)') {
            $tunnelUrl = $matches[1]
            break
        }
    }
}

if ($tunnelUrl) {
    Write-Host "`n======================================================================" -ForegroundColor Green
    Write-Host " LIVE BRIDGE CONNECTED!" -ForegroundColor Green
    Write-Host " Tunnel URL: $tunnelUrl" -ForegroundColor Cyan
    Write-Host "======================================================================" -ForegroundColor Green

    # Auto-register with velarion.co.ke
    Write-Host "`nRegistering tunnel URL with velarion.co.ke..." -ForegroundColor Yellow
    try {
        $body = @{ tunnelUrl = $tunnelUrl } | ConvertTo-Json
        $response = Invoke-RestMethod -Uri "https://velarion.co.ke/api/bridge/register" -Method Post -Body $body -ContentType "application/json" -TimeoutSec 10
        if ($response.success) {
            Write-Host "SUCCESS: velarion.co.ke is now live-linked to this VPS!" -ForegroundColor Green
        }
    } catch {
        Write-Host "Could not auto-register online: $_" -ForegroundColor Yellow
    }
} else {
    Write-Host "Could not automatically parse tunnel URL. Check data\tunnel.log" -ForegroundColor Red
}

Write-Host "`nKeep this VPS window open. Trading engine & bridge are actively running." -ForegroundColor Cyan
