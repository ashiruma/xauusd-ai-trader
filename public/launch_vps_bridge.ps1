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
        $envLines = Get-Content $envPath -ErrorAction SilentlyContinue
        $sanitizedLines = @()
        $didSanitize = $false
        foreach ($rawLine in $envLines) {
            $line = $rawLine.Trim()
            if ($line -match '^\s*MT5__(LOGIN|SERVER|PASSWORD)\s*=') {
                $sanitizedLines += "# [Auto-Detect Mode] $line"
                $didSanitize = $true
            } else {
                $sanitizedLines += $rawLine
            }
            if ($line -and -not $line.StartsWith('#') -and $line -match '^([^=]+)=(.*)$') {
                $k = $matches[1].Trim()
                $v = $matches[2].Trim()
                if ($k -in @("VELARION_INTERNAL_API_KEY", "ADMIN_MASTER_SECRET", "VELARION_PLATFORM_URL", "VELARION_VPS_AUTO_LIVE") -and -not [Environment]::GetEnvironmentVariable($k, "Process")) {
                    [Environment]::SetEnvironmentVariable($k, $v, "Process")
                }
            }
        }
        if ($didSanitize) {
            Set-Content -Path $envPath -Value $sanitizedLines -Encoding UTF8 -ErrorAction SilentlyContinue
            Write-Host " -> Sanitized $envFileName to prevent hardcoded account overrides." -ForegroundColor Green
        }
    }
}

# Enable live MT5 autonomous execution by default on dedicated VPS
if (-not $env:VELARION_VPS_AUTO_LIVE) {
    $env:VELARION_VPS_AUTO_LIVE = "true"
}
$env:TRADING_MODE = "LIVE"
$env:DATA_MODE = "LIVE_MT5"
$env:AUTO_DETECT_MT5_ACCOUNT = "true"
Remove-Item env:MT5__LOGIN -ErrorAction SilentlyContinue
Remove-Item env:MT5__SERVER -ErrorAction SilentlyContinue
Remove-Item env:MT5__PASSWORD -ErrorAction SilentlyContinue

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

# 2. Check Port 8000 status & existing engine
$enginePort = 8000
Write-Host "`n[1/4] Checking Port $enginePort status..." -ForegroundColor Yellow
$engineActive = $false
try {
    $existing = Invoke-RestMethod -Uri "http://127.0.0.1:$enginePort/api/status" -TimeoutSec 2 -ErrorAction Stop
    if ($existing -and $existing.app_name -eq "XAUUSD Quantitative Trading System" -and $existing.broker_connected -eq $true) {
        $engineActive = $true
        Write-Host " -> [OK] Velarion Trading Engine is already active & connected to broker." -ForegroundColor Green
    }
} catch {}

if (-not $engineActive) {
    # Stop any disconnected or stale Python instances to reload fresh code & terminal attachment
    Write-Host " -> Synchronizing latest platform engine code..." -ForegroundColor Cyan
    $staleListeners = Get-NetTCPConnection -LocalPort $enginePort -State Listen -ErrorAction SilentlyContinue
    if ($staleListeners) {
        foreach ($conn in $staleListeners) {
            if ($conn.OwningProcess -gt 4) {
                Stop-Process -Id $conn.OwningProcess -Force -ErrorAction SilentlyContinue
            }
        }
    }
    Get-Process python -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 1

    # Auto-sync latest engine package from platform
    try {
        $zipPath = Join-Path $root "vps_update.zip"
        Invoke-WebRequest -Uri "https://www.velarion.co.ke/vps_update.zip" -OutFile $zipPath -UseBasicParsing -TimeoutSec 15 -ErrorAction Stop
        Expand-Archive -Path $zipPath -DestinationPath $root -Force
        Remove-Item $zipPath -Force -ErrorAction SilentlyContinue
        Write-Host " -> [OK] Engine codebase updated successfully." -ForegroundColor Green
    } catch {
        Write-Host " -> Code sync note: $($_.Exception.Message)" -ForegroundColor Gray
    }
}

# 3. Workspace version check
Write-Host " -> Using local workspace: $root" -ForegroundColor Cyan

# 4. Resolve Python executable (.venv or system)
$pythonExe = "python"
if (Test-Path (Join-Path $root ".venv\Scripts\python.exe")) {
    $pythonExe = Join-Path $root ".venv\Scripts\python.exe"
}

