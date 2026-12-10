import test from 'node:test';
import assert from 'node:assert/strict';
import { getAllLessons, getGlossary, getLessonByGlobalNum, getStageNumberForLesson } from '../../lib/curriculum.ts';
import { getQuizForLesson, getCheatSheetData, LESSON_3_QUESTION_QUIZZES } from '../../lib/quizData.ts';
import { evaluateLevelCompletion, getLevelForLesson } from '../../lib/curriculum-levels.ts';
import { evaluateLessonAccess, getNextSequentialLesson } from '../../lib/curriculum-firewall.ts';
import { COURSE_LESSON_COUNT, COURSE_STAGE_COUNT, parseSavedStages } from '../../lib/courseProgress.ts';
import { CURRICULUM_STAGES, CURRICULUM_TOTAL_LESSONS, CURRICULUM_TOTAL_STAGES, DOCUMENTED_MODELS } from '../../lib/site-data.ts';

test('curriculum constants and stages align cleanly on 48 lessons and 6 stages', () => {
  assert.equal(COURSE_LESSON_COUNT, 48);
  assert.equal(COURSE_STAGE_COUNT, 6);
  assert.equal(CURRICULUM_TOTAL_LESSONS, 48);
  assert.equal(CURRICULUM_TOTAL_STAGES, 6);
  assert.equal(CURRICULUM_STAGES.length, 6);
  assert.equal(DOCUMENTED_MODELS.length, 5);

  let expectedStart = 1;
  for (let i = 0; i < CURRICULUM_STAGES.length; i++) {
    const stage = CURRICULUM_STAGES[i];
    assert.equal(stage.stageNum, i + 1);
    assert.equal(stage.startLesson, expectedStart);
    assert.equal(stage.endLesson - stage.startLesson + 1, stage.lessonCount);
    expectedStart = stage.endLesson + 1;
  }
  assert.equal(expectedStart, 49);
  assert.deepEqual(parseSavedStages('[1, 6, 7, 0]'), [1, 6]);
});

test('all 48 lessons and 64+ glossary terms load with zero draft placeholders', () => {
  const lessons = getAllLessons();
  assert.equal(lessons.length, 48);
  for (let n = 1; n <= 48; n++) {
    const lesson = getLessonByGlobalNum(n);
    assert.ok(lesson, `Missing lesson ${n}`);
    assert.equal(lesson.isDraft, false, `Lesson ${n} is still draft`);
    assert.equal(getStageNumberForLesson(n), n <= 9 ? 1 : n <= 18 ? 2 : n <= 26 ? 3 : n <= 33 ? 4 : n <= 40 ? 5 : 6);
  }
  assert.ok(getGlossary().length >= 64);
});

test('server and client quiz lookup return identical questions with valid correct indices', () => {
  for (let n = 1; n <= 48; n++) {
    const lesson = getLessonByGlobalNum(n);
    assert.ok(lesson);
    const serverQuestions = getQuizForLesson(n);
    const clientQuestions = getQuizForLesson(n, lesson.quiz);
    assert.deepEqual(serverQuestions, clientQuestions, `Quiz mismatch between server and client on lesson ${n}`);
    assert.ok(serverQuestions.length >= 1);
    for (const q of serverQuestions) {
      assert.ok(Number.isInteger(q.correct) && q.correct >= 0 && q.correct < q.options.length);
    }
  }

  for (let n = 1; n <= 48; n++) {
    assert.equal(LESSON_3_QUESTION_QUIZZES[n]?.length, 3, `Expected 3 quiz questions on lesson ${n}`);
    const lessonObj = getLessonByGlobalNum(n);
    assert.ok(lessonObj);
    const cs = getCheatSheetData(n, lessonObj.title);
    assert.equal(cs.takeaways.length, 4, `Expected 4 takeaways on lesson ${n}`);
  }

  // Verify zero option-letter or longest-is-correct bias across all 144 quiz questions
  const dist = { 0: 0, 1: 0, 2: 0, 3: 0 };
  let totalQuestions = 0;
  let longestIsCorrect = 0;
  for (let n = 1; n <= 48; n++) {
    for (const q of LESSON_3_QUESTION_QUIZZES[n]) {
      totalQuestions++;
      dist[q.correct]++;
      const maxLen = Math.max(...q.options.map((o) => o.length));
      if (q.options[q.correct].length === maxLen) {
        longestIsCorrect++;
      }
    }
  }
  assert.equal(totalQuestions, 144);
  for (const idx of [0, 1, 2, 3]) {
    const share = dist[idx] / totalQuestions;
    assert.ok(share >= 0.2 && share <= 0.3, `Unbalanced answer slot ${idx}: ${share}`);
  }
  assert.ok(
    longestIsCorrect / totalQuestions < 0.5,
    `Longest option is correct too often: ${longestIsCorrect}/${totalQuestions}`,
  );
});

test('firewall and level completion support progression all the way through lesson 48', () => {
  const upTo40 = Array.from({ length: 40 }, (_, i) => i + 1);
  assert.equal(getNextSequentialLesson(upTo40), 41);

  const access41 = evaluateLessonAccess({
    lessonNum: 41,
    completedLessons: upTo40,
    isAuthenticated: true,
    isLinked: true,
    isFunded: true,
  });
  assert.equal(access41.allowed, true);
  assert.equal(access41.nextAllowedLesson, 41);

  const access45Blocked = evaluateLessonAccess({
    lessonNum: 45,
    completedLessons: upTo40,
    isAuthenticated: true,
    isLinked: true,
    isFunded: true,
  });
  assert.equal(access45Blocked.allowed, false);
  assert.equal(access45Blocked.gateReason, 'sequence_locked');

  assert.equal(evaluateLevelCompletion(Array.from({ length: 39 }, (_, i) => i + 1), 40)?.key, 'advanced');
  assert.equal(evaluateLevelCompletion(Array.from({ length: 47 }, (_, i) => i + 1), 48)?.key, 'institutional');
  assert.equal(getLevelForLesson(41).key, 'institutional');

  const all48 = Array.from({ length: 48 }, (_, i) => i + 1);
  assert.equal(getNextSequentialLesson(all48), 49);
});
