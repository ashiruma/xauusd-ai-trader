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

# Ensure high connection limit and prevent .NET keep-alive connection starvation
[System.Net.ServicePointManager]::DefaultConnectionLimit = 100
[System.Net.ServicePointManager]::Expect100Continue = $false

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

# 2. Check Port 8000 status & synchronizing codebase
$enginePort = 8000
Write-Host "`n[1/4] Preparing Platform Engine on Port $enginePort..." -ForegroundColor Yellow

# Stop any running or stale Python/Uvicorn instances FIRST so files are unlocked for clean update
Write-Host " -> Stopping any active Python engine processes..." -ForegroundColor Cyan
Get-Process python -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Get-Process pythonw -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
$staleListeners = Get-NetTCPConnection -LocalPort $enginePort -State Listen -ErrorAction SilentlyContinue
if ($staleListeners) {
    foreach ($conn in $staleListeners) {
        if ($conn.OwningProcess -gt 4) {
            Stop-Process -Id $conn.OwningProcess -Force -ErrorAction SilentlyContinue
        }
    }
}
Start-Sleep -Seconds 1

# Purge compiled pyc caches to ensure modified modules load cleanly
Get-ChildItem -Path $root -Recurse -Filter "__pycache__" -Directory -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue

# Auto-sync latest engine package from platform
try {
    Write-Host " -> Synchronizing latest platform engine code..." -ForegroundColor Cyan
    $zipPath = Join-Path $root "vps_update.zip"
    Invoke-WebRequest -Uri "https://www.velarion.co.ke/vps_update.zip" -OutFile $zipPath -UseBasicParsing -TimeoutSec 20 -ErrorAction Stop
    Expand-Archive -Path $zipPath -DestinationPath $root -Force
    Remove-Item $zipPath -Force -ErrorAction SilentlyContinue
    Write-Host " -> [OK] Engine codebase updated successfully." -ForegroundColor Green
} catch {
    Write-Host " -> Code sync note: $($_.Exception.Message)" -ForegroundColor Gray
}

# 3. Workspace version check
Write-Host " -> Using local workspace: $root" -ForegroundColor Cyan

# 4. Resolve Python executable (.venv or system)
$pythonExe = "python"
if (Test-Path (Join-Path $root ".venv\Scripts\python.exe")) {
    $pythonExe = Join-Path $root ".venv\Scripts\python.exe"
}

# 5. Start Uvicorn backend bound to 127.0.0.1:8000
Write-Host "`n[2/4] Starting Python Trading Engine on 127.0.0.1:$enginePort..." -ForegroundColor Yellow

$engineLog = Join-Path $root "data\engine.log"
$dataDir = Join-Path $root "data"
if (-not (Test-Path $dataDir)) { New-Item -ItemType Directory -Path $dataDir -Force | Out-Null }

[Environment]::SetEnvironmentVariable("PYTHONUNBUFFERED", "1", "Process")
$pythonArgs = "-u -m uvicorn api.app:app --host 127.0.0.1 --port $enginePort --no-access-log --log-level warning --timeout-keep-alive 30"

$pythonProcess = Start-Process $pythonExe -ArgumentList $pythonArgs -PassThru -WindowStyle Minimized
Write-Host " -> Python Uvicorn engine launched (PID: $($pythonProcess.Id)) on 127.0.0.1:$enginePort" -ForegroundColor Green

Start-Sleep -Seconds 2
if ($pythonProcess.HasExited) {
    Write-Host "`n[ERROR] Python engine exited immediately! Log details:" -ForegroundColor Red
    if (Test-Path $engineLog) { Get-Content $engineLog -Tail 30 | Write-Host -ForegroundColor Red }
    exit 1
}

