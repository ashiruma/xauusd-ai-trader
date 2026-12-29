'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CURRICULUM_STAGES, CURRICULUM_TOTAL_LESSONS } from '@/lib/site-data';
import {
  buildAttributionQueryString,
  generateMetaEventId,
  getStoredAttribution,
  trackMetaCustomEvent,
  trackMetaEvent,
} from '@/lib/meta-pixel';
import {
  buildDiagnosticShareUrl,
  buildFacebookGroupChallengePost,
  buildFacebookSharerUrl,
} from '@/lib/diagnostic-share';
import styles from './diagnostic.module.css';

type StructureChoice = 'A' | 'B' | 'C' | null;

function ArrowRightIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="12 5 19 12 12 19" />
    </svg>
  );
}

function LayersIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polygon points="12 2 2 7 12 12 22 7 12 2" />
      <polyline points="2 17 12 22 22 17" />
      <polyline points="2 12 12 17 22 12" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

export default function DiagnosticClient() {
  const searchParams = useSearchParams();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [choice, setChoice] = useState<StructureChoice>(null);
  const [showOrderFlowOverlay, setShowOrderFlowOverlay] = useState<boolean>(false);

  // Step 2: 14-Point Risk Firewall Simulator State
  const [balance, setBalance] = useState<number>(1000);
  const [riskPct, setRiskPct] = useState<number>(1.0);
  const [slUsd, setSlUsd] = useState<number>(5.0);
  const [tpUsd, setTpUsd] = useState<number>(10.0);
  const [spreadUsd, setSpreadUsd] = useState<number>(0.24);
  const [newsLockoutActive, setNewsLockoutActive] = useState<boolean>(false);

  // Step 3: Optional Briefing Lead Capture
  const [email, setEmail] = useState<string>('');
  const [consent, setConsent] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const utmSuffix = useMemo(() => {
    return buildAttributionQueryString(searchParams);
  }, [searchParams]);

  // XAU/USD 1 standard lot = 100 oz -> $1.00 move = $100.00
  const riskUsd = Number((balance * (riskPct / 100)).toFixed(2));
  const rawLots = riskUsd / (slUsd * 100);
  const flooredLots = Math.floor(rawLots * 100) / 100;
  const effectiveLots = Math.max(0.01, flooredLots);
  const minLotOverRisk = rawLots < 0.01;
  const actualRiskAtMinLotUsd = Number((effectiveLots * slUsd * 100).toFixed(2));
  const rrRatio = Number((tpUsd / slUsd).toFixed(2));

  // Velarion Deterministic Risk Firewall Gates
  const gateDailyLoss = riskPct <= 3.0;
  const gateSpread = spreadUsd <= 0.35;
  const gateMinRR = rrRatio >= 1.5;
  const gateNews = !newsLockoutActive;
  const passedGateCount = [gateDailyLoss, gateSpread, gateMinRR, gateNews].filter(Boolean).length;
  const firewallApproved = passedGateCount === 4;

  // Discipline Readiness Score & Personalized Velarion Stage Recommendation
  const structureScore = choice === 'B' ? 50 : choice === null ? 20 : 15;
  const riskScore = Math.round((passedGateCount / 4) * 50);
  const totalScore = structureScore + riskScore;

  const recommendation = useMemo(() => {
    if (choice === 'B' && firewallApproved) {
      const stage6 = CURRICULUM_STAGES[5];
      return {
        stage: stage6,
        badge: 'INSTITUTIONAL READY TRACK',
        summary:
          'You waited for the liquidity sweep confirmation and kept all four deterministic risk firewall gates green. Your highest leverage is Stage 06: confirming ICT structure with Volume Profile, Liquidity Heatmaps, Footprint Absorption, and Net Gamma Exposure (GEX).',
        primaryCta: `Start ${stage6.stageLabel}: Order Flow & GEX`,
        secondaryHref: `/connect${utmSuffix}`,
        secondaryLabel: 'Explore Free Non-Custodial MT5 Connection',
      };
    }

    if (choice !== 'B' && firewallApproved) {
      const stage3 = CURRICULUM_STAGES[2];
      return {
        stage: stage3,
        badge: 'LIQUIDITY & STRUCTURE TRACK',
        summary:
          'Your risk sizing discipline passed the firewall checks, but the M15 chart trap showed how retail support gets swept before institutional expansion. Start at Stage 03 to master Market Structure, Session Liquidity, Order Blocks, and Fair Value Gaps.',
        primaryCta: `Start ${stage3.stageLabel}: Smart Money Concepts`,
        secondaryHref: `/strategies${utmSuffix}`,
        secondaryLabel: 'Inspect All 5 Documented Models',
      };
    }

    const stage4 = CURRICULUM_STAGES[3];
    const stage1 = CURRICULUM_STAGES[0];
    const targetStage = choice === 'B' ? stage4 : stage1;
    return {
      stage: targetStage,
      badge: choice === 'B' ? 'RISK ARCHITECTURE TRACK' : 'COMPLETE FOUNDATION TRACK',
      summary:
        choice === 'B'
          ? 'Your market structure read was sharp, but one or more trade parameters tripped Velarion\'s 14-point risk firewall. Start at Stage 04 to lock in position sizing math, asymmetrical R:R, and 3.0% daily drawdown preservation.'
          : 'The fastest way to stop giving back capital on Spot Gold is building a strict sequence from first principles. Start free at Stage 01 — covering spreads, pip value, lot math, and broker regulation — then progress straight into ICT liquidity and Order Flow.',
      primaryCta: `Start ${targetStage.stageLabel} Free (${targetStage.countText})`,
      secondaryHref: `/academy${utmSuffix}`,
      secondaryLabel: `Browse Full ${CURRICULUM_TOTAL_LESSONS}-Lesson Syllabus`,
    };
  }, [choice, firewallApproved, utmSuffix]);

  async function handleBriefingSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);
    setSubmitMessage(null);

    if (!email.trim()) {
      setSubmitError('Please enter your email address.');
      return;
    }
    if (!consent) {
      setSubmitError('Please confirm consent to receive the free study checklist.');
      return;
    }

    setSubmitting(true);
    try {
      const storedAttr = getStoredAttribution();
      const leadEventId = generateMetaEventId('lead');
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          consent,
          eventId: leadEventId,
          eventSourceUrl: typeof window !== 'undefined' ? window.location.href : undefined,
          fbclid: searchParams?.get('fbclid') || storedAttr?.fbclid,
          utm_source: searchParams?.get('utm_source') || storedAttr?.utm_source || 'facebook',
          utm_campaign:
            searchParams?.get('utm_campaign') || storedAttr?.utm_campaign || 'velarion_xauusd_diagnostic',
          ref: `diagnostic_stage_${recommendation.stage.stageNum}`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSubmitError(data.error || 'Could not save your request. Please try again.');
      } else {
        trackMetaEvent(
          'Lead',
          {
            content_name: 'XAUUSD Diagnostic Study Plan',
            content_category: recommendation.stage.stageCode,
            discipline_score: totalScore,
          },
          { eventId: leadEventId, skipServerMirror: true },
        );
        setSubmitMessage(
          `Confirmed. Your ${recommendation.stage.stageLabel} checklist and Quantitative Daily Briefing are active.`
        );
        setEmail('');
      }
    } catch {
      setSubmitError('Network error while saving your request. You can still enter the Academy free below.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleDownloadScorecard() {
    if (typeof document === 'undefined') return;
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Forest Emerald gradient background matching docs/BRANDING.md
    const grad = ctx.createLinearGradient(0, 0, 0, 630);
    grad.addColorStop(0, '#062F25');
    grad.addColorStop(1, '#0B1511');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1200, 630);

    // Subtle architectural grid
    ctx.strokeStyle = 'rgba(212, 173, 88, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x < 1200; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 630);
      ctx.stroke();
    }
    for (let y = 0; y < 630; y += 60) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(1200, y);
      ctx.stroke();
    }

    // Outer border & top vermilion rule
    ctx.strokeStyle = 'rgba(212, 173, 88, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, 1152, 582);
    ctx.fillStyle = '#FF543E';
    ctx.fillRect(24, 24, 240, 5);

    // Header
    ctx.fillStyle = '#D4AD58';
    ctx.font = '700 18px monospace';
    ctx.fillText('VELARION ACADEMY  |  XAU/USD DIAGNOSTIC SCORECARD', 64, 88);

    ctx.fillStyle = '#FF543E';
    ctx.font = '700 16px monospace';
    ctx.fillText(recommendation.badge, 64, 148);

    ctx.fillStyle = '#FFFDF7';
    ctx.font = '700 46px sans-serif';
    ctx.fillText(`${recommendation.stage.stageLabel}: ${recommendation.stage.title}`, 64, 206);

    // Score callout box on top-right
    ctx.fillStyle = 'rgba(16, 29, 23, 0.95)';
    ctx.fillRect(910, 68, 226, 134);
    ctx.strokeStyle = '#D4AD58';
    ctx.lineWidth = 2;
    ctx.strokeRect(910, 68, 226, 134);

    ctx.fillStyle = totalScore >= 75 ? '#00A879' : '#D4AD58';
    ctx.font = '700 54px monospace';
    ctx.fillText(`${totalScore}/100`, 932, 142);
    ctx.fillStyle = '#B6C2BC';
    ctx.font = '700 14px monospace';
    ctx.fillText('DISCIPLINE INDEX', 944, 178);

    // 3 Telemetry Tiles
    const tiles = [
      {
        label: 'M15 LIQUIDITY READ',
        val: choice === 'B' ? 'CONFIRMED SWEEP' : 'RETAIL TRAP CAUGHT',
        accent: choice === 'B' ? '#00A879' : '#FF543E',
      },
      {
        label: '14-POINT RISK FIREWALL',
        val: `${passedGateCount} / 4 GATES PASSED`,
        accent: firewallApproved ? '#00A879' : '#D4AD58',
      },
      {
        label: 'SIMULATED GOLD SIZING',
        val: `${effectiveLots.toFixed(2)} LOTS  |  ${rrRatio}:1 R:R`,
        accent: '#D4AD58',
      },
    ];
    tiles.forEach((tile, idx) => {
      const tx = 64 + idx * 364;
      const ty = 264;
      ctx.fillStyle = '#101D17';
      ctx.fillRect(tx, ty, 344, 152);
      ctx.strokeStyle = 'rgba(212, 173, 88, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(tx, ty, 344, 152);
      ctx.fillStyle = tile.accent;
      ctx.fillRect(tx, ty, 344, 4);

      ctx.fillStyle = '#B6C2BC';
      ctx.font = '700 14px monospace';
      ctx.fillText(tile.label, tx + 22, ty + 46);
      ctx.fillStyle = '#FFFDF7';
      ctx.font = '700 22px monospace';
      ctx.fillText(tile.val, tx + 22, ty + 102);
    });

    // Footer CTA
    ctx.fillStyle = '#FF543E';
    ctx.fillRect(64, 474, 412, 58);
    ctx.fillStyle = '#FFFDF7';
    ctx.font = '700 18px monospace';
    ctx.fillText('TEST YOUR SCORE: velarion.co.ke/diagnostic', 84, 510);

    ctx.fillStyle = '#D4AD58';
    ctx.font = '700 16px monospace';
    ctx.fillText('48 FREE INSTITUTIONAL LESSONS  |  ZERO DEPOSIT REQUIRED', 506, 502);
    ctx.fillStyle = '#8FA39A';
    ctx.font = '400 14px sans-serif';
    ctx.fillText('Educational assessment only. Leveraged Spot Gold trading carries risk of loss.', 506, 528);

    const link = document.createElement('a');
    link.download = `velarion-xauusd-scorecard-${totalScore}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();

    trackMetaCustomEvent('DiagnosticScorecardDownloaded', {
      discipline_score: totalScore,
      matched_stage: recommendation.stage.stageCode,
    });
    setShareFeedback('Scorecard PNG downloaded. Upload it directly to Facebook Groups, Feed, or Stories.');
  }

  function handleShareOnFacebook() {
    const shareUrl = buildDiagnosticShareUrl('organic_share', totalScore);
    const fbUrl = buildFacebookSharerUrl(shareUrl);
    trackMetaCustomEvent('DiagnosticScorecardShared', {
      channel: 'facebook_sharer',
      discipline_score: totalScore,
      matched_stage: recommendation.stage.stageCode,
    });
    window.open(fbUrl, '_blank', 'noopener,noreferrer,width=640,height=540');
    setShareFeedback('Opened Facebook share dialog with your diagnostic link.');
  }

  async function handleCopyGroupPost() {
    const postText = buildFacebookGroupChallengePost({
      totalScore,
      structurePassed: choice === 'B',
      passedGateCount,
      stageLabel: recommendation.stage.stageLabel,
      stageTitle: recommendation.stage.title,
      effectiveLots,
      rrRatio,
      badge: recommendation.badge,
    });
    try {
      await navigator.clipboard.writeText(postText);
      trackMetaCustomEvent('DiagnosticScorecardShared', {
        channel: 'facebook_group_copy',
        discipline_score: totalScore,
        matched_stage: recommendation.stage.stageCode,
      });
      setShareFeedback('Facebook Group challenge post copied. Paste it into any Gold or Forex discussion group.');
    } catch {
      setShareFeedback('Could not access clipboard automatically. Download the PNG scorecard or use Share on Facebook.');
    }
  }

  async function handleCopyShareLink() {
    const shareUrl = buildDiagnosticShareUrl('direct_copy', totalScore);
    try {
      await navigator.clipboard.writeText(shareUrl);
      trackMetaCustomEvent('DiagnosticScorecardShared', {
        channel: 'direct_link_copy',
        discipline_score: totalScore,
        matched_stage: recommendation.stage.stageCode,
      });
      setShareFeedback('Direct diagnostic link copied to clipboard.');
    } catch {
      setShareFeedback(`Share URL: ${shareUrl}`);
    }
  }

  function handleReset() {
    setStep(1);
    setChoice(null);
    setShowOrderFlowOverlay(false);
    setBalance(1000);
    setRiskPct(1.0);
    setSlUsd(5.0);
    setTpUsd(10.0);
    setSpreadUsd(0.24);
    setNewsLockoutActive(false);
    setSubmitMessage(null);
    setSubmitError(null);
  }

  return (
    <section className={styles.diagnosticSection} aria-label="Interactive XAU/USD Diagnostic">
      <div className="rd-container">
        <div className={styles.shell}>
          {/* Stepper Header */}
          <div className={styles.stepperHeader}>
            <div className={styles.stepperTop}>
              <span className={styles.stepperTitle}>INTERACTIVE XAU/USD EDGE &amp; RISK DIAGNOSTIC</span>
              <span className={styles.stepperBadge}>STEP 0{step} OF 03 &middot; NO ACCOUNT REQUIRED</span>
            </div>

            <div className={styles.stepButtons} role="tablist" aria-label="Diagnostic steps">
              <button
                type="button"
                role="tab"
                aria-selected={step === 1}
                onClick={() => setStep(1)}
                className={`${styles.stepTab} ${step === 1 ? styles.stepTabActive : ''} ${choice !== null && step !== 1 ? styles.stepTabDone : ''}`}
              >
                <span className={styles.stepNumCircle}>{choice !== null && step !== 1 ? 'OK' : '1'}</span>
                <span className={styles.stepTabText}>
                  <span className={styles.stepTabCode}>STEP 01</span>
                  <span className={styles.stepTabName}>Gold Liquidity Test</span>
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={step === 2}
                onClick={() => setStep(2)}
                className={`${styles.stepTab} ${step === 2 ? styles.stepTabActive : ''} ${step === 3 ? styles.stepTabDone : ''}`}
              >
                <span className={styles.stepNumCircle}>{step === 3 ? 'OK' : '2'}</span>
                <span className={styles.stepTabText}>
                  <span className={styles.stepTabCode}>STEP 02</span>
                  <span className={styles.stepTabName}>14-Point Risk Firewall</span>
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={step === 3}
                onClick={() => setStep(3)}
                className={`${styles.stepTab} ${step === 3 ? styles.stepTabActive : ''}`}
              >
                <span className={styles.stepNumCircle}>3</span>
                <span className={styles.stepTabText}>
                  <span className={styles.stepTabCode}>STEP 03</span>
                  <span className={styles.stepTabName}>Your Free Study Track</span>
                </span>
              </button>
            </div>
          </div>

          {/* Stepper Body */}
          <div className={styles.shellBody}>
            {step === 1 && (
              <div>
                <div className={styles.stepIntroRow}>
                  <div>
                    <h2 className={styles.stepHeading}>01. Spot the Institutional Liquidity Sweep</h2>
                    <p className={styles.stepSub}>
                      XAU/USD M15 opens into the London Killzone (07:30 UTC). Price built equal lows at{' '}
                      <strong>$2,648.00</strong> overnight, then spiked to <strong>$2,645.20</strong>. Choose how you would execute.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowOrderFlowOverlay((prev) => !prev)}
                    className={`${styles.overlayToggle} ${showOrderFlowOverlay ? styles.overlayToggleActive : ''}`}
                  >
                    <LayersIcon />
                    <span>{showOrderFlowOverlay ? 'Hide Order Flow Telemetry' : 'Overlay Footprint & LVN'}</span>
                  </button>
                </div>

                {/* Interactive XAU/USD M15 SVG Telemetry Chart */}
                <div className={styles.chartFrame}>
                  <div className={styles.chartTopMeta}>
                    <span className={styles.chartTicker}>XAU/USD &middot; M15 LONDON OPEN SIMULATION</span>
                    <span className={styles.chartSessionPill}>
                      {showOrderFlowOverlay ? 'STAGE 06 VIEW: FOOTPRINT + LVN + GEX' : 'RETAIL CHART VIEW: CANDLES ONLY'}
                    </span>
                  </div>

                  <svg
                    viewBox="0 0 760 230"
                    className={styles.chartSvg}
                    role="img"
                    aria-label="XAU/USD M15 liquidity sweep diagram at Asian session lows"
                  >
                    {/* Subtle horizontal price grid */}
                    <line x1="20" y1="45" x2="740" y2="45" stroke="rgba(255,255,255,0.07)" strokeWidth="1" />
                    <line x1="20" y1="100" x2="740" y2="100" stroke="rgba(255,255,255,0.07)" strokeWidth="1" />
                    <line x1="20" y1="155" x2="740" y2="155" stroke="rgba(255,255,255,0.07)" strokeWidth="1" />
                    <line x1="20" y1="205" x2="740" y2="205" stroke="rgba(255,255,255,0.07)" strokeWidth="1" />

                    {/* Price axis labels */}
                    <text x="688" y="41" fill="#8EA297" fontSize="11" fontFamily="monospace">$2,662.00</text>
                    <text x="688" y="96" fill="#8EA297" fontSize="11" fontFamily="monospace">$2,655.00</text>
                    <text x="688" y="151" fill="#D4AD58" fontSize="11" fontFamily="monospace">$2,648.00</text>
                    <text x="688" y="201" fill="#FF735E" fontSize="11" fontFamily="monospace">$2,645.20</text>

                    {/* Equal Lows / Retail Support Line */}
                    <line x1="30" y1="155" x2="675" y2="155" stroke="#D4AD58" strokeWidth="1.5" strokeDasharray="6 6" />
                    <text x="36" y="146" fill="#D4AD58" fontSize="11" fontFamily="monospace" fontWeight="700">
                      ASIAN EQUAL LOWS (RETAIL STOP CLUSTER)
                    </text>

                    {/* Optional Stage 06 Order Flow Overlay */}
                    {showOrderFlowOverlay && (
                      <g>
                        {/* Volume Profile Histogram on Left */}
                        <rect x="26" y="50" width="44" height="14" fill="rgba(212,173,88,0.28)" rx="2" />
                        <rect x="26" y="68" width="76" height="14" fill="rgba(212,173,88,0.42)" rx="2" />
                        <rect x="26" y="86" width="110" height="14" fill="rgba(212,173,88,0.65)" rx="2" />
                        <rect x="26" y="104" width="64" height="14" fill="rgba(212,173,88,0.34)" rx="2" />
                        <rect x="26" y="122" width="26" height="14" fill="rgba(0,168,121,0.38)" rx="2" />
                        <rect x="26" y="176" width="88" height="22" fill="rgba(0,168,121,0.28)" stroke="#00A879" strokeWidth="1" rx="2" />
                        <text x="142" y="97" fill="#D4AD58" fontSize="10.5" fontFamily="monospace">SESSION POC</text>
                        <text x="122" y="191" fill="#00A879" fontSize="10.5" fontFamily="monospace" fontWeight="700">
                          FOOTPRINT ASK ABSORPTION (+340% IMBALANCE) &middot; +GEX PIN
                        </text>
                      </g>
                    )}

                    {/* Price Action Polyline */}
                    <polyline
                      points="40,86 115,124 175,92 238,150 296,114 358,152 406,198 446,134 514,98 584,66 658,38"
                      fill="none"
                      stroke="#00A879"
                      strokeWidth="3"
                      strokeLinejoin="round"
                    />

                    {/* Sweep Zone Highlight */}
                    <rect
                      x="372"
                      y="160"
                      width="68"
                      height="48"
                      rx="4"
                      fill="rgba(227,66,52,0.18)"
                      stroke="#E34234"
                      strokeWidth="1.2"
                    />
                    <circle cx="406" cy="198" r="6" fill="#E34234" />
                    <text x="450" y="182" fill="#FF8A7A" fontSize="11" fontFamily="monospace" fontWeight="700">
                      LIQUIDITY SWEEP ($2,645.20)
                    </text>
                    <text x="518" y="54" fill="#00A879" fontSize="11" fontFamily="monospace" fontWeight="700">
                      DISPLACEMENT EXPANSION
                    </text>
                  </svg>
                </div>

                {/* Decision Options */}
                <div className={styles.choiceGrid}>
                  <button
                    type="button"
                    onClick={() => setChoice('A')}
                    className={`${styles.choiceBtn} ${choice === 'A' ? styles.choiceBtnSelected : ''}`}
                  >
                    <span className={styles.choiceKey}>A</span>
                    <div>
                      <div className={styles.choiceTitle}>Buy immediately at $2,648.00 equal lows with a tight stop underneath</div>
                      <div className={styles.choiceHint}>Classic retail horizontal support entry before London liquidity runs.</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setChoice('B')}
                    className={`${styles.choiceBtn} ${choice === 'B' ? styles.choiceBtnSelected : ''}`}
                  >
                    <span className={styles.choiceKey}>B</span>
                    <div>
                      <div className={styles.choiceTitle}>Wait for the stop sweep below $2,648.00 + displacement + Footprint absorption</div>
                      <div className={styles.choiceHint}>Confirm passive institutional limit absorption before committing capital.</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setChoice('C')}
                    className={`${styles.choiceBtn} ${choice === 'C' ? styles.choiceBtnSelected : ''}`}
                  >
                    <span className={styles.choiceKey}>C</span>
                    <div>
                      <div className={styles.choiceTitle}>Sell the breakdown candle at $2,645.20 without checking spread or Delta</div>
                      <div className={styles.choiceHint}>Chasing the wick break right into resting institutional buy liquidity.</div>
                    </div>
                  </button>
                </div>

                {choice && (
                  <div className={`${styles.feedbackBanner} ${choice === 'B' ? styles.feedbackPass : styles.feedbackWarn}`}>
                    {choice === 'B' ? (
                      <>
                        <strong>Institutional Read Confirmed.</strong> Equal lows act as a magnet for stop-loss liquidity. Waiting for the sweep, rapid reclaim, and Footprint ask absorption protects you from becoming exit liquidity (covered in Stages 03 and 06).
                      </>
                    ) : choice === 'A' ? (
                      <>
                        <strong>Liquidity Trap Detected.</strong> Entering right on clean equal lows places your stop inside the exact pool targeted during London open. Toggle <em>Overlay Footprint &amp; LVN</em> above to see how institutional orders absorb below the level.
                      </>
                    ) : (
                      <>
                        <strong>Chasing Exhaustion.</strong> Selling the breakdown spike into heavy passive absorption and widening spread is a primary cause of sudden Gold reversals. Velarion teaches Order Flow &amp; Delta confirmation before executing breakouts.
                      </>
                    )}
                  </div>
                )}

                <div className={styles.navFooter}>
                  <span style={{ fontSize: '12px', color: 'var(--rd-text-muted)' }}>
                    {choice ? 'Response recorded. Ready for Step 02.' : 'Select an option above or jump straight to the Risk Firewall.'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      trackMetaCustomEvent('DiagnosticStructureCompleted', {
                        choice: choice || 'skipped',
                        used_orderflow_overlay: showOrderFlowOverlay,
                      });
                      setStep(2);
                    }}
                    className="rd-btn-vermilion"
                    style={{ border: 'none', cursor: 'pointer' }}
                  >
                    <span>Next: Test the 14-Point Risk Firewall</span>
                    <ArrowRightIcon />
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div>
                <div className={styles.stepIntroRow}>
                  <div>
                    <h2 className={styles.stepHeading}>02. Run Your Trade Through the Deterministic Risk Firewall</h2>
                    <p className={styles.stepSub}>
                      Even a strong chart read fails without strict math. Dial in your XAU/USD trade parameters below to see exact 100 oz lot sizing and Velarion&apos;s unbypassable risk gates in action.
                    </p>
                  </div>
                </div>

                <div className={styles.simGrid}>
                  {/* Interactive Sliders */}
                  <div className={styles.controlsPanel}>
                    <div className={styles.sliderGroup}>
                      <div className={styles.sliderLabelRow}>
                        <label htmlFor="diag-balance" className={styles.sliderLabel}>Account Equity (USD)</label>
                        <span className={styles.sliderValue}>${balance.toLocaleString()}</span>
                      </div>
                      <input
                        id="diag-balance"
                        type="range"
                        min={100}
                        max={25000}
                        step={100}
                        value={balance}
                        onChange={(e) => setBalance(Number(e.target.value))}
                        className={styles.rangeInput}
                      />
                    </div>

                    <div className={styles.sliderGroup}>
                      <div className={styles.sliderLabelRow}>
                        <label htmlFor="diag-risk" className={styles.sliderLabel}>Risk Per Trade (Daily Ceiling: 3.0%)</label>
                        <span className={`${styles.sliderValue} ${gateDailyLoss ? styles.sliderValuePass : styles.sliderValueFail}`}>
                          {riskPct.toFixed(1)}% (${riskUsd})
                        </span>
                      </div>
                      <input
                        id="diag-risk"
                        type="range"
                        min={0.5}
                        max={5.0}
                        step={0.5}
                        value={riskPct}
                        onChange={(e) => setRiskPct(Number(e.target.value))}
                        className={styles.rangeInput}
                      />
                    </div>

                    <div className={styles.sliderGroup}>
                      <div className={styles.sliderLabelRow}>
                        <label htmlFor="diag-sl" className={styles.sliderLabel}>Stop-Loss Distance (Gold Move)</label>
                        <span className={styles.sliderValue}>${slUsd.toFixed(1)} ({Math.round(slUsd * 10)} pips)</span>
                      </div>
                      <input
                        id="diag-sl"
                        type="range"
                        min={2.0}
                        max={15.0}
                        step={0.5}
                        value={slUsd}
                        onChange={(e) => setSlUsd(Number(e.target.value))}
                        className={styles.rangeInput}
                      />
                    </div>

                    <div className={styles.sliderGroup}>
                      <div className={styles.sliderLabelRow}>
                        <label htmlFor="diag-tp" className={styles.sliderLabel}>Take-Profit Target (Min R:R 1.5:1)</label>
                        <span className={`${styles.sliderValue} ${gateMinRR ? styles.sliderValuePass : styles.sliderValueFail}`}>
                          ${tpUsd.toFixed(1)} ({rrRatio}:1 R:R)
                        </span>
                      </div>
                      <input
                        id="diag-tp"
                        type="range"
                        min={3.0}
                        max={30.0}
                        step={0.5}
                        value={tpUsd}
                        onChange={(e) => setTpUsd(Number(e.target.value))}
                        className={styles.rangeInput}
                      />
                    </div>

                    <div className={styles.sliderGroup}>
                      <div className={styles.sliderLabelRow}>
                        <label htmlFor="diag-spread" className={styles.sliderLabel}>Broker Spread (Gold Cap: $0.35)</label>
                        <span className={`${styles.sliderValue} ${gateSpread ? styles.sliderValuePass : styles.sliderValueFail}`}>
                          ${spreadUsd.toFixed(2)}
                        </span>
                      </div>
                      <input
                        id="diag-spread"
                        type="range"
                        min={0.12}
                        max={0.60}
                        step={0.02}
                        value={spreadUsd}
                        onChange={(e) => setSpreadUsd(Number(e.target.value))}
                        className={styles.rangeInput}
                      />
                    </div>

                    <div className={styles.newsToggleRow}>
                      <div>
                        <div className={styles.sliderLabel}>High-Impact Macro Event (CPI / FOMC / NFP)</div>
                        <div style={{ fontSize: '11.5px', color: 'var(--rd-text-muted)' }}>
                          Simulate entering within a scheduled macro lockout window
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setNewsLockoutActive((prev) => !prev)}
                        className={`${styles.newsToggleBtn} ${newsLockoutActive ? styles.newsToggleActive : ''}`}
                      >
                        {newsLockoutActive ? 'LOCKOUT ACTIVE' : 'NORMAL WINDOW'}
                      </button>
                    </div>
                  </div>

                  {/* Live Firewall Telemetry Output */}
                  <div className={styles.firewallPanel}>
                    <div className={styles.verdictHeader}>
                      <div>
                        <div className={styles.verdictLabel}>DETERMINISTIC RISK FIREWALL</div>
                        <div style={{ fontSize: '13px', fontWeight: 600, marginTop: '2px' }}>
                          {passedGateCount} of 4 Core Gates Passing
                        </div>
                      </div>
                      <span className={firewallApproved ? styles.verdictPillPass : styles.verdictPillBlock}>
                        {firewallApproved ? 'ORDER APPROVED' : 'ORDER BLOCKED'}
                      </span>
                    </div>

                    <div className={styles.metricPair}>
                      <div className={styles.metricBox}>
                        <div className={styles.metricBoxTitle}>COMPUTED LOT SIZE</div>
                        <div className={styles.metricBoxVal}>{effectiveLots.toFixed(2)} lots</div>
                        <div className={styles.metricBoxNote}>100 oz XAU/USD contract</div>
                      </div>
                      <div className={styles.metricBox}>
                        <div className={styles.metricBoxTitle}>RISK / REWARD</div>
                        <div className={styles.metricBoxVal}>{rrRatio}:1</div>
                        <div className={styles.metricBoxNote}>Target risk: ${riskUsd}</div>
                      </div>
                    </div>

                    <ul className={styles.gateList}>
                      <li className={styles.gateItem}>
                        <span>Max Daily Loss Gate (&le; 3.0%)</span>
                        <span className={gateDailyLoss ? styles.gateStatusPass : styles.gateStatusFail}>
                          {gateDailyLoss ? 'PASS' : 'BLOCKED'}
                        </span>
                      </li>
                      <li className={styles.gateItem}>
                        <span>Max XAU/USD Spread (&le; $0.35)</span>
                        <span className={gateSpread ? styles.gateStatusPass : styles.gateStatusFail}>
                          {gateSpread ? 'PASS' : 'BLOCKED'}
                        </span>
                      </li>
                      <li className={styles.gateItem}>
                        <span>Min Asymmetry Ratio (&ge; 1.5:1)</span>
                        <span className={gateMinRR ? styles.gateStatusPass : styles.gateStatusFail}>
                          {gateMinRR ? 'PASS' : 'BLOCKED'}
                        </span>
                      </li>
                      <li className={styles.gateItem}>
                        <span>High-Impact News Lockout</span>
                        <span className={gateNews ? styles.gateStatusPass : styles.gateStatusFail}>
                          {gateNews ? 'CLEAR' : 'LOCKED'}
                        </span>
                      </li>
                    </ul>

                    {minLotOverRisk && (
                      <div className={styles.centNotice}>
                        <strong>Small-Account Sizing Guard:</strong> A 0.01 standard lot with a ${slUsd.toFixed(1)} stop risks{' '}
                        <strong>${actualRiskAtMinLotUsd}</strong> (above your ${riskUsd} budget). Velarion Stage 04 teaches using a{' '}
                        <strong>Standard Cent</strong> account ($10+) so small balances maintain exact 1% risk math.
                      </div>
                    )}
                  </div>
                </div>

                <div className={styles.navFooter}>
                  <button type="button" onClick={() => setStep(1)} className={styles.secondaryBtn}>
                    &lt;- Back to Chart Test
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      trackMetaCustomEvent('DiagnosticFirewallCompleted', {
                        firewall_approved: firewallApproved,
                        passed_gates: passedGateCount,
                        discipline_score: totalScore,
                        matched_stage: recommendation.stage.stageCode,
                      });
                      trackMetaEvent('ViewContent', {
                        content_name: `Diagnostic Match ${recommendation.stage.stageCode}`,
                        content_category: 'diagnostic_result',
                      });
                      setStep(3);
                    }}
                    className="rd-btn-vermilion"
                    style={{ border: 'none', cursor: 'pointer' }}
                  >
                    <span>Unlock My Free Velarion Study Track</span>
                    <ArrowRightIcon />
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div>
                <div className={styles.resultHeroCard}>
                  <div className={styles.resultTopRow}>
                    <div>
                      <div className={styles.resultEyebrow}>{recommendation.badge}</div>
                      <h2 className={styles.resultTitle}>
                        {recommendation.stage.stageLabel}: {recommendation.stage.title}
                      </h2>
                    </div>
                    <div className={styles.scoreChip}>
                      <div className={styles.scoreChipNum}>{totalScore}/100</div>
                      <div className={styles.scoreChipLabel}>DISCIPLINE INDEX</div>
                    </div>
                  </div>

                  <p className={styles.resultDesc}>{recommendation.summary}</p>

                  <div className={styles.resultMetaGrid}>
                    <div className={styles.resultMetaTile}>
                      <div className={styles.resultMetaTileLabel}>MATCHED MODULE</div>
                      <div className={styles.resultMetaTileVal}>{recommendation.stage.rangeText}</div>
                    </div>
                    <div className={styles.resultMetaTile}>
                      <div className={styles.resultMetaTileLabel}>SIMULATED SIZING</div>
                      <div className={styles.resultMetaTileVal}>
                        {effectiveLots.toFixed(2)} lots &middot; {rrRatio}:1 R:R
                      </div>
                    </div>
                    <div className={styles.resultMetaTile}>
                      <div className={styles.resultMetaTileLabel}>ACCESS COST</div>
                      <div className={styles.resultMetaTileVal} style={{ color: '#00A879' }}>
                        100% FREE (NO DEPOSIT)
                      </div>
                    </div>
                  </div>

                  <div className={styles.resultActions}>
                    <Link
                      href={`${recommendation.stage.firstLessonHref}${utmSuffix}`}
                      className="rd-btn-vermilion"
                    >
                      <span>{recommendation.primaryCta}</span>
                      <ArrowRightIcon />
                    </Link>
                    <Link href={recommendation.secondaryHref} className="rd-btn-outline-dark">
                      <span>{recommendation.secondaryLabel}</span>
                    </Link>
                  </div>
                </div>

                {/* Viral Shareable XAU/USD Scorecard Card */}
                <div className={styles.shareCard}>
                  <div className={styles.shareCardHeader}>
                    <div>
                      <div className={styles.shareEyebrow}>COMMUNITY BENCHMARK &middot; FACEBOOK &amp; GROUPS</div>
                      <h3 className={styles.shareTitle}>Share Your XAU/USD Discipline Scorecard</h3>
                      <p className={styles.shareSub}>
                        Export your institutional 1200x630 scorecard image or copy a discussion-ready benchmark post to challenge fellow Gold traders on Facebook.
                      </p>
                    </div>
                    <div className={styles.shareMiniBadge}>
                      <span className={styles.shareMiniScore}>{totalScore}/100</span>
                      <span className={styles.shareMiniMeta}>
                        {passedGateCount}/4 GATES &middot; {recommendation.stage.stageLabel}
                      </span>
                    </div>
                  </div>

                  <div className={styles.shareButtonRow}>
                    <button
                      type="button"
                      onClick={handleDownloadScorecard}
                      className={styles.shareBtnPrimary}
                    >
                      <DownloadIcon />
                      <span>Download Scorecard PNG</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleShareOnFacebook}
                      className={styles.shareBtnSecondary}
                    >
                      <ShareIcon />
                      <span>Share on Facebook</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyGroupPost}
                      className={styles.shareBtnSecondary}
                    >
                      <CopyIcon />
                      <span>Copy Group Challenge Post</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyShareLink}
                      className={styles.shareBtnGhost}
                    >
                      <span>Copy Direct Link</span>
                    </button>
                  </div>

                  {shareFeedback && <div className={styles.shareFeedback}>{shareFeedback}</div>}
                </div>

                {/* Optional Frictionless Lead Capture wired to /api/newsletter */}
                <div className={styles.leadCaptureCard}>
                  <h3 className={styles.leadCaptureTitle}>
                    Save Your {recommendation.stage.stageLabel} Study Plan &amp; Daily Gold Briefing
                  </h3>
                  <p className={styles.leadCaptureSub}>
                    Optional: receive the structured XAU/USD Pre-Trade Risk Checklist and syllabus roadmap by email. Zero spam, zero deposit required.
                  </p>
                  <form onSubmit={handleBriefingSubmit}>
                    <div className={styles.leadFormRow}>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Enter your email address"
                        aria-label="Email address for study plan"
                        className={styles.emailInput}
                        required
                      />
                      <button
                        type="submit"
                        disabled={submitting}
                        className="rd-btn-gold"
                        style={{ border: 'none', cursor: submitting ? 'wait' : 'pointer' }}
                      >
                        <span>{submitting ? 'Saving...' : 'Send Free Study Plan'}</span>
                        <ArrowRightIcon />
                      </button>
                    </div>
                    <label className={styles.consentLabel}>
                      <input
                        type="checkbox"
                        checked={consent}
                        onChange={(e) => setConsent(e.target.checked)}
                        style={{ marginTop: '3px' }}
                      />
                      <span>
                        I consent to receive educational updates and the Velarion Quantitative Daily Briefing. I understand trading involves risk of loss and no profits are guaranteed.
                      </span>
                    </label>
                  </form>

                  {submitMessage && <div className={styles.formStatusOk}>{submitMessage}</div>}
                  {submitError && <div className={styles.formStatusErr}>{submitError}</div>}
                </div>

                <div className={styles.navFooter}>
                  <button type="button" onClick={handleReset} className={styles.secondaryBtn}>
                    Restart Diagnostic
                  </button>
                  <Link href={`/academy${utmSuffix}`} className="rd-btn-outline-light">
                    <span>Explore All {CURRICULUM_TOTAL_LESSONS} Free Lessons</span>
                    <ArrowRightIcon />
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Compliance & Trust Reassurance Strip */}
        <div className={styles.trustStrip}>
          <article className={styles.trustMiniCard}>
            <div className={styles.trustMiniTag}>01 / EDUCATION FIRST</div>
            <h3>100% Free 48-Lesson Curriculum</h3>
            <p>
              Study every stage from Forex fundamentals and ICT liquidity to Footprint clusters and Net Gamma Exposure with zero broker deposit required.
            </p>
          </article>
          <article className={styles.trustMiniCard}>
            <div className={styles.trustMiniTag}>02 / NON-CUSTODIAL</div>
            <h3>Your Capital Stays With Your Broker</h3>
            <p>
              Velarion never accepts trading deposits or requests broker master passwords. Practice in demo environments before risking real funds.
            </p>
          </article>
          <article className={styles.trustMiniCard}>
            <div className={styles.trustMiniTag}>03 / RISK ARCHITECTURE</div>
            <h3>Deterministic Guardrails Over Hype</h3>
            <p>
              No signal hype or guaranteed returns. Every model is grounded in exact position sizing, spread limits, and strict drawdown ceilings.
            </p>
          </article>
        </div>
      </div>
    </section>
  );
}
