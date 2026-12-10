# ==============================================================================
# Velarion XAUUSD - All-in-One VPS Live Bridge Launcher & Auto-Registrar
# ==============================================================================
# Usage on VPS:
#   powershell -ExecutionPolicy Bypass -File scripts\launch_vps_bridge.ps1
# Or 1-line execution:
#   irm https://www.velarion.co.ke/launch_vps_bridge.ps1 | iex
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
if (-not (Test-Path $root)) {
    New-Item -ItemType Directory -Path $root -Force | Out-Null
}
Set-Location $root
Write-Host "Workspace Root: $root" -ForegroundColor Gray

# Load environment keys from .env or vps.env if not set in process
$allowedEnvKeys = @(
    "VELARION_INTERNAL_API_KEY",
    "TRADING_API_KEY",
    "ADMIN_MASTER_SECRET",
    "VELARION_PLATFORM_URL",
    "VELARION_VPS_AUTO_LIVE",
    "VELARION_SKIP_CODE_SYNC",
    "ENGINE_PROFILE",
    "EMERGENCY_STOP",
    "RISK__MAX_OPEN_POSITIONS",
    "EXPECTED_ACCOUNT_MODE"
)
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
                $v = $matches[2].Trim().Trim('"').Trim("'")
                if ($k -in $allowedEnvKeys -and -not [Environment]::GetEnvironmentVariable($k, "Process")) {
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

# Fail-closed defaults: stay in PAPER with EMERGENCY_STOP=true unless operator explicitly enables VELARION_VPS_AUTO_LIVE=true in .env
if (-not $env:VELARION_VPS_AUTO_LIVE) {
    $env:VELARION_VPS_AUTO_LIVE = "false"
}
if ($env:VELARION_VPS_AUTO_LIVE -in @("true", "1", "TRUE")) {
    $env:AUTONOMOUS_EXECUTION = "true"
    $env:TRADING_MODE = "LIVE"
    $env:DATA_MODE = "LIVE_MT5"
    $env:EXECUTION_ENABLED = "true"
    if (-not $env:EMERGENCY_STOP) {
        $env:EMERGENCY_STOP = "false"
    }
} else {
    $env:AUTONOMOUS_EXECUTION = "false"
    $env:TRADING_MODE = "PAPER"
    $env:DATA_MODE = "PAPER_FEED"
    $env:EXECUTION_ENABLED = "false"
    $env:EMERGENCY_STOP = "true"
}
$env:AUTO_DETECT_MT5_ACCOUNT = "true"
if (-not $env:EXPECTED_ACCOUNT_MODE) {
    $env:EXPECTED_ACCOUNT_MODE = "DEMO"
}
if (-not $env:ENGINE_PROFILE) {
    $env:ENGINE_PROFILE = "OCT19_PROVEN"
}
if (-not $env:RISK__MAX_OPEN_POSITIONS) {
    $env:RISK__MAX_OPEN_POSITIONS = "5"
}
Remove-Item env:MT5__LOGIN -ErrorAction SilentlyContinue
Remove-Item env:MT5__SERVER -ErrorAction SilentlyContinue
Remove-Item env:MT5__PASSWORD -ErrorAction SilentlyContinue

$apiKey = if ($env:VELARION_INTERNAL_API_KEY) {
    $env:VELARION_INTERNAL_API_KEY
} elseif ($env:TRADING_API_KEY) {
    $env:TRADING_API_KEY
} elseif ($env:ADMIN_MASTER_SECRET) {
    $env:ADMIN_MASTER_SECRET
} else {
    ""
}
$localHeaders = @{}
if ($apiKey) {
    $localHeaders["x-velarion-key"] = $apiKey
} else {
    Write-Host "`n[WARNING] No VELARION_INTERNAL_API_KEY found in $root\.env!" -ForegroundColor Yellow
    Write-Host "          Protected endpoints (/api/live/status, /api/positions, /api/account/info) require" -ForegroundColor Yellow
    Write-Host "          the same VELARION_INTERNAL_API_KEY configured on Vercel (www.velarion.co.ke)." -ForegroundColor Yellow
    Write-Host "          To set it once on this VPS, run:" -ForegroundColor Yellow
    Write-Host "          Add-Content -Path `"$root\.env`" -Value `"VELARION_INTERNAL_API_KEY=<YOUR_KEY>`"" -ForegroundColor White
}

# 3. Stop stale Python processes & synchronize codebase safely
$enginePort = 8000
Write-Host "`n[1/4] Preparing Platform Engine on Port $enginePort (Profile: $($env:ENGINE_PROFILE), Max Open Trades: $($env:RISK__MAX_OPEN_POSITIONS))..." -ForegroundColor Yellow

Write-Host " -> Checking port $enginePort for workspace-owned engine listener..." -ForegroundColor Cyan
$staleListeners = Get-NetTCPConnection -LocalPort $enginePort -State Listen -ErrorAction SilentlyContinue
if ($staleListeners) {
    foreach ($conn in $staleListeners) {
        if ($conn.OwningProcess -gt 4) {
            $procInfo = Get-CimInstance Win32_Process -Filter "ProcessId = $($conn.OwningProcess)" -ErrorAction SilentlyContinue
            if ($procInfo -and $procInfo.CommandLine -and ($procInfo.CommandLine -match 'uvicorn|api\.app|run_vps_uvicorn' -or $procInfo.CommandLine -match [regex]::Escape($root))) {
                Write-Host " -> Stopping previous workspace engine process (PID $($conn.OwningProcess))..." -ForegroundColor Yellow
                Stop-Process -Id $conn.OwningProcess -Force -ErrorAction SilentlyContinue
            } else {
                Write-Host " -> [NOTICE] Port $enginePort is occupied by PID $($conn.OwningProcess); leaving unrelated process untouched." -ForegroundColor Yellow
            }
        }
    }
}
Start-Sleep -Seconds 1

# Purge compiled pyc caches to ensure modified modules load cleanly
Get-ChildItem -Path $root -Recurse -Filter "__pycache__" -Directory -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue

# Auto-sync latest engine package only with verified SHA-256 integrity header
if ($env:VELARION_SKIP_CODE_SYNC -notin @("1", "true", "TRUE")) {
    try {
        Write-Host " -> Checking platform engine bundle..." -ForegroundColor Cyan
        $zipPath = Join-Path $root "vps_update_dl.zip"
        if (-not $apiKey) {
            throw "VELARION_INTERNAL_API_KEY not configured for authenticated update fetch"
        }
        $dlHeaders = @{ "x-velarion-key" = $apiKey }
        $dlResp = Invoke-WebRequest -Uri "https://www.velarion.co.ke/api/admin/vps-update" -Headers $dlHeaders -OutFile $zipPath -PassThru -UseBasicParsing -TimeoutSec 20 -ErrorAction Stop
        $expectedSha = ($dlResp.Headers["X-Velarion-Archive-Sha256"] | Select-Object -First 1)
        if (-not $expectedSha) {
            throw "Missing X-Velarion-Archive-Sha256 header; refusing unverified archive"
        }
        $actualSha = (Get-FileHash -Path $zipPath -Algorithm SHA256).Hash.ToLower()
        if ($actualSha -ne $expectedSha.Trim().ToLower()) {
            throw "SHA-256 mismatch on update bundle; refusing extraction"
        }
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        $zipArch = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
        $remoteHasOct19 = $false
        foreach ($entry in $zipArch.Entries) {
            if ($entry.FullName -like "legacy_oct19/*") {
                $remoteHasOct19 = $true
                break
            }
        }
        $zipArch.Dispose()

        $localHasOct19 = Test-Path (Join-Path $root "legacy_oct19\__init__.py")
        if ($remoteHasOct19 -or (-not $localHasOct19)) {
            Expand-Archive -Path $zipPath -DestinationPath $root -Force
            Write-Host " -> [OK] Engine codebase synchronized (SHA-256 verified)." -ForegroundColor Green
        } else {
            Write-Host " -> [OK] Local workspace already has OCT19_PROVEN core (newer than remote bundle); preserving local files." -ForegroundColor Green
        }
        Remove-Item $zipPath -Force -ErrorAction SilentlyContinue
    } catch {
        Remove-Item $zipPath -Force -ErrorAction SilentlyContinue
        Write-Host " -> Code sync note: $($_.Exception.Message) (using local files)" -ForegroundColor Gray
    }
}

# 4. Resolve Python executable (.venv or system)
$pythonExe = "python"
if (Test-Path (Join-Path $root ".venv\Scripts\python.exe")) {
    $pythonExe = Join-Path $root ".venv\Scripts\python.exe"
}

# 5. Start Uvicorn on BOTH IPv4 (127.0.0.1:8000) and IPv6 ([::1]:8000) loopback
#    so Cloudflare Tunnel / Caddy succeed whether configured with localhost:8000 or 127.0.0.1:8000.
Write-Host "`n[2/4] Starting Python Trading Engine on 127.0.0.1:$enginePort and [::1]:$enginePort..." -ForegroundColor Yellow

$engineLog = Join-Path $root "data\engine.log"
$crashLog = Join-Path $root "data\engine_crash.log"
$dataDir = Join-Path $root "data"
if (-not (Test-Path $dataDir)) { New-Item -ItemType Directory -Path $dataDir -Force | Out-Null }

[Environment]::SetEnvironmentVariable("PYTHONUNBUFFERED", "1", "Process")
$dualLauncher = Join-Path $root "scripts\run_vps_uvicorn.py"
$pythonArgs = if (Test-Path $dualLauncher) {
    "-u `"$dualLauncher`" $enginePort"
} else {
    "-u -m uvicorn api.app:app --host 127.0.0.1 --port $enginePort --no-access-log --log-level warning --timeout-keep-alive 30"
}

$pythonProcess = Start-Process $pythonExe -ArgumentList $pythonArgs -WorkingDirectory $root -RedirectStandardError $crashLog -PassThru -WindowStyle Minimized
Write-Host " -> Python Uvicorn engine launched (PID: $($pythonProcess.Id)) on port $enginePort" -ForegroundColor Green

Start-Sleep -Seconds 2
if ($pythonProcess.HasExited) {
    Write-Host "`n[ERROR] Python engine exited immediately! Log details:" -ForegroundColor Red
    if (Test-Path $engineLog) { Get-Content $engineLog -Tail 30 | Write-Host -ForegroundColor Red }
    exit 1
}

# 6. Verify Engine Status locally (HTTP binds in <1s; allow background MT5 loop up to 8s to attach)
$liveStatus = $null
$mt5ProcessRunning = $null -ne (Get-Process terminal64 -ErrorAction SilentlyContinue)
$httpReadyAt = -1
for ($w = 0; $w -lt 25; $w++) {
    Start-Sleep -Seconds 1
    if ($pythonProcess.HasExited) {
        Write-Host "`n[ERROR] Python engine exited during initialization!" -ForegroundColor Red
        if (Test-Path $engineLog) { Get-Content $engineLog -Tail 30 | Write-Host -ForegroundColor Red }
        exit 1
    }
    $probe = $null
    try {
        if ($apiKey) {
            $probe = Invoke-RestMethod -Uri "http://127.0.0.1:$enginePort/api/live/status" -Method Get -Headers $localHeaders -TimeoutSec 3 -ErrorAction Stop
        }
    } catch {}
    if (-not $probe) {
        try {
            $probe = Invoke-RestMethod -Uri "http://127.0.0.1:$enginePort/api/status" -Method Get -TimeoutSec 3 -ErrorAction Stop
        } catch {}
    }
    if ($probe) {
        $liveStatus = $probe
        if ($httpReadyAt -lt 0) { $httpReadyAt = $w }
        $isMt5Attached = ($probe.mt5_connected -eq $true) -or ($probe.broker_connected -eq $true) -or ($probe.account -and $probe.account.login)
        if ($isMt5Attached -or (-not $mt5ProcessRunning) -or (($w - $httpReadyAt) -ge 8)) {
            break
        }
    }
}

if (-not $liveStatus) {
    Write-Host "`n[ERROR] Engine did not respond on 127.0.0.1:$enginePort within 25 seconds!" -ForegroundColor Red
    if (Test-Path $engineLog) { Get-Content $engineLog -Tail 30 | Write-Host -ForegroundColor Red }
    exit 1
}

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
$runLabel = if ($isRun) { "ACTIVE (LIVE)" } else { "STANDBY (WAITING FOR MT5)" }
Write-Host " -> Engine Verified: Account #$acctLogin | Mode: $verifiedMode | Balance: $acctBal | Execution: $runLabel" -ForegroundColor Green

# 7. Gateway Resolution: Verify dedicated api.velarion.co.ke FIRST, auto-fallback to Quick Tunnel if 502/offline
Write-Host "`n[3/4] Verifying Public HTTPS Gateway..." -ForegroundColor Yellow

$tunnelUrl = "https://api.velarion.co.ke"
$nonce = if ($liveStatus -and $liveStatus.bridge_nonce) { $liveStatus.bridge_nonce } else { $null }
$quickTunnelProcess = $null

# 7a. Start dedicated cloudflared Windows Service if installed
$cfService = Get-Service -Name "cloudflared" -ErrorAction SilentlyContinue
if ($cfService) {
    if ($cfService.Status -ne "Running") {
        Write-Host " -> Starting dedicated Cloudflare Service 'cloudflared'..." -ForegroundColor Cyan
        Start-Service -Name "cloudflared" -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 3
    } else {
        Write-Host " -> Dedicated Cloudflare Service 'cloudflared' is RUNNING." -ForegroundColor Green
    }
}

# 7b. Actually verify https://api.velarion.co.ke reaches THIS engine from the internet
$dedicatedOk = $false
$dedicatedErr = ""
for ($attempt = 1; $attempt -le 4; $attempt++) {
    try {
        $stCheck = Invoke-RestMethod -Uri "https://api.velarion.co.ke/api/status" -TimeoutSec 6 -ErrorAction Stop
        if ($stCheck -and $stCheck.app_name -eq "XAUUSD Quantitative Trading System") {
            # If we have a local nonce + apiKey, confirm api.velarion.co.ke is routed to THIS VPS instance
            if ($nonce -and $apiKey) {
                $lvCheck = Invoke-RestMethod -Uri "https://api.velarion.co.ke/api/live/status" -Headers $localHeaders -TimeoutSec 6 -ErrorAction Stop
                if ($lvCheck.bridge_nonce -eq $nonce) {
                    $dedicatedOk = $true
                    break
                } else {
                    $dedicatedErr = "api.velarion.co.ke responded, but its tunnel token is attached to a different machine"
                    break
                }
            } else {
                $dedicatedOk = $true
                break
            }
        }
    } catch {
        $dedicatedErr = $_.Exception.Message
        Start-Sleep -Seconds 1
    }
}

if ($dedicatedOk) {
    Write-Host " -> [OK] Dedicated gateway https://api.velarion.co.ke is LIVE and verified!" -ForegroundColor Green
    $tunnelUrl = "https://api.velarion.co.ke"
} else {
    Write-Host " -> [NOTICE] https://api.velarion.co.ke is not reaching this engine ($dedicatedErr)." -ForegroundColor Yellow
    Write-Host " -> Launching automatic Cloudflare Quick Tunnel so your VPS links immediately..." -ForegroundColor Cyan

    # Resolve or download cloudflared binary
    $cfBin = $null
    $candidates = @(
        (Join-Path $root "cloudflared.exe"),
        "C:\Program Files (x86)\cloudflared\cloudflared.exe",
        "C:\Program Files\cloudflared\cloudflared.exe"
    )
    foreach ($c in $candidates) {
        if (Test-Path $c) { $cfBin = $c; break }
    }
    if (-not $cfBin) {
        $cmdCf = Get-Command cloudflared -ErrorAction SilentlyContinue
        if ($cmdCf) { $cfBin = $cmdCf.Source }
    }
    if (-not $cfBin) {
        $cfBin = Join-Path $root "cloudflared.exe"
        Write-Host " -> Downloading official cloudflared binary to $cfBin..." -ForegroundColor Cyan
        Invoke-WebRequest -Uri "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe" -OutFile $cfBin -UseBasicParsing -TimeoutSec 60
    }

    # Stop ONLY stale temporary Quick Tunnels (--url); NEVER touch named/token tunnels for api.velarion.co.ke
    Get-CimInstance Win32_Process -Filter "Name = 'cloudflared.exe'" -ErrorAction SilentlyContinue | Where-Object {
        $_.CommandLine -and ($_.CommandLine -match '--url')
    } | ForEach-Object {
        Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
    }
    Start-Sleep -Seconds 1

    $tunnelLog = Join-Path $dataDir "tunnel.log"
    if (Test-Path $tunnelLog) { Remove-Item $tunnelLog -Force -ErrorAction SilentlyContinue }

    $quickTunnelProcess = Start-Process -FilePath $cfBin -ArgumentList "tunnel --url http://127.0.0.1:$enginePort --no-autoupdate" -RedirectStandardError $tunnelLog -PassThru -WindowStyle Minimized
    Write-Host " -> Quick Tunnel process started (PID: $($quickTunnelProcess.Id)). Waiting for public URL..." -ForegroundColor Cyan

    $foundQuickUrl = $null
    for ($i = 0; $i -lt 25; $i++) {
        Start-Sleep -Seconds 1
        if (Test-Path $tunnelLog) {
            $rawLog = Get-Content $tunnelLog -Raw -ErrorAction SilentlyContinue
            if ($rawLog -match '(https://[a-z0-9-]{4,80}\.trycloudflare\.com)') {
                $foundQuickUrl = $matches[1]
                break
            }
        }
    }

    if ($foundQuickUrl) {
        $tunnelUrl = $foundQuickUrl
        Write-Host " -> [OK] Live Quick Tunnel established: $tunnelUrl" -ForegroundColor Green
    } else {
        Write-Host " -> [ERROR] Could not obtain Quick Tunnel URL. Check $tunnelLog" -ForegroundColor Red
    }
}

# Persist active tunnel URL and sync with Python engine memory (used by 15s remote heartbeat)
[Environment]::SetEnvironmentVariable("VELARION_TUNNEL_URL", $tunnelUrl, "Process")
Set-Content -Path (Join-Path $dataDir "active_tunnel.txt") -Value $tunnelUrl -Encoding UTF8

if ($apiKey) {
    try {
        $setBody = @{ tunnel_url = $tunnelUrl } | ConvertTo-Json
        Invoke-RestMethod -Uri "http://127.0.0.1:$enginePort/api/admin/set-tunnel" -Method Post -Body $setBody -ContentType "application/json" -Headers $localHeaders -TimeoutSec 3 | Out-Null
        Write-Host " -> Synced active gateway ($tunnelUrl) with Python trading engine." -ForegroundColor Green
    } catch {}
}

# 8. Register active gateway with velarion.co.ke
Write-Host "`n[4/4] Registering active gateway with www.velarion.co.ke..." -ForegroundColor Yellow
try {
    $regHeaders = @{}
    if ($apiKey) { $regHeaders["x-velarion-key"] = $apiKey }
    $bodyObj = @{
        tunnelUrl = $tunnelUrl
        accountLogin = "$acctLogin"
    }
    if ($nonce) { $bodyObj["bridgeNonce"] = $nonce }
    $body = $bodyObj | ConvertTo-Json
    $response = Invoke-RestMethod -Uri "https://www.velarion.co.ke/api/bridge/register" -Method Post -Body $body -ContentType "application/json" -Headers $regHeaders -TimeoutSec 10 -ErrorAction Stop
    if ($response.success) {
        Write-Host " -> [OK] www.velarion.co.ke registered $tunnelUrl!" -ForegroundColor Green
    } else {
        Write-Host " -> [WARN] Registration response: $($response | ConvertTo-Json -Compress)" -ForegroundColor Yellow
    }
} catch {
    Write-Host " -> [WARN] Registration call returned: $($_.Exception.Message)" -ForegroundColor Yellow
}

Write-Host "`n======================================================================" -ForegroundColor Green
Write-Host " VELARION LIVE VPS BRIDGE ACTIVE" -ForegroundColor Green
Write-Host " Active Gateway: $tunnelUrl" -ForegroundColor Cyan
Write-Host " Engine Profile: $($env:ENGINE_PROFILE) (Max Concurrent Trades: $($env:RISK__MAX_OPEN_POSITIONS))" -ForegroundColor Cyan
Write-Host " Account: #$acctLogin ($verifiedMode) | Balance: $acctBal | Mode: $runLabel" -ForegroundColor Cyan
Write-Host "======================================================================" -ForegroundColor Green

Write-Host "`n----------------------------------------------------------------------" -ForegroundColor Cyan
Write-Host " OPEN THIS LINK ONCE IN YOUR BROWSER TO LOCK THE BRIDGE:" -ForegroundColor Yellow
Write-Host " Control Desk: https://www.velarion.co.ke/control?tunnel=$tunnelUrl" -ForegroundColor White
Write-Host " Live Terminal: https://www.velarion.co.ke/terminal?tunnel=$tunnelUrl" -ForegroundColor White
Write-Host "----------------------------------------------------------------------" -ForegroundColor Cyan

Write-Host "`n======================================================================" -ForegroundColor Yellow
Write-Host " IMPORTANT: Ensure MetaTrader 5 is logged in and ALGO TRADING is GREEN!" -ForegroundColor Yellow
Write-Host " Keep this window open. Streaming real-time telemetry (Ctrl+C to stop)..." -ForegroundColor Cyan
Write-Host "======================================================================" -ForegroundColor Yellow

$consecutiveFailures = 0
$mt5ExePath = $null
try {
    $runningTerm = Get-Process terminal64 -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($runningTerm -and $runningTerm.Path) { $mt5ExePath = $runningTerm.Path }
} catch {}

while ($true) {
    try {
        Start-Sleep -Seconds 6

        # 0. Revive MetaTrader 5 terminal64.exe if closed unexpectedly
        if ($mt5ExePath -and (Test-Path $mt5ExePath)) {
            $mt5Alive = Get-Process terminal64 -ErrorAction SilentlyContinue
            if ($null -eq $mt5Alive) {
                try {
                    Write-Host "[WATCHDOG] MetaTrader 5 terminal closed; relaunching $mt5ExePath..." -ForegroundColor Yellow
                    Start-Process -FilePath $mt5ExePath -WindowStyle Minimized -ErrorAction SilentlyContinue | Out-Null
                    Start-Sleep -Seconds 4
                } catch {}
            }
        }

        # 1. Check if Python process unexpectedly terminated
        $isExited = $false
        try {
            $pythonProcess.Refresh()
            $isExited = $pythonProcess.HasExited
        } catch {
            $isExited = $true
        }
        if (-not $isExited) {
            $procCheck = Get-Process -Id $pythonProcess.Id -ErrorAction SilentlyContinue
            if ($null -eq $procCheck) { $isExited = $true }
        }

        if ($isExited) {
            if (-not $fatalCrashCount) { $fatalCrashCount = 0 }
            $fatalCrashCount++
            try { Write-Host "`n[FATAL] Python trading engine exited unexpectedly! (Attempt #$fatalCrashCount)" -ForegroundColor Red } catch {}
            if (Test-Path $crashLog) {
                try {
                    $recentCrash = Get-Content $crashLog -Tail 15 -ErrorAction SilentlyContinue
                    if ($recentCrash) {
                        Write-Host "--- Python Crash Stderr ($crashLog) ---" -ForegroundColor Yellow
                        $recentCrash | Write-Host -ForegroundColor Red
                        Write-Host "---------------------------------------" -ForegroundColor Yellow
                    }
                } catch {}
            }
            # Terminate stale workspace-owned listeners on enginePort before restarting
            try {
                $staleListeners = Get-NetTCPConnection -LocalPort $enginePort -State Listen -ErrorAction SilentlyContinue
                if ($staleListeners) {
                    foreach ($conn in $staleListeners) {
                        if ($conn.OwningProcess -gt 4) {
                            $procInfo = Get-CimInstance Win32_Process -Filter "ProcessId = $($conn.OwningProcess)" -ErrorAction SilentlyContinue
                            if ($procInfo -and $procInfo.CommandLine -and ($procInfo.CommandLine -match 'uvicorn|api\.app|run_vps_uvicorn' -or $procInfo.CommandLine -match [regex]::Escape($root))) {
                                Write-Host " -> Terminating stale engine process (PID $($conn.OwningProcess)) holding port $enginePort..." -ForegroundColor Yellow
                                Stop-Process -Id $conn.OwningProcess -Force -ErrorAction SilentlyContinue
                            }
                        }
                    }
                }
            } catch {}
            $restartWait = if ($fatalCrashCount -gt 3) { 10 } else { 2 }
            if ($fatalCrashCount -gt 3) {
                Write-Host " -> Repeated crashes detected. Pausing ${restartWait}s before restart attempt..." -ForegroundColor Yellow
            }
            Start-Sleep -Seconds $restartWait
            $pythonProcess = Start-Process $pythonExe -ArgumentList $pythonArgs -WorkingDirectory $root -RedirectStandardError $crashLog -PassThru -WindowStyle Minimized
            $consecutiveFailures = 0
            Start-Sleep -Seconds 4
            continue
        } else {
            $fatalCrashCount = 0
        }

        # 2. Ensure cloudflared service stays running if installed
        if ($cfService) {
            try {
                $svcNow = Get-Service -Name "cloudflared" -ErrorAction SilentlyContinue
                if ($svcNow -and $svcNow.Status -ne "Running") {
                    Start-Service -Name "cloudflared" -ErrorAction SilentlyContinue
                }
            } catch {}
        }

        # 3. If running a Quick Tunnel process, revive it if it died
        if ($null -ne $quickTunnelProcess) {
            $cfDead = $false
            try {
                $quickTunnelProcess.Refresh()
                $cfDead = $quickTunnelProcess.HasExited
            } catch { $cfDead = $true }
            if ($cfDead -and $cfBin -and (Test-Path $cfBin)) {
                try { Write-Host "[WARN] Quick Tunnel process exited. Restarting cloudflared..." -ForegroundColor Yellow } catch {}
                $tunnelLog = Join-Path $dataDir "tunnel.log"
                if (Test-Path $tunnelLog) { Remove-Item $tunnelLog -Force -ErrorAction SilentlyContinue }
                $quickTunnelProcess = Start-Process -FilePath $cfBin -ArgumentList "tunnel --url http://127.0.0.1:$enginePort --no-autoupdate" -RedirectStandardError $tunnelLog -PassThru -WindowStyle Minimized
                for ($i = 0; $i -lt 20; $i++) {
                    Start-Sleep -Seconds 1
                    if (Test-Path $tunnelLog) {
                        $rawLog = Get-Content $tunnelLog -Raw -ErrorAction SilentlyContinue
                        if ($rawLog -match '(https://[a-z0-9-]{4,80}\.trycloudflare\.com)') {
                            $tunnelUrl = $matches[1]
                            Set-Content -Path (Join-Path $dataDir "active_tunnel.txt") -Value $tunnelUrl -Encoding UTF8
                            if ($apiKey) {
                                try {
                                    $setBody = @{ tunnel_url = $tunnelUrl } | ConvertTo-Json
                                    Invoke-RestMethod -Uri "http://127.0.0.1:$enginePort/api/admin/set-tunnel" -Method Post -Body $setBody -ContentType "application/json" -Headers $localHeaders -TimeoutSec 3 | Out-Null
                                } catch {}
                            }
                            try {
                                $regHeaders = @{}
                                if ($apiKey) { $regHeaders["x-velarion-key"] = $apiKey }
                                $regBody = @{ tunnelUrl = $tunnelUrl; accountLogin = "$acctLogin" } | ConvertTo-Json
                                Invoke-RestMethod -Uri "https://www.velarion.co.ke/api/bridge/register" -Method Post -Body $regBody -ContentType "application/json" -Headers $regHeaders -TimeoutSec 8 | Out-Null
                            } catch {}
                            break
                        }
                    }
                }
            }
        }

        # 4. Probe local engine using lightweight /api/live/status or /health (tolerates up to 36s of host CPU spikes)
        $st = $null
        try {
            if ($apiKey) {
                $st = Invoke-RestMethod -Uri "http://127.0.0.1:$enginePort/api/live/status" -Headers $localHeaders -TimeoutSec 6 -ErrorAction Stop
            } else {
                $st = Invoke-RestMethod -Uri "http://127.0.0.1:$enginePort/health" -TimeoutSec 6 -ErrorAction Stop
            }
        } catch {
            try {
                $st = Invoke-RestMethod -Uri "http://127.0.0.1:$enginePort/health" -TimeoutSec 5 -ErrorAction Stop
            } catch {}
        }

        if ($st) {
            $px = if ($st.price) { "`$$($st.price)" } elseif ($st.quote -and $st.quote.bid) { "`$$($st.quote.bid)" } else { "Active" }
            $ac = if ($st.account -and $st.account.login) { "#$($st.account.login)" } else { "#$acctLogin" }
            $bal = if ($st.account -and $null -ne $st.account.balance) { ("`${0:N2}" -f [double]$st.account.balance) } else { $acctBal }
            $timeStr = (Get-Date).ToString("HH:mm:ss")
            try { Write-Host "[$timeStr] Live Bridge OK | MT5: $ac | Balance: $bal | Feed: $px | Gateway: $tunnelUrl" -ForegroundColor Green } catch {}
            $consecutiveFailures = 0
        } else {
            $consecutiveFailures++
            try { Write-Host "[WARN] Engine probe delayed ($consecutiveFailures/6)" -ForegroundColor Yellow } catch {}
            if ($consecutiveFailures -ge 6) {
                try { Write-Host "`n[WATCHDOG AUTO-RECOVERY] Probe failed 6 consecutive times. Restarting owned Python engine..." -ForegroundColor Red } catch {}
                try { Stop-Process -Id $pythonProcess.Id -Force -ErrorAction SilentlyContinue } catch {}
                Start-Sleep -Seconds 2
                $pythonProcess = Start-Process $pythonExe -ArgumentList $pythonArgs -PassThru -WindowStyle Minimized
                $consecutiveFailures = 0
                Start-Sleep -Seconds 4
            }
        }
    } catch {
        Start-Sleep -Seconds 3
    }
}
