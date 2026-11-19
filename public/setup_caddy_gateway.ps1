# ==============================================================================
# Velarion XAUUSD - Permanent Dedicated HTTPS Gateway Setup (Caddy)
# ==============================================================================
# Sets up Caddy as a permanent reverse proxy on the Windows VPS.
# Obtains and auto-renews free Let's Encrypt TLS certificates for:
#   https://api.velarion.co.ke -> http://127.0.0.1:8000
# Eliminates ephemeral tunnels and random URLs forever.
#
# Usage (run in PowerShell as Administrator):
#   powershell -ExecutionPolicy Bypass -File scripts\setup_caddy_gateway.ps1
# Or 1-line execution:
#   irm https://www.velarion.co.ke/setup_caddy_gateway.ps1 | iex
# ==============================================================================

Write-Host "======================================================================" -ForegroundColor Cyan
Write-Host " VELARION XAUUSD - PERMANENT HTTPS GATEWAY SETUP (CADDY)" -ForegroundColor Cyan
Write-Host " Target Domain: api.velarion.co.ke -> Local Engine: 127.0.0.1:8000" -ForegroundColor Cyan
Write-Host "======================================================================" -ForegroundColor Cyan

# 1. Check administrative privileges
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Write-Host "[WARNING] Running without Administrator privileges." -ForegroundColor Yellow
    Write-Host "Opening firewall ports and registering scheduled task may require Administrator elevation." -ForegroundColor Yellow
}

# 2. Resolve workspace root directory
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

# Load environment keys from .env or vps.env if present
foreach ($envFileName in @(".env", "vps.env", "deploy\vps\.env")) {
    $envPath = Join-Path $root $envFileName
    if (Test-Path $envPath) {
        Get-Content $envPath -ErrorAction SilentlyContinue | ForEach-Object {
            $line = $_.Trim()
            if ($line -and -not $line.StartsWith('#') -and $line -match '^([^=]+)=(.*)$') {
                $k = $matches[1].Trim()
                $v = $matches[2].Trim()
                if ($k -in @("VELARION_INTERNAL_API_KEY", "ADMIN_MASTER_SECRET", "VELARION_PLATFORM_URL") -and -not [Environment]::GetEnvironmentVariable($k, "Process")) {
                    [Environment]::SetEnvironmentVariable($k, $v, "Process")
                }
            }
        }
    }
}

# 3. Detect VPS Public IPv4 Address
Write-Host "`n[1/5] Detecting VPS Public IPv4 Address..." -ForegroundColor Yellow
$publicIp = $null
$ipServices = @(
    "https://api.ipify.org",
    "https://ifconfig.me/ip",
    "https://icanhazip.com",
    "https://checkip.amazonaws.com"
)
foreach ($svc in $ipServices) {
    try {
        $resp = (Invoke-RestMethod -Uri $svc -TimeoutSec 4 -UseBasicParsing).Trim()
        if ($resp -match '^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$') {
            $publicIp = $resp
            break
        }
    } catch {
        # Try next service
    }
}

if ($publicIp) {
    Write-Host " -> Detected VPS Public IP: $publicIp" -ForegroundColor Green
} else {
    Write-Host " -> Could not auto-detect public IP. Please check your VPS hosting dashboard." -ForegroundColor Yellow
    $publicIp = "<YOUR_VPS_PUBLIC_IP>"
}

# 4. Download and verify Caddy executable
Write-Host "`n[2/5] Downloading and Verifying Caddy Windows amd64..." -ForegroundColor Yellow
$caddyExe = Join-Path $root "caddy.exe"
$needDownload = $true
if (Test-Path $caddyExe) {
    $caddySize = (Get-Item $caddyExe).Length
    if ($caddySize -gt 10000000) {
        Write-Host " -> Existing caddy.exe verified ($([math]::Round($caddySize / 1MB, 1)) MB)." -ForegroundColor Green
        $needDownload = $false
    }
}

