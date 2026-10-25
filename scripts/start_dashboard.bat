@echo off
title Velarion XAUUSD - Telemetry and Risk Dashboard
cd /d "%~dp0\.."
echo ==============================================================
echo VELARION XAUUSD - TELEMETRY DASHBOARD (PORT 8000)
echo ==============================================================
python -m uvicorn api.app:app --host 0.0.0.0 --port 8000
pause
