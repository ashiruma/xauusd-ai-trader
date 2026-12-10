import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { evaluateLessonAccess } from '../../lib/curriculum-firewall.ts';
import { loadMemberProfile } from '../../lib/server/member-profile.ts';

function createMockSupabase(handler) {
  return {
    from(table) {
      assert.equal(table, 'profiles');
      return {
        select(columns) {
          return {
            eq(col, value) {
              assert.equal(col, 'id');
              return {
                async maybeSingle() {
                  return handler(columns, value);
                },
              };
            },
          };
        },
      };
    },
  };
}

test('loadMemberProfile falls back cleanly when profiles.is_funded column does not exist (42703)', async () => {
  const prevAdmins = process.env.ADMIN_EMAILS;
  delete process.env.ADMIN_EMAILS;

  try {
    const queriedColumns = [];
    const supabase = createMockSupabase((columns) => {
      queriedColumns.push(columns);
      if (columns.includes('is_funded')) {
        return {
          data: null,
          error: { code: '42703', message: 'column profiles.is_funded does not exist' },
        };
      }
      return {
        data: {
          status: 'approved',
          is_admin: true,
          mt5_account_id: '1200084818',
        },
        error: null,
      };
    });

    const profile = await loadMemberProfile(supabase, {
      id: 'second-admin-uid',
      email: 'second-admin@example.test',
    });

    assert.equal(queriedColumns.length, 2);
    assert.equal(profile.isAdmin, true);
    assert.equal(profile.isApproved, true);
    assert.equal(profile.isFunded, true);
    assert.equal(profile.mt5AccountId, '1200084818');
    assert.equal(profile.hasFundedColumn, false);

    // Owner/second admin can access Lesson 3, Lesson 4, Lesson 6, and Lesson 48 without being blocked
    for (const lessonNum of [3, 4, 6, 48]) {
      const access = evaluateLessonAccess({
        lessonNum,
        completedLessons: [1, 2],
        isAuthenticated: true,
        isLinked: Boolean(profile.isAdmin || profile.mt5AccountId),
        isFunded: Boolean(profile.isAdmin || profile.isFunded),
        isAdmin: profile.isAdmin,
      });
      assert.equal(access.allowed, true, `Expected admin access on lesson ${lessonNum}`);
    }
  } finally {
    if (prevAdmins !== undefined) process.env.ADMIN_EMAILS = prevAdmins;
  }
});

test('loadMemberProfile preserves linked member mt5_account_id for Lesson 3-5 when is_funded is missing', async () => {
  const prevAdmins = process.env.ADMIN_EMAILS;
  delete process.env.ADMIN_EMAILS;

  try {
    const supabase = createMockSupabase((columns) => {
      if (columns.includes('is_funded')) {
        return {
          data: null,
          error: { code: '42703', message: 'column profiles.is_funded does not exist' },
        };
      }
      return {
        data: {
          status: 'pending',
          is_admin: false,
          mt5_account_id: '1200991122',
        },
        error: null,
      };
    });

    const profile = await loadMemberProfile(supabase, {
      id: 'member-uid',
      email: 'member@example.test',
    });

    assert.equal(profile.isAdmin, false);
    assert.equal(profile.mt5AccountId, '1200991122');
    assert.equal(profile.isFunded, false);

    // Linked pending member passes Checkpoint 01 (Lesson 3)
    const lesson3 = evaluateLessonAccess({
      lessonNum: 3,
      completedLessons: [1, 2],
      isAuthenticated: true,
      isLinked: Boolean(profile.mt5AccountId),
      isFunded: profile.isFunded,
      isAdmin: profile.isAdmin,
    });
    assert.equal(lesson3.allowed, true);

    // Unapproved pending member still blocked at Checkpoint 02 (Lesson 6)
    const lesson6 = evaluateLessonAccess({
      lessonNum: 6,
      completedLessons: [1, 2, 3, 4, 5],
      isAuthenticated: true,
      isLinked: Boolean(profile.mt5AccountId),
      isFunded: profile.isFunded,
      isAdmin: profile.isAdmin,
    });
    assert.equal(lesson6.allowed, false);
    assert.equal(lesson6.gateReason, 'deposit_required');
  } finally {
    if (prevAdmins !== undefined) process.env.ADMIN_EMAILS = prevAdmins;
  }
});

test('loadMemberProfile honors ADMIN_EMAILS even if Supabase row is absent', async () => {
  const prevAdmins = process.env.ADMIN_EMAILS;
  process.env.ADMIN_EMAILS = 'owner@example.test, second@example.test';

  try {
    const supabase = createMockSupabase(() => ({ data: null, error: null }));
    const profile = await loadMemberProfile(supabase, {
      id: 'owner-uid',
      email: 'second@example.test',
    });

    assert.equal(profile.isAdmin, true);
    assert.equal(profile.isApproved, true);
    assert.equal(profile.isFunded, true);
  } finally {
    if (prevAdmins !== undefined) process.env.ADMIN_EMAILS = prevAdmins;
    else delete process.env.ADMIN_EMAILS;
  }
});

test('loadMemberProfile respects explicit is_funded=false when column exists', async () => {
  const prevAdmins = process.env.ADMIN_EMAILS;
  delete process.env.ADMIN_EMAILS;

  try {
    const supabase = createMockSupabase(() => ({
      data: {
        status: 'approved',
        is_admin: false,
        mt5_account_id: '1200555444',
        is_funded: false,
      },
      error: null,
    }));

    const profile = await loadMemberProfile(supabase, {
      id: 'approved-unfunded-uid',
      email: 'trader@example.test',
    });

    assert.equal(profile.hasFundedColumn, true);
    assert.equal(profile.isAdmin, false);
    assert.equal(profile.isFunded, false);
    assert.equal(profile.mt5AccountId, '1200555444');
  } finally {
    if (prevAdmins !== undefined) process.env.ADMIN_EMAILS = prevAdmins;
  }
});

test('academy, quiz submit, accounts page, and accounts status all use loadMemberProfile instead of raw is_funded selects', () => {
  const root = process.cwd();
  const guardedFiles = [
    path.join(root, 'app', 'academy', '[lessonSlug]', 'page.tsx'),
    path.join(root, 'app', 'api', 'school', 'quiz', 'submit', 'route.ts'),
    path.join(root, 'app', 'accounts', 'page.tsx'),
    path.join(root, 'app', 'api', 'accounts', 'status', 'route.ts'),
  ];

  for (const filePath of guardedFiles) {
    const src = fs.readFileSync(filePath, 'utf8');
    assert.match(src, /loadMemberProfile/, `Expected loadMemberProfile in ${filePath}`);
    assert.doesNotMatch(src, /\.select\([^)]*is_funded/, `Found unsafe raw is_funded select in ${filePath}`);
  }
});
