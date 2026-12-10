import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildJustMarketsPartnerLink,
  isValidPartnerCode,
  resolvePartnerRotation,
} from '../../lib/partner.ts';
import { LESSON_3_QUESTION_QUIZZES, toPublicQuizQuestions } from '../../lib/quizData.ts';

test('auto-rotates primary slot to next queued code when 10 verified members are reached', () => {
  const state = resolvePartnerRotation(
    [
      { code: 'tohstb0d83', label: 'Primary Pool A', priority: 1, maxMembers: 10, verifiedCount: 10, status: 'active' },
      { code: 'p4cui0wkfz', label: 'Overflow Pool B', priority: 2, maxMembers: 10, verifiedCount: 3, status: 'queued' },
      { code: 'nextcode03', label: 'Overflow Pool C', priority: 3, maxMembers: 10, verifiedCount: 0, status: 'queued' },
    ],
    'supabase',
  );

  assert.equal(state.activeCode, 'p4cui0wkfz');
  assert.equal(state.activeSlot.status, 'active');
  assert.equal(state.activeSlot.verifiedCount, 3);
  assert.equal(state.activeSlot.maxMembers - state.activeSlot.verifiedCount, 7);
  assert.equal(state.allCapped, false);
  assert.equal(state.activeLink, buildJustMarketsPartnerLink('p4cui0wkfz'));

  const firstSlot = state.slots.find((s) => s.code === 'tohstb0d83');
  assert.equal(firstSlot?.status, 'full');
  const thirdSlot = state.slots.find((s) => s.code === 'nextcode03');
  assert.equal(thirdSlot?.status, 'queued');
  assert.deepEqual(state.validCodes, ['tohstb0d83', 'p4cui0wkfz', 'nextcode03']);
});

test('keeps paused slots inactive and switches automatically when active slot is paused', () => {
  const state = resolvePartnerRotation(
    [
      { code: 'codeone111', label: 'Pool 1', priority: 1, maxMembers: 10, verifiedCount: 2, status: 'paused' },
      { code: 'codetwo222', label: 'Pool 2', priority: 2, maxMembers: 10, verifiedCount: 1, status: 'queued' },
    ],
    'local',
  );

  assert.equal(state.activeCode, 'codetwo222');
  assert.equal(state.slots.find((s) => s.code === 'codeone111')?.status, 'paused');
  assert.equal(state.slots.find((s) => s.code === 'codetwo222')?.status, 'active');
});

test('promoted lower priority override selects promoted code ahead of capped or queued slots', () => {
  const state = resolvePartnerRotation(
    [
      { code: 'tohstb0d83', label: 'Pool 1', priority: 2, maxMembers: 10, verifiedCount: 4, status: 'queued' },
      { code: 'p4cui0wkfz', label: 'Pool 2 (Promoted)', priority: 1, maxMembers: 10, verifiedCount: 2, status: 'active' },
    ],
    'supabase',
  );

  assert.equal(state.activeCode, 'p4cui0wkfz');
  assert.equal(state.activeSlot.maxMembers - state.activeSlot.verifiedCount, 8);
});

test('falls back safely with allCapped=true when every slot hits cap and retains all historical validCodes', () => {
  const state = resolvePartnerRotation(
    [
      { code: 'slot1abcde', label: 'Pool 1', priority: 1, maxMembers: 10, verifiedCount: 10, status: 'full' },
      { code: 'slot2fghij', label: 'Pool 2', priority: 2, maxMembers: 10, verifiedCount: 10, status: 'full' },
    ],
    'supabase',
  );

  assert.equal(state.allCapped, true);
  assert.equal(state.activeCode, 'slot2fghij');
  assert.equal(state.activeSlot.maxMembers - state.activeSlot.verifiedCount, 0);
  assert.equal(isValidPartnerCode('slot1abcde', state.validCodes), true);
  assert.equal(isValidPartnerCode('SLOT2FGHIJ', state.validCodes), true);
  assert.equal(isValidPartnerCode('unknown999', state.validCodes), false);
});

test('toPublicQuizQuestions strips correct indices and explanations before SSR/client hydration', () => {
  const rawQuestions = LESSON_3_QUESTION_QUIZZES[1];
  const publicQuestions = toPublicQuizQuestions(rawQuestions);

  assert.equal(publicQuestions.length, 3);
  for (const q of publicQuestions) {
    assert.equal(typeof q.question, 'string');
    assert.equal(Array.isArray(q.options), true);
    assert.equal(q.options.length, 4);
    assert.equal('correct' in q, false);
    assert.equal('explanation' in q, false);
  }
});
