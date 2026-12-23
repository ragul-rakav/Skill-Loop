import test from 'node:test';
import assert from 'node:assert/strict';
import { resetDbForTests } from './db.js';
import { seedDatabase } from './seed.js';
import { findMatchesForUser, findSkillLoops, computeTfIdfCosine } from './matching.js';
import {
  startSessionWithIntro,
  startTopic,
  finishTopic,
  togglePauseTopic,
  endLiveSession,
  getSessionTimeline,
} from './timeline.js';
import {
  getCreditBalance,
  settleSessionCredits,
  revokeSessionTeacherCredits,
  refundEscrowedCredits,
  grantSignupBonus,
  computeBaseSessionCredit,
} from './credits.js';
import { hashPassword, verifyPassword } from './auth.js';

function setupSeededMemoryDb() {
  const db = resetDbForTests(':memory:');
  seedDatabase();
  return db;
}

test('password hashing uses salted scrypt and verifies accurately', () => {
  const h1 = hashPassword('secret-pass-1');
  const h2 = hashPassword('secret-pass-1');
  assert.notEqual(h1, h2);
  assert.equal(verifyPassword('secret-pass-1', h1), true);
  assert.equal(verifyPassword('wrong-pass', h1), false);
});

test('TF-IDF cosine returns higher score for related docs', () => {
  const corpus = [
    'relational sql joins postgres query optimization',
    'figma typography editorial spacing layout',
    'machine learning cross validation overfitting',
  ];
  const simRelated = computeTfIdfCosine('postgres joins optimization', corpus[0], corpus);
  const simUnrelated = computeTfIdfCosine('postgres joins optimization', corpus[1], corpus);
  assert.ok(simRelated > simUnrelated, `Expected ${simRelated} > ${simUnrelated}`);
});

test('matching ranks 2-way swap higher and detects 3-way circular skill loops', () => {
  const db = setupSeededMemoryDb();
  const matches = findMatchesForUser(db, 'u-ananya');
  assert.ok(matches.length >= 3, 'Should find multiple matches');
  const top = matches[0];
  assert.equal(top.userId, 'u-devon', 'Devon should be top match (2-way SQL <-> Figma swap)');
  assert.equal(top.isTwoWaySwap, true);

  const loops = findSkillLoops(db, 'u-ananya');
  const threeWay = loops.filter((l) => l.length === 3);
  const twoWay = loops.filter((l) => l.length === 2);
  assert.ok(twoWay.length >= 1, 'Should detect 2-way swap loop');
  assert.ok(threeWay.length >= 1, 'Should detect 3-way circular skill loop');
  assert.equal(threeWay[0].edges[0].fromUserId, 'u-ananya');
  assert.equal(threeWay[0].edges[2].toUserId, 'u-ananya');
});

test('live topic timeline starts Intro, enforces single active, supports sub-topics and pause/resume', () => {
  const db = setupSeededMemoryDb();
  const t0 = new Date('2026-12-23T10:00:00.000Z');
  const tPlus = (sec: number) => new Date(t0.getTime() + sec * 1000).toISOString();

  // Start session -> auto-creates running Intro
  let timeline = startSessionWithIntro(db, 'ses-upcoming-1', tPlus(0));
  assert.equal(timeline.length, 1);
  assert.equal(timeline[0].title, 'Intro');
  assert.equal(timeline[0].isDefaultIntro, true);
  assert.equal(timeline[0].status, 'running');

  // Switch to first real topic at 5:00 -> Intro completes with 300s
  timeline = startTopic(db, 'ses-upcoming-1', { title: 'Auto Layout Core' }, tPlus(300));
  assert.equal(timeline.length, 2);
  assert.equal(timeline[0].status, 'completed');
  assert.equal(timeline[0].durationSeconds, 300);
  const parentId = timeline[1].id;
  assert.equal(timeline[1].status, 'running');

  // Start nested sub-topic at 6:00
  timeline = startTopic(db, 'ses-upcoming-1', { title: 'Hugging vs Fill', parentTopicId: parentId }, tPlus(360));
  assert.equal(timeline[1].status, 'running');
  assert.equal(timeline[1].subTopics.length, 1);
  const subId = timeline[1].subTopics[0].id;

  // Pause sub-topic for 120s then resume
  togglePauseTopic(db, 'ses-upcoming-1', subId, tPlus(480)); // ran 120s
  togglePauseTopic(db, 'ses-upcoming-1', subId, tPlus(600)); // paused 120s
  timeline = finishTopic(db, 'ses-upcoming-1', subId, tPlus(720)); // ran another 120s -> 240s active!
  assert.equal(timeline[1].subTopics[0].status, 'completed');
  assert.equal(timeline[1].subTopics[0].durationSeconds, 240);
  assert.equal(timeline[1].status, 'running', 'Parent topic stays running when sub-topic finishes');

  // Start a second sub-topic and end the whole session -> both auto-close cleanly
  startTopic(db, 'ses-upcoming-1', { title: 'Nested Grids', parentTopicId: parentId }, tPlus(720));
  const ended = endLiveSession(db, 'ses-upcoming-1', tPlus(1320));
  assert.equal(ended.timeline[1].status, 'completed');
  assert.equal(ended.timeline[1].subTopics[1].status, 'completed');
  assert.equal(ended.timeline[1].subTopics[1].durationSeconds, 600);
  assert.equal(ended.actualDurationSeconds, 1320); // 300s Intro + 1020s parent topic

  // Verify zero dangling active topics
  const persisted = getSessionTimeline(db, 'ses-upcoming-1');
  const activeCount = persisted.flatMap((t) => [t, ...t.subTopics]).filter((x) => x.status !== 'completed').length;
  assert.equal(activeCount, 0);
});

