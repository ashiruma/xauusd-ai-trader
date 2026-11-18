"""
Tests for SQLite storage optimization in data/storage.py.
Validates:
1. WAL journal mode and PRAGMA synchronous = NORMAL.
2. Thread-local persistent connection without per-write connect/close thrashing.
3. In-memory queue for db.record_market_state that batches and flushes snapshots.
4. Concurrent read/write multi-thread data integrity.
"""

from datetime import datetime, timezone
import os
import sqlite3
import tempfile
import threading
import time
import pytest

from config.settings import MarketRegimeType, SessionName
from data.models import MarketState
from data.storage import DatabaseStorage


@pytest.fixture
def temp_db():
    fd, path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    storage = DatabaseStorage(db_path=path)
    yield storage
    storage.close()
    if os.path.exists(path):
        try:
            os.remove(path)
        except Exception:
            pass


def test_sqlite_wal_mode_and_pragmas(temp_db):
    with temp_db.get_connection() as conn:
        cursor = conn.cursor()
        
        cursor.execute("PRAGMA journal_mode;")
        journal_mode = cursor.fetchone()[0].lower()
        assert journal_mode == "wal", f"Expected WAL mode, got {journal_mode}"

        cursor.execute("PRAGMA synchronous;")
        synchronous = cursor.fetchone()[0]
        # In SQLite: 1 = NORMAL, 2 = FULL, 0 = OFF
        assert synchronous == 1, f"Expected PRAGMA synchronous = 1 (NORMAL), got {synchronous}"

        cursor.execute("PRAGMA busy_timeout;")
        busy_timeout = cursor.fetchone()[0]
        assert busy_timeout == 5000, f"Expected busy_timeout = 5000, got {busy_timeout}"


def test_thread_local_persistent_connection(temp_db):
    conn1 = temp_db.get_thread_connection()
    conn2 = temp_db.get_thread_connection()
    # Same thread must reuse the exact same connection instance
    assert conn1 is conn2

    other_thread_conn = []

    def run_in_thread():
        c = temp_db.get_thread_connection()
        other_thread_conn.append(c)

    t = threading.Thread(target=run_in_thread)
    t.start()
    t.join()

    assert len(other_thread_conn) == 1
    # Different thread must have its own thread-local connection
    assert other_thread_conn[0] is not conn1


def test_market_state_in_memory_queue_and_flush(temp_db):
    now = datetime.now(timezone.utc)
    state = MarketState(
        timestamp=now,
        symbol="XAUUSD",
        current_price=2650.50,
        bid=2650.40,
        ask=2650.60,
        spread_points=20.0,
        atr_14=2.1,
        rsi_14=52.5,
        ema_9=2651.0,
        ema_21=2649.5,
        ema_50=2647.0,
        ema_200=2635.0,
        session=SessionName.LONDON,
        regime=MarketRegimeType.TREND_UP,
        trend_description="Strong uptrend",
        open_positions_count=1,
    )

    # Initially empty
    assert temp_db._market_state_queue.qsize() == 0

    # Record 5 market state snapshots
    for i in range(5):
        temp_db.record_market_state(f"STATE_{i}", state)

    # In-memory queue holds items without immediate blocking writes
    assert temp_db._market_state_queue.qsize() == 5

    # Flush in a single atomic batch
    flushed_count = temp_db.flush_market_states()
    assert flushed_count == 5
    assert temp_db._market_state_queue.qsize() == 0

    # Verify rows in DB with 100% data integrity
    with temp_db.get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT state_id, current_price, regime, session FROM market_states ORDER BY state_id")
        rows = cursor.fetchall()
        assert len(rows) == 5
        assert rows[0]["state_id"] == "STATE_0"
        assert rows[0]["current_price"] == 2650.50
        assert rows[0]["regime"] == MarketRegimeType.TREND_UP.value
        assert rows[0]["session"] == SessionName.LONDON.value


def test_concurrent_multithread_reads_and_writes(temp_db):
    """Verify that multiple concurrent threads do not suffer SQLite lock contention."""
    now = datetime.now(timezone.utc)
    errors = []

    def worker_writer(thread_idx: int):
        try:
            for j in range(20):
                temp_db.record_system_event(
                    severity="INFO",
                    component="STORAGE_TEST",
                    event_type="CONCURRENT_WRITE",
                    message=f"Write from thread {thread_idx} step {j}",
                )
                time.sleep(0.005)
        except Exception as e:
            errors.append(e)

    def worker_reader(thread_idx: int):
        try:
            for j in range(20):
                events = temp_db.get_recent_system_events(limit=10)
                assert isinstance(events, list)
                time.sleep(0.005)
        except Exception as e:
            errors.append(e)

    threads = []
    for i in range(4):
        threads.append(threading.Thread(target=worker_writer, args=(i,)))
        threads.append(threading.Thread(target=worker_reader, args=(i,)))

    for t in threads:
        t.start()
    for t in threads:
        t.join()

    assert len(errors) == 0, f"Encountered concurrency errors: {errors}"

    events = temp_db.get_recent_system_events(limit=100)
    assert len(events) >= 80