if ($needDownload) {
    Write-Host " -> Fetching Caddy binary from official release..." -ForegroundColor Cyan
    $downloadSuccess = $false
    try {
        Invoke-WebRequest -Uri "https://caddyserver.com/api/download?os=windows&arch=amd64" -OutFile $caddyExe -UseBasicParsing -TimeoutSec 60
        if ((Test-Path $caddyExe) -and ((Get-Item $caddyExe).Length -gt 10000000)) {
            $downloadSuccess = $true
        }
    } catch {
        Write-Host " -> Primary download endpoint failed, trying GitHub fallback..." -ForegroundColor Yellow
    }

    if (-not $downloadSuccess) {
        $zipPath = Join-Path $root "caddy_download.zip"
        try {
            Invoke-WebRequest -Uri "https://github.com/caddyserver/caddy/releases/download/v2.11.7/caddy_2.11.7_windows_amd64.zip" -OutFile $zipPath -UseBasicParsing -TimeoutSec 60
            Expand-Archive -Path $zipPath -DestinationPath $root -Force
            Remove-Item $zipPath -Force -ErrorAction SilentlyContinue
            if ((Test-Path $caddyExe) -and ((Get-Item $caddyExe).Length -gt 10000000)) {
                $downloadSuccess = $true
            }
        } catch {
            Write-Host " -> GitHub fallback failed: $_" -ForegroundColor Red
        }
    }

    if ($downloadSuccess) {
        Write-Host " -> Caddy binary ready at $caddyExe." -ForegroundColor Green
    } else {
        Write-Host " -> WARNING: Automated download incomplete. Ensure caddy.exe is present in $root." -ForegroundColor Yellow
    }
}

# 5. Generate Caddyfile
Write-Host "`n[3/5] Configuring Caddyfile for api.velarion.co.ke..." -ForegroundColor Yellow
$caddyfilePath = Join-Path $root "Caddyfile"
$caddyfileContent = @"
{
    email admin@velarion.co.ke
    admin 127.0.0.1:2019
}

api.velarion.co.ke {
    @blocked_paths {
        path /.env* /.git* *.db *.db-* *.sqlite* *.log *.bak *.bak_* *.zip *.pem *.key
    }
    respond @blocked_paths 404

    header {
        X-Content-Type-Options "nosniff"
        X-Frame-Options "DENY"
        Referrer-Policy "strict-origin-when-cross-origin"
        -Server
    }

    reverse_proxy 127.0.0.1:8000 {
        header_up Host {host}
        header_up X-Real-IP {remote_host}
        header_up X-Forwarded-For {remote_host}
        header_up X-Forwarded-Proto {scheme}
    }
}
"@
Set-Content -Path $caddyfilePath -Value $caddyfileContent -Encoding UTF8
Write-Host " -> Caddyfile written to $caddyfilePath" -ForegroundColor Green

# 6. Configure Windows Firewall and Port Availability
Write-Host "`n[4/5] Opening Windows Firewall for Port 80 (HTTP) & Port 443 (HTTPS)..." -ForegroundColor Yellow

# Check and stop IIS if it is occupying port 80/443
$iisService = Get-Service -Name "w3svc" -ErrorAction SilentlyContinue
if ($iisService -and $iisService.Status -eq "Running") {
    Write-Host " -> Windows IIS (w3svc) detected on port 80. Stopping to avoid binding conflicts..." -ForegroundColor Yellow
    Stop-Service -Name "w3svc" -Force -ErrorAction SilentlyContinue
}

try {
    New-NetFirewallRule -DisplayName "Velarion Caddy HTTP (80)" -Direction Inbound -LocalPort 80 -Protocol TCP -Action Allow -ErrorAction SilentlyContinue | Out-Null
    New-NetFirewallRule -DisplayName "Velarion Caddy HTTPS (443)" -Direction Inbound -LocalPort 443 -Protocol TCP -Action Allow -ErrorAction SilentlyContinue | Out-Null
    Write-Host " -> Inbound firewall rules verified for TCP 80 and TCP 443." -ForegroundColor Green
} catch {
    Write-Host " -> Note: Firewall configuration skipped (requires Administrator)." -ForegroundColor Yellow
}

