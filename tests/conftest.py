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

# Existing suites assert the post-Oct-19 (CURRENT) behaviour. The restored
# OCT19_PROVEN core is covered explicitly in test_oct19_proven_core.py.
os.environ["ENGINE_PROFILE"] = "CURRENT"

# The engine API fails closed without an internal key (SEC-03). The Next.js
# server always attaches this key, so the default test client mirrors that
# trusted caller. Negative tests in test_engine_api_auth.py use clients
# without the key to prove the gate rejects them.
PYTEST_INTERNAL_KEY = "pytest-internal-key-not-a-secret"
os.environ["VELARION_INTERNAL_API_KEY"] = PYTEST_INTERNAL_KEY
os.environ.pop("VELARION_ALLOW_UNAUTHENTICATED_LOCAL", None)

import starlette.testclient as _stc

_orig_tc_init = _stc.TestClient.__init__


def _tc_init_with_internal_key(self, *args, headers=None, **kwargs):
    merged = {"x-velarion-key": PYTEST_INTERNAL_KEY}
    if headers is not None:
        merged = dict(headers)
    _orig_tc_init(self, *args, headers=merged, **kwargs)


_stc.TestClient.__init__ = _tc_init_with_internal_key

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
