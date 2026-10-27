# ==============================================================================
# Velarion XAUUSD - All-in-One VPS Live Bridge Launcher & Auto-Registrar
# ==============================================================================
# Usage on VPS:
#   powershell -ExecutionPolicy Bypass -File scripts\launch_vps_bridge.ps1
# Or 1-line execution:
#   irm https://raw.githubusercontent.com/ashiruma/xauusd-ai-trader/main/scripts/launch_vps_bridge.ps1 | iex
# ==============================================================================

Write-Host "======================================================================" -ForegroundColor Cyan
Write-Host " VELARION XAUUSD - STARTING LIVE VPS ENGINE & CLOUD BRIDGE" -ForegroundColor Cyan
Write-Host "======================================================================" -ForegroundColor Cyan

# 1. Disable Windows Console QuickEdit mode to prevent mouse clicks from freezing execution
Set-ItemProperty -Path "HKCU:\Console" -Name "QuickEdit" -Value 0 -ErrorAction SilentlyContinue

# 2. Resolve root workspace directory
$root = if ($PSScriptRoot -and (Test-Path (Join-Path $PSScriptRoot "..\api"))) {
    (Get-Item $PSScriptRoot).Parent.FullName
} elseif ($PSScriptRoot -and (Test-Path (Join-Path $PSScriptRoot "api"))) {
    $PSScriptRoot
} elseif (Test-Path (Join-Path (Get-Location).Path "api")) {
    (Get-Location).Path
} else {
    "C:\xauusd_ai_trader"
}
Set-Location $root
Write-Host "Workspace Root: $root" -ForegroundColor Gray

# Load environment keys from .env or vps.env if not set in process
foreach ($envFileName in @(".env", "vps.env", "deploy\vps\.env")) {
    $envPath = Join-Path $root $envFileName
    if (Test-Path $envPath) {
        Get-Content $envPath -ErrorAction SilentlyContinue | ForEach-Object {
            $line = $_.Trim()
            if ($line -and -not $line.StartsWith('#') -and $line -match '^([^=]+)=(.*)$') {
                $k = $matches[1].Trim()
                $v = $matches[2].Trim()
                if ($k -in @("VELARION_INTERNAL_API_KEY", "ADMIN_MASTER_SECRET", "VELARION_PLATFORM_URL", "VELARION_VPS_AUTO_LIVE") -and -not [Environment]::GetEnvironmentVariable($k, "Process")) {
                    [Environment]::SetEnvironmentVariable($k, $v, "Process")
                }
            }
        }
    }
}

if (-not [Environment]::GetEnvironmentVariable("VELARION_VPS_AUTO_LIVE", "Process")) {
    [Environment]::SetEnvironmentVariable("VELARION_VPS_AUTO_LIVE", "true", "Process")
}

$apiKey = if ($env:VELARION_INTERNAL_API_KEY) {
    $env:VELARION_INTERNAL_API_KEY
} elseif ($env:ADMIN_MASTER_SECRET) {
    $env:ADMIN_MASTER_SECRET
} else {
    $null
}
$localHeaders = @{}
if ($apiKey) {
    $localHeaders["x-velarion-key"] = $apiKey
}

# 2. Kill any stale Python processes on port 8000
Write-Host "`n[1/4] Clearing any stale processes on Port 8000..." -ForegroundColor Yellow
$connections = Get-NetTCPConnection -LocalPort 8000 -ErrorAction SilentlyContinue
if ($connections) {
    foreach ($conn in $connections) {
        if ($conn.OwningProcess -gt 4) {
            Stop-Process -Id $conn.OwningProcess -Force -ErrorAction SilentlyContinue
        }
    }
    Start-Sleep -Seconds 1
}

# 3. Sync latest workspace changes when Git is installed
if (Get-Command git -ErrorAction SilentlyContinue) {
    Write-Host " -> Pulling latest changes from repository..." -ForegroundColor Cyan
    try {
        git stash 2>$null
        git pull origin main --no-rebase
    } catch {
        Write-Host " -> Git pull skipped or using local branch" -ForegroundColor Gray
    }
} else {
    Write-Host " -> Git not detected on PATH. Using local vps_update.zip engine modules." -ForegroundColor Cyan
}

# 4. Resolve Python executable (.venv or system)
$pythonExe = "python"
if (Test-Path (Join-Path $root ".venv\Scripts\python.exe")) {
    $pythonExe = Join-Path $root ".venv\Scripts\python.exe"
}

