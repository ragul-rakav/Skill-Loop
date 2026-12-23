import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultDbPath = path.resolve(__dirname, '../data/skillloop.sqlite');

export interface DBHolder {
  db: DatabaseSync;
  path: string;
}

let activeHolder: DBHolder | null = null;

export function getDb(customPath?: string): DatabaseSync {
  if (!customPath && activeHolder) {
    return activeHolder.db;
  }
  const target = customPath ?? process.env.DATABASE_PATH ?? defaultDbPath;
  if (activeHolder && activeHolder.path === target) {
    return activeHolder.db;
  }

  if (target !== ':memory:') {
    fs.mkdirSync(path.dirname(target), { recursive: true });
  }

  const db = new DatabaseSync(target);
  db.exec('PRAGMA foreign_keys = ON;');
  if (target !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA busy_timeout = 5000;');
  }

  initSchema(db);
  activeHolder = { db, path: target };
  return db;
}

export function resetDbForTests(customPath = ':memory:'): DatabaseSync {
  if (activeHolder) {
    try {
      activeHolder.db.close();
    } catch {
      // ignore close errors during test teardown
    }
    activeHolder = null;
  }
  return getDb(customPath);
}

export function withTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback failure if already rolled back
    }
    throw err;
  }
}

export function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
      is_suspended INTEGER NOT NULL DEFAULT 0,
      suspended_reason TEXT NOT NULL DEFAULT '',
      department TEXT NOT NULL DEFAULT '',
      year_of_study TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      timezone TEXT NOT NULL DEFAULT 'UTC',
      avatar_url TEXT,
      availability_json TEXT NOT NULL DEFAULT '[]',
      preferred_mode TEXT NOT NULL DEFAULT 'Live video & whiteboard',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS auth_sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS skills (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      overview_bullets_json TEXT NOT NULL DEFAULT '[]',
      prep_tips_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS user_skills (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      skill_id TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('teach', 'learn')),
      level TEXT NOT NULL CHECK (level IN ('Beginner', 'Intermediate', 'Advanced', 'Expert')),
      note TEXT NOT NULL DEFAULT '',
      urgency TEXT NOT NULL DEFAULT 'Medium' CHECK (urgency IN ('Low', 'Medium', 'High')),
      created_at TEXT NOT NULL,
      UNIQUE (user_id, skill_id, role),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS learning_requests (
      id TEXT PRIMARY KEY,
      requester_id TEXT NOT NULL,
      skill_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      target_level TEXT NOT NULL DEFAULT 'Beginner',
      preferred_window TEXT NOT NULL DEFAULT '',
      duration_mins INTEGER NOT NULL DEFAULT 45,
      urgency TEXT NOT NULL DEFAULT 'Medium' CHECK (urgency IN ('Low', 'Medium', 'High')),
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'scheduled', 'completed', 'cancelled')),
      matched_session_id TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (requester_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      request_id TEXT,
      teacher_id TEXT NOT NULL,
      learner_id TEXT NOT NULL,
      skill_id TEXT NOT NULL,
      title TEXT NOT NULL,
      goal TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'completed', 'cancelled')),
      scheduled_at TEXT NOT NULL,
      duration_mins INTEGER NOT NULL DEFAULT 45,
      started_at TEXT,
      ended_at TEXT,
      actual_duration_seconds INTEGER NOT NULL DEFAULT 0,
      room_key TEXT NOT NULL UNIQUE,
      whiteboard_snapshot TEXT,
      settled_at TEXT,
      is_sample INTEGER NOT NULL DEFAULT 0,
      credit_hold INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      CHECK (teacher_id != learner_id),
      FOREIGN KEY (request_id) REFERENCES learning_requests(id) ON DELETE SET NULL,
      FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (learner_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS session_topics (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      parent_topic_id TEXT,
      title TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      resource_url TEXT NOT NULL DEFAULT '',
      is_default_intro INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK (status IN ('running', 'paused', 'completed')),
      started_at TEXT NOT NULL,
      paused_at TEXT,
      accumulated_paused_seconds INTEGER NOT NULL DEFAULT 0,
      ended_at TEXT,
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      order_index INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
      FOREIGN KEY (parent_topic_id) REFERENCES session_topics(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS feedback (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      reviewer_id TEXT NOT NULL,
      reviewee_id TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
      tags_json TEXT NOT NULL DEFAULT '[]',
      comment TEXT NOT NULL DEFAULT '',
      topics_achieved_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      UNIQUE (session_id, reviewer_id),
      FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
      FOREIGN KEY (reviewer_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (reviewee_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS session_participants (
      session_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('teacher', 'learner')),
      joined_at TEXT NOT NULL,
      PRIMARY KEY (session_id, user_id),
      FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS credit_ledger (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      session_id TEXT,
      delta REAL NOT NULL,
      reason TEXT NOT NULL CHECK (reason IN ('signup_bonus', 'session_taught', 'session_learned', 'rating_bonus', 'adjustment')),
      description TEXT NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS quiz_questions (
      id TEXT PRIMARY KEY,
      skill_id TEXT NOT NULL,
      topic_tag TEXT NOT NULL,
      prompt TEXT NOT NULL,
      options_json TEXT NOT NULL,
      correct_index INTEGER NOT NULL,
      explanation TEXT NOT NULL,
      FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS quiz_attempts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      skill_id TEXT NOT NULL,
      score_pct INTEGER NOT NULL,
      total_questions INTEGER NOT NULL,
      correct_count INTEGER NOT NULL,
      weak_topics_json TEXT NOT NULL DEFAULT '[]',
      answers_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      reporter_id TEXT NOT NULL,
      reported_user_id TEXT NOT NULL,
      reason TEXT NOT NULL CHECK (reason IN ('no_teaching', 'no_show', 'fake_session', 'inappropriate', 'spam_harassment')),
      details TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
      admin_note TEXT NOT NULL DEFAULT '',
      credits_revoked REAL NOT NULL DEFAULT 0,
      resolved_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (session_id, reporter_id),
      FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
      FOREIGN KEY (reporter_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (reported_user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_user_skills_user ON user_skills(user_id);
    CREATE INDEX IF NOT EXISTS idx_user_skills_skill ON user_skills(skill_id);
    CREATE INDEX IF NOT EXISTS idx_requests_status ON learning_requests(status);
    CREATE INDEX IF NOT EXISTS idx_sessions_teacher ON sessions(teacher_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_learner ON sessions(learner_id);
    CREATE INDEX IF NOT EXISTS idx_topics_session ON session_topics(session_id, order_index);
    CREATE INDEX IF NOT EXISTS idx_ledger_user ON credit_ledger(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_quiz_skill ON quiz_questions(skill_id);
    CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status, created_at);
  `);

  // Safe additive migrations for existing SQLite files created before RBAC/reports
  const ensureColumn = (table: string, col: string, ddl: string) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === col)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${ddl};`);
    }
  };
  ensureColumn('users', 'role', "TEXT NOT NULL DEFAULT 'student'");
  ensureColumn('users', 'is_suspended', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('users', 'suspended_reason', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('sessions', 'is_sample', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('sessions', 'credit_hold', 'INTEGER NOT NULL DEFAULT 0');

  // Backfill session_participants for all existing sessions (safe idempotent)
  db.exec(`
    INSERT OR IGNORE INTO session_participants (session_id, user_id, role, joined_at)
    SELECT id, teacher_id, 'teacher', created_at FROM sessions;
    INSERT OR IGNORE INTO session_participants (session_id, user_id, role, joined_at)
    SELECT id, learner_id, 'learner', created_at FROM sessions;
  `);
}

export function safeJsonParse<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}
