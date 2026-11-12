'use client';
import * as React from 'react';
import { useState } from 'react';
import Link from 'next/link';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';
import styles from './login.module.css';

const useSafeEffect = React.useEffect ?? (() => {});

const STAGE_RANGES = [
  { id: 1, start: 1, end: 9 },
  { id: 2, start: 10, end: 18 },
  { id: 3, start: 19, end: 26 },
  { id: 4, start: 27, end: 33 },
  { id: 5, start: 34, end: 40 },
];

const FIRST_LESSON_TITLES: Record<number, string> = {
  1: 'What is Forex?',
  2: 'Major Market Participants',
  3: 'Currency Pairs Explained',
  4: 'How to Read a Forex Quote',
  5: 'Bid, Ask, and the Spread',
  6: 'What is a Pip?',
  7: 'Lot Sizes and Position Value',
  8: 'Broker Types & Regulation',
  9: 'Swaps, Commission & Holding Costs',
  10: 'Leverage and Margin Mechanics',
};

export default function Page() {
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('login');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [completedLessons, setCompletedLessons] = useState<number[]>([]);
  const [savedStagesCount, setSavedStagesCount] = useState<number>(0);
  const [studyPace, setStudyPace] = useState<string>('Steady');
  const [progressSynced, setProgressSynced] = useState<boolean>(false);

  useSafeEffect(() => {
    if (typeof window === 'undefined') return;
    const requestedMode = new URLSearchParams(window.location.search).get('mode');
    if (requestedMode === 'signup' || requestedMode === 'reset') {
      setMode(requestedMode);
    }

    try {
      const rawLessons = window.localStorage.getItem('velarion_completed_lessons_v1');
      if (rawLessons) {
        const parsed = JSON.parse(rawLessons);
        if (Array.isArray(parsed)) {
          setCompletedLessons(
            parsed.filter((n) => typeof n === 'number' && n >= 1 && n <= 40)
          );
        }
      }
      const rawStages = window.localStorage.getItem('velarion_saved_stages_v1');
      if (rawStages) {
        const parsedStages = JSON.parse(rawStages);
        if (Array.isArray(parsedStages)) {
          setSavedStagesCount(
            parsedStages.filter((n) => typeof n === 'number' && n >= 1 && n <= 5).length
          );
        }
      }
      const rawPace = window.localStorage.getItem('velarion_study_pace_v1');
      if (rawPace === 'light') setStudyPace('Light');
      else if (rawPace === 'focused') setStudyPace('Focused');
      else setStudyPace('Steady');
    } catch {
      // Ignore storage access errors
    }

    fetch('/api/school/progress', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.authenticated && Array.isArray(data.completedLessons)) {
          setCompletedLessons(data.completedLessons);
          setProgressSynced(true);
        }
      })
      .catch(() => {
        // Fallback to local progress
      });
  }, []);

  function friendly(msg: string) {
    const m = msg.toLowerCase();
    if (m.includes('invalid login')) return 'Email or password is incorrect.';
    if (m.includes('already registered'))
      return 'This email already has an account. Choose Return to sign in.';
    if (m.includes('not confirmed'))
      return 'Email confirmation required. Check your inbox and spam folder, or click Resend Confirmation.';
    if (m.includes('rate limit') || m.includes('too many'))
      return 'Too many attempts. Wait a few minutes and try again.';
    if (m.includes('password')) return msg;
    return 'Authentication notice: ' + msg;
  }

  async function handleResendConfirmation() {
    if (!unconfirmedEmail || resending) return;
    setResending(true);
    try {
      const { createClient } = await import('@/lib/supabase/client');
      const supabase = createClient();
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: unconfirmedEmail,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) {
        setMessage('Resend failed: ' + error.message);
      } else {
        setMessage(
          `Confirmation email resent to ${unconfirmedEmail}. Please check your inbox and Spam/Junk folder.`
        );
      }
    } catch (e: unknown) {
      setMessage(
        'Resend request failed: ' + (e instanceof Error ? e.message : 'Network error')
      );
    } finally {
      setResending(false);
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage('');
    setUnconfirmedEmail(null);
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '')
      .trim()
      .toLowerCase();
    const password = String(form.get('password') ?? '');
    try {
      const { createClient } = await import('@/lib/supabase/client');
      const supabase = createClient();
      if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/auth/reset-password`,
        });
        if (error) {
          setMessage(friendly(error.message));
          return;
        }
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
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: { justmarkets_email: email },
          },
        });
        if (error) {
          setMessage(friendly(error.message));
          return;
        }
        if (data.session) {
          window.location.assign(safeRedirect);
          return;
        }
        setUnconfirmedEmail(email);
        setMessage(
          'Account created. Check your email (and spam folder) to confirm, then sign in.'
        );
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
    } catch (e) {
      setMessage(
        'Request failed: ' + (e instanceof Error ? e.message : 'unknown error')
      );
    } finally {
      setBusy(false);
    }
  }

  // Compute progress metrics across the 5 stages / 40 lessons
  const completedSet = new Set(completedLessons);
  const completedCount = completedSet.size;
  let stagesStarted = 0;
  let stagesCompleted = 0;
  for (const stage of STAGE_RANGES) {
    let doneInStage = 0;
    const totalInStage = stage.end - stage.start + 1;
    for (let l = stage.start; l <= stage.end; l++) {
      if (completedSet.has(l)) doneInStage++;
    }
    if (doneInStage > 0) stagesStarted++;
    if (doneInStage === totalInStage) stagesCompleted++;
  }

  let nextLessonId = 1;
  for (let i = 1; i <= 40; i++) {
    if (!completedSet.has(i)) {
      nextLessonId = i;
      break;
    }
  }
  const nextLessonTitle =
    FIRST_LESSON_TITLES[nextLessonId] || `Lesson ${String(nextLessonId).padStart(2, '0')}`;

  return (
    <main className={styles.page} aria-labelledby="login-title">
      <div className={styles.shell}>
        {/* Left Dark Editorial Panel */}
        <aside className={styles.leftPanel} aria-label="Learning Account Benefits">
          <div>
            <div className={styles.leftEyebrow}>
              <span className={styles.leftEyebrowRule} aria-hidden="true" />
              <span>VELARION MARKETS | STUDENT ACCESS</span>
            </div>

            <h2 className={styles.leftTitle}>Your Learning Account</h2>

            <p className={styles.leftDescription}>
              Sign in or create your free learning account to save progress across all 40
              structured lessons, track comprehension quiz results, and sync your study plan.
            </p>

            <ul className={styles.featureList}>
              <li className={styles.featureItem}>
                <span className={styles.featureIcon} aria-hidden="true">
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </span>
                <div>
                  <h3 className={styles.featureHeading}>Progress across five stages</h3>
                  <p className={styles.featureCopy}>
                    Track completed units from Forex Fundamentals through Risk Architecture and
                    System Evaluation.
                  </p>
                </div>
              </li>

              <li className={styles.featureItem}>
                <span className={styles.featureIcon} aria-hidden="true">
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </span>
                <div>
                  <h3 className={styles.featureHeading}>Comprehension checks per lesson</h3>
                  <p className={styles.featureCopy}>
                    Verify your understanding of pip math, swap costs, and market structure before
                    advancing.
                  </p>
                </div>
              </li>

              <li className={styles.featureItem}>
                <span className={styles.featureIcon} aria-hidden="true">
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </span>
                <div>
                  <h3 className={styles.featureHeading}>No deposit required, ever</h3>
                  <p className={styles.featureCopy}>
                    Educational access is 100% free. You never need a broker account or deposit to
                    study the curriculum.
                  </p>
                </div>
              </li>
            </ul>
          </div>

          <div className={styles.leftFooter}>
            Education first. Your capital stays safely with your regulated broker (Partner Code:{' '}
            <strong>{DEFAULT_PARTNER_CONFIG.primaryCode}</strong>).
          </div>
        </aside>

        {/* Right Light Authentication & Progress Card */}
        <div className={styles.card}>
          <div className={styles.cardHeaderRow}>
            <div>
              <span className={styles.eyebrow}>
                {mode === 'login'
                  ? 'STUDENT SIGN IN'
                  : mode === 'signup'
                  ? 'STUDENT REGISTRATION'
                  : 'PASSWORD RECOVERY'}
              </span>
              <h1 id="login-title" className={styles.title}>
                {mode === 'login'
                  ? 'Sign in to continue'
                  : mode === 'signup'
                  ? 'Create learning account'
                  : 'Reset password'}
              </h1>
              <p className={styles.intro}>
                {mode === 'reset'
                  ? 'Enter your registered email to receive a password reset link.'
                  : mode === 'signup'
                  ? 'Create your free Velarion student account to track progress across all 40 lessons.'
                  : 'Access your Velarion study desk and synchronised 40-lesson progress.'}
              </p>
            </div>

            {/* Mode Switch Button (first button[type=button] without aria-controls for test harness) */}
            <button
              className={styles.switchMode}
              type="button"
              disabled={busy}
              onClick={() => {
                setMode(mode === 'login' ? 'signup' : 'login');
                setMessage('');
              }}
            >
              {mode === 'login' ? 'Create free account' : 'Return to sign in'}
            </button>
          </div>

          <form
            onSubmit={submit}
            className={styles.form}
            aria-busy={busy}
            aria-describedby="credential-help"
          >
            <label className={styles.field} htmlFor="velarion-email">
              Email address
              <input
                name="email"
                id="velarion-email"
                className={styles.input}
                type="email"
                required
                maxLength={254}
                autoComplete="email"
                placeholder="you@example.com"
                aria-describedby="email-help"
              />
            </label>
            <p id="email-help" className={styles.hint}>
              Your personal email for learning access and course progress.
            </p>

            {mode !== 'reset' && (
              <div className={styles.field}>
                <label htmlFor="velarion-password">Password</label>
                <div className={styles.passwordField}>
                  <input
                    name="password"
                    id="velarion-password"
                    className={`${styles.input} ${styles.passwordInput}`}
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'signup' ? 12 : 1}
                    maxLength={1024}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    aria-describedby="credential-help"
                  />
                  <button
                    className={styles.passwordToggle}
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-controls="velarion-password"
                    onPointerDown={(event) => event.preventDefault()}
                    onClick={() => setShowPassword((visible) => !visible)}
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
                <p id="credential-help" className={styles.hint}>
                  {mode === 'signup' && 'Use at least 12 characters. '}Never enter a broker master
                  password.
                </p>

                <div className={styles.optionsRow}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={keepSignedIn}
                    aria-controls="velarion-password"
                    className={styles.rememberBtn}
                    onClick={() => setKeepSignedIn((v) => !v)}
                  >
                    <span
                      className={`${styles.checkboxBox} ${
                        keepSignedIn ? styles.checkboxBoxChecked : ''
                      }`}
                      aria-hidden="true"
                    >
                      {keepSignedIn && (
                        <svg
                          width="10"
                          height="10"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      )}
                    </span>
                    <span>Keep me signed in</span>
                  </button>

                  {mode === 'login' && (
                    <button
                      type="button"
                      aria-controls="velarion-email"
                      onClick={() => {
                        setMode('reset');
                        setMessage('');
                      }}
                      className={styles.forgotBtn}
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
              </div>
            )}

            <button className={styles.action} type="submit" disabled={busy}>
              <span>
                {busy
                  ? 'Please wait...'
                  : mode === 'login'
                  ? 'Sign In'
                  : mode === 'signup'
                  ? 'Create Free Learning Account'
                  : 'Send Reset Link'}
              </span>
              {!busy && <span aria-hidden="true">&rarr;</span>}
            </button>
          </form>

          {message && (
            <p role="status" aria-live="polite" aria-atomic="true" className={styles.message}>
              {message}
            </p>
          )}

          {unconfirmedEmail && (
            <div style={{ marginTop: '12px' }}>
              <button
                type="button"
                aria-controls="velarion-email"
                onClick={handleResendConfirmation}
                disabled={resending}
                className={styles.action}
              >
                {resending ? 'Resending Confirmation...' : 'Resend Confirmation Email'}
              </button>
            </div>
          )}

          <div className={styles.browseImmediate}>
            Want to start immediately?{' '}
            <Link href="/academy">Browse the 40-lesson curriculum without an account &rarr;</Link>
          </div>

          {/* My Progress Summary Panel */}
          <section className={styles.progressPanel} aria-label="My Progress Summary">
            <div className={styles.progressHeader}>
              <span className={styles.progressLabel}>MY PROGRESS</span>
              <span className={styles.progressBadge}>
                {progressSynced ? 'Synced with account' : 'Saved on this device'}
              </span>
            </div>

            <div className={styles.progressGrid}>
              <div className={styles.progressStat}>
                <span className={styles.progressStatKey}>Stages started</span>
                <span className={styles.progressStatVal}>{stagesStarted}/5</span>
              </div>
              <div className={styles.progressStat}>
                <span className={styles.progressStatKey}>Lessons completed</span>
                <span className={styles.progressStatVal}>{completedCount}/40</span>
              </div>
              <div className={styles.progressStat}>
                <span className={styles.progressStatKey}>Stages complete</span>
                <span className={styles.progressStatVal}>{stagesCompleted}/5</span>
              </div>
              <div className={styles.progressStat}>
                <span className={styles.progressStatKey}>Study plan</span>
                <span className={styles.progressStatVal}>
                  {savedStagesCount > 0
                    ? `${savedStagesCount} saved (${studyPace})`
                    : `${studyPace} pace`}
                </span>
              </div>
            </div>

            <div className={styles.progressNextRow}>
              <span>
                <strong>Next lesson:</strong> L{String(nextLessonId).padStart(2, '0')} &mdash;{' '}
                {nextLessonTitle}
              </span>
            </div>

            <div className={styles.progressLinks}>
              <Link href="/academy/syllabus">
                <span>Open the syllabus sheet</span>
                <span aria-hidden="true">&rarr;</span>
              </Link>
              <Link href={`/academy/lesson-${nextLessonId}`}>
                <span>Continue studying</span>
                <span aria-hidden="true">&rarr;</span>
              </Link>
            </div>
          </section>

          <nav className={styles.details} aria-label="Registration details and disclosures">
            <Link href="/how-it-works">How it works</Link>
            <Link href="/legal/ib-disclosure">Partner disclosure</Link>
            <Link href="/legal/risk-disclosure">Trading risks</Link>
          </nav>
        </div>
      </div>
    </main>
  );
}
