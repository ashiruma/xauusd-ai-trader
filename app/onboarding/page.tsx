import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import SignOutButton from '@/components/SignOutButton';
import OnboardingAccountForm from '@/components/onboarding/OnboardingAccountForm';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';
import { getPartnerRotationState } from '@/lib/server/partner-store';
import { isStaffAdmin } from '@/lib/admin';
import styles from './onboarding.module.css';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const journey = [
  { number: '01', title: 'Create your workspace', copy: 'Use your own email and a separate Velarion password. Your broker password is never requested.' },
  { number: '02', title: 'Connect a demo account', copy: 'Add an MT5 account ID when you are ready. This is for account-scoped telemetry, not custody.' },
  { number: '03', title: 'Learn before you act', copy: 'Explore the School, review the risk gates, and understand the system before any future execution decision.' },
];

export default async function Onboarding() {
  const partnerState = await getPartnerRotationState();
  const activePartnerLink = partnerState.activeLink || DEFAULT_PARTNER_CONFIG.primaryLink;
  let authenticated = false;
  let isVerified = false;
  let isAdmin = false;
  let mt5AccountId: string | null = null;
  let userEmail: string | null = null;

  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (user) {
      authenticated = true;
      userEmail = user.email || null;
      const { data: profile } = await supabase
        .from('profiles')
        .select('status, is_admin, mt5_account_id')
        .eq('id', user.id)
        .maybeSingle();

      mt5AccountId = profile?.mt5_account_id || null;
      isAdmin = Boolean(profile?.is_admin) || isStaffAdmin(user.email);
      isVerified = profile?.status === 'approved' || isAdmin;

      if (isVerified && mt5AccountId) redirect('/academy');
    }
  } catch (err) {
    if (err && typeof err === 'object' && 'digest' in err) throw err;
  }

  if (authenticated) {
    return (
      <main className={styles.page}>
        <div className={styles.shell}>
          <section className={styles.story} aria-labelledby="onboarding-title">
            <div className={styles.eyebrow}>VELARION / MEMBER SETUP</div>
            <div className={styles.signal}><span /> {mt5AccountId ? 'Workspace connected' : 'Setup checkpoint'}</div>
            <h1 id="onboarding-title">A clear starting point for your market workspace.</h1>
            <p className={styles.lede}>
              {mt5AccountId
                ? `Your MT5 account #${mt5AccountId} is connected for account-scoped telemetry.`
                : 'Connect an account only when you are ready. You can explore the workspace and learning path first.'}
            </p>
            <Journey />
          </section>
          <section className={styles.setupCard} aria-labelledby="setup-card-title">
            <div className={styles.cardKicker}>NEXT STEP</div>
            <h2 id="setup-card-title">{mt5AccountId ? 'Your account is connected' : 'Connect your workspace'}</h2>
            <p className={styles.cardIntro}>
              {mt5AccountId
                ? 'Review the member areas below, or continue to the Academy.'
                : 'Enter an MT5 account ID when you want account-scoped telemetry. Never enter a broker password here.'}
            </p>
            {!mt5AccountId && <OnboardingAccountForm initialAccountId={mt5AccountId} userEmail={userEmail} />}
            {mt5AccountId && (
              <div className={styles.connectedState} role="status">
                <span className={styles.connectedDot} />
                <div><strong>Account linked</strong><span>Ready for the next review step.</span></div>
              </div>
            )}
            <div className={styles.cardLinks}>
              <Link href="/academy" className={styles.primaryAction}>Open Forex Academy <span aria-hidden="true">&rarr;</span></Link>
              <Link href="/accounts" className={styles.secondaryAction}>Account linking desk <span aria-hidden="true">→</span></Link>
            </div>
            <div className={styles.partnerCard}>
              <span className={styles.miniLabel}>BROKER CONNECTION</span>
              <strong>JustMarkets partner route</strong>
              <p>Use the official partner link for broker registration. Velarion access and broker activity remain separate.</p>
              <a href={activePartnerLink} target="_blank" rel="noopener noreferrer sponsored">Open broker link <span aria-hidden="true">&rarr;</span></a>
            </div>
            <div className={styles.accountActions}>
              {isAdmin && <Link href="/control" className={styles.secondaryAction}>Admin dashboard <span aria-hidden="true">→</span></Link>}
              <SignOutButton />
            </div>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <section className={styles.story} aria-labelledby="onboarding-title">
          <div className={styles.eyebrow}>VELARION / START HERE</div>
          <div className={styles.signal}><span /> Education first · Demo-ready by design</div>
          <h1 id="onboarding-title">Meet the gold market with more perspective.</h1>
          <p className={styles.lede}>A calm, structured workspace for learning XAUUSD, reviewing rules, and deciding what deserves your attention next.</p>
          <Journey />
          <div className={styles.storyNote}><strong>Built around clarity.</strong><span>No custody. No broker passwords. No promises of returns.</span></div>
        </section>
        <section className={styles.setupCard} aria-labelledby="setup-card-title">
          <div className={styles.cardKicker}>FIRST VISIT</div>
          <h2 id="setup-card-title">Start with your workspace</h2>
          <p className={styles.cardIntro}>Create your Velarion login, then return whenever you are ready to connect a demo MT5 account.</p>
          <div className={styles.actionStack}>
            <Link href="/login?mode=signup" className={styles.primaryAction}>Create your account <span aria-hidden="true">&rarr;</span></Link>
            <Link href="/login" className={styles.secondaryAction}>I already have an account <span aria-hidden="true">→</span></Link>
          </div>
          <div className={styles.partnerCard}>
            <span className={styles.miniLabel}>OPTIONAL BROKER STEP</span>
            <strong>Need an MT5 demo account?</strong>
            <p>Register through the official partner route, keep your account ID, and never share your broker password.</p>
            <a href={activePartnerLink} target="_blank" rel="noopener noreferrer sponsored">Open JustMarkets <span aria-hidden="true">↗</span></a>
          </div>
          <div className={styles.cardFooter}><Link href="/school-preview">Preview the learning path <span aria-hidden="true">→</span></Link><span>Free to explore</span></div>
        </section>
      </div>
    </main>
  );
}

function Journey() {
  return (
    <ol className={styles.journey} aria-label="Onboarding steps">
      {journey.map((step) => (
        <li key={step.number}>
          <span className={styles.stepNumber}>{step.number}</span>
          <div><h3>{step.title}</h3><p>{step.copy}</p></div>
        </li>
      ))}
    </ol>
  );
}
