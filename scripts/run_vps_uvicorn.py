"""
Dual-loopback Uvicorn launcher for Windows VPS.

Binds BOTH IPv4 loopback (127.0.0.1) and IPv6 loopback (::1) on the target port
simultaneously so Cloudflare Tunnel (`cloudflared`) and Caddy succeed whether
their upstream is configured as `http://localhost:8000` (which Windows Server
resolves to `[::1]:8000`) or `http://127.0.0.1:8000`, without exposing raw port
8000 on public interfaces or triggering Windows Firewall prompts.
"""

import asyncio
import os
import socket
import sys
import time
from pathlib import Path
from typing import List

# Ensure repo root is on sys.path regardless of working directory
ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import uvicorn


def _bind_loopback_sockets(port: int, max_retries: int = 5) -> List[socket.socket]:
    sockets: List[socket.socket] = []

    # 1. IPv4 loopback: 127.0.0.1:<port> with retry if port is briefly held
    s4 = None
    for attempt in range(1, max_retries + 1):
        try:
            s4 = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            s4.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            s4.bind(("127.0.0.1", port))
            s4.set_inheritable(True)
            sockets.append(s4)
            break
        except OSError as e:
            if s4:
                try:
                    s4.close()
                except OSError:
                    pass
            if attempt < max_retries:
                time.sleep(1.0)
            else:
                raise OSError(f"Failed to bind IPv4 loopback on 127.0.0.1:{port} after {max_retries} attempts: {e}")

    # 2. IPv6 loopback: [::1]:<port> (strictly V6-only so it coexists cleanly with s4)
    try:
        s6 = socket.socket(socket.AF_INET6, socket.SOCK_STREAM)
        s6.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        if hasattr(socket, "IPPROTO_IPV6") and hasattr(socket, "IPV6_V6ONLY"):
            s6.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 1)
        s6.bind(("::1", port))
        s6.set_inheritable(True)
        sockets.append(s6)
    except OSError:
        # IPv6 disabled on host OS or port occupied; IPv4 loopback remains active
        pass

    return sockets


async def _serve(port: int) -> None:
    config = uvicorn.Config(
        "api.app:app",
        host="127.0.0.1",
        port=port,
        access_log=False,
        log_level="warning",
        timeout_keep_alive=30,
    )
    server = uvicorn.Server(config)
    sockets = _bind_loopback_sockets(port)
    try:
        await server.serve(sockets=sockets)
    finally:
        for s in sockets:
            try:
                s.close()
            except OSError:
                pass


def main() -> None:
    port = int(os.environ.get("API_PORT", "8000"))
    if len(sys.argv) > 1:
        try:
            port = int(sys.argv[1])
        except ValueError:
            pass
    try:
        asyncio.run(_serve(port))
    except Exception as e:
        import traceback
        err_msg = traceback.format_exc()
        print(f"[FATAL UVICORN CRASH] {err_msg}", file=sys.stderr)
        try:
            crash_file = ROOT / "data" / "engine_crash.log"
            crash_file.parent.mkdir(parents=True, exist_ok=True)
            with open(crash_file, "a", encoding="utf-8") as f:
                f.write(f"\n[{time.strftime('%Y-%m-%d %H:%M:%S')}] {err_msg}\n")
        except Exception:
            pass
        sys.exit(1)


if __name__ == "__main__":
    main()
