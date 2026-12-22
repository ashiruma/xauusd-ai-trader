import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import SignOutButton from '@/components/SignOutButton';
import OnboardingAccountForm from '@/components/onboarding/OnboardingAccountForm';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';
import { getPartnerRotationState } from '@/lib/server/partner-store';
import { getMemberEaLicenses } from '@/lib/server/ea-license-store';
import { isStaffAdmin } from '@/lib/admin';
import styles from './onboarding.module.css';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const journey = [
  {
    number: '01',
    title: 'Register via official partner link',
    copy: 'Open your JustMarkets profile under our active IB partner code so your Free Access license qualifies.',
  },
  {
    number: '02',
    title: 'Complete verification (KYC)',
    copy: 'Verify your identity directly inside JustMarkets. Velarion never collects KYC files or holds client funds.',
  },
  {
    number: '03',
    title: 'Open an MT5 trading account',
    copy: 'Create an MT5 Standard Cent (recommended from $10+) or Standard demo/live account.',
  },
  {
    number: '04',
    title: 'Submit MT5 ID & get runtime license key',
    copy: 'Bind your numeric MT5 Account ID to receive your WebRequest runtime license key — zero broker passwords required.',
  },
];

export default async function Onboarding() {
  const partnerState = await getPartnerRotationState();
  const activePartnerCode = partnerState.activeCode || DEFAULT_PARTNER_CONFIG.primaryCode;
  const activePartnerLink = partnerState.activeLink || DEFAULT_PARTNER_CONFIG.primaryLink;
  let authenticated = false;
  let isVerified = false;
  let isAdmin = false;
  let mt5AccountId: string | null = null;
  let userEmail: string | null = null;
  let existingLicenseKey: string | null = null;

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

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

      const licenses = await getMemberEaLicenses({
        userId: user.id,
        email: userEmail,
        mt5AccountId,
      });
      existingLicenseKey = licenses[0]?.licenseKey ?? null;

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
            <div className={styles.eyebrow}>VELARION / 4-STEP EA CONNECTION</div>
            <div className={styles.signal}>
              <span /> {mt5AccountId ? 'MT5 account recorded' : 'Free IB Access Setup'}
            </div>
            <h1 id="onboarding-title">Connect your MT5 terminal in four steps.</h1>
            <p className={styles.lede}>
              {mt5AccountId
                ? `Your MT5 account #${mt5AccountId} is recorded for runtime EA licensing and account-scoped telemetry.`
                : 'Follow the four steps to bind your JustMarkets MT5 Account ID and receive your runtime license key.'}
            </p>
            <Journey />
          </section>
          <section className={styles.setupCard} aria-labelledby="setup-card-title">
            <div className={styles.cardKicker}>STEP 04 / RUNTIME LICENSE</div>
            <h2 id="setup-card-title">
              {mt5AccountId ? 'Your account is recorded' : 'Bind your MT5 Account ID'}
            </h2>
            <p className={styles.cardIntro}>
              {mt5AccountId
                ? 'Download the compiled MT5 EA or continue to the Forex Academy while your connection completes.'
                : 'Enter your JustMarkets MT5 Account ID and registered email to provision your runtime license key. Never enter a broker password.'}
            </p>
            {!mt5AccountId && (
              <OnboardingAccountForm
                initialAccountId={mt5AccountId}
                userEmail={userEmail}
                partnerCode={activePartnerCode}
                partnerLink={activePartnerLink}
              />
            )}
            {mt5AccountId && (
              <div className={styles.connectedState} role="status">
                <span className={styles.connectedDot} />
                <div>
                  <strong>MT5 #{mt5AccountId} recorded</strong>
                  <span>
                    {existingLicenseKey
                      ? `License Key: ${existingLicenseKey}`
                      : 'Ready for EA download and WebRequest verification.'}
                  </span>
                </div>
              </div>
            )}
            <div className={styles.cardLinks}>
              <Link href="/accounts" className={styles.primaryAction}>
                Open Account Connection Desk <span aria-hidden="true">&rarr;</span>
              </Link>
              <Link href="/connect#downloads" className={styles.secondaryAction}>
                Download MT5 EA &amp; WebRequest Setup <span aria-hidden="true">&rarr;</span>
              </Link>
              <Link href="/academy" className={styles.secondaryAction}>
                Open Forex Academy <span aria-hidden="true">&rarr;</span>
              </Link>
            </div>
            <div className={styles.partnerCard}>
              <span className={styles.miniLabel}>STEP 01 / JUSTMARKETS IB LINK</span>
              <strong>Partner Code: {activePartnerCode}</strong>
              <p>
                Use the official partner route for 100% Free Access. Downloading the EA is optional &mdash; our managed connection lets the system decide for you.
              </p>
              <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
                <a href={activePartnerLink} target="_blank" rel="noopener noreferrer sponsored">
                  Open JustMarkets <span aria-hidden="true">&rarr;</span>
                </a>
                <Link href="/connect#downloads">
                  Optional EA Download <span aria-hidden="true">&rarr;</span>
                </Link>
              </div>
            </div>
            <div className={styles.accountActions}>
              {isAdmin && (
                <Link href="/control" className={styles.secondaryAction}>
                  Admin dashboard <span aria-hidden="true">&rarr;</span>
                </Link>
              )}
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
          <div className={styles.signal}>
            <span /> Education first &middot; Local MT5 runtime licensing
          </div>
          <h1 id="onboarding-title">Meet the gold market with more perspective.</h1>
          <p className={styles.lede}>
            A calm, structured workspace for learning XAUUSD, binding your MT5 account via WebRequest runtime keys, and trading with discipline.
          </p>
          <Journey />
          <div className={styles.storyNote}>
            <strong>Built around clarity.</strong>
            <span>No custody. No broker passwords. No promises of returns.</span>
          </div>
        </section>
        <section className={styles.setupCard} aria-labelledby="setup-card-title">
          <div className={styles.cardKicker}>FIRST VISIT</div>
          <h2 id="setup-card-title">Start with your workspace</h2>
          <p className={styles.cardIntro}>
            Create your Velarion login to track lessons and manage your runtime license key, or jump straight to the 4-step MT5 EA connection flow.
          </p>
          <div className={styles.actionStack}>
            <Link href="/login?mode=signup" className={styles.primaryAction}>
              Create your account <span aria-hidden="true">&rarr;</span>
            </Link>
            <Link href="/connect" className={styles.secondaryAction}>
              Free Connection &amp; Optional EA Download <span aria-hidden="true">&rarr;</span>
            </Link>
            <Link href="/login" className={styles.secondaryAction}>
              I already have an account <span aria-hidden="true">&rarr;</span>
            </Link>
          </div>
          <div className={styles.partnerCard}>
            <span className={styles.miniLabel}>FREE IB ACCESS ROUTE</span>
            <strong>Need a JustMarkets MT5 account?</strong>
            <p>
              Register using partner code <code>{activePartnerCode}</code>, open an MT5 Cent or Standard account, and never share your broker password.
            </p>
            <a href={activePartnerLink} target="_blank" rel="noopener noreferrer sponsored">
              Open JustMarkets <span aria-hidden="true">&rarr;</span>
            </a>
          </div>
          <div className={styles.cardFooter}>
            <Link href="/school-preview">
              Preview the learning path <span aria-hidden="true">&rarr;</span>
            </Link>
            <span>Free to explore</span>
          </div>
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
          <div>
            <h3>{step.title}</h3>
            <p>{step.copy}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
