import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { getSupabaseServiceClient, hasAdminMasterCookie } from '@/lib/admin';
import { loadMemberProfile } from '@/lib/server/member-profile';
import { COURSE_LESSON_COUNT } from '@/lib/courseProgress';
import { loadAuthoritativeSchoolState } from '@/lib/server/school-cookie';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const cookieStore = await cookies();
  const adminToken = cookieStore.get('velarion_admin_token')?.value;
  let isAdmin = hasAdminMasterCookie(adminToken);
  let hasUser = false;
  let userKey: string | null = isAdmin ? 'admin' : null;

  let isLinked = isAdmin;
  let isFunded = isAdmin;

  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (data?.user) {
      hasUser = true;
      userKey = data.user.id;
      const profile = await loadMemberProfile(supabase, data.user);
      if (profile.isAdmin) {
        isAdmin = true;
      }
      isLinked = Boolean(isAdmin || profile.mt5AccountId);
      isFunded = Boolean(isAdmin || profile.isFunded);
    }
  } catch {
    // fallback
  }

  const { state, unavailableInProduction } = await loadAuthoritativeSchoolState({
    cookieStore,
    userKey,
    serviceClient: getSupabaseServiceClient(),
  });

  if (unavailableInProduction) {
    return NextResponse.json(
      { success: false, error: 'SERVICE_UNAVAILABLE', message: 'Authoritative school progress store is unavailable.' },
      { status: 503, headers: { 'Cache-Control': 'private, no-store, max-age=0' } },
    );
  }

  const completedLessons = state.completedLessons;

  return NextResponse.json(
    {
      authenticated: Boolean(hasUser || isAdmin),
      isAdmin,
      isLinked,
      isFunded,
      completedLessons,
      stateVersion: state.stateVersion,
      sequentialCount: completedLessons.length,
      isComplete: completedLessons.length >= COURSE_LESSON_COUNT,
      nextRequiredLesson:
        completedLessons.length < COURSE_LESSON_COUNT
          ? (completedLessons[completedLessons.length - 1] || 0) + 1
          : null,
    },
    { headers: { 'Cache-Control': 'private, no-store, max-age=0' } },
  );
}

export async function POST() {
  return NextResponse.json(
    { error: 'Direct progress manipulation disabled. Submit answers to /api/school/quiz/submit.' },
    { status: 400, headers: { 'Cache-Control': 'private, no-store, max-age=0' } },
  );
}