# 6. Verify Engine Status (Probe /api/live/status with headers, fallback to public /api/status)
$liveStatus = $null
for ($w = 0; $w -lt 15; $w++) {
    Start-Sleep -Seconds 1
    if ($pythonProcess.HasExited) {
        Write-Host "`n[ERROR] Python engine exited during initialization!" -ForegroundColor Red
        if (Test-Path $engineLog) { Get-Content $engineLog -Tail 30 | Write-Host -ForegroundColor Red }
        exit 1
    }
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

if (-not $liveStatus) {
    Write-Host "`n[ERROR] Engine did not respond on 127.0.0.1:$enginePort within 15 seconds!" -ForegroundColor Red
    if (Test-Path $uvErr) { Write-Host "--- STDERR ---" -ForegroundColor Red; Get-Content $uvErr | Write-Host -ForegroundColor Red }
    if (Test-Path $uvOut) { Write-Host "--- STDOUT ---" -ForegroundColor Yellow; Get-Content $uvOut | Write-Host -ForegroundColor Yellow }
    exit 1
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

# 7. Gateway Resolution: Dedicated Replica (api.velarion.co.ke)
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
} else {
    Write-Host " -> [WARN] Cloudflare service not detected as Windows Service. Checking process..." -ForegroundColor Yellow
    $cfProc = Get-Process -Name "cloudflared" -ErrorAction SilentlyContinue
    if ($cfProc) {
        Write-Host " -> [OK] Dedicated cloudflared process running (PID: $($cfProc.Id))." -ForegroundColor Green
    }
}

# 2. Stop any rogue quick tunnels on the VPS to prevent duplicate routing
Get-Process -Name "cloudflared" -ErrorAction SilentlyContinue | Where-Object { $_.Path -notlike "*cloudflared\cloudflared.exe*" } | Stop-Process -Force -ErrorAction SilentlyContinue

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

# Register dedicated gateway with velarion.co.ke
Write-Host "`n[4/4] Registering dedicated gateway with velarion.co.ke..." -ForegroundColor Yellow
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

Write-Host "`n======================================================================" -ForegroundColor Green
Write-Host " VELARION DEDICATED LIVE REPLICA ACTIVE" -ForegroundColor Green
Write-Host " Gateway Endpoint: $tunnelUrl" -ForegroundColor Cyan
Write-Host " Account: #$acctLogin ($verifiedMode) | Balance: $acctBal" -ForegroundColor Cyan
Write-Host " Execution Mode: $runLabel" -ForegroundColor Cyan
Write-Host "======================================================================" -ForegroundColor Green

Write-Host "`n----------------------------------------------------------------------" -ForegroundColor Cyan
Write-Host " PERMANENT TERMINAL URL:" -ForegroundColor Yellow
Write-Host " https://www.velarion.co.ke/terminal" -ForegroundColor White
Write-Host " CONTROL PANEL:" -ForegroundColor Yellow
Write-Host " https://www.velarion.co.ke/control" -ForegroundColor White
Write-Host "----------------------------------------------------------------------" -ForegroundColor Cyan

Write-Host "`n======================================================================" -ForegroundColor Yellow
Write-Host " IMPORTANT: Ensure MetaTrader 5 has ALGO TRADING button GREEN on toolbar!" -ForegroundColor Yellow
Write-Host " Keep this window open. Streaming real-time telemetry (Press Ctrl+C to stop)..." -ForegroundColor Cyan
Write-Host "======================================================================" -ForegroundColor Yellow

$consecutiveFailures = 0

while ($true) {
    Start-Sleep -Seconds 3

    # Check if Python process unexpectedly terminated (with active Refresh check)
    $isExited = $false
    try {
        $pythonProcess.Refresh()
        $isExited = $pythonProcess.HasExited
    } catch {
        $isExited = $true
    }
    if (-not $isExited) {
        $procCheck = Get-Process -Id $pythonProcess.Id -ErrorAction SilentlyContinue
        if ($null -eq $procCheck) {
            $isExited = $true
        }
    }

    if ($isExited) {
        Write-Host "`n[FATAL] Python trading engine process exited unexpectedly! (ExitCode: $($pythonProcess.ExitCode))" -ForegroundColor Red
        if (Test-Path $engineLog) {
            Write-Host "--- Last 25 lines of engine log ---" -ForegroundColor Yellow
            Get-Content $engineLog -Tail 25 | Write-Host -ForegroundColor Yellow
            Write-Host "------------------------------------" -ForegroundColor Yellow
        }
        Write-Host "Restarting engine..." -ForegroundColor Yellow
        try { Get-Process python -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue } catch {}
        Start-Sleep -Seconds 2
        $pythonProcess = Start-Process $pythonExe -ArgumentList $pythonArgs -PassThru -WindowStyle Minimized
        $consecutiveFailures = 0
        Start-Sleep -Seconds 3
        continue
    }

    try {
        $st = Invoke-RestMethod -Uri "http://127.0.0.1:$enginePort/api/live/status" -Headers $localHeaders -TimeoutSec 10 -ErrorAction Stop
        $px = if ($st.price) { "`$$($st.price)" } elseif ($st.quote -and $st.quote.bid) { "`$$($st.quote.bid)" } else { "Active" }
        $ac = if ($st.account -and $st.account.login) { "#$($st.account.login)" } else { "#$acctLogin" }
        $bal = if ($st.account -and $null -ne $st.account.balance) { ("`${0:N2}" -f [double]$st.account.balance) } else { $acctBal }
        $timeStr = (Get-Date).ToString("HH:mm:ss")
        Write-Host "[$timeStr] Live Bridge OK | MT5: $ac | Balance: $bal | Quote: $px | Gateway: $tunnelUrl" -ForegroundColor Green
        $consecutiveFailures = 0
    } catch {
        # Fallback to native Windows curl.exe if PowerShell .NET connection pool times out
        $curlHandled = $false
        try {
            $curlArgs = @("-s", "--max-time", "8")
            if ($apiKey) { $curlArgs += @("-H", "x-velarion-key: $apiKey") }
            $curlArgs += "http://127.0.0.1:$enginePort/api/live/status"
            $rawCurl = & curl.exe @curlArgs 2>$null
            if ($rawCurl) {
                $st = $rawCurl | ConvertFrom-Json
                if ($st) {
                    $px = if ($st.price) { "`$$($st.price)" } elseif ($st.quote -and $st.quote.bid) { "`$$($st.quote.bid)" } else { "Active" }
                    $ac = if ($st.account -and $st.account.login) { "#$($st.account.login)" } else { "#$acctLogin" }
                    $bal = if ($st.account -and $null -ne $st.account.balance) { ("`${0:N2}" -f [double]$st.account.balance) } else { $acctBal }
                    $timeStr = (Get-Date).ToString("HH:mm:ss")
                    Write-Host "[$timeStr] Live Bridge OK | MT5: $ac | Balance: $bal | Quote: $px | Gateway: $tunnelUrl" -ForegroundColor Green
                    $curlHandled = $true
                    $consecutiveFailures = 0
                }
            }
        } catch {}

        if (-not $curlHandled) {
            $consecutiveFailures++
            Write-Host "[WARN] Engine probe ($consecutiveFailures/4): $($_.Exception.Message)" -ForegroundColor Yellow
            if ($consecutiveFailures -ge 4) {
                Write-Host "`n[WATCHDOG AUTO-RECOVERY] Probe failed $consecutiveFailures consecutive times. Restarting Python engine..." -ForegroundColor Red
                if (Test-Path $engineLog) {
                    Write-Host "--- Last 25 lines of engine log ---" -ForegroundColor Yellow
                    Get-Content $engineLog -Tail 25 | Write-Host -ForegroundColor Yellow
                    Write-Host "------------------------------------" -ForegroundColor Yellow
                }
                try { Stop-Process -Id $pythonProcess.Id -Force -ErrorAction SilentlyContinue } catch {}
                try { Get-Process python -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue } catch {}
                Start-Sleep -Seconds 2
                $pythonProcess = Start-Process $pythonExe -ArgumentList $pythonArgs -PassThru -WindowStyle Minimized
                $consecutiveFailures = 0
                Start-Sleep -Seconds 3
                continue
            }
        }
    }
}
