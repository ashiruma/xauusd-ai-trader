import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { evaluateLessonAccess } from '@/lib/curriculum-firewall';
import { getQuizForLesson } from '@/lib/quizData';
import { getSupabaseServiceClient, hasAdminMasterCookie } from '@/lib/admin';
import { loadMemberProfile } from '@/lib/server/member-profile';
import {
  MANDATORY_STUDY_MS,
  TOTAL_TIMEOUT_MS,
  reverseCompletedLessons,
} from '@/lib/school-lockout';
import {
  loadAuthoritativeSchoolState,
  saveAuthoritativeSchoolState,
} from '@/lib/server/school-cookie';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const PRIVATE_CACHE_HEADERS = { 'Cache-Control': 'private, no-store, max-age=0' };

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const rawLessonId = body.lessonId || body.globalNum;
    const answers = body.answers; // Map of question index -> option index

    if (rawLessonId === undefined || answers === undefined) {
      return NextResponse.json(
        { success: false, error: 'BAD_REQUEST', message: 'lessonId and answers payload are required.' },
        { status: 400, headers: PRIVATE_CACHE_HEADERS },
      );
    }

    const cleanNum = typeof rawLessonId === 'number' ? rawLessonId : parseInt(String(rawLessonId).replace(/\D/g, ''), 10);
    const questions = getQuizForLesson(cleanNum);

    if (!questions || questions.length === 0) {
      return NextResponse.json(
        { success: false, error: 'NO_QUIZ', message: `Lesson ${cleanNum} does not contain a quiz.` },
        { status: 400, headers: PRIVATE_CACHE_HEADERS },
      );
    }

    const cookieStore = await cookies();

    // 1. Authoritative Server Content Firewall Check
    let isAdmin = false;
    let isFunded = false;
    let mt5AccountId: string | null = null;
    let supabaseUserId: string | null = null;

    try {
      const supabase = await createClient();
      const { data } = await supabase.auth.getUser();
      if (data?.user) {
        supabaseUserId = data.user.id;
        const profile = await loadMemberProfile(supabase, data.user);
        isAdmin = profile.isAdmin;
        isFunded = profile.isFunded;
        mt5AccountId = profile.mt5AccountId;
      }
    } catch {
      // Supabase fallback
    }

    const adminToken = cookieStore.get('velarion_admin_token')?.value;
    const isOwner = Boolean(hasAdminMasterCookie(adminToken) || isAdmin);
    const isLinked = Boolean(isOwner || mt5AccountId);
    const effectiveFunded = Boolean(isOwner || isFunded);
    const isAuthenticated = Boolean(isOwner || supabaseUserId);
    const userKey = supabaseUserId || (isOwner ? 'admin' : null);

    if (!isAuthenticated || !userKey) {
      return NextResponse.json(
        {
          success: false,
          passed: false,
          error: 'UNAUTHORIZED',
          message: 'Authentication required to submit lesson assessments.',
        },
        { status: 401, headers: PRIVATE_CACHE_HEADERS },
      );
    }

    const serviceClient = getSupabaseServiceClient();
    const { state, unavailableInProduction } = await loadAuthoritativeSchoolState({
      cookieStore,
      userKey,
      serviceClient,
      lessonNum: cleanNum,
    });

    if (unavailableInProduction) {
      return NextResponse.json(
        {
          success: false,
          passed: false,
          error: 'SERVICE_UNAVAILABLE',
          message: 'Authoritative school progress store is unavailable.',
        },
        { status: 503, headers: PRIVATE_CACHE_HEADERS },
      );
    }

    const completedLessons = [...state.completedLessons];

    const firewall = evaluateLessonAccess({
      lessonNum: cleanNum,
      completedLessons,
      isAuthenticated,
      isLinked,
      isFunded: effectiveFunded,
      isAdmin: isOwner,
    });

    if (!firewall.allowed) {
      return NextResponse.json(
        {
          success: false,
          passed: false,
          error: 'FIREWALL_BLOCKED',
          gateReason: firewall.gateReason,
          requiredLessonNum: firewall.requiredLessonNum,
          message: firewall.message,
        },
        { status: 403, headers: PRIVATE_CACHE_HEADERS },
      );
    }

    // 2. Check existing authoritative lockout & timeout status
    const lessonKey = String(cleanNum);
    const lockRecord = state.lockouts[lessonKey] || { lockedUntil: null, timeoutAt: null };
    const { lockedUntil, timeoutAt } = lockRecord;
    const now = Date.now();

    // If active 10-minute study lockout is still in effect
    if (lockedUntil && now < lockedUntil) {
      const remainingSec = Math.ceil((lockedUntil - now) / 1000);
      return NextResponse.json(
        {
          success: false,
          passed: false,
          locked: true,
          remainingSeconds: remainingSec,
          message: `Mandatory study lock active. You must review the lesson material for at least ${Math.ceil(remainingSec / 60)} more minute(s) before submitting.`,
        },
        { status: 423, headers: PRIVATE_CACHE_HEADERS },
      );
    }

    // If timeout limit has been exceeded
    if (timeoutAt && now >= timeoutAt) {
      const { targetLesson, updatedCompleted } = reverseCompletedLessons(completedLessons, cleanNum);
      const nextAttempts = { ...state.quizAttempts };
      const nextLockouts = { ...state.lockouts };
      delete nextAttempts[lessonKey];
      delete nextLockouts[lessonKey];

      await saveAuthoritativeSchoolState({
        cookieStore,
        userKey,
        serviceClient,
        lessonNum: cleanNum,
        state: {
          ...state,
          completedLessons: updatedCompleted,
          quizAttempts: nextAttempts,
          lockouts: nextLockouts,
        },
      });

      return NextResponse.json(
        {
          success: false,
          passed: false,
          timedOut: true,
          targetLesson,
          completedLessons: updatedCompleted,
          message: `Timeout exceeded on Lesson ${cleanNum}. Progress has been reversed to Lesson ${targetLesson}.`,
        },
        { headers: PRIVATE_CACHE_HEADERS },
      );
    }

    // 3. Authoritative server-side grading
    let allCorrect = true;
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const submitted = typeof answers === 'object' && answers !== null ? (answers[i] ?? answers[String(i)]) : undefined;
      if (submitted === undefined || Number(submitted) !== q.correct) {
        allCorrect = false;
        break;
      }
    }

    // Read previous authoritative failure count for this lesson
    const previousFails = state.quizAttempts[lessonKey] || 0;

    if (!allCorrect) {
      const newFails = previousFails + 1;
      const nextAttempts = { ...state.quizAttempts, [lessonKey]: newFails };

      if (newFails === 1) {
        await saveAuthoritativeSchoolState({
          cookieStore,
          userKey,
          serviceClient,
          lessonNum: cleanNum,
          state: {
            ...state,
            completedLessons,
            quizAttempts: nextAttempts,
          },
        });

        return NextResponse.json(
          {
            success: false,
            passed: false,
            fails: 1,
            retriesRemaining: 1,
            message: 'Assessment did not meet the 100% threshold. You have 1 retry remaining.',
          },
          { headers: PRIVATE_CACHE_HEADERS },
        );
      } else {
        // Failed twice: trigger mandatory 10-minute study lock & set timeout window
        const newLockedUntil = now + MANDATORY_STUDY_MS;
        const newTimeoutAt = now + TOTAL_TIMEOUT_MS;
        const nextLockouts = {
          ...state.lockouts,
          [lessonKey]: { lockedUntil: newLockedUntil, timeoutAt: newTimeoutAt },
        };

        await saveAuthoritativeSchoolState({
          cookieStore,
          userKey,
          serviceClient,
          lessonNum: cleanNum,
          state: {
            ...state,
            completedLessons,
            quizAttempts: nextAttempts,
            lockouts: nextLockouts,
          },
        });

        return NextResponse.json(
          {
            success: false,
            passed: false,
            fails: newFails,
            retriesRemaining: 0,
            locked: true,
            lockedUntil: newLockedUntil,
            timeoutAt: newTimeoutAt,
            remainingSeconds: Math.ceil(MANDATORY_STUDY_MS / 1000),
            message: 'Failed twice. School protocol requires you to re-read the entire lesson for at least 10 minutes before retrying.',
          },
          { headers: PRIVATE_CACHE_HEADERS },
        );
      }
    }

    // 4. Quiz PASSED
    const nextAttempts = { ...state.quizAttempts };
    const nextLockouts = { ...state.lockouts };
    delete nextAttempts[lessonKey];
    delete nextLockouts[lessonKey];

    if (!completedLessons.includes(cleanNum)) {
      completedLessons.push(cleanNum);
      completedLessons.sort((a, b) => a - b);
    }

    await saveAuthoritativeSchoolState({
      cookieStore,
      userKey,
      serviceClient,
      lessonNum: cleanNum,
      state: {
        ...state,
        completedLessons,
        quizAttempts: nextAttempts,
        lockouts: nextLockouts,
      },
    });

    return NextResponse.json(
      {
        success: true,
        passed: true,
        completedLessons,
        explanations: questions.map((q) => q.explanation),
        message: `Lesson ${cleanNum} assessment verified successfully.`,
      },
      { headers: PRIVATE_CACHE_HEADERS },
    );
  } catch {
    return NextResponse.json(
      { success: false, error: 'Unable to process quiz submission' },
      { status: 500, headers: PRIVATE_CACHE_HEADERS },
    );
  }
}
