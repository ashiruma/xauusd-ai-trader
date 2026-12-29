export interface DiagnosticScorecardSummary {
  totalScore: number;
  structurePassed: boolean;
  passedGateCount: number;
  stageLabel: string;
  stageTitle: string;
  effectiveLots: number;
  rrRatio: number;
  badge: string;
}

const CANONICAL_DIAGNOSTIC_URL = 'https://www.velarion.co.ke/diagnostic';

export function buildDiagnosticShareUrl(
  medium: 'organic_share' | 'group_share' | 'direct_copy',
  totalScore: number,
): string {
  const safeScore = Math.max(0, Math.min(100, Math.round(totalScore)));
  const url = new URL(CANONICAL_DIAGNOSTIC_URL);
  url.searchParams.set('utm_source', 'facebook');
  url.searchParams.set('utm_medium', medium);
  url.searchParams.set('utm_campaign', 'diagnostic_scorecard');
  url.searchParams.set('utm_content', `score_${safeScore}`);
  return url.toString();
}

export function buildFacebookSharerUrl(targetUrl: string): string {
  const sharer = new URL('https://www.facebook.com/sharer/sharer.php');
  sharer.searchParams.set('u', targetUrl);
  return sharer.toString();
}

export function buildFacebookGroupChallengePost(summary: DiagnosticScorecardSummary): string {
  const shareUrl = buildDiagnosticShareUrl('group_share', summary.totalScore);
  const structureLabel = summary.structurePassed
    ? 'Waited for London Liquidity Sweep Confirmation'
    : 'Caught in Early Retail Support Trap';

  return [
    `Just completed the 60-second Spot Gold (XAU/USD) Liquidity & Risk Firewall Diagnostic at Velarion Academy.`,
    ``,
    `Discipline Index: ${summary.totalScore}/100 (${summary.badge})`,
    `M15 Structure Read: ${structureLabel}`,
    `14-Point Risk Firewall: ${summary.passedGateCount}/4 Core Gates Passed`,
    `Simulated Sizing: ${summary.effectiveLots.toFixed(2)} lots at ${summary.rrRatio}:1 R:R`,
    `Matched Track: ${summary.stageLabel} - ${summary.stageTitle}`,
    ``,
    `Most Gold traders enter before London sweeps the low or break spread/drawdown caps without noticing. Curious what other XAU/USD traders score here (100% free, no signup or deposit required):`,
    shareUrl,
  ].join('\n');
}
