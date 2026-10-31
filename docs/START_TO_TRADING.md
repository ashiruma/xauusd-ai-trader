# Start-to-Trading Operator Guide

This guide describes the path from a clean checkout to a verified MT5 demo pilot. It keeps the engine in paper mode until the operator confirms the VPS terminal is logged into a demo account. The application does not distinguish demo from real MT5 accounts: `TRADING_MODE=LIVE` sends orders to whichever account is active in the terminal.

## System map

| Part | Runs where | Purpose |
|---|---|---|
| Velarion web app | Vercel or local development machine | User interface, authentication, account and admin flows |
| FastAPI engine | Windows VPS | Market data, strategies, risk checks, order execution, status API |
| MetaTrader 5 | Same Windows VPS as the engine | Broker session and XAUUSD order execution |
| HTTPS gateway | Windows VPS | Stable public HTTPS address routed to the engine on `127.0.0.1:8000` |

## 1. Start from a known checkout

On the VPS, use a dedicated project folder and a reviewed commit. Before updating it, check `git status`; do not deploy over uncommitted work. The bridge launch scripts currently perform automatic Git operations, so do not use them to update a working checkout.

Install 64-bit Python 3.10 or later, Git, and the JustMarkets MT5 terminal. Sign in to MT5 with a **demo** account and verify the server name in the terminal. Turn on Algo Trading only for the demo pilot.

## 2. Prepare the VPS environment

From the repository root, run the setup and preflight script:

```powershell
powershell -ExecutionPolicy Bypass -File deploy\vps\setup_vps.ps1
```

The script creates `.venv`, installs the VPS Python requirements, checks the MT5 Python bridge, and copies `deploy\vps\vps.env.example` to `.env` if `.env` does not exist. **Review `.env` before starting the API.** The current VPS example defaults to `LIVE`; change it to `TRADING_MODE=PAPER` and `DATA_MODE=PAPER_FEED` for the first start. Keep `API_HOST=127.0.0.1` and set a unique `VELARION_INTERNAL_API_KEY` using a secret manager or protected environment file. Do not commit `.env` or put broker passwords in scripts.

The setup script's MT5 preflight only confirms that the terminal bridge can initialize. It does not establish that the connected account is a demo account.

## 3. Run the API in paper mode

In a PowerShell window on the VPS, start the API bound to loopback and explicitly override any stale live settings:

```powershell
$env:TRADING_MODE = "PAPER"
$env:DATA_MODE = "PAPER_FEED"
$env:VELARION_VPS_AUTO_LIVE = "false"
$env:VELARION_PLATFORM_URL = "http://127.0.0.1:9"
& .\.venv\Scripts\python.exe -m uvicorn api.app:app --host 127.0.0.1 --port 8000
```

Keep this window open during the paper walkthrough. Confirm the dashboard reports PAPER mode, and review signals, risk decisions, and the trade journal. Stop the service with `Ctrl+C` when finished. The local heartbeat override keeps this paper session from reporting to the hosted platform.

## 4. Verify the MT5 demo path

Before enabling order execution, verify all of these in the VPS MT5 terminal and the account status panel:

1. The logged-in broker server is explicitly a JustMarkets **Demo** server.
2. The login shown in the panel matches the demo account you intended to use.
3. The selected broker symbol is the account's XAUUSD symbol (commonly `XAUUSD.m`).
4. Algo Trading is enabled in the terminal.
5. The engine reports the demo account connected and the emergency stop is clear.
6. The configured per-trade, daily-loss, drawdown, and open-position limits have been reviewed.

Only after those checks, switch the platform to LIVE execution for the demo account through its authenticated admin controls. In this application, LIVE means broker order execution; it does not mean the account is real-money. Keep the terminal logged into the demo account throughout the pilot. Review logs and broker history after every session. The production-readiness notes call for at least a 14-day forward demo pilot before considering a real-money deployment.

## 5. Install a permanent Cloudflare HTTPS gateway

A named Cloudflare Tunnel is the preferred persistent gateway for this Windows VPS. It needs a Cloudflare account and a domain managed in that account. A Quick Tunnel (`trycloudflare.com`) is temporary and is not the permanent production address.

1. In Cloudflare, create a remotely-managed tunnel named `velarion-vps`.
2. Add a **Published application** route using one canonical hostname. `api.velarion.co.ke` is already accepted by the web app; use it only if that DNS zone is managed in this Cloudflare account. Point the service to `http://127.0.0.1:8000`.
3. On the VPS, run the installer from an elevated PowerShell window:

   ```powershell
   powershell -ExecutionPolicy Bypass -File deploy\vps\setup_cloudflare_tunnel.ps1
   ```

   Enter the tunnel token at the hidden prompt on the VPS. Do not put it in Git, chat, or a command argument. The installer refuses to replace an existing `cloudflared` service/process; inspect the existing connector in Cloudflare before changing it.

4. Confirm the Cloudflare tunnel reports Healthy and its route reaches the local API. Configure the web app's server-side `TRADING_API_URL` / `VELARION_INTERNAL_API_KEY` to the chosen hostname and internal key.

The VPS needs outbound connectivity to Cloudflare on port 7844. The tunnel creates a public hostname route. Keep the engine bound to loopback, verify the VPS deployment has the internal API-key gate before publishing it, and do not open port 8000 to the internet. Cloudflare's tunnel token is sensitive: anyone with it can run a connector for that tunnel.

The Caddy script remains available for deployments that intentionally use a public-IP/DNS and firewall approach. The older manual names `gateway.velarionmarkets.com`, while the current application allows `api.velarion.co.ke`; choose one hostname and align Cloudflare, the web app, and bridge registration before launch.

## 6. Unattended operation is currently gated

Do not register the current live autostart helpers until their startup behavior is hardened and reviewed:

- `scripts\launch_vps_bridge.ps1` defaults `VELARION_VPS_AUTO_LIVE` to `true`, kills processes listening on port 8000, stashes local changes, pulls `origin/main`, binds Uvicorn to `0.0.0.0`, and requests a LIVE mode switch plus a live start.
- `deploy\vps\start_daemon.bat` also pulls from Git, clears port 8000, and defaults auto-live to `true`.
- `scripts\setup_vps.ps1` can register a scheduled task that runs `execution.live_trader` directly.
- `deploy\vps\install_autostart_task.ps1` starts `start_daemon.bat`, inheriting its live defaults.

These helpers can replace running processes, alter the checkout, and start order execution. They are not a safe unattended deployment path in their current form. Keep the API in a supervised session until a separate fail-closed service launcher is prepared.

## 7. Real-money release gate

The current code and deployment templates do not enforce a demo-only account. Do not change a terminal from demo to a real account while the engine is in LIVE mode. A real-money rollout needs an explicit operator decision after the demo pilot, verified risk limits, a tested emergency stop, reviewed credentials handling, and a deployment procedure that defaults to stopped or paper mode.

## Current checkout review

At the time this guide was added, the local `.env` selected `LIVE` / `LIVE_MT5`, the local machine had no MT5 terminal or engine listener, and the Caddy binary/configuration and scheduled task were absent. This is therefore a development checkout, not evidence that the VPS engine or gateway is running. See `docs/PRODUCTION_READINESS.md` and `docs/SECURITY_FINDINGS.md` for the project's recorded pilot and security findings; those reports are project notes, not a substitute for a fresh VPS preflight.
