@echo off
title Velarion XAUUSD - Live Cloud Bridge Launcher
cd /d "%~dp0\.."

echo ==============================================================
echo VELARION XAUUSD - STARTING 24/7 LIVE ENGINE AND TUNNEL BRIDGE
echo ==============================================================

echo [1/3] Clearing any stuck processes on Port 8000...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :8000 ^| findstr LISTENING') do (
    taskkill /f /pid %%a >nul 2>&1
)

echo [2/3] Starting Python Trading Engine on Port 8000...
start "Velarion Engine (Port 8000)" cmd /k "title Velarion Engine (Port 8000) && python -m uvicorn api.app:app --host 0.0.0.0 --port 8000"

timeout /t 3 /nobreak >nul

echo [3/3] Starting Cloudflare Encrypted Tunnel...
if not exist "cloudflared.exe" (
    echo Downloading cloudflared.exe...
    powershell -Command "Invoke-WebRequest -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile 'cloudflared.exe'"
)

start "Velarion Cloudflare Tunnel" cmd /k "title Velarion Cloudflare Tunnel && cloudflared.exe tunnel --url http://localhost:8000"

echo.
echo ==============================================================
echo Done! Both services are now running in separate windows.
echo 1. Keep both windows open.
echo 2. In the 'Velarion Cloudflare Tunnel' window, copy the URL.
echo ==============================================================
echo.
pause
