@echo off
echo ===================================================
echo Removing local Cloudflare replica from this PC...
echo ===================================================

echo [1/3] Stopping Cloudflared service...
net stop Cloudflared

echo [2/3] Deleting Cloudflared service from startup...
sc delete Cloudflared

echo [3/3] Terminating any lingering cloudflared processes...
taskkill /F /IM cloudflared.exe >nul 2>&1

echo.
echo ===================================================
echo SUCCESS: Local Cloudflared replica stopped and removed!
echo Traffic for api.velarion.co.ke will now route 100%% to your AWS VPS.
echo ===================================================
pause
