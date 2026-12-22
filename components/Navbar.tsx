'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import AuthModal from './AuthModal';
import TerminalAccountStatus from './TerminalAccountStatus';
import { resolveMt5AccountDisplay } from '@/lib/account-utils';
import styles from './Navbar.module.css';

interface SubNavItem {
  href: string;
  label: string;
  description: string;
  icon: React.ReactNode;
}

interface DropdownGroup {
  id: string;
  label: string;
  items: SubNavItem[];
}

const PLATFORM_DROPDOWN: DropdownGroup = {
  id: 'platform',
  label: 'Platform',
  items: [
    {
      href: '/technology',
      label: 'Trading Technology',
      description: 'Analytical tools, live data & architecture',
      icon: (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
          <line x1="8" y1="21" x2="16" y2="21" />
          <line x1="12" y1="17" x2="12" y2="21" />
        </svg>
      ),
    },
    {
      href: '/strategies',
      label: 'Trading Strategies',
      description: '5 systematic execution & Order Flow frameworks',
      icon: (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polygon points="12 2 2 7 12 12 22 7 12 2" />
          <polyline points="2 17 12 22 22 17" />
          <polyline points="2 12 12 17 22 12" />
        </svg>
      ),
    },
    {
      href: '/connect',
      label: 'Connect Free & EA',
      description: '100% free JustMarkets IB connection & optional EA download',
      icon: (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
        </svg>
      ),
    },
    {
      href: '/terminal',
      label: 'Live Terminal',
      description: 'Real-time charting & JustMarkets MT5 workspace',
      icon: (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
        </svg>
      ),
    },
    {
      href: '/risk-and-performance',
      label: 'Risk & Performance',
      description: 'Audit reports & governor telemetry',
      icon: (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
      ),
    },
    {
      href: '/tools/growth-calculator',
      label: 'Growth Calculator',
      description: 'Compounding model & position risk calculator',
      icon: (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="4" y="2" width="16" height="20" rx="2" />
          <line x1="8" y1="6" x2="16" y2="6" />
          <line x1="16" y1="14" x2="16" y2="18" />
          <path d="M16 10h.01M12 10h.01M8 10h.01M12 14h.01M8 14h.01M12 18h.01M8 18h.01" />
        </svg>
      ),
    },
  ],
};

const ABOUT_DROPDOWN: DropdownGroup = {
  id: 'about',
  label: 'About',
  items: [
    {
      href: '/how-it-works',
      label: 'How Velarion Works',
      description: 'Step-by-step 4-stage learner journey',
      icon: (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </svg>
      ),
    },
    {
      href: '/about',
      label: 'About Velarion',
      description: 'Non-custodial standards & educational mission',
      icon: (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="16" x2="12" y2="12" />
          <line x1="12" y1="8" x2="12.01" y2="8" />
        </svg>
      ),
    },
    {
      href: '/why-gold',
      label: 'Why Gold (XAUUSD)',
      description: 'Macro dynamics, liquidity & market structure',
      icon: (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
      ),
    },
  ],
};

