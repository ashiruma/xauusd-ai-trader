'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import styles from '@/app/login/login.module.css';

export default function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');

    if (password.length < 8) {
      setMessage('Password must be at least 8 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setMessage('Passwords do not match. Please verify.');
      return;
    }

    setBusy(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password });

      if (error) {
        setMessage('Failed to update password: ' + error.message);
        return;
      }

      setIsSuccess(true);
      setMessage('Your password has been successfully updated.');
      setTimeout(() => {
        window.location.assign('/login');
      }, 2000);
    } catch (err: any) {
      setMessage('Error updating password: ' + (err?.message || 'Network error'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className={styles.page} aria-labelledby="reset-title">
      <div className={styles.card}>
        <span className={styles.eyebrow}>Velarion Markets</span>
        <h1 id="reset-title" className={styles.title}>
          Set New Password
        </h1>
        <p className={styles.intro}>
          Choose a secure password of at least 8 characters for your Velarion account.
        </p>

        {isSuccess ? (
          <div style={{ textAlign: 'center', padding: '16px 0' }}>
            <div
              style={{
                display: 'inline-block',
                padding: '4px 12px',
                background: 'var(--accent-green-subtle, rgba(16, 185, 129, 0.15))',
                borderRadius: '4px',
                fontSize: '11px',
                fontWeight: 700,
                color: 'var(--accent-green, #10b981)',
                letterSpacing: '0.8px',
                textTransform: 'uppercase',
                marginBottom: '12px',
              }}
            >
              PASSWORD UPDATED
            </div>
            <p style={{ fontSize: '14px', color: 'var(--text-primary)', margin: '0 0 16px' }}>
              Redirecting you to the sign-in page...
            </p>
            <Link
              href="/login"
              className="btn btn-primary"
              style={{ padding: '10px 20px', textDecoration: 'none', display: 'inline-block' }}
            >
              Return to Sign In &rarr;
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className={styles.form} aria-busy={busy}>
            <div className={styles.field}>
              <label htmlFor="new-password">New Password</label>
              <div className={styles.passwordField}>
                <input
                  id="new-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  maxLength={1024}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${styles.input} ${styles.passwordInput}`}
                  placeholder="At least 8 characters"
                />
                <button
                  type="button"
                  className={styles.passwordToggle}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                    <circle cx="12" cy="12" r="3" />
                    {showPassword && <path d="m3 3 18 18" />}
                  </svg>
                </button>
              </div>
            </div>

            <div className={styles.field} style={{ marginTop: '12px' }}>
              <label htmlFor="confirm-password">Confirm New Password</label>
              <input
                id="confirm-password"
                name="confirmPassword"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                maxLength={1024}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={styles.input}
                placeholder="Re-enter password"
              />
              <p id="credential-help" className={styles.hint}>
                Use at least 8 characters. Never enter a JustMarkets or MT5 password.
              </p>
            </div>

            <button
              className={`btn btn-primary ${styles.action}`}
              type="submit"
              disabled={busy}
              style={{ marginTop: '8px' }}
            >
              {busy ? 'Updating Password...' : 'Save New Password'}
            </button>
          </form>
        )}

        {message && !isSuccess && (
          <p role="status" aria-live="polite" className={styles.message}>
            {message}
          </p>
        )}

        <div style={{ marginTop: '20px', textAlign: 'center' }}>
          <Link href="/login" style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
            &larr; Back to Sign In
          </Link>
        </div>
      </div>
    </main>
  );
}
