import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { getSupabaseServiceClient, hasAdminMasterCookie } from '@/lib/admin';
import { loadMemberProfile } from '@/lib/server/member-profile';
import { COURSE_LESSON_COUNT } from '@/lib/courseProgress';
import { reverseCompletedLessons } from '@/lib/school-lockout';
import {
  loadAuthoritativeSchoolState,
  saveAuthoritativeSchoolState,
} from '@/lib/server/school-cookie';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const PRIVATE_CACHE_HEADERS = { 'Cache-Control': 'private, no-store, max-age=0' };

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const adminToken = cookieStore.get('velarion_admin_token')?.value;
    let isOwner = hasAdminMasterCookie(adminToken);
    let userId: string | null = null;

    try {
      const supabase = await createClient();
      const { data } = await supabase.auth.getUser();
      if (data?.user) {
        userId = data.user.id;
        const profile = await loadMemberProfile(supabase, data.user);
        if (profile.isAdmin) {
          isOwner = true;
        }
      }
    } catch {
      // ignore Supabase error
    }

    const userKey = userId || (isOwner ? 'admin' : null);
    if (!userKey) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401, headers: PRIVATE_CACHE_HEADERS });
    }

    const body = await request.json().catch(() => ({}));
    const rawLessonId = body.lessonId || body.globalNum;

    if (rawLessonId === undefined) {
      return NextResponse.json(
        { success: false, error: 'BAD_REQUEST', message: 'lessonId is required.' },
        { status: 400, headers: PRIVATE_CACHE_HEADERS },
      );
    }

    const currentLesson = typeof rawLessonId === 'number'
      ? rawLessonId
      : parseInt(String(rawLessonId).replace(/\D/g, ''), 10);

    if (!Number.isInteger(currentLesson) || currentLesson < 1 || currentLesson > COURSE_LESSON_COUNT) {
      return NextResponse.json(
        { success: false, error: 'BAD_REQUEST', message: `Valid lessonId (1-${COURSE_LESSON_COUNT}) is required.` },
        { status: 400, headers: PRIVATE_CACHE_HEADERS },
      );
    }

    const serviceClient = getSupabaseServiceClient();
    const { state, unavailableInProduction } = await loadAuthoritativeSchoolState({
      cookieStore,
      userKey,
      serviceClient,
      lessonNum: currentLesson,
    });

    if (unavailableInProduction) {
      return NextResponse.json(
        { success: false, error: 'SERVICE_UNAVAILABLE', message: 'Authoritative school progress store is unavailable.' },
        { status: 503, headers: PRIVATE_CACHE_HEADERS },
      );
    }

    // Apply two-lesson reversal
    const { targetLesson, updatedCompleted } = reverseCompletedLessons(state.completedLessons, currentLesson);
    const lessonKey = String(currentLesson);
    const nextAttempts = { ...state.quizAttempts };
    const nextLockouts = { ...state.lockouts };
    delete nextAttempts[lessonKey];
    delete nextLockouts[lessonKey];

    await saveAuthoritativeSchoolState({
      cookieStore,
      userKey,
      serviceClient,
      lessonNum: currentLesson,
      state: {
        ...state,
        completedLessons: updatedCompleted,
        quizAttempts: nextAttempts,
        lockouts: nextLockouts,
      },
    });

    return NextResponse.json(
      {
        success: true,
        reversed: true,
        targetLesson,
        completedLessons: updatedCompleted,
        message: `Timeout exceeded on Lesson ${currentLesson}. You have been reversed to Lesson ${targetLesson}.`,
      },
      { headers: PRIVATE_CACHE_HEADERS },
    );
  } catch {
    return NextResponse.json(
      { success: false, error: 'Failed to process quiz timeout' },
      { status: 500, headers: PRIVATE_CACHE_HEADERS },
    );
  }
}
