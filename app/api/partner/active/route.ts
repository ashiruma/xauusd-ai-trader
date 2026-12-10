import { NextResponse } from 'next/server';
import { getPartnerRotationState } from '@/lib/server/partner-store';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  const state = await getPartnerRotationState();
  return NextResponse.json(
    {
      success: true,
      activeCode: state.activeCode,
      activeLink: state.activeLink,
      primaryLimit: state.activeSlot.maxMembers,
      primaryCount: state.activeSlot.verifiedCount,
      remainingSlots: Math.max(0, state.activeSlot.maxMembers - state.activeSlot.verifiedCount),
      allCapped: state.allCapped,
      validCodes: state.validCodes,
      updatedAt: state.updatedAt,
    },
    {
      headers: {
        'Cache-Control': 'private, no-store, max-age=0',
      },
    },
  );
}
