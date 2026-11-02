@echo off
setlocal enabledelayedexpansion
title Velarion Markets - Live Trading Engine & Bridge Daemon

:: 0. Disable Windows Console QuickEdit mode
reg add HKCU\Console /v QuickEdit /t REG_DWORD /d 0 /f >nul 2>&1

cd /d "%~dp0..\.."

echo ======================================================================
echo   VELARION MARKETS - LIVE TRADING ENGINE & BRIDGE DAEMON
echo ======================================================================
echo Current Working Directory: %CD%
echo.

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%CD%\scripts\launch_vps_bridge.ps1"
if errorlevel 1 (
    echo.
    echo ======================================================================
    echo [ERROR] Live bridge stopped. Restarting in 5 seconds...
    echo ======================================================================
    timeout /t 5 /nobreak >nul
    "%~f0"
)
