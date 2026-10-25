"""
API Server entry point alias for Velarion XAUUSD system.
Exposes the FastAPI instance from api.app for ASGI servers.
"""
from api.app import app

__all__ = ["app"]
