import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { hasAdminMasterCookie } from '@/lib/admin';
import { loadMemberProfile } from '@/lib/server/member-profile';
import { COURSE_LESSON_COUNT } from '@/lib/courseProgress';
import { reverseCompletedLessons, LOCKOUT_COOKIE_PREFIX, ATTEMPTS_COOKIE_PREFIX } from '@/lib/school-lockout';
import { readSignedCompletedLessons, writeSignedCompletedLessons } from '@/lib/server/school-cookie';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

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
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const rawLessonId = body.lessonId || body.globalNum;

    if (rawLessonId === undefined) {
      return NextResponse.json(
        { success: false, error: 'BAD_REQUEST', message: 'lessonId is required.' },
        { status: 400 }
      );
    }

    const currentLesson = typeof rawLessonId === 'number'
      ? rawLessonId
      : parseInt(String(rawLessonId).replace(/\D/g, ''), 10);

    if (!Number.isInteger(currentLesson) || currentLesson < 1 || currentLesson > COURSE_LESSON_COUNT) {
      return NextResponse.json(
        { success: false, error: 'BAD_REQUEST', message: `Valid lessonId (1-${COURSE_LESSON_COUNT}) is required.` },
        { status: 400 }
      );
    }

    const completedLessons = readSignedCompletedLessons(cookieStore, userKey);

    // Apply two-lesson reversal
    const { targetLesson, updatedCompleted } = reverseCompletedLessons(completedLessons, currentLesson);

    // Save signed completed lessons
    writeSignedCompletedLessons(cookieStore, userKey, updatedCompleted);

    // Clear lockout & attempts for this lesson
    cookieStore.delete(`${LOCKOUT_COOKIE_PREFIX}${currentLesson}`);
    cookieStore.delete(`${ATTEMPTS_COOKIE_PREFIX}${currentLesson}`);

    return NextResponse.json({
      success: true,
      reversed: true,
      targetLesson,
      completedLessons: updatedCompleted,
      message: `Timeout exceeded on Lesson ${currentLesson}. You have been reversed to Lesson ${targetLesson}.`,
    });
  } catch {
    return NextResponse.json({ success: false, error: 'Failed to process quiz timeout' }, { status: 500 });
  }
}
