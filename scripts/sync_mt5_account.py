import sys, os
sys.path.insert(0, os.path.abspath("."))
from data.storage import db

with db.get_connection() as conn:
    cursor = conn.cursor()
    cursor.execute("""
        UPDATE users 
        SET equity = 121.52, 
            server = 'JustMarkets-Demo3',
            full_name = 'Master Trader (#15295453)',
            status = 'ACTIVE_VERIFIED'
        WHERE justmarkets_account_id = '15295453'
    """)
    cursor.execute("DELETE FROM users WHERE justmarkets_account_id = '1200533810'")
    conn.commit()

print("Successfully synced user records for MT5 #15295453 to 121.52 USD and JustMarkets-Demo3!")
