import crypto from 'node:crypto';
import { getDb } from './db.js';
import { hashPassword } from './auth.js';
import { grantSignupBonus } from './credits.js';

/**
 * Idempotent enhancer that guarantees:
 * - Dedicated Admin profile (admin@skillloop.edu / admin123)
 * - Low-experience beginners (0 sessions taught) AND high-experience veteran mentors (10+ taught, Campus Guide)
 * - Diverse peer sessions across Python, ML, SQL, Figma, Video, Public Speaking, etc.
 * - One unrated SAMPLE session (`is_sample = 1`, 6 min) for Ananya so rating works immediately without 10-min limit
 * - One realistic open report in the Admin queue so moderation can be demoed right away
 */
export function ensureRichDemoCatalog(): void {
  const db = getDb();
  const now = new Date();
  const at = (hoursFromNow: number) => new Date(now.getTime() + hoursFromNow * 3_600_000).toISOString();

  // 1. Admin profile
  const adminExists = db.prepare('SELECT id FROM users WHERE email = ?').get('admin@skillloop.edu');
  if (!adminExists) {
    db.prepare(
      `INSERT INTO users (id, name, email, password_hash, role, department, year_of_study, bio, timezone, avatar_url, availability_json, preferred_mode, created_at)
       VALUES (?, ?, ?, ?, 'admin', ?, ?, ?, 'UTC', NULL, '[]', 'Platform Moderation', ?)`
    ).run(
      'u-admin',
      'Platform Admin',
      'admin@skillloop.edu',
      hashPassword('admin123'),
      'Trust & Safety',
      'Staff',
      'Reviews reported sessions, prevents credit farming, and keeps peer exchanges reliable.',
      at(-24 * 120)
    );
  }

  // 2. High-experience veteran mentor + Low-experience newcomers
  const extraUsers = [
    {
      id: 'u-marcus',
      name: 'Marcus Cole',
      email: 'marcus@campus.edu',
      dept: 'AI & Systems',
      year: 'PhD Candidate',
      bio: 'Veteran peer mentor with 10+ taught sessions across Python, Machine Learning, and SQL optimization. Focused on crisp intuition and live debugging.',
      availability: [
        { day: 'Mon', start: '14:00', end: '18:00' },
        { day: 'Tue', start: '15:00', end: '18:30' },
        { day: 'Thu', start: '14:00', end: '18:00' },
      ],
      skills: [
        ['sk-ml', 'teach', 'Expert', 'Published work on tabular validation and explainability.', 'Medium'],
        ['sk-python', 'teach', 'Expert', 'Maintains campus ML tooling in Python.', 'Medium'],
        ['sk-sql', 'teach', 'Expert', 'High-throughput Postgres & query plans.', 'Medium'],
        ['sk-speaking', 'learn', 'Intermediate', 'Polishing conference Q&A pacing.', 'Medium'],
      ] as const,
    },
    {
      id: 'u-neha',
      name: 'Neha Kapoor',
      email: 'neha@campus.edu',
      dept: 'Computer Science',
      year: '1st Year',
      bio: 'Just starting out with Python and databases. Looking for friendly, patient walkthroughs and happy to help with technical notes.',
      availability: [
        { day: 'Tue', start: '16:00', end: '19:00' },
        { day: 'Sat', start: '10:00', end: '13:00' },
      ],
      skills: [
        ['sk-writing', 'teach', 'Intermediate', 'Clear lab reports and tidy README drafts.', 'Low'],
        ['sk-python', 'learn', 'Beginner', 'Learning loops, dicts, and reading tracebacks.', 'High'],
        ['sk-sql', 'learn', 'Beginner', 'Preparing for intro database lab.', 'High'],
      ] as const,
    },
    {
      id: 'u-karan',
      name: 'Karan Nair',
      email: 'karan@campus.edu',
      dept: 'Architecture & Design',
      year: '1st Year',
      bio: 'First-year student exploring Figma Auto Layout, React basics, and photography. New to mentoring and eager to learn.',
      availability: [
        { day: 'Wed', start: '15:00', end: '18:00' },
        { day: 'Fri', start: '14:00', end: '17:00' },
      ],
      skills: [
        ['sk-photo', 'teach', 'Intermediate', 'Phone & daylight composition tips.', 'Low'],
        ['sk-figma', 'learn', 'Beginner', 'Want clean Auto Layout spacing.', 'High'],
        ['sk-react', 'learn', 'Beginner', 'Building my first portfolio site.', 'Medium'],
      ] as const,
    },
  ];

  const insUser = db.prepare(
    `INSERT OR IGNORE INTO users (id, name, email, password_hash, role, department, year_of_study, bio, timezone, avatar_url, availability_json, preferred_mode, created_at)
     VALUES (?, ?, ?, ?, 'student', ?, ?, ?, 'UTC', NULL, ?, 'Live video & whiteboard', ?)`
  );
  const insUserSkill = db.prepare(
    `INSERT OR IGNORE INTO user_skills (id, user_id, skill_id, role, level, note, urgency, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const studentPw = hashPassword('skillloop123');

  for (const u of extraUsers) {
    const res = insUser.run(
      u.id,
      u.name,
      u.email,
      studentPw,
      u.dept,
      u.year,
      u.bio,
      JSON.stringify(u.availability),
      at(-24 * 60)
    );
    if (Number(res.changes) > 0) grantSignupBonus(db, u.id);
    u.skills.forEach(([sid, role, level, note, urg], idx) => {
      insUserSkill.run(`us-${u.id}-${idx}`, u.id, sid, role, level, note, urg, at(-24 * 40));
    });
  }

  // Also ensure Ananya has Python in Want-to-learn? Keep her teaching Python, learning Figma/ML/Speaking.
  // Give Neha a Python learning session showcase so preference-based ordering pops clearly when Neha logs in!
  const insertSession = db.prepare(
    `INSERT OR IGNORE INTO sessions (
      id, request_id, teacher_id, learner_id, skill_id, title, goal, status,
      scheduled_at, duration_mins, started_at, ended_at, actual_duration_seconds, room_key, settled_at, is_sample, credit_hold, created_at
    ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertTopic = db.prepare(
    `INSERT OR IGNORE INTO session_topics (
      id, session_id, parent_topic_id, title, note, resource_url, is_default_intro,
      status, started_at, paused_at, accumulated_paused_seconds, ended_at, duration_seconds, order_index
    ) VALUES (?, ?, NULL, ?, ?, '', ?, 'completed', ?, NULL, 0, ?, ?, ?)`
  );
  const insertFb = db.prepare(
    `INSERT OR IGNORE INTO feedback (id, session_id, reviewer_id, reviewee_id, rating, tags_json, comment, topics_achieved_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, '[]', ?)`
  );

  // 3. Veteran mentor track record for Marcus Cole (10 completed sessions -> Campus Guide!)
  for (let i = 1; i <= 10; i++) {
    const sid = `ses-marcus-vet-${i}`;
    if (db.prepare('SELECT id FROM sessions WHERE id = ?').get(sid)) continue;
    const learnerId = i % 3 === 0 ? 'u-neha' : i % 3 === 1 ? 'u-priya' : 'u-sam';
    const skillId = i % 3 === 0 ? 'sk-ml' : i % 3 === 1 ? 'sk-python' : 'sk-sql';
    const title =
      skillId === 'sk-ml'
        ? `ML Evaluation & Error Analysis Clinic #${i}`
        : skillId === 'sk-python'
          ? `Clean Python Patterns & Debugging #${i}`
          : `Postgres Query Tuning Workshop #${i}`;
    const start = at(-24 * (i * 4 + 6));
    const end = new Date(new Date(start).getTime() + 45 * 60_000).toISOString();
    insertSession.run(
      sid, 'u-marcus', learnerId, skillId, title,
      'Hands-on mentoring clinic focused on real bugs and intuition.',
      'completed', start, 45, start, end, 45 * 60, `room-mv-${i}`, end, 0, 0, start
    );
    insertTopic.run(`top-mv-${i}-0`, sid, 'Intro', 'Checked problem context.', 1, start, new Date(new Date(start).getTime() + 300_000).toISOString(), 300, 0);
    insertTopic.run(`top-mv-${i}-1`, sid, 'Live Walkthrough', 'Worked through core concept step by step.', 0, new Date(new Date(start).getTime() + 300_000).toISOString(), end, 2400, 1);
    insertFb.run(`fb-mv-${i}`, sid, learnerId, 'u-marcus', i % 4 === 0 ? 4 : 5, JSON.stringify(['Clear Explainer', 'Patient']), 'Practical, calm pacing and clear whiteboard diagrams.', end);
  }

  // 4. Regular catalog sessions
  const extras: Array<{
    id: string;
    teacherId: string;
    learnerId: string;
    skillId: string;
    title: string;
    goal: string;
    status: 'scheduled' | 'completed';
    hoursFromNow: number;
    durationMins: number;
    roomKey: string;
    isSample?: number;
    topics?: Array<{ title: string; note: string; mins: number; isIntro?: boolean }>;
    rating?: number;
    comment?: string;
  }> = [
    {
      id: 'ses-catalog-python',
      teacherId: 'u-ananya',
      learnerId: 'u-sam',
      skillId: 'sk-python',
      title: 'Python Automation & Clean File Scripts',
      goal: 'Write a small utility that renames, resizes, and organizes design exports automatically.',
      status: 'scheduled',
      hoursFromNow: 18,
      durationMins: 45,
      roomKey: 'room-py-auto-03',
    },
    {
      id: 'ses-catalog-video',
      teacherId: 'u-mei',
      learnerId: 'u-priya',
      skillId: 'sk-video',
      title: 'Rhythm, J-Cuts & Clean Dialogue Audio',
      goal: 'Turn a flat 3-minute project demo into a crisp, engaging story cut.',
      status: 'scheduled',
      hoursFromNow: 30,
      durationMins: 45,
      roomKey: 'room-video-cut-04',
    },
    {
      id: 'ses-catalog-data',
      teacherId: 'u-tomas',
      learnerId: 'u-mei',
      skillId: 'sk-data',
      title: 'Exploratory Analysis & Honest Charts in Pandas',
      goal: 'Inspect club attendance CSV data and build three readable retention summaries.',
      status: 'completed',
      hoursFromNow: -72,
      durationMins: 50,
      roomKey: 'room-data-eda-05',
      topics: [
        { title: 'Intro', note: 'Reviewed raw CSV columns.', mins: 5, isIntro: true },
        { title: 'Cleaning Missing Categories', note: 'Handled duplicate event labels.', mins: 18 },
        { title: 'Choosing Honest Visuals', note: 'Sorted bar rankings over pie charts.', mins: 20 },
        { title: 'Takeaway Writing', note: 'Crisp 2-line chart captions.', mins: 7 },
      ],
      rating: 5,
      comment: 'Crystal clear explanations and zero fluff.',
    },
    {
      id: 'ses-catalog-react',
      teacherId: 'u-ananya',
      learnerId: 'u-priya',
      skillId: 'sk-react',
      title: 'Refactoring useEffect Loops in React + TS',
      goal: 'Replace cascading effects with clean derived state and typed API hooks.',
      status: 'completed',
      hoursFromNow: -140,
      durationMins: 40,
      roomKey: 'room-react-ts-06',
      topics: [
        { title: 'Intro', note: 'Pulled up the buggy filter screen.', mins: 5, isIntro: true },
        { title: 'Spotting Derived State', note: 'Deleted redundant state.', mins: 15 },
        { title: 'Strict TypeScript Unions', note: 'Modeled async states cleanly.', mins: 20 },
      ],
      rating: 5,
      comment: 'Removed 60 lines of flaky code in 40 minutes.',
    },
    // 5. DEDICATED UNRATED SAMPLE SESSION (6 min, is_sample = 1 -> Rating allowed immediately!)
    {
      id: 'ses-sample-rate',
      teacherId: 'u-marcus',
      learnerId: 'u-ananya',
      skillId: 'sk-ml',
      title: 'Sample Rating Session: Baseline Metrics Walkthrough',
      goal: 'Quick 6-minute sample completed session so you can test the rating and reporting controls immediately without the 10-minute threshold.',
      status: 'completed',
      hoursFromNow: -2,
      durationMins: 6,
      roomKey: 'room-sample-rate-07',
      isSample: 1,
      topics: [
        { title: 'Intro', note: 'Sample warm-up check.', mins: 2, isIntro: true },
        { title: 'Precision vs Recall', note: 'Why accuracy misleads on imbalanced sets.', mins: 4 },
      ],
    },
    // 6. Seeded suspicious completed session (only Intro, 11 min) with an open Report for Admin console demo!
    {
      id: 'ses-flagged-demo',
      teacherId: 'u-karan',
      learnerId: 'u-neha',
      skillId: 'sk-figma',
      title: 'Quick Intro Session (Reported Demo)',
      goal: 'Demo session flagged for admin review with no teaching topics logged.',
      status: 'completed',
      hoursFromNow: -14,
      durationMins: 12,
      roomKey: 'room-flagged-demo-08',
      topics: [{ title: 'Intro', note: 'Mentor left shortly after joining.', mins: 12, isIntro: true }],
    },
  ];

  for (const e of extras) {
    if (db.prepare('SELECT id FROM sessions WHERE id = ?').get(e.id)) continue;
    const sched = at(e.hoursFromNow);
    const started = e.status === 'completed' ? sched : null;
    const ended = e.status === 'completed' ? new Date(new Date(sched).getTime() + e.durationMins * 60_000).toISOString() : null;
    const actualSecs = e.status === 'completed' ? e.durationMins * 60 : 0;
    const hold = e.id === 'ses-flagged-demo' ? 1 : 0;

    insertSession.run(
      e.id, e.teacherId, e.learnerId, e.skillId, e.title, e.goal, e.status,
      sched, e.durationMins, started, ended, actualSecs, e.roomKey, null, e.isSample ? 1 : 0, hold, sched
    );

    if (e.topics && started) {
      let cursor = new Date(started).getTime();
      e.topics.forEach((t, idx) => {
        const sIso = new Date(cursor).toISOString();
        cursor += t.mins * 60_000;
        const eIso = new Date(cursor).toISOString();
        insertTopic.run(`top-${e.id}-${idx}`, e.id, t.title, t.note, t.isIntro ? 1 : 0, sIso, eIso, t.mins * 60, idx);
      });
    }

    if (e.rating && e.comment && ended) {
      insertFb.run(`fb-${e.id}`, e.id, e.learnerId, e.teacherId, e.rating, JSON.stringify(['Clear Explainer', 'Hands-On']), e.comment, ended);
      db.prepare(
        `INSERT OR IGNORE INTO credit_ledger (id, user_id, session_id, delta, reason, description, idempotency_key, created_at)
         VALUES (?, ?, ?, 1.0, 'session_taught', ?, ?, ?)`
      ).run(crypto.randomUUID(), e.teacherId, e.id, `Taught: ${e.title}`, `session_taught:${e.id}`, ended);
    }
  }

  // Ensure flagged demo session has an open realistic report in Admin queue
  db.prepare(
    `INSERT OR IGNORE INTO reports (
      id, session_id, reporter_id, reported_user_id, reason, details, status, admin_note, credits_revoked, resolved_by, created_at, updated_at
    ) VALUES (
      'rep-demo-1', 'ses-flagged-demo', 'u-neha', 'u-karan', 'no_teaching',
      'Mentor joined briefly and stayed on Intro without covering Figma Auto Layout before ending the session.',
      'open', '', 0, NULL, ?, ?
    )`
  ).run(at(-12), at(-12));

  // Add a subtle teaching credit record for flagged session so admin can test clawback
  db.prepare(
    `INSERT OR IGNORE INTO credit_ledger (id, user_id, session_id, delta, reason, description, idempotency_key, created_at)
     VALUES (?, 'u-karan', 'ses-flagged-demo', 0.5, 'session_taught', 'Taught: Quick Intro Session (Reported Demo)', 'session_taught:ses-flagged-demo', ?)`
  ).run(crypto.randomUUID(), at(-14));
}