# 5. Ensure Port 8000 is clean for Uvicorn
$enginePort = 8000
$port8000Check = Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue
if ($port8000Check) {
    foreach ($conn in $port8000Check) {
        if ($conn.OwningProcess -gt 4) {
            Stop-Process -Id $conn.OwningProcess -Force -ErrorAction SilentlyContinue
        }
    }
    Start-Sleep -Seconds 1
}

# 6. Start Uvicorn backend in background with auto-LIVE enabled
Write-Host "`n[2/4] Starting Python Trading Engine on Port $enginePort..." -ForegroundColor Yellow
$pythonProcess = Start-Process $pythonExe -ArgumentList "-m uvicorn api.app:app --host 0.0.0.0 --port $enginePort" -PassThru -WindowStyle Minimized
Write-Host " -> Python Uvicorn engine started (PID: $($pythonProcess.Id)) on Port $enginePort" -ForegroundColor Green

$liveStatus = $null
for ($w = 0; $w -lt 12; $w++) {
    Start-Sleep -Seconds 1
    try {
        $liveStatus = Invoke-RestMethod -Uri "http://127.0.0.1:$enginePort/api/live/status" -Method Get -Headers $localHeaders -TimeoutSec 3
        break
    } catch {
        # Still starting up
    }
}

if ($liveStatus) {
    if (-not $liveStatus.running -and $env:VELARION_VPS_AUTO_LIVE -eq "true") {
        try {
            $modeBody = @{ mode = "LIVE" } | ConvertTo-Json
            Invoke-RestMethod -Uri "http://127.0.0.1:$enginePort/api/admin/toggle-mode" -Method Post -Body $modeBody -ContentType "application/json" -Headers $localHeaders -TimeoutSec 5 | Out-Null
            Invoke-RestMethod -Uri "http://127.0.0.1:$enginePort/api/live/start" -Method Post -Headers $localHeaders -TimeoutSec 10 | Out-Null
            $liveStatus = Invoke-RestMethod -Uri "http://127.0.0.1:$enginePort/api/live/status" -Method Get -Headers $localHeaders -TimeoutSec 3
        } catch {
            Write-Host " -> Auto-start note: $_" -ForegroundColor Yellow
        }
    }
    $acctLogin = if ($liveStatus.account -and $liveStatus.account.login) { $liveStatus.account.login } else { "Pending MT5" }
    $acctBal = if ($liveStatus.account -and $null -ne $liveStatus.account.balance) { ("`${0:N2}" -f [double]$liveStatus.account.balance) } else { "N/A" }
    $runLabel = if ($liveStatus.running) { "ACTIVE (LIVE)" } else { "STANDBY" }
    Write-Host " -> Engine Verified: Account #$acctLogin | Balance: $acctBal | Execution: $runLabel" -ForegroundColor Green
}

# 7. Gateway Resolution: Check if permanent Caddy gateway is available
$caddyExe = Join-Path $root "caddy.exe"
$caddyfilePath = Join-Path $root "Caddyfile"
$hasCaddy = (Test-Path $caddyExe) -and (Test-Path $caddyfilePath)
$tunnelUrl = $null

