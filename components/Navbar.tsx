'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import AuthModal from './AuthModal';
import TerminalAccountStatus from './TerminalAccountStatus';
import { resolveMt5AccountDisplay } from '@/lib/account-utils';

export default function Navbar() {
  const pathname = usePathname();
  const isTerminalPage = pathname === '/terminal' || pathname.startsWith('/terminal/');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [session, setSession] = useState<{
    verified: boolean;
    mt5Account?: string;
    accountId?: string;
    role?: string;
    isAdmin?: boolean;
  } | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(isTerminalPage ? 'dark' : 'light');

  // Synchronize client eye-comfort theme preference (Terminal defaults to institutional dark green)
  useEffect(() => {
    try {
      if (isTerminalPage) {
        const savedTerminal = localStorage.getItem('velarion_terminal_theme') as 'light' | 'dark' | null;
        const effective = savedTerminal || 'dark';
        setTheme(effective);
        document.documentElement.setAttribute('data-theme', effective);
      } else {
        const saved = localStorage.getItem('velarion_theme') as 'light' | 'dark' | null;
        const effective = saved || 'light';
        setTheme(effective);
        if (effective === 'dark') {
          document.documentElement.setAttribute('data-theme', 'dark');
        } else {
          document.documentElement.removeAttribute('data-theme');
        }
      }
    } catch {
      // ignore
    }
  }, [isTerminalPage]);

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    try {
      localStorage.setItem('velarion_theme', next);
      if (isTerminalPage) {
        localStorage.setItem('velarion_terminal_theme', next);
      }
    } catch {
      // ignore
    }
    if (next === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else if (isTerminalPage) {
      document.documentElement.setAttribute('data-theme', 'light');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
  };

  // Fetch session from server
  useEffect(() => {
    fetch('/api/auth/session')
      .then((res) => res.json())
      .then((data) => {
        const sess = data.session || data.user;
        if (data.authenticated && sess) {
          setSession({
            ...sess,
            verified: true,
            isAdmin: Boolean(sess.isAdmin || sess.role === 'admin'),
          });
        } else if (!isTerminalPage) {
          setSession(null);
        }
      })
      .catch(() => {
        if (!isTerminalPage) setSession(null);
      });
  }, [pathname, isTerminalPage]);

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  // Handle escape key to close mobile menu
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && mobileMenuOpen) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      setSession(null);
      window.location.href = '/';
    } catch {
      window.location.href = '/';
    }
  };

  const isAuthenticated = Boolean(session?.verified);
  const mt5Info = resolveMt5AccountDisplay({
    mt5Account: session?.mt5Account,
    accountId: session?.accountId,
    isAdmin: session?.isAdmin,
  });

  const navLinks = isAuthenticated
    ? [
        { href: '/overview', label: 'Dashboard' },
        { href: '/school', label: 'School' },
        { href: '/accounts', label: 'Accounts' },
        { href: '/assistant', label: 'AI Assistant' },
        ...(session?.isAdmin ? [{ href: '/control', label: 'Admin' }] : []),
      ]
    : [
        { href: '/', label: 'Home' },
        { href: '/how-it-works', label: 'How It Works' },
        { href: '/school-preview', label: 'School Preview' },
        { href: '/risk-and-performance', label: 'Risk & Performance' },
        { href: '/assistant', label: 'AI Assistant' },
      ];

  const isMemberPortalPage =
    pathname.startsWith('/overview') ||
    pathname.startsWith('/accounts') ||
    pathname.startsWith('/automation') ||
    pathname.startsWith('/activity') ||
    pathname.startsWith('/settings') ||
    pathname === '/school';

  const isAuthAssistant =
    pathname.startsWith('/assistant') &&
    (isAuthenticated || (typeof document !== 'undefined' && document.cookie.includes('jm_auth_session')));

  if (isMemberPortalPage || isAuthAssistant || pathname === '/') {
    return null;
  }

  return (
    <>
      <header
        className={`header-wrapper ${isTerminalPage ? 'header-terminal' : ''} header-home`}
        role="banner"
        style={{
          backgroundColor: 'var(--bg-base)',
          borderBottom: '1px solid var(--border-default)',
          color: 'var(--text-primary)',
        }}
      >
        <div className="header-container" style={isTerminalPage ? { maxWidth: '1720px' } : undefined}>
          {/* Brand Identity on the Left */}
          <Link
            href="/"
            className="brand-group"
            aria-label="Velarion Markets Homepage"
            style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px' }}
          >
            <picture>
              {theme === 'dark' ? (
                <>
                  <source srcSet="/velarion_brand_dark.webp" type="image/webp" />
                  <img
                    src="/velarion_brand_dark.png"
                    alt="VELARION MARKETS"
                    width={140}
                    height={36}
                    style={{ height: isTerminalPage ? '30px' : '32px', width: 'auto', display: 'block' }}
                    fetchPriority="high"
                  />
                </>
              ) : (
                <>
                  <source srcSet="/velarion_brand_navy.webp" type="image/webp" />
                  <img
                    src="/velarion_brand_navy.png"
                    alt="VELARION MARKETS"
                    width={140}
                    height={36}
                    style={{ height: isTerminalPage ? '30px' : '32px', width: 'auto', display: 'block' }}
                    fetchPriority="high"
                  />
                </>
              )}
            </picture>
            {isTerminalPage && (
              <span
                style={{
                  fontSize: '11.5px',
                  fontWeight: 600,
                  fontFamily: 'var(--font-sans)',
                  color: 'var(--accent-gold)',
                  background: 'var(--accent-gold-subtle)',
                  border: '1px solid var(--border-accent)',
                  padding: '2px 8px',
                  borderRadius: '5px',
                  lineHeight: 1.3,
                }}
              >
                Terminal
              </span>
            )}
          </Link>

          {/* Desktop Navigation */}
          <nav className="nav-desktop" aria-label="Main Navigation">
            {navLinks.map((item) => {
              const isActive = pathname === item.href;
              if (item.href === '/assistant' && isTerminalPage) {
                return (
                  <button
                    key={item.href}
                    type="button"
                    onClick={() => {
                      window.dispatchEvent(new CustomEvent('open-ai-assistant'));
                    }}
                    className={`nav-link-item ${isActive ? 'active' : ''}`}
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      font: 'inherit',
                      padding: '6px 12px',
                    }}
                    aria-label="Summon AI Assistant"
                  >
                    {item.label}
                  </button>
                );
              }
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`nav-link-item ${isActive ? 'active' : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Action Group */}
          <div className="header-actions" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {/* Eye-Comfort Light / Dark Mode Toggle */}
            <button
              onClick={toggleTheme}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                height: '34px',
                padding: '0 12px',
                fontSize: '12.5px',
                fontWeight: 500,
                fontFamily: 'var(--font-sans)',
                cursor: 'pointer',
                borderRadius: '6px',
                backgroundColor: 'var(--bg-surface-2)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-default)',
                transition: 'background-color 150ms ease, color 150ms ease, border-color 150ms ease',
              }}
              title="Toggle Light / Dark Theme"
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              type="button"
            >
              {theme === 'dark' ? (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="12" cy="12" r="5" />
                  <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
                </svg>
              ) : (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              )}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>

            {isAuthenticated ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {isTerminalPage && <TerminalAccountStatus />}

                {mt5Info.isLinked ? (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      height: '34px',
                      padding: '0 11px',
                      borderRadius: '6px',
                      border: '1px solid var(--border-default)',
                      background: 'var(--bg-surface-1)',
                      fontSize: '12px',
                      color: 'var(--text-secondary)',
                      fontWeight: 500,
                      whiteSpace: 'nowrap',
                    }}
                    title="Linked JustMarkets MT5 Account"
                  >
                    <span style={{ color: 'var(--text-muted)' }}>MT5</span>
                    <span style={{ fontFamily: 'var(--font-mono, monospace)', fontWeight: 600, color: 'var(--text-primary)' }}>
                      {mt5Info.display}
                    </span>
                  </span>
                ) : (
                  <Link
                    href="/accounts"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      height: '34px',
                      fontSize: '12px',
                      fontFamily: 'var(--font-sans)',
                      color: 'var(--accent-gold, #D6B46A)',
                      padding: '0 11px',
                      borderRadius: '6px',
                      border: '1px solid rgba(214, 180, 106, 0.35)',
                      background: 'rgba(214, 180, 106, 0.08)',
                      fontWeight: 600,
                      textDecoration: 'none',
                      whiteSpace: 'nowrap',
                    }}
                    title="Click to link your JustMarkets MT5 Account"
                  >
                    Link MT5 Account
                  </Link>
                )}

                {!isTerminalPage && (
                  <Link
                    href="/terminal"
                    className="btn btn-secondary"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      height: '34px',
                      padding: '0 14px',
                      fontSize: '12.5px',
                      fontWeight: 600,
                      borderRadius: '6px',
                      background: 'var(--text-primary)',
                      color: 'var(--bg-base)',
                      border: 'none',
                    }}
                  >
                    Open Terminal &rarr;
                  </Link>
                )}

                <button
                  onClick={handleLogout}
                  className="btn btn-ghost"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    height: '34px',
                    padding: '0 12px',
                    fontSize: '12.5px',
                    fontWeight: 500,
                    fontFamily: 'var(--font-sans)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border-default)',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    background: 'transparent',
                    transition: 'background-color 150ms ease, color 150ms ease',
                  }}
                  aria-label="Logout from MT5 Session"
                >
                  Logout
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Link
                  href="/control"
                  style={{
                    padding: '6px 10px',
                    fontSize: '12.5px',
                    color: 'var(--text-secondary)',
                    textDecoration: 'none',
                    fontWeight: 500,
                  }}
                  title="Admin Dashboard"
                >
                  Admin
                </Link>
                <Link
                  href="/login"
                  className="btn btn-ghost"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    height: '34px',
                    padding: '0 14px',
                    fontSize: '12.5px',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-default)',
                    borderRadius: '6px',
                    textDecoration: 'none',
                    fontWeight: 600,
                    background: 'var(--bg-card)',
                  }}
                >
                  Sign In
                </Link>
                <a
                  href="https://one.justmarkets.link/a/tohstb0d83"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary"
                  style={{
                    height: '34px',
                    padding: '0 16px',
                    fontSize: '12.5px',
                    backgroundColor: 'var(--accent-gold)',
                    color: '#FFFFFF',
                    borderRadius: '6px',
                    fontWeight: 600,
                    textDecoration: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    border: 'none',
                  }}
                  aria-label="Register on JustMarkets with partner code"
                >
                  Register on JustMarkets
                </a>
              </div>
            )}

            {/* Mobile Hamburger Toggle Button */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="mobile-toggle-btn"
              style={isTerminalPage ? { color: 'var(--text-primary)' } : undefined}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                {mobileMenuOpen ? (
                  <>
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </>
                ) : (
                  <>
                    <line x1="3" y1="12" x2="21" y2="12" />
                    <line x1="3" y1="6" x2="21" y2="6" />
                    <line x1="3" y1="18" x2="21" y2="18" />
                  </>
                )}
              </svg>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <>
          <div
            className="mobile-drawer-overlay"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <nav
            className="mobile-drawer-content"
            aria-label="Mobile Navigation"
            style={{ background: 'var(--bg-base)', borderBottom: '1px solid var(--border-default)' }}
          >
            {navLinks.map((item) => {
              const isActive = pathname === item.href;
              if (item.href === '/assistant' && isTerminalPage) {
                return (
                  <button
                    key={item.href}
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      window.dispatchEvent(new CustomEvent('open-ai-assistant'));
                    }}
                    className={`mobile-nav-link ${isActive ? 'active' : ''}`}
                    style={{
                      background: 'none',
                      border: 'none',
                      textAlign: 'left',
                      width: '100%',
                      cursor: 'pointer',
                      color: isActive ? 'var(--accent-gold)' : 'var(--text-primary)',
                      fontWeight: isActive ? 700 : 500,
                    }}
                    aria-label="Summon AI Assistant"
                  >
                    <span>{item.label}</span>
                  </button>
                );
              }
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`mobile-nav-link ${isActive ? 'active' : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                  style={{ color: isActive ? 'var(--accent-gold)' : 'var(--text-primary)', fontWeight: isActive ? 700 : 500 }}
                >
                  <span>{item.label}</span>
                </Link>
              );
            })}

            {/* Mobile Drawer Footer with High-Impact CTA and Theme Switcher */}
            <div className="mobile-drawer-footer" style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <button
                onClick={toggleTheme}
                type="button"
                className="btn btn-secondary"
                style={{
                  width: '100%',
                  padding: '10px',
                  fontSize: '12px',
                  justifyContent: 'center',
                  background: 'var(--bg-surface-2)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-default)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  cursor: 'pointer',
                  borderRadius: '6px',
                }}
              >
                {theme === 'dark' ? (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <circle cx="12" cy="12" r="5" />
                    <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
                  </svg>
                ) : (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                  </svg>
                )}
                <span>{theme === 'dark' ? 'Switch to Eye-Comfort White' : 'Switch to Dark Mode'}</span>
              </button>

              {!isAuthenticated ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <a
                    href="https://one.justmarkets.link/a/tohstb0d83"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-primary"
                    style={{ width: '100%', padding: '12px', fontSize: '13px', textAlign: 'center', backgroundColor: 'var(--accent-gold)', color: '#FFFFFF', borderRadius: '6px', fontWeight: 700, textDecoration: 'none' }}
                  >
                    Register on JustMarkets
                  </a>
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="btn btn-secondary"
                    style={{ width: '100%', padding: '10px', fontSize: '13px', textAlign: 'center', textDecoration: 'none', background: 'var(--bg-surface-2)', color: 'var(--text-primary)', border: '1px solid var(--border-default)', borderRadius: '6px' }}
                  >
                    Sign In
                  </Link>
                  <Link
                    href="/control"
                    onClick={() => setMobileMenuOpen(false)}
                    style={{ textAlign: 'center', fontSize: '12px', color: 'var(--text-muted)', textDecoration: 'none', padding: '6px' }}
                  >
                    Admin Dashboard
                  </Link>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    {mt5Info.isLinked ? (
                      <span
                        style={{
                          fontFamily: 'monospace',
                          fontSize: '12px',
                          color: 'var(--accent-gold, #C5A059)',
                        }}
                      >
                        MT5: {mt5Info.display}
                      </span>
                    ) : (
                      <Link
                        href="/accounts"
                        onClick={() => setMobileMenuOpen(false)}
                        style={{
                          fontFamily: 'monospace',
                          fontSize: '12px',
                          color: 'var(--accent-gold, #C5A059)',
                          textDecoration: 'none',
                        }}
                      >
                        MT5: UNLINKED
                      </Link>
                    )}
                    <button
                      onClick={handleLogout}
                      className="btn btn-secondary"
                      style={{ padding: '8px 16px', fontSize: '12px' }}
                    >
                      Logout
                    </button>
                  </div>
                  <Link
                    href="/control"
                    onClick={() => setMobileMenuOpen(false)}
                    className="btn btn-secondary"
                    style={{
                      width: '100%',
                      padding: '10px',
                      fontSize: '13px',
                      textAlign: 'center',
                      textDecoration: 'none',
                      background: 'rgba(212, 175, 55, 0.1)',
                      color: 'var(--accent-gold, #D4AF37)',
                      border: '1px solid rgba(212, 175, 55, 0.4)',
                      borderRadius: '6px',
                      fontWeight: 600,
                    }}
                  >
                    Admin Dashboard
                  </Link>
                </div>
              )}
            </div>
          </nav>
        </>
      )}

      {/* Verification Auth Modal */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={() => {
          setAuthModalOpen(false);
          window.location.reload();
        }}
      />
    </>
  );
}
