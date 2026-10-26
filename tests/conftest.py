"""
Test Configuration and Fixtures.
Ensures pytest runs strictly against an isolated temporary database
to prevent any synthetic test data or test fixtures from polluting data/xauusd_trader.db.
"""

import os
import tempfile

# Pre-set DB_PATH in environment on Drive D before any local imports run
_test_db_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
os.makedirs(_test_db_dir, exist_ok=True)
_test_db_file = tempfile.NamedTemporaryFile(dir=_test_db_dir, suffix="_test_isolation.db", delete=False)
_test_db_file.close()
os.environ["DB_PATH"] = _test_db_file.name

from config.settings import settings
import data.storage

settings.db_path = _test_db_file.name
data.storage.db.db_path = _test_db_file.name
data.storage.db.init_tables()

# Seed default verified trader account into isolated test database
data.storage.db.register_user(
    full_name="Standard Trader (#15295453)",
    email="trader15295453@velarion.internal",
    justmarkets_account_id="15295453",
    referral_code="p4cui0wkfz",
    server="JustMarkets-Demo3"
)

import pytest


@pytest.fixture(scope="session", autouse=True)
def isolate_test_database():
    """Ensure database cleanup after test session completes."""
    yield
    try:
        if os.path.exists(_test_db_file.name):
            os.remove(_test_db_file.name)
    except Exception:
        pass