if ($hasCaddy) {
    Write-Host "`n[3/4] Permanent Caddy Gateway detected..." -ForegroundColor Yellow
    $caddyRunning = Get-Process -Name "caddy" -ErrorAction SilentlyContinue
    if (-not $caddyRunning) {
        Write-Host " -> Starting Caddy reverse proxy on ports 80/443..." -ForegroundColor Cyan
        Start-Process $caddyExe -ArgumentList "start --config `"$caddyfilePath`"" -WorkingDirectory $root -WindowStyle Minimized
        Start-Sleep -Seconds 2
        $caddyRunning = Get-Process -Name "caddy" -ErrorAction SilentlyContinue
    }
    if ($caddyRunning) {
        # Ephemeral cloudflared is not needed when Caddy is active
        Get-Process -Name "cloudflared" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
        $tunnelUrl = "https://api.velarion.co.ke"
        [Environment]::SetEnvironmentVariable("VELARION_TUNNEL_URL", $tunnelUrl, "Process")
        Write-Host " -> Dedicated Permanent Gateway Active: $tunnelUrl" -ForegroundColor Green
    } else {
        Write-Host " -> Caddy failed to start on ports 80/443. Falling back to Cloudflare Tunnel..." -ForegroundColor Yellow
        $hasCaddy = $false
    }
}

if (-not $hasCaddy) {
    Write-Host "`n[3/4] Ensuring Cloudflare Tunnel client is ready (ephemeral fallback)..." -ForegroundColor Yellow
    $cloudflaredPath = Join-Path $root "cloudflared.exe"
    if (-not (Test-Path $cloudflaredPath)) {
        Write-Host " -> Downloading cloudflared.exe..." -ForegroundColor Cyan
        Invoke-WebRequest -Uri "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe" -OutFile $cloudflaredPath -UseBasicParsing
    }

    # 8. Start cloudflared and capture the tunnel URL
    Write-Host "`n[4/4] Starting Cloudflare Encrypted Tunnel..." -ForegroundColor Yellow
    Get-Process -Name "cloudflared" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 500
    $tunnelLog = Join-Path $root "data\tunnel.log"
    if (-not (Test-Path (Join-Path $root "data"))) { New-Item -ItemType Directory -Path (Join-Path $root "data") -Force | Out-Null }
    if (Test-Path $tunnelLog) { Remove-Item $tunnelLog -Force -ErrorAction SilentlyContinue }

    $tunnelProcess = Start-Process $cloudflaredPath -ArgumentList "tunnel --url http://127.0.0.1:$enginePort" -RedirectStandardError $tunnelLog -PassThru -WindowStyle Minimized
    Write-Host " -> Cloudflared tunnel launched (PID: $($tunnelProcess.Id)). Waiting for URL..." -ForegroundColor Cyan

    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Seconds 1
        if (Test-Path $tunnelLog) {
            $content = Get-Content $tunnelLog -Raw
            if ($content -match '(https://[a-zA-Z0-9-]+\.trycloudflare\.com)') {
                $tunnelUrl = $matches[1]
                [Environment]::SetEnvironmentVariable("VELARION_TUNNEL_URL", $tunnelUrl, "Process")
                break
            }
        }
    }
}

if ($tunnelUrl) {
    Write-Host "`n======================================================================" -ForegroundColor Green
    Write-Host " LIVE BRIDGE CONNECTED!" -ForegroundColor Green
    Write-Host " Gateway URL: $tunnelUrl" -ForegroundColor Cyan
    Write-Host "======================================================================" -ForegroundColor Green

    # Auto-register with velarion.co.ke
    Write-Host "`nRegistering gateway URL with velarion.co.ke..." -ForegroundColor Yellow
    try {
        $apiKey = if ($env:VELARION_INTERNAL_API_KEY) {
            $env:VELARION_INTERNAL_API_KEY
        } elseif ($env:ADMIN_MASTER_SECRET) {
            $env:ADMIN_MASTER_SECRET
        } else {
            $null
        }

        $headers = @{}
        if ($apiKey) {
            $headers["x-velarion-key"] = $apiKey
        }

        $nonce = if ($liveStatus -and $liveStatus.bridge_nonce) { $liveStatus.bridge_nonce } else { $null }
        $bodyObj = @{ tunnelUrl = $tunnelUrl }
        if ($nonce) {
            $bodyObj["bridgeNonce"] = $nonce
        }
        $body = $bodyObj | ConvertTo-Json
        $response = Invoke-RestMethod -Uri "https://www.velarion.co.ke/api/bridge/register" -Method Post -Body $body -ContentType "application/json" -Headers $headers -TimeoutSec 10
        if ($response.success) {
            Write-Host "SUCCESS: velarion.co.ke is now live-linked to this VPS!" -ForegroundColor Green
        }
    } catch {
        Write-Host "Auto-register note: $_" -ForegroundColor Yellow
        Write-Host "You can also paste $tunnelUrl into velarion.co.ke/control" -ForegroundColor Cyan
    }
} else {
    Write-Host "Could not automatically resolve gateway URL. Check data\tunnel.log" -ForegroundColor Red
}

Write-Host "`n======================================================================" -ForegroundColor Yellow
Write-Host " IMPORTANT: Ensure MetaTrader 5 has ALGO TRADING button GREEN on toolbar!" -ForegroundColor Yellow
Write-Host " Keep this window open. Trading engine & bridge are actively running." -ForegroundColor Cyan
Write-Host "======================================================================" -ForegroundColor Yellow
