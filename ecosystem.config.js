/**
 * PM2 Ecosystem Configuration for Velarion Markets XAUUSD Autonomous Trading System.
 * Configured for continuous unattended execution on Windows VPS.
 * 
 * Note for Windows:
 * MetaTrader 5 Win32 Named Pipes require an interactive user session.
 * Run PM2 within the logged-in operator session (e.g. `pm2 start ecosystem.config.js`).
 */

module.exports = {
  apps: [
    {
      name: "velarion-trading-daemon",
      script: "scripts/run_vps_uvicorn.py",
      interpreter: "python",
      autorestart: true,
      restart_delay: 5000,
      watch: false,
      max_restarts: 50,
      min_uptime: "10s",
      kill_timeout: 5000,
      env: {
        VELARION_VPS_AUTO_LIVE: "true",
        AUTONOMOUS_EXECUTION: "true",
        TRADING_MODE: "LIVE",
        DATA_MODE: "LIVE_MT5",
        EXECUTION_ENABLED: "true",
        EMERGENCY_STOP: "false",
        ENGINE_PROFILE: "OCT19_PROVEN",
        RISK__MAX_OPEN_POSITIONS: "5",
        AUTO_DETECT_MT5_ACCOUNT: "true"
      }
    }
  ]
};