test('atomic credit ledger enforces min duration, rating bonus, and idempotency', () => {
  const db = setupSeededMemoryDb();

  assert.equal(computeBaseSessionCredit(599), 0);
  assert.equal(computeBaseSessionCredit(600), 0.5);
  assert.equal(computeBaseSessionCredit(3000), 1.0);

  // Signup bonus is idempotent
  const before = getCreditBalance(db, 'u-tomas');
  grantSignupBonus(db, 'u-tomas');
  assert.equal(getCreditBalance(db, 'u-tomas'), before);

  // Short session (< 10 min) earns 0 credits
  const t0 = new Date('2026-12-23T12:00:00.000Z');
  startSessionWithIntro(db, 'ses-upcoming-2', t0.toISOString());
  endLiveSession(db, 'ses-upcoming-2', new Date(t0.getTime() + 180_000).toISOString());
  const shortRes = settleSessionCredits(db, 'ses-upcoming-2');
  assert.equal(shortRes.settled, false);
  assert.equal(shortRes.reason, 'below_min_duration');

  // Re-test normal 48-min completed session settled twice -> idempotent!
  const ananyaBefore = getCreditBalance(db, 'u-ananya');
  const devonBefore = getCreditBalance(db, 'u-devon');
  const s1 = settleSessionCredits(db, 'ses-completed-1');
  assert.equal(s1.teacherDelta, 0);
  assert.equal(s1.ratingBonus, 0);
  assert.equal(getCreditBalance(db, 'u-ananya'), ananyaBefore);
  assert.equal(getCreditBalance(db, 'u-devon'), devonBefore);
});

test('credit hold blocks settlement and admin clawback is atomic and idempotent', () => {
  const db = setupSeededMemoryDb();
  // Create a completed session with credit_hold = 1 -> cannot settle!
  db.prepare(
    `INSERT INTO sessions (id, teacher_id, learner_id, skill_id, title, status, scheduled_at, duration_mins, started_at, ended_at, actual_duration_seconds, room_key, is_sample, credit_hold, created_at)
     VALUES ('ses-held', 'u-devon', 'u-tomas', 'sk-figma', 'Held Session', 'completed', datetime('now'), 45, datetime('now'), datetime('now'), 2700, 'room-held-1', 0, 1, datetime('now'))`
  ).run();
  const heldRes = settleSessionCredits(db, 'ses-held');
  assert.equal(heldRes.settled, false);
  assert.equal(heldRes.reason, 'credit_hold_reported');

  // Clawback on ses-completed-1 (1.0 base + 0.5 bonus = 1.5 cr) is idempotent
  const before = getCreditBalance(db, 'u-ananya');
  const revoked1 = revokeSessionTeacherCredits(db, 'ses-completed-1', 'Test clawback');
  assert.equal(revoked1, 1.5);
  assert.equal(getCreditBalance(db, 'u-ananya'), before - 1.5);
  const revoked2 = revokeSessionTeacherCredits(db, 'ses-completed-1', 'Test clawback repeat');
  assert.equal(revoked2, 0);
  assert.equal(getCreditBalance(db, 'u-ananya'), before - 1.5);

  // Sample session bypasses 10-min limit cleanly
  db.prepare(
    `INSERT INTO sessions (id, teacher_id, learner_id, skill_id, title, status, scheduled_at, duration_mins, started_at, ended_at, actual_duration_seconds, room_key, is_sample, credit_hold, created_at)
     VALUES ('ses-samp', 'u-devon', 'u-tomas', 'sk-figma', 'Sample', 'completed', datetime('now'), 6, datetime('now'), datetime('now'), 360, 'room-samp-1', 1, 0, datetime('now'))`
  ).run();
  const sampRes = settleSessionCredits(db, 'ses-samp');
  assert.equal(sampRes.teacherDelta, 0.5);

  // Report escrow immediately reduces balance, and dismiss refunds exact amount idempotently
  const balBeforeEscrow = getCreditBalance(db, 'u-devon');
  const held = revokeSessionTeacherCredits(db, 'ses-samp', 'Report escrow', 'report_escrow');
  assert.equal(held, 0.5);
  assert.equal(getCreditBalance(db, 'u-devon'), balBeforeEscrow - 0.5);
  const refunded1 = refundEscrowedCredits(db, 'ses-samp');
  assert.equal(refunded1, 0.5);
  assert.equal(getCreditBalance(db, 'u-devon'), balBeforeEscrow);
  const refunded2 = refundEscrowedCredits(db, 'ses-samp');
  assert.equal(refunded2, 0);
});
