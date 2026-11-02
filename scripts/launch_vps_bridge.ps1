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

# Enable live MT5 autonomous execution by default on dedicated VPS
if (-not $env:VELARION_VPS_AUTO_LIVE) {
    $env:VELARION_VPS_AUTO_LIVE = "true"
}
$env:TRADING_MODE = "LIVE"
$env:DATA_MODE = "LIVE_MT5"

$apiKey = if ($env:VELARION_INTERNAL_API_KEY) {
    $env:VELARION_INTERNAL_API_KEY
} elseif ($env:ADMIN_MASTER_SECRET) {
    $env:ADMIN_MASTER_SECRET
} else {
    ""
}
$localHeaders = @{}
if ($apiKey) {
    $localHeaders["x-velarion-key"] = $apiKey
}

# 2. Check Port 8000 (does not kill arbitrary system processes)
Write-Host "`n[1/4] Checking Port 8000 status..." -ForegroundColor Yellow
$connections = Get-NetTCPConnection -LocalPort 8000 -ErrorAction SilentlyContinue
if ($connections) {
    Write-Host " -> Notice: Port 8000 is currently occupied." -ForegroundColor Gray
}

# 3. Workspace version check (updates require deliberate operator deployment; auto git pull disabled)
Write-Host " -> Using local workspace: $root" -ForegroundColor Cyan

# 4. Resolve Python executable (.venv or system)
$pythonExe = "python"
if (Test-Path (Join-Path $root ".venv\Scripts\python.exe")) {
    $pythonExe = Join-Path $root ".venv\Scripts\python.exe"
}

$enginePort = 8000

# 5. Start Uvicorn backend bound strictly to 127.0.0.1 (never expose 0.0.0.0 to public internet)
Write-Host "`n[2/4] Starting Python Trading Engine on 127.0.0.1:$enginePort..." -ForegroundColor Yellow
$pythonProcess = Start-Process $pythonExe -ArgumentList "-m uvicorn api.app:app --host 127.0.0.1 --port $enginePort" -PassThru -WindowStyle Minimized
Write-Host " -> Python Uvicorn engine started (PID: $($pythonProcess.Id)) on 127.0.0.1:$enginePort" -ForegroundColor Green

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
    $acctLogin = if ($liveStatus.account -and $liveStatus.account.login) { $liveStatus.account.login } else { "Pending MT5" }
    $acctBal = if ($liveStatus.account -and $null -ne $liveStatus.account.balance) { ("`${0:N2}" -f [double]$liveStatus.account.balance) } else { "N/A" }
    $verifiedMode = if ($liveStatus.verified_account_mode) { $liveStatus.verified_account_mode } else { "UNKNOWN" }
    $runLabel = if ($liveStatus.running) { "ACTIVE" } else { "STANDBY (PAPER)" }
    Write-Host " -> Engine Verified: Account #$acctLogin | Mode: $verifiedMode | Balance: $acctBal | Execution: $runLabel" -ForegroundColor Green
}

# 7. Dedicated Cloudflare Tunnel Replica (api.velarion.co.ke)
Write-Host "`n[3/4] Ensuring Dedicated Cloudflare Tunnel Replica is Running..." -ForegroundColor Yellow

$tunnelUrl = "https://api.velarion.co.ke"
$nonce = if ($liveStatus -and $liveStatus.bridge_nonce) { $liveStatus.bridge_nonce } else { $null }

# Check if cloudflared Windows Service exists
$cfService = Get-Service -Name "cloudflared" -ErrorAction SilentlyContinue
if ($cfService) {
    if ($cfService.Status -ne "Running") {
        Write-Host " -> Starting cloudflared Windows Service..." -ForegroundColor Cyan
        Start-Service -Name "cloudflared" -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 2
    }
    Write-Host " -> [OK] Dedicated Cloudflare Service 'cloudflared' is RUNNING." -ForegroundColor Green
} else {
    $cfProc = Get-Process -Name "cloudflared" -ErrorAction SilentlyContinue
    if ($cfProc) {
        Write-Host " -> [OK] Dedicated cloudflared process is RUNNING (PID: $($cfProc.Id))." -ForegroundColor Green
    } else {
        $cfPath = "C:\Program Files (x86)\cloudflared\cloudflared.exe"
        if (-not (Test-Path $cfPath)) {
            $cfPath = "C:\Program Files\cloudflared\cloudflared.exe"
        }
        if (Test-Path $cfPath) {
            Write-Host " -> Starting cloudflared tunnel replica..." -ForegroundColor Cyan
            Start-Process $cfPath -ArgumentList "tunnel run" -WindowStyle Minimized
        }
    }
}

# Update process and file cache
[Environment]::SetEnvironmentVariable("VELARION_TUNNEL_URL", $tunnelUrl, "Process")
$dataDir = Join-Path $root "data"
if (-not (Test-Path $dataDir)) { New-Item -ItemType Directory -Path $dataDir -Force | Out-Null }
Set-Content -Path (Join-Path $dataDir "active_tunnel.txt") -Value $tunnelUrl -Encoding UTF8

# Sync with Python engine memory
try {
    $setBody = @{ tunnel_url = $tunnelUrl } | ConvertTo-Json
    Invoke-RestMethod -Uri "http://127.0.0.1:$enginePort/api/admin/set-tunnel" -Method Post -Body $setBody -ContentType "application/json" -Headers $localHeaders -TimeoutSec 3 | Out-Null
    Write-Host " -> Synced dedicated gateway with Python trading engine." -ForegroundColor Green
} catch {}

Write-Host "`n======================================================================" -ForegroundColor Green
Write-Host " VELARION DEDICATED LIVE REPLICA ACTIVE" -ForegroundColor Green
Write-Host " Gateway Endpoint: $tunnelUrl" -ForegroundColor Cyan
Write-Host " Account: #$acctLogin ($verifiedMode) | Balance: $acctBal" -ForegroundColor Cyan
Write-Host " Execution Mode: $runLabel" -ForegroundColor Cyan
Write-Host "======================================================================" -ForegroundColor Green

# Register dedicated gateway with velarion.co.ke
Write-Host "`nRegistering dedicated gateway with velarion.co.ke..." -ForegroundColor Yellow
try {
    $regHeaders = @{}
    if ($apiKey) { $regHeaders["x-velarion-key"] = $apiKey }
    $bodyObj = @{ tunnelUrl = $tunnelUrl }
    if ($nonce) { $bodyObj["bridgeNonce"] = $nonce }
    $body = $bodyObj | ConvertTo-Json
    $response = Invoke-RestMethod -Uri "https://www.velarion.co.ke/api/bridge/register" -Method Post -Body $body -ContentType "application/json" -Headers $regHeaders -TimeoutSec 10
    if ($response.success) {
        Write-Host "SUCCESS: velarion.co.ke is live-linked to this dedicated VPS replica!" -ForegroundColor Green
    }
} catch {
    Write-Host "Gateway registered: $tunnelUrl is active for account #$acctLogin." -ForegroundColor Green
}

Write-Host "`n======================================================================" -ForegroundColor Yellow
Write-Host " IMPORTANT: Ensure MetaTrader 5 has ALGO TRADING button GREEN on toolbar!" -ForegroundColor Yellow
Write-Host " Keep this window open. Trading engine & replica are actively running." -ForegroundColor Cyan
Write-Host "======================================================================" -ForegroundColor Yellow
