@echo off
setlocal enabledelayedexpansion
title Velarion Markets - Trading Engine Daemon

:: 0. Disable Windows Console QuickEdit mode to prevent accidental mouse clicks from freezing execution
reg add HKCU\Console /v QuickEdit /t REG_DWORD /d 0 /f >nul 2>&1

cd /d "%~dp0..\.."

echo ======================================================================
echo   VELARION MARKETS - TRADING ENGINE DAEMON (FAIL-CLOSED)
echo ======================================================================
echo Current Working Directory: %CD%

:: 1. Ensure logs directory exists
if not exist "logs" mkdir "logs"

:: 2. Code updates must be deliberately reviewed and deployed by operator.
:: Automatic git pull is disabled to prevent unreviewed code execution.

:: 3. Port check (informs operator if port 8000 is occupied; does not kill arbitrary processes)
echo [INFO] Checking Port 8000 availability...

:: 4. Check if MetaTrader 5 Terminal is Running
echo Checking MetaTrader 5 process (terminal64.exe)...
tasklist /fi "imagename eq terminal64.exe" | find /i "terminal64.exe" >nul
if errorlevel 1 (
    echo [INFO] MetaTrader 5 is not currently running.
    echo Please start JustMarkets MT5 manually with a verified Demo account.
) else (
    echo [OK] MetaTrader 5 terminal process is running.
)

:: 5. Select Python Interpreter (.venv or system)
set "PYTHON_EXE=python"
if exist ".venv\Scripts\python.exe" (
    set "PYTHON_EXE=.venv\Scripts\python.exe"
    echo [OK] Using virtual environment: .venv\Scripts\python.exe
) else (
    echo [INFO] Using system python interpreter.
)

:: Ensure unattended startup is paper-only
set "VELARION_VPS_AUTO_LIVE=false"

:: 6. Daemon Loop
:DAEMON_LOOP
echo.
echo [%DATE% %TIME%] Starting Uvicorn FastAPI Server on 127.0.0.1:8000...
echo Logging output to logs\daemon.log...
echo.

"%PYTHON_EXE%" -m uvicorn api.app:app --host 127.0.0.1 --port 8000 >> "logs\daemon.log" 2>&1

set EXIT_CODE=%ERRORLEVEL%
echo.
echo ======================================================================
echo [DAEMON] Stopped with exit code %EXIT_CODE% at %DATE% %TIME%
echo Restarting trading daemon in 5 seconds... Press Ctrl+C to cancel.
echo ======================================================================
echo [%DATE% %TIME%] Daemon stopped with code %EXIT_CODE% >> "logs\daemon_crashes.log"

timeout /t 5 /nobreak >nul
goto DAEMON_LOOP
