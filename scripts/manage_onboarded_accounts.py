"""
CLI Tool for Managing and Auditing Onboarded Trader Accounts.
Provides operators with direct control to:
- List all active verified onboarded accounts.
- Add/register new onboarded accounts with equity and tier allocation.
- Inspect real-time Multi-Account Governor metrics (daily 5-win cap, profit cushion, locks).
"""

import argparse
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

# Ensure project root in sys.path
root_dir = str(Path(__file__).resolve().parent.parent)
if root_dir not in sys.path:
    sys.path.insert(0, root_dir)

from data.storage import db
from risk.multi_account_governor import multi_account_governor
from config.settings import settings


def list_accounts():
    traders = db.get_active_traders()
    print("=" * 80)
    print(f"ACTIVE ONBOARDED TRADERS REGISTERED IN DATABASE ({len(traders)} ACCOUNTS)")
    print("=" * 80)
    if not traders:
        print("No active onboarded traders found in database.")
        print("To add an onboarded account, run:")
        print("  python scripts/manage_onboarded_accounts.py add <account_id> <name> <equity_usd>")
        print("=" * 80)
        return

    print(f"{'Account ID':<15} {'Name':<22} {'Equity ($)':<12} {'Tier':<16} {'Status':<15}")
    print("-" * 80)
    for t in traders:
        acc_id = str(t.get("justmarkets_account_id") or "N/A")
        name = str(t.get("full_name") or "Anonymous")[:20]
        eq = float(t.get("equity") or 0.0)
        status = str(t.get("status") or "ACTIVE_VERIFIED")
        tier_info = settings.risk.get_tier_parameters(eq)
        tier_name = tier_info.get("tier", "MICRO")

        print(f"{acc_id:<15} {name:<22} ${eq:<11.2f} {tier_name:<16} {status:<15}")
    print("=" * 80)


def add_account(account_id: str, name: str, equity: float, server: str = "JustMarkets-Live", email: Optional[str] = None):
    acc_id = str(account_id).strip()
    user_email = email or f"trader_{acc_id}@velarion.internal"
    
    # 1. Register or update in SQLite database
    with db.get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT id FROM users WHERE justmarkets_account_id = ?", (acc_id,))
        existing = cursor.fetchone()
        now_str = datetime.now(timezone.utc).isoformat()

        if existing:
            cursor.execute("""
                UPDATE users 
                SET full_name = ?, equity = ?, status = 'ACTIVE_VERIFIED', is_referral_verified = 1, server = ?, last_login_at = ?
                WHERE justmarkets_account_id = ?
            """, (name, equity, server, now_str, acc_id))
            print(f"[OK] Updated existing onboarded trader account #{acc_id} ({name}) - Equity: ${equity:.2f}")
        else:
            user_id = f"USR_{acc_id}"
            cursor.execute("""
                INSERT INTO users (
                    user_id, full_name, email, justmarkets_account_id, server,
                    referral_code, is_referral_verified, registered_at, last_login_at,
                    equity, status, notes
                ) VALUES (?, ?, ?, ?, ?, 'p4cui0wkfz', 1, ?, ?, ?, 'ACTIVE_VERIFIED', 'Manually onboarded by operator')
            """, (user_id, name, user_email, acc_id, server, now_str, now_str, equity))
            print(f"[OK] Successfully registered new onboarded trader #{acc_id} ({name}) - Equity: ${equity:.2f}")

    # 2. Register with MultiAccountGovernor
    session = multi_account_governor.get_or_register_account(acc_id, equity)
    tier_info = settings.risk.get_tier_parameters(equity)
    print(f"[OK] Multi-Account Governor Assigned Tier: {tier_info['tier']} ({tier_info['label']})")
    print(f"[OK] Daily Profit Cap: Max 5 winning trades | Max Daily Loss Limit: 3.0%")


def show_governor_status():
    summaries = multi_account_governor.get_active_trader_summaries()
    print("=" * 85)
    print("MULTI-ACCOUNT GOVERNOR & RISK DISPATCH STATUS")
    print("=" * 85)
    if not summaries:
        print("No accounts actively registered in the Multi-Account Governor memory.")
        print("Accounts are loaded automatically on startup or when trades trigger.")
        return

    print(f"{'Account ID':<15} {'Starting':<10} {'Current':<10} {'Wins/5':<8} {'P&L ($)':<12} {'Cushion State':<15} {'Status':<10}")
    print("-" * 85)
    for s in summaries:
        acc_id = s.get("account_id")
        start = s.get("starting_balance", 0.0)
        curr = s.get("current_balance", 0.0)
        wins = s.get("daily_profitable_trades", 0)
        pnl = s.get("daily_realized_pnl", 0.0)
        cushion = s.get("accelerator_state", "BASELINE")
        locked = "LOCKED" if s.get("is_daily_locked") else "ACTIVE"

        print(f"{acc_id:<15} ${start:<9.2f} ${curr:<9.2f} {wins}/5{'':<4} ${pnl:<11.2f} {cushion:<15} {locked:<10}")
    print("=" * 85)


def main():
    parser = argparse.ArgumentParser(description="Velarion XAUUSD Onboarded Trader Management")
    subparsers = parser.add_subparsers(dest="command", help="Command to execute")

    # List
    subparsers.add_parser("list", help="List all onboarded accounts")

    # Status
    subparsers.add_parser("status", help="Show real-time multi-account risk governor status")

    # Add
    add_parser = subparsers.add_parser("add", help="Add or update an onboarded trader account")
    add_parser.add_argument("account_id", type=str, help="JustMarkets MT5 account ID")
    add_parser.add_argument("name", type=str, help="Trader full name")
    add_parser.add_argument("equity", type=float, help="Account equity / deposit in USD")
    add_parser.add_argument("--server", type=str, default="JustMarkets-Live", help="MT5 server name")
    add_parser.add_argument("--email", type=str, default=None, help="Trader email address")

    args = parser.parse_args()

    if args.command == "list":
        list_accounts()
    elif args.command == "add":
        add_account(args.account_id, args.name, args.equity, args.server, args.email)
    elif args.command == "status":
        show_governor_status()
    else:
        parser.print_help()


if __name__ == "__main__":
    main()
