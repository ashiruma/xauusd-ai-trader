import sys, os
sys.path.insert(0, os.path.abspath("."))
from data.storage import db

with db.get_connection() as conn:
    c = conn.cursor()
    # Delete all automated test fixtures
    c.execute("""
        DELETE FROM users 
        WHERE full_name IN ('Test Student', 'Quiz Candidate', 'School Test User')
           OR user_id LIKE '%test%'
           OR user_id LIKE '%USR_TEST%'
           OR justmarkets_account_id LIKE '%test%'
           OR justmarkets_account_id = '9995678'
           OR notes LIKE '%test%'
    """)
    conn.commit()

    c.execute("SELECT id, user_id, full_name, justmarkets_account_id, equity, server, status FROM users")
    rows = c.fetchall()
    print(f"Purge complete. Remaining real active traders in database: {len(rows)}")
    for r in rows:
        print(dict(r))
