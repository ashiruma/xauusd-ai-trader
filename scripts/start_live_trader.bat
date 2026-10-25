@echo off
title Velarion XAUUSD - Live 24/7 Trading Engine
cd /d "%~dp0\.."
echo ==============================================================
echo VELARION XAUUSD - AUTONOMOUS TRADING ENGINE (24/7 LIVE)
echo ==============================================================
python -m execution.live_trader
pause
