import fs from 'fs';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const CENT_PRESET_CONTENT = [
  '; Velarion Gold M1 EA - Standard Cent Conservative Preset',
  '; Recommended for JustMarkets Standard Cent accounts ($10 - $500) and Demo validation',
  'InpMagicNumber=26121101',
  'InpFixedLots=0.01',
  'InpFastEMAPeriod=3',
  'InpSlowEMAPeriod=8',
  'InpRSIPeriod=5',
  'InpInitialStopPrice=0.80',
  'InpTrailActivationPrice=0.10',
  'InpLockedProfitPrice=0.08',
  'InpTrailDistancePrice=0.06',
  'InpMaxSpreadPrice=0.35',
  'InpDailyLossLimitPct=2.0',
  'InpMaxEntriesPerDay=120',
  'InpMaxHoldingMinutes=15',
  'InpEntryCooldownSeconds=3',
  'InpOnlyNewBarEntries=false',
  'InpDeviationPoints=20',
  'InpUseReverseStopOnHedging=true',
  '',
].join('\r\n');

const STANDARD_PRESET_CONTENT = [
  '; Velarion Gold M1 EA - Standard Desk Preset',
  '; Baseline calibration for Standard / Pro / Raw MT5 accounts ($1,000+)',
  'InpMagicNumber=26121101',
  'InpFixedLots=0.05',
  'InpFastEMAPeriod=3',
  'InpSlowEMAPeriod=8',
  'InpRSIPeriod=5',
  'InpInitialStopPrice=0.80',
  'InpTrailActivationPrice=0.10',
  'InpLockedProfitPrice=0.08',
  'InpTrailDistancePrice=0.06',
  'InpMaxSpreadPrice=0.35',
  'InpDailyLossLimitPct=3.0',
  'InpMaxEntriesPerDay=200',
  'InpMaxHoldingMinutes=15',
  'InpEntryCooldownSeconds=2',
  'InpOnlyNewBarEntries=false',
  'InpDeviationPoints=20',
  'InpUseReverseStopOnHedging=true',
  '',
].join('\r\n');

export async function GET(req: NextRequest) {
  const artifact = req.nextUrl.searchParams.get('artifact') || '';

  if (artifact === 'velarion-gold-m1') {
    const binaryPath = path.join(process.cwd(), 'mt5', 'GoldM1VisualRebuild.ex5');
    if (!fs.existsSync(binaryPath)) {
      return NextResponse.json(
        { success: false, error: 'Compiled MT5 EA artifact is currently unavailable.' },
        { status: 404 },
      );
    }
    const fileBuffer = fs.readFileSync(binaryPath);
    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': 'attachment; filename="Velarion_Gold_M1_v1_00.ex5"',
        'Content-Length': String(fileBuffer.byteLength),
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  if (artifact === 'velarion-xauusd-cent-preset') {
    const bytes = Buffer.from(CENT_PRESET_CONTENT, 'utf8');
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': 'attachment; filename="Velarion_XAUUSD_Cent_Conservative.set"',
        'Content-Length': String(bytes.byteLength),
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  if (artifact === 'velarion-xauusd-standard-preset') {
    const bytes = Buffer.from(STANDARD_PRESET_CONTENT, 'utf8');
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': 'attachment; filename="Velarion_XAUUSD_Standard_005.set"',
        'Content-Length': String(bytes.byteLength),
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  return NextResponse.json(
    { success: false, error: 'Unknown EA download artifact.' },
    { status: 404 },
  );
}