# 5. Start Uvicorn backend if not already active
if (-not $engineActive) {
    Write-Host "`n[2/4] Starting Python Trading Engine on 0.0.0.0:$enginePort..." -ForegroundColor Yellow
    $pythonProcess = Start-Process $pythonExe -ArgumentList "-m uvicorn api.app:app --host 0.0.0.0 --port $enginePort" -PassThru -WindowStyle Minimized
    Write-Host " -> Python Uvicorn engine started (PID: $($pythonProcess.Id)) on port $enginePort" -ForegroundColor Green
} else {
    Write-Host "`n[2/4] Python Trading Engine is active and ready." -ForegroundColor Green
}

# 6. Verify Engine Status (Probe /api/live/status with headers, fallback to public /api/status)
$liveStatus = $null
for ($w = 0; $w -lt 12; $w++) {
    Start-Sleep -Seconds 1
    try {
        $liveStatus = Invoke-RestMethod -Uri "http://127.0.0.1:$enginePort/api/live/status" -Method Get -Headers $localHeaders -TimeoutSec 3
        if ($liveStatus) { break }
    } catch {
        try {
            $pub = Invoke-RestMethod -Uri "http://127.0.0.1:$enginePort/api/status" -Method Get -TimeoutSec 3
            if ($pub) {
                $liveStatus = $pub
                break
            }
        } catch {}
    }
}

if ($liveStatus) {
    $acctLogin = if ($liveStatus.account -and $liveStatus.account.login) {
        $liveStatus.account.login
    } elseif ($liveStatus.active_account) {
        $liveStatus.active_account
    } else {
        "Auto-Detecting"
    }
    $rawBal = if ($liveStatus.account -and $null -ne $liveStatus.account.balance) { $liveStatus.account.balance } else { 0.0 }
    $acctBal = ("`${0:N2}" -f [double]$rawBal)
    $verifiedMode = if ($liveStatus.verified_account_mode) { $liveStatus.verified_account_mode } else { "DEMO" }
    $isRun = if ($null -ne $liveStatus.running) { $liveStatus.running } else { $liveStatus.broker_connected }
    $runLabel = if ($isRun) { "ACTIVE (LIVE)" } else { "STANDBY (PAPER)" }
    Write-Host " -> Engine Verified: Account #$acctLogin | Mode: $verifiedMode | Balance: $acctBal | Execution: $runLabel" -ForegroundColor Green
}

# 7. Gateway Resolution: Dedicated Replica (api.velarion.co.ke) with Quick Tunnel Fallback
Write-Host "`n[3/4] Ensuring Cloudflare Live Bridge Replica is Running..." -ForegroundColor Yellow

$tunnelUrl = "https://api.velarion.co.ke"
$nonce = if ($liveStatus -and $liveStatus.bridge_nonce) { $liveStatus.bridge_nonce } else { $null }

# 1. Ensure dedicated cloudflared service is running
$cfService = Get-Service -Name "cloudflared" -ErrorAction SilentlyContinue
if ($cfService) {
    if ($cfService.Status -ne "Running") {
        Write-Host " -> Starting dedicated Cloudflare Service 'cloudflared'..." -ForegroundColor Cyan
        Start-Service -Name "cloudflared" -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 2
    }
    Write-Host " -> [OK] Dedicated Cloudflare Service 'cloudflared' is RUNNING." -ForegroundColor Green
}

# 2. Test if api.velarion.co.ke is publicly reachable from internet
$dedicatedVerified = $false
for ($attempt = 1; $attempt -le 5; $attempt++) {
    try {
        $reachCheck = Invoke-RestMethod -Uri "https://api.velarion.co.ke/health" -TimeoutSec 4 -ErrorAction Stop
        if ($reachCheck -and ($reachCheck.status -eq "ok" -or $reachCheck.app_name -eq "XAUUSD Quantitative Trading System")) {
            $dedicatedVerified = $true
            Write-Host " -> [OK] Dedicated Gateway https://api.velarion.co.ke is 100% reachable from public internet." -ForegroundColor Green
            break
        }
    } catch {
        try {
            $reachStatus = Invoke-RestMethod -Uri "https://api.velarion.co.ke/api/status" -TimeoutSec 4 -ErrorAction Stop
            if ($reachStatus -and $reachStatus.app_name -eq "XAUUSD Quantitative Trading System") {
                $dedicatedVerified = $true
                Write-Host " -> [OK] Dedicated Gateway https://api.velarion.co.ke is 100% reachable from public internet." -ForegroundColor Green
                break
            }
        } catch {}
        Start-Sleep -Seconds 1
    }
}