export default function Navbar() {
  const pathname = usePathname();
  const isTerminalPage = pathname === '/terminal' || pathname.startsWith('/terminal/');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const navRef = useRef<HTMLDivElement | null>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const [session, setSession] = useState<{
    verified: boolean;
    mt5Account?: string;
    accountId?: string;
    role?: string;
    isAdmin?: boolean;
  } | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  // Synchronize client eye-comfort theme preference (terminal defaults to Obsidian dark cockpit)
  useEffect(() => {
    try {
      const terminalSaved = localStorage.getItem('velarion_terminal_theme') as 'light' | 'dark' | null;
      const saved = localStorage.getItem('velarion_theme') as 'light' | 'dark' | null;
      const effective = isTerminalPage ? (terminalSaved || saved || 'dark') : (saved || 'light');
      setTheme(effective);
      if (effective === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
      } else {
        document.documentElement.removeAttribute('data-theme');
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

  // Close dropdowns and mobile menu on route change
  useEffect(() => {
    setOpenDropdown(null);
    setMobileMenuOpen(false);
  }, [pathname]);

  // Handle escape key to close dropdown or mobile menu
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setOpenDropdown(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Handle click outside to close desktop dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, []);

  const handleMouseEnter = (id: string) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setOpenDropdown(id);
  };

  const handleMouseLeave = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setOpenDropdown(null);
    }, 150);
  };

  const handleTriggerClick = (id: string) => {
    setOpenDropdown((prev) => (prev === id ? null : id));
  };

  const isPlatformActive = PLATFORM_DROPDOWN.items.some(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
  );
  const isAboutActive = ABOUT_DROPDOWN.items.some(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
  );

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

  const isMemberPortalPage =
    pathname.startsWith('/overview') ||
    pathname.startsWith('/accounts') ||
    pathname.startsWith('/automation') ||
    pathname.startsWith('/activity') ||
    pathname.startsWith('/settings');

  const isAuthAssistant =
    pathname.startsWith('/assistant') &&
    (isAuthenticated || (typeof document !== 'undefined' && document.cookie.includes('jm_auth_session')));

  if (isMemberPortalPage || isAuthAssistant) {
    return null;
  }

  return (
    <>
      <header
        className={`header-wrapper rd-navbar ${isTerminalPage ? 'header-terminal' : ''}`}
        role="banner"
      >
        <div className="header-container" style={isTerminalPage ? { maxWidth: '1720px' } : undefined}>
          {/* Brand Identity on the Left */}
          <Link
            href="/"
            className="brand-group"
            aria-label="Velarion Academy Homepage"
            style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px' }}
          >
            <picture>
              {theme === 'dark' ? (
                <>
                  <source srcSet="/velarion_brand_dark.webp" type="image/webp" />
                  <img
                    src="/velarion_brand_dark.png"
                    alt="VELARION"
                    width={148}
                    height={38}
                    style={{ height: isTerminalPage ? '30px' : '34px', width: 'auto', display: 'block' }}
                    fetchPriority="high"
                  />
                </>
              ) : (
                <>
                  <source srcSet="/velarion_brand_navy.webp" type="image/webp" />
                  <img
                    src="/velarion_brand_navy.png"
                    alt="VELARION"
                    width={148}
                    height={38}
                    style={{ height: isTerminalPage ? '30px' : '34px', width: 'auto', display: 'block' }}
                    fetchPriority="high"
                  />
                </>
              )}
            </picture>
            <span
              className="badge-vermilion"
              style={{
                fontSize: '9.5px',
                fontWeight: 700,
                letterSpacing: '0.08em',
                padding: '2px 8px',
                borderRadius: '4px',
              }}
            >
              <span>XAU/USD</span>
            </span>
            {isTerminalPage && (
              <span
                style={{
                  fontSize: '10.5px',
                  fontWeight: 700,
                  fontFamily: 'var(--font-sans)',
                  color: 'var(--rd-gold-text)',
                  background: 'var(--rd-gold-subtle)',
                  border: '1px solid rgba(212, 160, 60, 0.4)',
                  padding: '2px 7px',
                  borderRadius: '4px',
                  lineHeight: 1.2,
                }}
              >
                Terminal
              </span>
            )}
          </Link>

          {/* Desktop Navigation - Minimal Directions with Dropdown Menus */}
          <nav className="nav-desktop" ref={navRef} aria-label="Main Navigation">
            <Link
              href="/"
              className={`nav-link-item ${pathname === '/' ? 'active' : ''}`}
              aria-current={pathname === '/' ? 'page' : undefined}
            >
              Home
            </Link>

            <Link
              href="/academy"
              className={`nav-link-item ${pathname === '/academy' || pathname.startsWith('/academy/') ? 'active' : ''}`}
              aria-current={pathname === '/academy' ? 'page' : undefined}
            >
              Forex Academy
            </Link>

            {/* Platform Dropdown */}
            <div
              className={styles.dropdownGroup}
              onMouseEnter={() => handleMouseEnter('platform')}
              onMouseLeave={handleMouseLeave}
            >
              <button
                type="button"
                onClick={() => handleTriggerClick('platform')}
                className={`${styles.dropdownTrigger} ${isPlatformActive ? styles.triggerActive : ''}`}
                aria-expanded={openDropdown === 'platform'}
                aria-haspopup="true"
              >
                <span>Platform</span>
                <svg
                  width="10"
                  height="10"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={`${styles.chevron} ${openDropdown === 'platform' ? styles.chevronOpen : ''}`}
                  aria-hidden="true"
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>

              {openDropdown === 'platform' && (
                <div className={styles.dropdownMenu} role="menu" aria-label="Platform options">
                  {PLATFORM_DROPDOWN.items.map((sub) => {
                    const isSubActive = pathname === sub.href || pathname.startsWith(`${sub.href}/`);
                    return (
                      <Link
                        key={sub.href}
                        href={sub.href}
                        onClick={() => setOpenDropdown(null)}
                        className={`${styles.dropdownItem} ${isSubActive ? styles.itemActive : ''}`}
                        role="menuitem"
                      >
                        <span className={styles.itemIcon} aria-hidden="true">
                          {sub.icon}
                        </span>
                        <div className={styles.itemContent}>
                          <span className={styles.itemTitle}>{sub.label}</span>
                          <span className={styles.itemDescription}>{sub.description}</span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            {/* About Dropdown */}
            <div
              className={styles.dropdownGroup}
              onMouseEnter={() => handleMouseEnter('about')}
              onMouseLeave={handleMouseLeave}
            >
              <button
                type="button"
                onClick={() => handleTriggerClick('about')}
                className={`${styles.dropdownTrigger} ${isAboutActive ? styles.triggerActive : ''}`}
                aria-expanded={openDropdown === 'about'}
                aria-haspopup="true"
              >
                <span>About</span>
                <svg
                  width="10"
                  height="10"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={`${styles.chevron} ${openDropdown === 'about' ? styles.chevronOpen : ''}`}
                  aria-hidden="true"
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>

              {openDropdown === 'about' && (
                <div className={styles.dropdownMenu} role="menu" aria-label="About options">
                  {ABOUT_DROPDOWN.items.map((sub) => {
                    const isSubActive = pathname === sub.href || pathname.startsWith(`${sub.href}/`);
                    return (
                      <Link
                        key={sub.href}
                        href={sub.href}
                        onClick={() => setOpenDropdown(null)}
                        className={`${styles.dropdownItem} ${isSubActive ? styles.itemActive : ''}`}
                        role="menuitem"
                      >
                        <span className={styles.itemIcon} aria-hidden="true">
                          {sub.icon}
                        </span>
                        <div className={styles.itemContent}>
                          <span className={styles.itemTitle}>{sub.label}</span>
                          <span className={styles.itemDescription}>{sub.description}</span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </nav>

          {/* Right Action Group */}
          <div className="header-actions" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {/* Eye-Comfort Light / Dark Mode Toggle */}
            <button
              onClick={toggleTheme}
              className="rd-nav-btn-ghost"
              title="Toggle Light / Dark Theme"
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              type="button"
              style={{ gap: '5px', padding: '0 10px' }}
            >
              {theme === 'dark' ? (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="12" cy="12" r="5" />
                  <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
                </svg>
              ) : (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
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
                    className="rd-nav-btn-ghost"
                    style={{ cursor: 'default', gap: '5px' }}
                    title="Linked JustMarkets MT5 Account"
                  >
                    <span style={{ color: 'var(--rd-text-muted)' }}>MT5</span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                      {mt5Info.display}
                    </span>
                  </span>
                ) : (
                  <Link
                    href="/accounts"
                    className="rd-nav-btn-ghost"
                    style={{
                      color: 'var(--rd-gold-text)',
                      borderColor: 'rgba(212, 160, 60, 0.45)',
                      background: 'var(--rd-gold-subtle)',
                    }}
                    title="Click to link your JustMarkets MT5 Account"
                  >
                    Link MT5 Account
                  </Link>
                )}

                <Link href="/overview" className="rd-nav-btn-ghost">
                  Dashboard
                </Link>

                {!isTerminalPage && (
                  <Link href="/terminal" className="rd-nav-btn-gold">
                    Terminal
                  </Link>
                )}

                <button
                  onClick={handleLogout}
                  className="rd-nav-btn-ghost"
                  aria-label="Logout from MT5 Session"
                  type="button"
                >
                  Logout
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Link href="/login" className="rd-nav-btn-ghost">
                  Login
                </Link>
                {pathname === '/academy' ? (
                  <Link
                    href="/academy/lesson-1"
                    className="rd-nav-btn-vermilion"
                    aria-label="Begin Lesson 01 on Forex Academy"
                  >
                    <span>Begin Lesson 01</span>
                    <span aria-hidden="true">&rarr;</span>
                  </Link>
                ) : pathname.startsWith('/academy/') ? (
                  <Link
                    href="/terminal"
                    className="rd-nav-btn-vermilion"
                    aria-label="Open Live MT5 Terminal"
                  >
                    <span>Live Terminal</span>
                    <span aria-hidden="true">&rarr;</span>
                  </Link>
                ) : (
                  <Link
                    href="/academy"
                    className="rd-nav-btn-vermilion"
                    aria-label="Start Learning Free on Forex Academy"
                  >
                    <span>Start Learning Free</span>
                    <span aria-hidden="true">&rarr;</span>
                  </Link>
                )}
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
            <Link
              href="/"
              onClick={() => setMobileMenuOpen(false)}
              className={`mobile-nav-link ${pathname === '/' ? 'active' : ''}`}
              aria-current={pathname === '/' ? 'page' : undefined}
              style={{ color: pathname === '/' ? 'var(--accent-gold)' : 'var(--text-primary)', fontWeight: pathname === '/' ? 700 : 500 }}
            >
              <span>Home</span>
            </Link>

            <Link
              href="/academy"
              onClick={() => setMobileMenuOpen(false)}
              className={`mobile-nav-link ${pathname.startsWith('/academy') ? 'active' : ''}`}
              aria-current={pathname.startsWith('/academy') ? 'page' : undefined}
              style={{ color: pathname.startsWith('/academy') ? 'var(--accent-gold)' : 'var(--text-primary)', fontWeight: pathname.startsWith('/academy') ? 700 : 500 }}
            >
              <span>Forex Academy</span>
            </Link>

            <div className={styles.mobileGroupTitle}>Platform &amp; Tools</div>
            {PLATFORM_DROPDOWN.items.map((item) => {
              const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`mobile-nav-link ${isActive ? 'active' : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                  style={{
                    color: isActive ? 'var(--accent-gold)' : 'var(--text-primary)',
                    fontWeight: isActive ? 700 : 500,
                    paddingLeft: '20px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                  }}
                >
                  <span style={{ color: isActive ? 'var(--accent-gold)' : 'var(--text-muted)' }}>
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </Link>
              );
            })}

            <div className={styles.mobileGroupTitle}>About Velarion</div>
            {ABOUT_DROPDOWN.items.map((item) => {
              const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`mobile-nav-link ${isActive ? 'active' : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                  style={{
                    color: isActive ? 'var(--accent-gold)' : 'var(--text-primary)',
                    fontWeight: isActive ? 700 : 500,
                    paddingLeft: '20px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                  }}
                >
                  <span style={{ color: isActive ? 'var(--accent-gold)' : 'var(--text-muted)' }}>
                    {item.icon}
                  </span>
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
                  <Link
                    href="/academy"
                    onClick={() => setMobileMenuOpen(false)}
                    className="btn btn-primary"
                    style={{ width: '100%', padding: '12px', fontSize: '13px', textAlign: 'center', backgroundColor: 'var(--accent-gold)', color: '#07130F', borderRadius: '6px', fontWeight: 700, textDecoration: 'none' }}
                  >
                    Start Learning Free
                  </Link>
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="btn btn-secondary"
                    style={{ width: '100%', padding: '10px', fontSize: '13px', textAlign: 'center', textDecoration: 'none', background: 'var(--bg-surface-2)', color: 'var(--text-primary)', border: '1px solid var(--border-default)', borderRadius: '6px' }}
                  >
                    Login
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
                          color: 'var(--accent-gold, #D4AD58)',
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
                          color: 'var(--accent-gold, #D4AD58)',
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
                    href="/overview"
                    onClick={() => setMobileMenuOpen(false)}
                    className="btn btn-primary"
                    style={{
                      width: '100%',
                      padding: '12px',
                      fontSize: '13px',
                      textAlign: 'center',
                      textDecoration: 'none',
                      backgroundColor: 'var(--accent-gold)',
                      color: '#07130F',
                      borderRadius: '6px',
                      fontWeight: 700,
                    }}
                  >
                    Go to Dashboard &rarr;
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