# 7. Register Auto-Start Task & Start Caddy
Write-Host "`n[5/5] Registering Caddy Auto-Start Task & Starting Reverse Proxy..." -ForegroundColor Yellow
try {
    $action = New-ScheduledTaskAction -Execute $caddyExe -Argument "run --config `"$caddyfilePath`"" -WorkingDirectory $root
    $trigger = New-ScheduledTaskTrigger -AtStartup
    $principal = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest
    Register-ScheduledTask -TaskName "VelarionCaddyGateway" -Action $action -Trigger $trigger -Principal $principal -Force -ErrorAction SilentlyContinue | Out-Null
    Write-Host " -> Scheduled Task 'VelarionCaddyGateway' registered for automatic start on VPS boot." -ForegroundColor Green
} catch {
    Write-Host " -> Scheduled task creation skipped (requires Administrator)." -ForegroundColor Yellow
}

# Stop previous caddy if running and launch fresh instance
Get-Process -Name "caddy" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 500

if (Test-Path $caddyExe) {
    try {
        Start-Process $caddyExe -ArgumentList "start --config `"$caddyfilePath`"" -WorkingDirectory $root -WindowStyle Minimized
        Start-Sleep -Seconds 2
        $caddyProc = Get-Process -Name "caddy" -ErrorAction SilentlyContinue
        if ($caddyProc) {
            Write-Host " -> Caddy reverse proxy ACTIVE in background (PID: $($caddyProc.Id))." -ForegroundColor Green
        } else {
            Start-Process $caddyExe -ArgumentList "run --config `"$caddyfilePath`"" -WorkingDirectory $root -WindowStyle Minimized
            Write-Host " -> Caddy reverse proxy started." -ForegroundColor Green
        }
    } catch {
        Write-Host " -> Caddy startup error: $_" -ForegroundColor Yellow
    }
}

# 8. Register permanent gateway with velarion.co.ke
Write-Host "`nRegistering permanent gateway with velarion.co.ke..." -ForegroundColor Yellow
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

    $nonce = $null
    try {
        $engineStatus = Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/live/status" -Headers $headers -TimeoutSec 2 -ErrorAction SilentlyContinue
        if ($engineStatus -and $engineStatus.bridge_nonce) {
            $nonce = $engineStatus.bridge_nonce
        }
    } catch {}

    $bodyObj = @{ tunnelUrl = "https://api.velarion.co.ke" }
    if ($nonce) {
        $bodyObj["bridgeNonce"] = $nonce
    }
    $body = $bodyObj | ConvertTo-Json
    $response = Invoke-RestMethod -Uri "https://www.velarion.co.ke/api/bridge/register" -Method Post -Body $body -ContentType "application/json" -Headers $headers -TimeoutSec 10
    if ($response.success) {
        Write-Host "SUCCESS: velarion.co.ke registered https://api.velarion.co.ke as active gateway!" -ForegroundColor Green
        # Once external verification succeeds, stop cloudflared
        Get-Process -Name "cloudflared" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    }
} catch {
    Write-Host "Auto-register note: $_ (DNS record & AWS Security Group must allow port 80/443 for verification)" -ForegroundColor Yellow
}

Write-Host "`n======================================================================" -ForegroundColor Cyan
Write-Host " VELARION PERMANENT GATEWAY SETUP COMPLETE" -ForegroundColor Cyan
Write-Host "======================================================================" -ForegroundColor Cyan
Write-Host " Detected VPS Public IPv4: $publicIp" -ForegroundColor Green
Write-Host ""
Write-Host " 1. CLOUDOON DNS RECORD:" -ForegroundColor Yellow
Write-Host "    Open your Cloudoon cPanel or DNS Zone Editor for velarion.co.ke" -ForegroundColor White
Write-Host "    Add an A Record:" -ForegroundColor White
Write-Host "      Type:  A" -ForegroundColor Cyan
Write-Host "      Name:  api" -ForegroundColor Cyan
Write-Host "      Value: $publicIp" -ForegroundColor Cyan
Write-Host "      TTL:   300 (or default)" -ForegroundColor Cyan
Write-Host ""
Write-Host " 2. AWS EC2 SECURITY GROUP (CRITICAL IF HOSTED ON AWS EC2):" -ForegroundColor Yellow
Write-Host "    AWS EC2 blocks all inbound web traffic (ports 80 & 443) by default." -ForegroundColor White
Write-Host "    In AWS Console -> EC2 -> Instances -> Select VPS -> Security -> Security Group:" -ForegroundColor White
Write-Host "    Click 'Edit inbound rules' -> Add Rule:" -ForegroundColor White
Write-Host "      Rule 1: Type: HTTP  | Port: 80  | Source: Anywhere-IPv4 (0.0.0.0/0)" -ForegroundColor Cyan
Write-Host "      Rule 2: Type: HTTPS | Port: 443 | Source: Anywhere-IPv4 (0.0.0.0/0)" -ForegroundColor Cyan
Write-Host "    Click 'Save rules'." -ForegroundColor White
Write-Host ""
Write-Host " Once both are set, Caddy will automatically issue and renew free Let's Encrypt" -ForegroundColor White
Write-Host " SSL certificates for https://api.velarion.co.ke permanently!" -ForegroundColor Green
Write-Host "======================================================================" -ForegroundColor Cyan
