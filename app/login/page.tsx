'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';
import { createClient } from '@/lib/supabase/client';
import styles from './login.module.css';
export default function Page() {
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('login');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    const requestedMode = new URLSearchParams(window.location.search).get('mode');
    if (requestedMode === 'signup' || requestedMode === 'reset') {
      setMode(requestedMode);
    }
  }, []);

  function friendly(message: string) {
    const m = message.toLowerCase();
    if (m.includes('invalid login')) return 'Email or password is incorrect.';
    if (m.includes('already registered')) return 'This email already has an account. Choose Return to sign in.';
    if (m.includes('not confirmed')) return 'Email confirmation required. Check your inbox and spam folder, or click Resend Confirmation.';
    if (m.includes('rate limit') || m.includes('too many')) return 'Too many attempts. Wait a few minutes and try again.';
    if (m.includes('password')) return message;
    return 'Authentication notice: ' + message;
  }

  async function handleResendConfirmation() {
    if (!unconfirmedEmail || resending) return;
    setResending(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: unconfirmedEmail,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) {
        setMessage('Resend failed: ' + error.message);
      } else {
        setMessage(`Confirmation email resent to ${unconfirmedEmail}. Please check your inbox and Spam/Junk folder.`);
      }
    } catch (e: any) {
      setMessage('Resend request failed: ' + (e?.message || 'Network error'));
    } finally {
      setResending(false);
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setMessage(''); setUnconfirmedEmail(null);
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '').trim().toLowerCase();
    const password = String(form.get('password') ?? '');
    try {
      const supabase = createClient();
      if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/auth/reset-password`,
        });
        if (error) { setMessage(friendly(error.message)); return; }
        setMessage('Password reset instructions sent. Please check your email inbox.');
        return;
      }
      const params = new URLSearchParams(window.location.search);
      const rawRedirect = params.get('redirect');
      const safeRedirect =
        rawRedirect && rawRedirect.startsWith('/') && !rawRedirect.startsWith('//')
          ? rawRedirect
          : '/onboarding';
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email, password,
          options: { emailRedirectTo: `${window.location.origin}/auth/callback`, data: { justmarkets_email: email } } });
        if (error) { setMessage(friendly(error.message)); return; }
        if (data.session) { window.location.assign(safeRedirect); return; }
        setUnconfirmedEmail(email);
        setMessage('Account created. Check your email (and spam folder) to confirm, then sign in.');
        return;
      }
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        if (error.message.toLowerCase().includes('not confirmed')) {
          setUnconfirmedEmail(email);
        }
        setMessage(friendly(error.message));
        return;
      }
      window.location.assign(safeRedirect);
    } catch (e) { setMessage('Request failed: ' + (e instanceof Error ? e.message : 'unknown error')); }
    finally { setBusy(false); }
  }
  return <main className={styles.page} aria-labelledby="login-title">
    <div className={styles.card}>
      <span className={styles.eyebrow}>Velarion</span>
      <h1 id="login-title" className={styles.title}>
        {mode === 'login' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Reset password'}
      </h1>
      <p className={styles.intro}>
        {mode === 'reset'
          ? 'Enter your registered email to receive a password reset link.'
          : 'Your JustMarkets email. Your own Velarion password.'}
      </p>
      <form onSubmit={submit} className={styles.form} aria-busy={busy} aria-describedby="credential-help">
        <label className={styles.field} htmlFor="velarion-email">Email
          <input name="email" id="velarion-email" className={styles.input} type="email" required maxLength={254} autoComplete="email" aria-describedby="email-help" />
        </label>
        <p id="email-help" className={styles.hint}>Use the email associated with JustMarkets.</p>
        
        {mode !== 'reset' && (
          <div className={styles.field}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label htmlFor="velarion-password">Velarion password</label>
              {mode === 'login' && (
                <button
                  type="button"
                  onClick={() => { setMode('reset'); setMessage(''); }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--accent-gold, #d4af37)',
                    fontSize: '12px',
                    cursor: 'pointer',
                    padding: 0,
                    textDecoration: 'underline',
                  }}
                >
                  Forgot password?
                </button>
              )}
            </div>
            <div className={styles.passwordField}>
              <input name="password" id="velarion-password" className={`${styles.input} ${styles.passwordInput}`} type={showPassword ? 'text' : 'password'} required minLength={mode === 'signup' ? 8 : 1} maxLength={1024} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} aria-describedby="credential-help" />
              <button className={styles.passwordToggle} type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-controls="velarion-password" onPointerDown={event => event.preventDefault()} onClick={() => setShowPassword(visible => !visible)}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                  <circle cx="12" cy="12" r="3" />
                  {showPassword && <path d="m3 3 18 18" />}
                </svg>
              </button>
            </div>
            <p id="credential-help" className={styles.hint}>{mode === 'signup' && 'Use at least 8 characters. '}Never enter a JustMarkets or MT5 password.</p>
          </div>
        )}

        <button className={`btn btn-primary ${styles.action}`} type="submit" disabled={busy}>
          {busy
            ? 'Please wait'
            : mode === 'login'
            ? 'Sign in'
            : mode === 'signup'
            ? 'Create account'
            : 'Send reset link'}
        </button>
      </form>

      <button
        className={`btn btn-secondary ${styles.action} ${styles.switchMode}`}
        type="button"
        disabled={busy}
        onClick={() => {
          setMode(mode === 'login' ? 'signup' : 'login');
          setMessage('');
        }}
      >
        {mode === 'login' ? 'Create account' : 'Return to sign in'}
      </button>

      {message && <p role="status" aria-live="polite" aria-atomic="true" className={styles.message}>{message}</p>}

      {unconfirmedEmail && (
        <div style={{ marginTop: '12px' }}>
          <button
            type="button"
            onClick={handleResendConfirmation}
            disabled={resending}
            style={{
              width: '100%',
              padding: '10px 14px',
              background: 'var(--accent-gold, #d4af37)',
              color: '#000',
              fontWeight: 700,
              fontSize: '13px',
              borderRadius: 'var(--radius-sm, 4px)',
              border: 'none',
              cursor: resending ? 'wait' : 'pointer',
              opacity: resending ? 0.7 : 1,
            }}
          >
            {resending ? 'Resending Confirmation...' : 'Resend Confirmation Email'}
          </button>
          <p style={{ fontSize: '11.5px', color: 'var(--text-muted, #94a3b8)', marginTop: '6px', textAlign: 'center', lineHeight: 1.4 }}>
            Tip: Emails from Supabase can take up to 2 minutes or arrive in your Spam/Junk folder.
          </p>
        </div>
      )}
      <div className={styles.referral}>
        <a className={styles.partnerLink} href={DEFAULT_PARTNER_CONFIG.primaryLink} target="_blank" rel="noopener noreferrer sponsored">New here? Join JustMarkets <span aria-hidden="true">↗</span><span className={styles.srOnly}> (opens in a new tab)</span></a>
        <p>Sign-in gives access to Velarion member pages. This release provides curriculum summaries only; broker linking and trading are unavailable. The JustMarkets affiliate link is optional.</p>
        <Link className={styles.detailLink} href="/how-it-works">A demo MT5 trading account ID is mandatory — see steps</Link>
      </div>
      <div className={styles.preview}>
        <p>Account review and the lesson 5 checkpoint await setup. ID submission and broker verification are not enabled. Lessons, automation and trading remain disabled.</p>
      </div>
      <nav className={styles.details} aria-label="Registration details and disclosures">
        <Link href="/how-it-works">How it works</Link>
        <Link href="/legal/ib-disclosure">Partner disclosure</Link>
        <Link href="/legal/risk-disclosure">Trading risks</Link>
      </nav>
    </div>
  </main>;
}
