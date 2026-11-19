import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { hasAdminMasterCookie, isStaffAdmin } from '@/lib/admin';
import { COURSE_LESSON_COUNT } from '@/lib/courseProgress';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const cookieStore = await cookies();
  const existingCookie = cookieStore.get('velarion_completed_lessons')?.value;
  let completedLessons: number[] = [];

  if (existingCookie) {
    try {
      const parsed = JSON.parse(existingCookie);
      if (Array.isArray(parsed)) {
        completedLessons = parsed.filter(
          (n): n is number => typeof n === 'number' && n >= 1 && n <= COURSE_LESSON_COUNT
        );
      }
    } catch {
      // ignore
    }
  }

  // Check admin & authenticated user status
  const adminToken = cookieStore.get('velarion_admin_token')?.value;
  let isAdmin = hasAdminMasterCookie(adminToken);
  let hasUser = false;

  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (data?.user) {
      hasUser = true;
      if (isStaffAdmin(data.user.email)) {
        isAdmin = true;
      } else {
        const { data: profile } = await supabase
          .from('profiles')
          .select('is_admin')
          .eq('id', data.user.id)
          .maybeSingle();

        if (profile?.is_admin) {
          isAdmin = true;
        }
      }
    }
  } catch {
    // fallback
  }

  return NextResponse.json({
    authenticated: Boolean(hasUser || isAdmin),
    isAdmin,
    completedLessons,
    sequentialCount: completedLessons.length,
    isComplete: completedLessons.length >= COURSE_LESSON_COUNT,
    nextRequiredLesson:
      completedLessons.length < COURSE_LESSON_COUNT
        ? (completedLessons[completedLessons.length - 1] || 0) + 1
        : null,
  });
}

export async function POST() {
  return NextResponse.json(
    { error: 'Direct progress manipulation disabled. Submit answers to /api/school/quiz/submit.' },
    { status: 400 }
  );
}
