import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { withTransaction } from './db.js';

export const SIGNUP_BONUS_CREDITS = 2.0;
export const MIN_SESSION_SECONDS_FOR_CREDIT = 10 * 60; // 10 minutes anti-gaming guardrail
export const HIGH_RATING_BONUS_THRESHOLD = 4.5;
export const HIGH_RATING_BONUS_CREDITS = 0.5;

export function getCreditBalance(db: DatabaseSync, userId: string): number {
  const row = db
    .prepare('SELECT COALESCE(SUM(delta), 0) AS balance FROM credit_ledger WHERE user_id = ?')
    .get(userId) as { balance: number };
  return Math.round(Number(row.balance) * 100) / 100;
}

export function getMentorTier(completedTaught: number, avgRating: number): string {
  if (completedTaught >= 10 && avgRating >= 4.7) return 'Campus Guide';
  if (completedTaught >= 5 && avgRating >= 4.4) return 'Trusted Mentor';
  if (completedTaught >= 2 && avgRating >= 4.0) return 'Rising Mentor';
  return 'New Mentor';
}

export function computeBaseSessionCredit(actualDurationSeconds: number): number {
  if (actualDurationSeconds < MIN_SESSION_SECONDS_FOR_CREDIT) return 0;
  // Transparent time bank: ~1 credit per 30-60 min block, rounded to nearest 0.5
  const hours = actualDurationSeconds / 3600;
  const raw = Math.max(0.5, Math.min(2.0, Math.round(hours * 2) / 2));
  return raw;
}

export function grantSignupBonus(db: DatabaseSync, userId: string): void {
  const key = `signup_bonus:${userId}`;
  db.prepare(
    `INSERT OR IGNORE INTO credit_ledger (id, user_id, session_id, delta, reason, description, idempotency_key, created_at)
     VALUES (?, ?, NULL, ?, 'signup_bonus', 'Welcome starter credits', ?, ?)`
  ).run(crypto.randomUUID(), userId, SIGNUP_BONUS_CREDITS, key, new Date().toISOString());
}

export interface SettlementResult {
  settled: boolean;
  reason?: string;
  teacherDelta: number;
  ratingBonus: number;
  learnerDelta: number;
}

