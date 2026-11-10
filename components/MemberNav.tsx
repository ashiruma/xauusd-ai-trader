'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { resolveMt5AccountDisplay } from '@/lib/account-utils';

interface MemberNavProps {
  accountId?: string;
  environment?: string;
  lastSyncTime?: string;
  automationStatus?: string;
  isAdmin?: boolean;
}

export default function MemberNav({
  accountId = '',
  environment = 'DEMO',
  lastSyncTime = '',
  automationStatus = 'OFF',
  isAdmin: propIsAdmin,
}: MemberNavProps) {
  const pathname = usePathname();
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [isAdmin, setIsAdmin] = useState<boolean>(Boolean(propIsAdmin));
  const [resolvedAccount, setResolvedAccount] = useState<string>(accountId);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('velarion_theme') as 'light' | 'dark' | null;
      if (saved) {
        setTheme(saved);
        if (saved === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
        else document.documentElement.removeAttribute('data-theme');
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetch('/api/auth/session')
      .then((res) => res.json())
      .then((data) => {
        const u = data.user || data.session;
        if (u?.isAdmin) setIsAdmin(true);
        if (u?.mt5Account || u?.accountId) setResolvedAccount(u.mt5Account || u.accountId);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    try {
      localStorage.setItem('velarion_theme', next);
    } catch {
      // ignore
    }
    if (next === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
    else document.documentElement.removeAttribute('data-theme');
  };

  const mt5Info = resolveMt5AccountDisplay({ mt5Account: resolvedAccount || accountId, isAdmin });
  const navItems = [
    { href: '/overview', label: 'Dashboard' },
    { href: '/school', label: 'School' },
    { href: '/accounts', label: 'Accounts' },
    { href: '/assistant', label: 'AI Assistant' },
    ...(isAdmin ? [{ href: '/control', label: 'Admin' }] : []),
  ];

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      window.location.href = '/';
    } catch {
      window.location.href = '/';
    }
  };

  return (
    <header className="member-shell">
      <div className="member-shell__inner">
        <div className="member-shell__brand-group">
          <Link href="/overview" className="member-shell__brand">
            <img src={theme === 'dark' ? '/velarion_brand_dark.png' : '/velarion_brand_navy.png'} alt="Velarion" />
            <span className="member-shell__portal-label">MEMBER PORTAL</span>
          </Link>
          <nav className="desktop-member-links" aria-label="Member navigation">
            {navItems.map((item) => {
              const isActive = pathname === item.href || (item.href !== '/overview' && pathname.startsWith(item.href));
              return <Link key={item.href} href={item.href} className={isActive ? 'member-shell__link member-shell__link--active' : 'member-shell__link'}>{item.label}</Link>;
            })}
          </nav>
        </div>

        <div className="member-shell__tools">
          <span className={`member-shell__environment member-shell__environment--${environment.toLowerCase()}`}>
            {environment} <span aria-hidden="true">·</span> {automationStatus === 'OFF' ? 'STANDBY' : 'ACTIVE'}
          </span>
          {mt5Info.isLinked ? (
            <span className="member-shell__account-badge" title="Linked JustMarkets MT5 Account">MT5: {mt5Info.display}</span>
          ) : (
            <Link href="/accounts" className="member-shell__account-badge member-shell__account-badge--unlinked" title="Click to link your JustMarkets MT5 Account">MT5: UNLINKED</Link>
          )}
          <Link href="/terminal" className="member-shell__terminal-action">Open Terminal <span aria-hidden="true">↗</span></Link>
          <button type="button" onClick={toggleTheme} className="member-shell__icon-button" title={`Switch to ${theme === 'light' ? 'Dark' : 'Light'} theme`} aria-label="Toggle visual theme">
            {theme === 'light' ? (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" /></svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="5" /><line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" /><line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" /><line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" /><line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" /></svg>
            )}
          </button>
          <button type="button" onClick={handleLogout} className="member-shell__signout">Sign Out</button>
          <button type="button" className="member-shell__menu-button" aria-expanded={menuOpen} aria-controls="member-mobile-menu" onClick={() => setMenuOpen((open) => !open)}>
            <span className="sr-only">{menuOpen ? 'Close' : 'Open'} member menu</span>
            {menuOpen ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            )}
          </button>
        </div>
      </div>
      {menuOpen && (
        <nav id="member-mobile-menu" className="member-mobile-menu" aria-label="Mobile member navigation">
          {navItems.map((item) => {
            const isActive = pathname === item.href || (item.href !== '/overview' && pathname.startsWith(item.href));
            return <Link key={item.href} href={item.href} className={isActive ? 'member-mobile-menu__link member-mobile-menu__link--active' : 'member-mobile-menu__link'}>{item.label}<span aria-hidden="true">→</span></Link>;
          })}
          <Link href="/terminal" className="member-mobile-menu__link">Open Terminal <span aria-hidden="true">↗</span></Link>
        </nav>
      )}
    </header>
  );
}