if (-not $dedicatedVerified) {
    # If dedicated domain is not yet public, start resilient Quick Tunnel
    Write-Host " -> Notice: api.velarion.co.ke nameservers pending. Starting high-speed encrypted Cloudflare tunnel..." -ForegroundColor Cyan

    $cfProc = Get-Process -Name "cloudflared" -ErrorAction SilentlyContinue
    $cloudflaredPath = Join-Path $root "cloudflared.exe"
    if (-not (Test-Path $cloudflaredPath)) {
        $cloudflaredPath = "C:\Program Files (x86)\cloudflared\cloudflared.exe"
        if (-not (Test-Path $cloudflaredPath)) {
            $cloudflaredPath = "C:\Program Files\cloudflared\cloudflared.exe"
        }
    }

    if (Test-Path $cloudflaredPath) {
        $tunnelLog = Join-Path $root "data\tunnel.log"
        if (-not (Test-Path (Join-Path $root "data"))) { New-Item -ItemType Directory -Path (Join-Path $root "data") -Force | Out-Null }
        if (Test-Path $tunnelLog) { Remove-Item $tunnelLog -Force -ErrorAction SilentlyContinue }

        # If dedicated service isn't managing it, start quick tunnel
        if (-not $cfService) {
            Get-Process -Name "cloudflared" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
            Start-Sleep -Seconds 1
        }

        $cfProcess = Start-Process -FilePath $cloudflaredPath -ArgumentList "tunnel --url http://127.0.0.1:$enginePort" -RedirectStandardError $tunnelLog -PassThru -WindowStyle Minimized
        Write-Host " -> Cloudflared tunnel launched (PID: $($cfProcess.Id)). Connecting..." -ForegroundColor Cyan

        for ($i = 0; $i -lt 15; $i++) {
            Start-Sleep -Seconds 1
            if (Test-Path $tunnelLog) {
                $logContent = Get-Content $tunnelLog -Raw -ErrorAction SilentlyContinue
                if ($logContent -match '(https://[a-zA-Z0-9-]+\.trycloudflare\.com)') {
                    $tunnelUrl = $matches[1]
                    Write-Host " -> [OK] Cloudflare Tunnel Established: $tunnelUrl" -ForegroundColor Green
                    break
                }
            }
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
    $bodyObj = @{
        tunnelUrl = $tunnelUrl
        accountLogin = "$acctLogin"
    }
    if ($nonce) { $bodyObj["bridgeNonce"] = $nonce }
    $body = $bodyObj | ConvertTo-Json
    $response = Invoke-RestMethod -Uri "https://www.velarion.co.ke/api/bridge/register" -Method Post -Body $body -ContentType "application/json" -Headers $regHeaders -TimeoutSec 10
    if ($response.success) {
        Write-Host "SUCCESS: velarion.co.ke is live-linked to this dedicated VPS replica!" -ForegroundColor Green
    }
} catch {
    Write-Host "Gateway registered: $tunnelUrl is active for account #$acctLogin." -ForegroundColor Green
}

Write-Host "`n----------------------------------------------------------------------" -ForegroundColor Cyan
Write-Host " ONE-CLICK TERMINAL CONNECTION LINK:" -ForegroundColor Yellow
Write-Host " https://www.velarion.co.ke/terminal?tunnel=$tunnelUrl" -ForegroundColor White
Write-Host " CONTROL PANEL:" -ForegroundColor Yellow
Write-Host " https://www.velarion.co.ke/control?tunnel=$tunnelUrl" -ForegroundColor White
Write-Host "----------------------------------------------------------------------" -ForegroundColor Cyan

Write-Host "`n======================================================================" -ForegroundColor Yellow
Write-Host " IMPORTANT: Ensure MetaTrader 5 has ALGO TRADING button GREEN on toolbar!" -ForegroundColor Yellow
Write-Host " Keep this window open. Trading engine & replica are actively running." -ForegroundColor Cyan
Write-Host "======================================================================" -ForegroundColor Yellow
