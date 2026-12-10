import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminOrInternalAuth } from '@/lib/admin';
import type { PartnerSlotStatus } from '@/lib/partner';
import {
  addPartnerSlot,
  deletePartnerSlot,
  getPartnerRotationState,
  incrementPartnerSlotCount,
  promotePartnerSlot,
  updatePartnerSlot,
} from '@/lib/server/partner-store';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const runtime = 'nodejs';

function unauthorized() {
  return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
}

export async function GET(req: NextRequest) {
  if (!(await verifyAdminOrInternalAuth(req))) return unauthorized();
  const state = await getPartnerRotationState();
  return NextResponse.json(
    { success: true, state },
    { headers: { 'Cache-Control': 'private, no-store, max-age=0' } },
  );
}

export async function POST(req: NextRequest) {
  if (!(await verifyAdminOrInternalAuth(req))) return unauthorized();
  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || 'add').trim().toLowerCase();

    if (action === 'add') {
      const state = await addPartnerSlot({
        code: String(body.code || ''),
        link: typeof body.link === 'string' ? body.link : undefined,
        label: typeof body.label === 'string' ? body.label : undefined,
        maxMembers: body.maxMembers !== undefined ? Number(body.maxMembers) : 10,
      });
      return NextResponse.json({
        success: true,
        state,
        message: `Partner slot ${body.code} added to rotation queue.`,
      });
    }

    if (action === 'promote') {
      const state = await promotePartnerSlot(String(body.code || ''));
      return NextResponse.json({
        success: true,
        state,
        message: `Promoted ${body.code} to priority 1.`,
      });
    }

    if (action === 'increment') {
      const delta = body.delta !== undefined ? Number(body.delta) : 1;
      const state = await incrementPartnerSlotCount(String(body.code || ''), delta);
      return NextResponse.json({
        success: true,
        state,
        message: `Updated verified member count for ${body.code}. Active code: ${state.activeCode}.`,
      });
    }

    return NextResponse.json({ success: false, error: `Unsupported action: ${action}` }, { status: 400 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to update partner rotation.';
    return NextResponse.json({ success: false, error: msg }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  if (!(await verifyAdminOrInternalAuth(req))) return unauthorized();
  try {
    const body = await req.json().catch(() => ({}));
    const code = String(body.code || '');
    if (!code) {
      return NextResponse.json({ success: false, error: 'Partner code is required.' }, { status: 400 });
    }
    const state = await updatePartnerSlot(code, {
      label: typeof body.label === 'string' ? body.label : undefined,
      link: typeof body.link === 'string' ? body.link : undefined,
      maxMembers: body.maxMembers !== undefined ? Number(body.maxMembers) : undefined,
      verifiedCount: body.verifiedCount !== undefined ? Number(body.verifiedCount) : undefined,
      status:
        typeof body.status === 'string' &&
        ['active', 'queued', 'full', 'paused'].includes(body.status)
          ? (body.status as PartnerSlotStatus)
          : undefined,
      priority: body.priority !== undefined ? Number(body.priority) : undefined,
    });
    return NextResponse.json({
      success: true,
      state,
      message: `Updated ${code}. Active partner code: ${state.activeCode}.`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to update partner slot.';
    return NextResponse.json({ success: false, error: msg }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  if (!(await verifyAdminOrInternalAuth(req))) return unauthorized();
  try {
    const url = new URL(req.url);
    let code = url.searchParams.get('code') || '';
    if (!code) {
      const body = await req.json().catch(() => ({}));
      code = String(body.code || '');
    }
    if (!code) {
      return NextResponse.json({ success: false, error: 'Partner code is required.' }, { status: 400 });
    }
    const state = await deletePartnerSlot(code);
    return NextResponse.json({
      success: true,
      state,
      message: `Removed ${code} from partner rotation queue.`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to delete partner slot.';
    return NextResponse.json({ success: false, error: msg }, { status: 400 });
  }
}
