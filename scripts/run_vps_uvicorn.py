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
from pathlib import Path
from typing import List

# Ensure repo root is on sys.path regardless of working directory
ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import uvicorn


def _bind_loopback_sockets(port: int) -> List[socket.socket]:
    sockets: List[socket.socket] = []

    # 1. IPv4 loopback: 127.0.0.1:<port>
    s4 = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s4.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    s4.bind(("127.0.0.1", port))
    s4.set_inheritable(True)
    sockets.append(s4)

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
        # IPv6 disabled on host OS; IPv4 loopback remains active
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
    asyncio.run(_serve(port))


if __name__ == "__main__":
    main()