export function settleSessionCredits(
  db: DatabaseSync,
  sessionId: string
): SettlementResult {
  return withTransaction(db, () => {
    const session = db
      .prepare(
        `SELECT s.id, s.teacher_id, s.learner_id, s.title, s.status, s.actual_duration_seconds, s.settled_at,
                s.is_sample, s.credit_hold,
                sk.name AS skill_name
         FROM sessions s
         JOIN skills sk ON sk.id = s.skill_id
         WHERE s.id = ?`
      )
      .get(sessionId) as
      | {
          id: string;
          teacher_id: string;
          learner_id: string;
          title: string;
          status: string;
          actual_duration_seconds: number;
          settled_at: string | null;
          is_sample: number;
          credit_hold: number;
          skill_name: string;
        }
      | undefined;

    if (!session) {
      throw new Error('Session not found');
    }
    if (session.teacher_id === session.learner_id) {
      return { settled: false, reason: 'self_session', teacherDelta: 0, ratingBonus: 0, learnerDelta: 0 };
    }
    if (session.status !== 'completed') {
      return { settled: false, reason: 'not_completed', teacherDelta: 0, ratingBonus: 0, learnerDelta: 0 };
    }
    if (session.credit_hold === 1) {
      return { settled: false, reason: 'credit_hold_reported', teacherDelta: 0, ratingBonus: 0, learnerDelta: 0 };
    }

    const feedback = db
      .prepare('SELECT rating FROM feedback WHERE session_id = ?')
      .get(sessionId) as { rating: number } | undefined;

    const baseCredit =
      session.is_sample === 1
        ? 0.5
        : computeBaseSessionCredit(session.actual_duration_seconds);
    if (baseCredit <= 0) {
      db.prepare('UPDATE sessions SET settled_at = COALESCE(settled_at, ?) WHERE id = ?').run(
        new Date().toISOString(),
        sessionId
      );
      return {
        settled: false,
        reason: 'below_min_duration',
        teacherDelta: 0,
        ratingBonus: 0,
        learnerDelta: 0,
      };
    }

    const now = new Date().toISOString();
    const taughtKey = `session_taught:${sessionId}`;
    const insertLedger = db.prepare(
      `INSERT OR IGNORE INTO credit_ledger (id, user_id, session_id, delta, reason, description, idempotency_key, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const taughtRes = insertLedger.run(
      crypto.randomUUID(),
      session.teacher_id,
      sessionId,
      baseCredit,
      'session_taught',
      `Taught: ${session.skill_name} (${Math.round(session.actual_duration_seconds / 60)} min)`,
      taughtKey,
      now
    );

    let ratingBonus = 0;
    if (feedback && feedback.rating >= HIGH_RATING_BONUS_THRESHOLD) {
      const bonusKey = `rating_bonus:${sessionId}`;
      const bonusRes = insertLedger.run(
        crypto.randomUUID(),
        session.teacher_id,
        sessionId,
        HIGH_RATING_BONUS_CREDITS,
        'rating_bonus',
        `Quality bonus (${feedback.rating}/5 rating): ${session.skill_name}`,
        bonusKey,
        now
      );
      if (Number(bonusRes.changes) > 0) {
        ratingBonus = HIGH_RATING_BONUS_CREDITS;
      }
    }

    // Soft learner debit: never drop learner below 0 (so newcomers aren't blocked from learning)
    const learnerBalance = getCreditBalance(db, session.learner_id);
    const desiredDebit = Math.min(baseCredit, Math.max(0, learnerBalance));
    let learnerDelta = 0;
    if (desiredDebit > 0) {
      const learnedKey = `session_learned:${sessionId}`;
      const learnRes = insertLedger.run(
        crypto.randomUUID(),
        session.learner_id,
        sessionId,
        -desiredDebit,
        'session_learned',
        `Learned: ${session.skill_name}`,
        learnedKey,
        now
      );
      if (Number(learnRes.changes) > 0) {
        learnerDelta = -desiredDebit;
      }
    }

    db.prepare('UPDATE sessions SET settled_at = COALESCE(settled_at, ?) WHERE id = ?').run(now, sessionId);

    const teacherDelta = Number(taughtRes.changes) > 0 ? baseCredit : 0;
    return {
      settled: teacherDelta > 0 || ratingBonus > 0 || learnerDelta !== 0,
      teacherDelta,
      ratingBonus,
      learnerDelta,
    };
  });
}

export function revokeSessionTeacherCredits(
  db: DatabaseSync,
  sessionId: string,
  adminNote: string,
  mode: 'report_escrow' | 'clawback' = 'clawback'
): number {
  return withTransaction(db, () => {
    const awarded = db
      .prepare(
        `SELECT user_id, COALESCE(SUM(delta), 0) AS total
         FROM credit_ledger
         WHERE session_id = ? AND reason IN ('session_taught', 'rating_bonus')
         GROUP BY user_id`
      )
      .get(sessionId) as { user_id: string; total: number } | undefined;

    db.prepare('UPDATE sessions SET credit_hold = 1 WHERE id = ?').run(sessionId);
    if (!awarded || Number(awarded.total) <= 0) return 0;

    // Avoid double-deducting if escrow already ran for this session
    const alreadyEscrowed = db
      .prepare(
        `SELECT COALESCE(SUM(delta), 0) AS total
         FROM credit_ledger
         WHERE session_id = ? AND reason = 'adjustment' AND idempotency_key LIKE 'escrow:%'`
      )
      .get(sessionId) as { total: number };
    const netHeld = Math.max(0, Number(awarded.total) + Number(alreadyEscrowed.total));
    if (netHeld <= 0) return 0;

    const amount = Math.round(netHeld * 100) / 100;
    const key = mode === 'report_escrow' ? `escrow:${sessionId}` : `clawback:${sessionId}`;
    const desc =
      mode === 'report_escrow'
        ? `Held pending report review: ${adminNote || 'Reported session'}`
        : `Admin credit clawback: ${adminNote || 'Confirmed report'}`;

    const res = db
      .prepare(
        `INSERT OR IGNORE INTO credit_ledger (id, user_id, session_id, delta, reason, description, idempotency_key, created_at)
         VALUES (?, ?, ?, ?, 'adjustment', ?, ?, ?)`
      )
      .run(crypto.randomUUID(), awarded.user_id, sessionId, -amount, desc, key, new Date().toISOString());
    return Number(res.changes) > 0 ? amount : 0;
  });
}

export function refundEscrowedCredits(db: DatabaseSync, sessionId: string): number {
  return withTransaction(db, () => {
    const held = db
      .prepare(
        `SELECT user_id, COALESCE(SUM(delta), 0) AS total
         FROM credit_ledger
         WHERE session_id = ? AND reason = 'adjustment' AND idempotency_key LIKE 'escrow:%'
         GROUP BY user_id`
      )
      .get(sessionId) as { user_id: string; total: number } | undefined;

    db.prepare('UPDATE sessions SET credit_hold = 0 WHERE id = ?').run(sessionId);
    if (!held || Number(held.total) >= 0) return 0;

    const refundAmount = Math.round(Math.abs(Number(held.total)) * 100) / 100;
    const res = db
      .prepare(
        `INSERT OR IGNORE INTO credit_ledger (id, user_id, session_id, delta, reason, description, idempotency_key, created_at)
         VALUES (?, ?, ?, ?, 'adjustment', 'Refund after report dismissed', ?, ?)`
      )
      .run(
        crypto.randomUUID(),
        held.user_id,
        sessionId,
        refundAmount,
        `refund:${sessionId}`,
        new Date().toISOString()
      );
    return Number(res.changes) > 0 ? refundAmount : 0;
  });
}
