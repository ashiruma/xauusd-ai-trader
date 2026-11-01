# Start-to-Trading Operator Guide

This guide describes the path from a clean checkout to a verified MT5 demo pilot. It keeps the engine in paper mode until the operator explicitly confirms the VPS terminal is logged into a verified demo account. The application strictly inspects broker metadata (`acc.trade_mode`); it defaults to `EXPECTED_ACCOUNT_MODE=DEMO` and refuses live startup and order submission when the account mode is unknown or does not match the configured expectation.

## System map

| Part | Runs where | Purpose |
|---|---|---|
| Velarion web app | Vercel or local development machine | User interface, authentication, account and admin flows |
| FastAPI engine | Windows VPS | Market data, strategies, risk checks, order execution, status API |
| MetaTrader 5 | Same Windows VPS as the engine | Broker session and XAUUSD order execution |
| HTTPS gateway | Windows VPS | Stable public HTTPS address routed to the engine on `127.0.0.1:8000` |

## 1. Start from a known checkout

On the VPS, use a dedicated project folder and a reviewed commit. Before updating it, check `git status`; do not deploy over uncommitted work. The bridge launch scripts do not perform unreviewed Git pull operations or terminate arbitrary processes.

Install 64-bit Python 3.10 or later, Git, and the JustMarkets MT5 terminal. Sign in to MT5 with a **demo** account and verify the server name in the terminal. Turn on Algo Trading only for the demo pilot.

## 2. Prepare the VPS environment

From the repository root, run the setup and preflight script:

```powershell
powershell -ExecutionPolicy Bypass -File deploy\vps\setup_vps.ps1
```

The script creates `.venv`, installs the VPS Python requirements, checks the MT5 Python bridge, and copies `deploy\vps\vps.env.example` to `.env` if `.env` does not exist. **Review `.env` before starting the API.** Tracked environment templates default strictly to `TRADING_MODE=PAPER`, `DATA_MODE=PAPER_FEED`, `EXPECTED_ACCOUNT_MODE=DEMO`, and `EMERGENCY_STOP=true`. Keep `API_HOST=127.0.0.1` and set a unique `VELARION_INTERNAL_API_KEY` using a secret manager or protected environment file. Do not commit `.env` or put broker passwords in scripts.

The setup script's MT5 preflight only confirms that the terminal bridge can initialize. Account mode is verified dynamically at runtime from MT5 account metadata (`trade_mode`: 0=DEMO, 1=CONTEST, 2=REAL).

## 3. Run the API in paper mode

In a PowerShell window on the VPS, start the API bound to loopback:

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
5. The engine reports the verified account mode as `DEMO` and the emergency stop is reviewed.
6. The configured per-trade, daily-loss, drawdown, and open-position limits have been reviewed.

Only after those checks, switch the platform mode through its authenticated admin controls. The engine strictly refuses order execution if the broker account mode does not match `EXPECTED_ACCOUNT_MODE`. Keep the terminal logged into the demo account throughout the pilot. Review logs and broker history after every session. The production-readiness notes call for at least a 14-day forward demo pilot before considering a real-money deployment.

## 5. Install a permanent Cloudflare HTTPS gateway

A named Cloudflare Tunnel is the required persistent gateway for this Windows VPS. It needs a Cloudflare account and an active domain managed in that account. Quick Tunnel URLs (`trycloudflare.com`) are temporary development bridges and are excluded from production fallback behavior.

1. In Cloudflare, create a remotely-managed tunnel named `velarion-vps`.
2. Add a **Published application** route using one canonical hostname. `api.velarion.co.ke` is the canonical gateway hostname; configure it only when that DNS zone is managed in the Cloudflare account. Point the service to `http://127.0.0.1:8000`.
3. On the VPS, run the installer from an elevated PowerShell window:

   ```powershell
   powershell -ExecutionPolicy Bypass -File deploy\vps\setup_cloudflare_tunnel.ps1
   ```

   Enter the tunnel token at the hidden prompt on the VPS. Do not put it in Git, chat, or a command argument. The installer refuses to replace an existing `cloudflared` service/process; inspect the existing connector in Cloudflare before changing it.

4. Confirm the Cloudflare tunnel reports Healthy and its route reaches the local API. Configure the web app's server-side `TRADING_API_URL` and `VELARION_INTERNAL_API_KEY` to the canonical hostname and internal key. If no stable URL or live heartbeat is present, the web app fails closed and reports the gateway as unavailable rather than falling back to stale URLs.

The VPS needs outbound connectivity to Cloudflare on port 7844. The tunnel creates a public hostname route. Keep the engine bound to loopback `127.0.0.1`, verify the VPS deployment has the internal API-key gate before publishing it, and do not open port 8000 to the internet.

## 6. Hardened unattended operation

VPS launcher paths (`deploy\vps\start_daemon.bat`, `deploy\vps\install_autostart_task.ps1`, `scripts\launch_vps_bridge.ps1`) have been hardened:

- Unattended startup defaults strictly to fail-closed paper mode (`VELARION_VPS_AUTO_LIVE=false`).
- Blind process killing on port 8000 has been removed; occupied ports log an informative notice.
- Automatic unreviewed `git pull` operations on launch have been eliminated.
- Uvicorn binds strictly to `127.0.0.1` behind the reverse proxy or tunnel.
- Mode changes require explicit, visible operator action through authenticated admin controls.

## 7. Real-money release gate

The engine enforces broker trade mode verification (`acc.trade_mode == 2` for REAL). If `EXPECTED_ACCOUNT_MODE` is set to DEMO, or if the connected broker account is a DEMO account (such as `JustMarkets-Demo3`), real live trading cannot be activated. A real-money rollout requires an explicit operator reconfiguration of `EXPECTED_ACCOUNT_MODE=REAL`, a verified real account in MT5, confirmed risk governors, a tested emergency kill switch, and an affirmative operator decision following the forward demo pilot.

## Current checkout review

At the time this guide was updated, the repository was verified clean on `main`, type checks passed, and all 287 automated tests passed. However, live VPS reachability and Cloudflare tunnel routing depend on external account configuration (DNS zone management, tunnel token provisioning) and physical VPS process execution. Those external infrastructure components must be manually set up and verified by an operator before declaring the deployment operational.
