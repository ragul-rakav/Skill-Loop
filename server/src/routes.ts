import crypto from 'node:crypto';
import { Router } from 'express';
import { getDb, safeJsonParse, withTransaction } from './db.js';
import {
  attachOptionalUser,
  clearSessionCookie,
  COOKIE_NAME,
  createAuthSession,
  destroyAuthSession,
  hashPassword,
  requireAdmin,
  requireAuth,
  setSessionCookie,
  verifyPassword,
  type AuthedRequest,
} from './auth.js';
import {
  acceptRequestSchema,
  addUserSkillSchema,
  adminResolveReportSchema,
  adminUserStatusSchema,
  createReportSchema,
  createRequestSchema,
  createSessionSchema,
  feedbackSchema,
  loginSchema,
  quizSubmitSchema,
  registerSchema,
  startTopicSchema,
  updateProfileSchema,
  updateTopicNoteSchema,
  whiteboardSchema,
} from './validation.js';
import {
  getCreditBalance,
  getMentorTier,
  grantSignupBonus,
  refundEscrowedCredits,
  revokeSessionTeacherCredits,
  settleSessionCredits,
} from './credits.js';

const MAX_LEARNERS_PER_SESSION = 10;
import { findMatchesForUser, findSkillLoops, type AvailabilitySlot } from './matching.js';
import {
  endLiveSession,
  finishTopic,
  getSessionTimeline,
  startSessionWithIntro,
  startTopic,
  togglePauseTopic,
} from './timeline.js';
import { broadcastTimelineUpdate } from './realtime.js';
import { getSkillThumbnail } from './media.js';

export const apiRouter = Router();

apiRouter.use(attachOptionalUser);

function formatPublicUser(db: ReturnType<typeof getDb>, userId: string) {
  const user = db
    .prepare(
      `SELECT id, name, email, role, is_suspended, suspended_reason, department, year_of_study, bio, timezone, avatar_url,
              availability_json, preferred_mode, created_at
       FROM users WHERE id = ?`
    )
    .get(userId) as
    | {
        id: string;
        name: string;
        email: string;
        role: 'student' | 'admin';
        is_suspended: number;
        suspended_reason: string;
        department: string;
        year_of_study: string;
        bio: string;
        timezone: string;
        avatar_url: string | null;
        availability_json: string;
        preferred_mode: string;
        created_at: string;
      }
    | undefined;
  if (!user) return null;

  const skills = db
    .prepare(
      `SELECT us.id, us.skill_id AS skillId, sk.name, sk.slug, sk.category, us.role, us.level, us.note, us.urgency
       FROM user_skills us
       JOIN skills sk ON sk.id = us.skill_id
       WHERE us.user_id = ?
       ORDER BY sk.name ASC`
    )
    .all(userId);

  const ratingRow = db
    .prepare('SELECT AVG(rating) AS avg_rating, COUNT(*) AS cnt FROM feedback WHERE reviewee_id = ?')
    .get(userId) as { avg_rating: number | null; cnt: number };
  const taughtRow = db
    .prepare("SELECT COUNT(*) AS cnt FROM sessions WHERE teacher_id = ? AND status = 'completed'")
    .get(userId) as { cnt: number };
  const learnedRow = db
    .prepare("SELECT COUNT(*) AS cnt FROM sessions WHERE learner_id = ? AND status = 'completed'")
    .get(userId) as { cnt: number };

  const avgRating = ratingRow.cnt > 0 && ratingRow.avg_rating !== null ? Math.round(Number(ratingRow.avg_rating) * 10) / 10 : 0;
  const completedTaught = Number(taughtRow.cnt);

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role || 'student',
    isSuspended: user.is_suspended === 1,
    suspendedReason: user.suspended_reason || '',
    department: user.department,
    yearOfStudy: user.year_of_study,
    bio: user.bio,
    timezone: user.timezone,
    avatarUrl: user.avatar_url,
    availability: safeJsonParse<AvailabilitySlot[]>(user.availability_json, []),
    preferredMode: user.preferred_mode,
    createdAt: user.created_at,
    creditBalance: getCreditBalance(db, userId),
    avgRating,
    reviewCount: Number(ratingRow.cnt),
    completedTaught,
    completedLearned: Number(learnedRow.cnt),
    mentorTier: getMentorTier(completedTaught, avgRating),
    skills,
  };
}

function hydrateSession(db: ReturnType<typeof getDb>, sessionId: string, viewerId?: string) {
  const row = db
    .prepare(
      `SELECT s.*,
              sk.name AS skill_name, sk.slug AS skill_slug, sk.category AS skill_category, sk.summary AS skill_summary,
              sk.overview_bullets_json, sk.prep_tips_json,
              t.name AS teacher_name, t.department AS teacher_department, t.avatar_url AS teacher_avatar,
              l.name AS learner_name, l.department AS learner_department, l.avatar_url AS learner_avatar
       FROM sessions s
       JOIN skills sk ON sk.id = s.skill_id
       JOIN users t ON t.id = s.teacher_id
       JOIN users l ON l.id = s.learner_id
       WHERE s.id = ?`
    )
    .get(sessionId) as Record<string, unknown> | undefined;
  if (!row) return null;

  const fb = viewerId
    ? (db.prepare('SELECT * FROM feedback WHERE session_id = ? AND reviewer_id = ?').get(sessionId, viewerId) as
        | Record<string, unknown>
        | undefined)
    : (db.prepare('SELECT * FROM feedback WHERE session_id = ? ORDER BY created_at DESC LIMIT 1').get(sessionId) as
        | Record<string, unknown>
        | undefined);

  const learnerCountRow = db
    .prepare("SELECT COUNT(*) AS c FROM session_participants WHERE session_id = ? AND role = 'learner'")
    .get(sessionId) as { c: number };
  const participants = db
    .prepare(
      `SELECT sp.user_id AS userId, sp.role, u.name, u.avatar_url AS avatarUrl
       FROM session_participants sp JOIN users u ON u.id = sp.user_id
       WHERE sp.session_id = ?
       ORDER BY sp.role DESC, sp.joined_at ASC`
    )
    .all(sessionId) as Array<{ userId: string; role: string; name: string; avatarUrl: string | null }>;

  const myReport = viewerId
    ? (db
        .prepare('SELECT id, reason, status, created_at FROM reports WHERE session_id = ? AND reporter_id = ?')
        .get(sessionId, viewerId) as { id: string; reason: string; status: string; created_at: string } | undefined)
    : undefined;

  return {
    id: row.id as string,
    requestId: (row.request_id as string | null) || null,
    teacherId: row.teacher_id as string,
    teacherName: row.teacher_name as string,
    teacherDepartment: row.teacher_department as string,
    teacherAvatar: (row.teacher_avatar as string | null) || null,
    learnerId: row.learner_id as string,
    learnerName: row.learner_name as string,
    learnerDepartment: row.learner_department as string,
    learnerAvatar: (row.learner_avatar as string | null) || null,
    skillId: row.skill_id as string,
    skillSlug: row.skill_slug as string,
    skillName: row.skill_name as string,
    skillCategory: row.skill_category as string,
    skillSummary: row.skill_summary as string,
    thumbnailUrl: getSkillThumbnail((row.skill_slug as string) || (row.skill_name as string), row.skill_category as string),
    overviewBullets: safeJsonParse<string[]>(row.overview_bullets_json as string, []),
    prepTips: safeJsonParse<string[]>(row.prep_tips_json as string, []),
    title: row.title as string,
    goal: row.goal as string,
    status: row.status as 'scheduled' | 'live' | 'completed' | 'cancelled',
    scheduledAt: row.scheduled_at as string,
    durationMins: Number(row.duration_mins),
    startedAt: (row.started_at as string | null) || null,
    endedAt: (row.ended_at as string | null) || null,
    actualDurationSeconds: Number(row.actual_duration_seconds || 0),
    roomKey: row.room_key as string,
    whiteboardSnapshot: (row.whiteboard_snapshot as string | null) || null,
    settledAt: (row.settled_at as string | null) || null,
    isSample: Number(row.is_sample || 0) === 1,
    creditHold: Number(row.credit_hold || 0) === 1,
    myReport: myReport || null,
    learnerCount: Number(learnerCountRow.c || 1),
    maxLearners: MAX_LEARNERS_PER_SESSION,
    participants,
    createdAt: row.created_at as string,
    introNudgeSeconds: Number(process.env.INTRO_NUDGE_SECONDS || 300),
    timeline: getSessionTimeline(db, sessionId),
    feedback: fb
      ? {
          id: fb.id as string,
          rating: Number(fb.rating),
          tags: safeJsonParse<string[]>(fb.tags_json as string, []),
          comment: fb.comment as string,
          topicsAchieved: safeJsonParse<string[]>(fb.topics_achieved_json as string, []),
          createdAt: fb.created_at as string,
        }
      : null,
  };
}

// Health check
apiRouter.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'skillloop-api' });
});

// Public showcase data for landing page (no sensitive emails/passwords!)
apiRouter.get('/public/showcase', (_req, res) => {
  const db = getDb();
  const featuredMentors = db
    .prepare(
      `SELECT u.id, u.name, u.department, u.year_of_study, u.bio, u.avatar_url,
              (SELECT COUNT(*) FROM sessions s WHERE s.teacher_id = u.id AND s.status = 'completed') AS completed_taught,
              (SELECT ROUND(AVG(rating), 1) FROM feedback f WHERE f.reviewee_id = u.id) AS avg_rating
       FROM users u
       WHERE u.avatar_url IS NOT NULL
       ORDER BY u.created_at ASC
       LIMIT 3`
    )
    .all() as Array<Record<string, unknown>>;

  const mentorsWithSkills = featuredMentors.map((m) => {
    const teach = db
      .prepare(
        `SELECT sk.name FROM user_skills us JOIN skills sk ON sk.id = us.skill_id
         WHERE us.user_id = ? AND us.role = 'teach' ORDER BY sk.name ASC LIMIT 3`
      )
      .all(m.id as string) as Array<{ name: string }>;
    return {
      id: m.id,
      name: m.name,
      department: m.department,
      yearOfStudy: m.year_of_study,
      bio: m.bio,
      avatarUrl: m.avatar_url,
      completedTaught: Number(m.completed_taught || 0),
      avgRating: Number(m.avg_rating || 0),
      topSkills: teach.map((t) => t.name),
    };
  });

  const stats = {
    students: Number((db.prepare('SELECT COUNT(*) AS c FROM users').get() as { c: number }).c),
    skills: Number((db.prepare('SELECT COUNT(*) AS c FROM skills').get() as { c: number }).c),
    openRequests: Number(
      (db.prepare("SELECT COUNT(*) AS c FROM learning_requests WHERE status = 'open'").get() as { c: number }).c
    ),
    completedSessions: Number(
      (db.prepare("SELECT COUNT(*) AS c FROM sessions WHERE status = 'completed'").get() as { c: number }).c
    ),
  };

  res.json({ mentors: mentorsWithSkills, stats });
});

// Full public discoverable catalog (Skills, Sessions, Mentors, Categories + Live Search)
apiRouter.get('/catalog', (req: AuthedRequest, res) => {
  const db = getDb();
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const category =
    typeof req.query.category === 'string' && req.query.category !== 'All' ? req.query.category : '';

  const skillRows = db.prepare('SELECT * FROM skills ORDER BY category ASC, name ASC').all() as Array<
    Record<string, unknown>
  >;

  const allCategories = Array.from(new Set(skillRows.map((s) => s.category as string)));

  const skills = skillRows
    .map((s) => {
      const id = s.id as string;
      const cat = s.category as string;
      const slug = s.slug as string;
      const name = s.name as string;
      const summary = s.summary as string;

      const mentorRows = db
        .prepare(
          `SELECT u.id, u.name, u.avatar_url, us.level,
                  (SELECT ROUND(AVG(rating), 1) FROM feedback f WHERE f.reviewee_id = u.id) AS avg_rating
           FROM user_skills us
           JOIN users u ON u.id = us.user_id
           WHERE us.skill_id = ? AND us.role = 'teach'
           ORDER BY avg_rating DESC NULLS LAST, u.name ASC`
        )
        .all(id) as Array<{ id: string; name: string; avatar_url: string | null; level: string; avg_rating: number | null }>;

      const learnerCount = Number(
        (db.prepare("SELECT COUNT(*) AS c FROM user_skills WHERE skill_id = ? AND role = 'learn'").get(id) as { c: number }).c
      );
      const openRequestCount = Number(
        (db.prepare("SELECT COUNT(*) AS c FROM learning_requests WHERE skill_id = ? AND status = 'open'").get(id) as { c: number }).c
      );
      const sessionCount = Number(
        (db.prepare("SELECT COUNT(*) AS c FROM sessions WHERE skill_id = ? AND status != 'cancelled'").get(id) as { c: number }).c
      );
      const quizCount = Number(
        (db.prepare('SELECT COUNT(*) AS c FROM quiz_questions WHERE skill_id = ?').get(id) as { c: number }).c
      );

      return {
        id,
        name,
        slug,
        category: cat,
        summary,
        thumbnailUrl: getSkillThumbnail(slug, cat),
        overviewBullets: safeJsonParse<string[]>(s.overview_bullets_json as string, []),
        prepTips: safeJsonParse<string[]>(s.prep_tips_json as string, []),
        mentorCount: mentorRows.length,
        learnerCount,
        openRequestCount,
        sessionCount,
        hasQuiz: quizCount > 0,
        quizCount,
        topMentors: mentorRows.slice(0, 3).map((m) => ({
          id: m.id,
          name: m.name,
          avatarUrl: m.avatar_url,
          level: m.level,
          avgRating: Number(m.avg_rating || 0),
        })),
      };
    })
    .filter((s) => {
      if (category && s.category !== category) return false;
      if (!q) return true;
      return `${s.name} ${s.category} ${s.summary} ${s.overviewBullets.join(' ')} ${s.topMentors.map((m) => m.name).join(' ')}`
        .toLowerCase()
        .includes(q);
    });

  // Public browsable sessions showcase (non-sensitive metadata only)
  const sesRows = db
    .prepare(
      `SELECT s.id, s.title, s.goal, s.status, s.scheduled_at, s.duration_mins, s.actual_duration_seconds,
              s.skill_id, sk.name AS skill_name, sk.slug AS skill_slug, sk.category AS skill_category,
              t.id AS teacher_id, t.name AS teacher_name, t.department AS teacher_department, t.avatar_url AS teacher_avatar,
              (SELECT COUNT(*) FROM session_topics st WHERE st.session_id = s.id) AS topic_count,
              (SELECT rating FROM feedback f WHERE f.session_id = s.id) AS session_rating,
              (SELECT ROUND(AVG(rating), 1) FROM feedback f WHERE f.reviewee_id = t.id) AS mentor_avg_rating
       FROM sessions s
       JOIN skills sk ON sk.id = s.skill_id
       JOIN users t ON t.id = s.teacher_id
       WHERE s.status IN ('live', 'scheduled', 'completed')
       ORDER BY
         CASE s.status WHEN 'live' THEN 0 WHEN 'scheduled' THEN 1 ELSE 2 END,
         s.scheduled_at DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const sessions = sesRows
    .map((r) => ({
      id: r.id as string,
      title: r.title as string,
      goal: r.goal as string,
      status: r.status as string,
      scheduledAt: r.scheduled_at as string,
      durationMins: Number(r.duration_mins),
      actualDurationSeconds: Number(r.actual_duration_seconds || 0),
      skillId: r.skill_id as string,
      skillSlug: r.skill_slug as string,
      skillName: r.skill_name as string,
      skillCategory: r.skill_category as string,
      thumbnailUrl: getSkillThumbnail(r.skill_slug as string, r.skill_category as string),
      teacherId: r.teacher_id as string,
      teacherName: r.teacher_name as string,
      teacherDepartment: r.teacher_department as string,
      teacherAvatar: (r.teacher_avatar as string | null) || null,
      topicCount: Number(r.topic_count || 0),
      rating: r.session_rating ? Number(r.session_rating) : Number(r.mentor_avg_rating || 0),
    }))
    .filter((s) => {
      if (category && s.skillCategory !== category) return false;
      if (!q) return true;
      return `${s.title} ${s.goal} ${s.skillName} ${s.skillCategory} ${s.teacherName}`.toLowerCase().includes(q);
    });

  // Public browsable mentors
  const userRows = db
    .prepare(
      `SELECT u.id, u.name, u.department, u.year_of_study, u.bio, u.avatar_url,
              (SELECT COUNT(*) FROM sessions s WHERE s.teacher_id = u.id AND s.status = 'completed') AS completed_taught,
              (SELECT ROUND(AVG(rating), 1) FROM feedback f WHERE f.reviewee_id = u.id) AS avg_rating,
              (SELECT COUNT(*) FROM feedback f WHERE f.reviewee_id = u.id) AS review_count
       FROM users u
       ORDER BY avg_rating DESC NULLS LAST, completed_taught DESC, u.name ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const mentors = userRows
    .map((u) => {
      const uid = u.id as string;
      const teachSkills = db
        .prepare(
          `SELECT sk.id, sk.name, sk.category, us.level
           FROM user_skills us JOIN skills sk ON sk.id = us.skill_id
           WHERE us.user_id = ? AND us.role = 'teach' ORDER BY sk.name ASC`
        )
        .all(uid) as Array<{ id: string; name: string; category: string; level: string }>;
      const avgRating = Number(u.avg_rating || 0);
      const completedTaught = Number(u.completed_taught || 0);
      return {
        id: uid,
        name: u.name as string,
        department: u.department as string,
        yearOfStudy: u.year_of_study as string,
        bio: u.bio as string,
        avatarUrl: (u.avatar_url as string | null) || null,
        completedTaught,
        avgRating,
        reviewCount: Number(u.review_count || 0),
        mentorTier: getMentorTier(completedTaught, avgRating),
        teachSkills,
      };
    })
    .filter((m) => {
      if (category && !m.teachSkills.some((t) => t.category === category)) return false;
      if (!q) return true;
      return `${m.name} ${m.department} ${m.bio} ${m.teachSkills.map((t) => `${t.name} ${t.category}`).join(' ')}`
        .toLowerCase()
        .includes(q);
    });

  // Open learning requests preview
  const reqRows = db
    .prepare(
      `SELECT r.id, r.title, r.description, r.urgency, r.preferred_window, r.duration_mins, r.status,
              sk.id AS skill_id, sk.name AS skill_name, sk.category AS skill_category,
              u.name AS requester_name, u.department AS requester_department
       FROM learning_requests r
       JOIN skills sk ON sk.id = r.skill_id
       JOIN users u ON u.id = r.requester_id
       WHERE r.status = 'open'
       ORDER BY CASE r.urgency WHEN 'High' THEN 0 WHEN 'Medium' THEN 1 ELSE 2 END, r.created_at DESC
       LIMIT 6`
    )
    .all() as Array<Record<string, unknown>>;

  const openRequests = reqRows
    .map((r) => ({
      id: r.id as string,
      title: r.title as string,
      description: r.description as string,
      urgency: r.urgency as string,
      preferredWindow: r.preferred_window as string,
      durationMins: Number(r.duration_mins),
      skillId: r.skill_id as string,
      skillName: r.skill_name as string,
      skillCategory: r.skill_category as string,
      requesterName: r.requester_name as string,
      requesterDepartment: r.requester_department as string,
    }))
    .filter((r) => {
      if (category && r.skillCategory !== category) return false;
      if (!q) return true;
      return `${r.title} ${r.description} ${r.skillName} ${r.requesterName}`.toLowerCase().includes(q);
    });

  res.json({
    categories: allCategories,
    skills,
    sessions,
    mentors,
    openRequests,
    stats: {
      totalSkills: skillRows.length,
      totalMentors: userRows.length,
      activeSessions: sesRows.length,
      openRequests: reqRows.length,
    },
  });
});

// Single Skill Hub detail page endpoint
apiRouter.get('/skills/:skillId', (req, res) => {
  const db = getDb();
  const s = db.prepare('SELECT * FROM skills WHERE id = ? OR slug = ?').get(req.params.skillId, req.params.skillId) as
    | Record<string, unknown>
    | undefined;
  if (!s) {
    res.status(404).json({ error: 'Skill not found.' });
    return;
  }
  const skillId = s.id as string;

  const mentors = db
    .prepare(
      `SELECT u.id, u.name, u.department, u.year_of_study, u.bio, u.avatar_url, us.level, us.note,
              (SELECT COUNT(*) FROM sessions se WHERE se.teacher_id = u.id AND se.status = 'completed') AS completed_taught,
              (SELECT ROUND(AVG(rating), 1) FROM feedback f WHERE f.reviewee_id = u.id) AS avg_rating,
              (SELECT COUNT(*) FROM feedback f WHERE f.reviewee_id = u.id) AS review_count
       FROM user_skills us
       JOIN users u ON u.id = us.user_id
       WHERE us.skill_id = ? AND us.role = 'teach'
       ORDER BY avg_rating DESC NULLS LAST, completed_taught DESC`
    )
    .all(skillId) as Array<Record<string, unknown>>;

  const sessions = db
    .prepare(
      `SELECT s.id, s.title, s.goal, s.status, s.scheduled_at, s.duration_mins, s.actual_duration_seconds,
              t.id AS teacher_id, t.name AS teacher_name, t.avatar_url AS teacher_avatar,
              (SELECT COUNT(*) FROM session_topics st WHERE st.session_id = s.id) AS topic_count,
              (SELECT rating FROM feedback f WHERE f.session_id = s.id) AS session_rating
       FROM sessions s
       JOIN users t ON t.id = s.teacher_id
       WHERE s.skill_id = ? AND s.status != 'cancelled'
       ORDER BY CASE s.status WHEN 'live' THEN 0 WHEN 'scheduled' THEN 1 ELSE 2 END, s.scheduled_at DESC`
    )
    .all(skillId) as Array<Record<string, unknown>>;

  const requests = db
    .prepare(
      `SELECT r.id, r.title, r.description, r.urgency, r.preferred_window, r.duration_mins, r.status,
              u.name AS requester_name, u.department AS requester_department
       FROM learning_requests r
       JOIN users u ON u.id = r.requester_id
       WHERE r.skill_id = ? AND r.status = 'open'
       ORDER BY r.created_at DESC`
    )
    .all(skillId) as Array<Record<string, unknown>>;

  const quizCount = Number(
    (db.prepare('SELECT COUNT(*) AS c FROM quiz_questions WHERE skill_id = ?').get(skillId) as { c: number }).c
  );

  res.json({
    skill: {
      id: skillId,
      name: s.name as string,
      slug: s.slug as string,
      category: s.category as string,
      summary: s.summary as string,
      thumbnailUrl: getSkillThumbnail(s.slug as string, s.category as string),
      overviewBullets: safeJsonParse<string[]>(s.overview_bullets_json as string, []),
      prepTips: safeJsonParse<string[]>(s.prep_tips_json as string, []),
      hasQuiz: quizCount > 0,
      quizCount,
    },
    mentors: mentors.map((m) => ({
      id: m.id,
      name: m.name,
      department: m.department,
      yearOfStudy: m.year_of_study,
      bio: m.bio,
      avatarUrl: m.avatar_url,
      level: m.level,
      note: m.note,
      completedTaught: Number(m.completed_taught || 0),
      avgRating: Number(m.avg_rating || 0),
      reviewCount: Number(m.review_count || 0),
      mentorTier: getMentorTier(Number(m.completed_taught || 0), Number(m.avg_rating || 0)),
    })),
    sessions: sessions.map((se) => ({
      id: se.id,
      title: se.title,
      goal: se.goal,
      status: se.status,
      scheduledAt: se.scheduled_at,
      durationMins: Number(se.duration_mins),
      actualDurationSeconds: Number(se.actual_duration_seconds || 0),
      teacherId: se.teacher_id,
      teacherName: se.teacher_name,
      teacherAvatar: se.teacher_avatar,
      topicCount: Number(se.topic_count || 0),
      rating: se.session_rating ? Number(se.session_rating) : 0,
      thumbnailUrl: getSkillThumbnail(s.slug as string, s.category as string),
    })),
    requests: requests.map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      urgency: r.urgency,
      preferredWindow: r.preferred_window,
      durationMins: Number(r.duration_mins),
      requesterName: r.requester_name,
      requesterDepartment: r.requester_department,
    })),
  });
});

// ---- AUTH ----
apiRouter.post('/auth/register', (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data' });
    return;
  }

  const db = getDb();
  const { name, email, password, department, yearOfStudy, bio } = parsed.data;
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (exists) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const userId = `u-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const defaultAvailability: AvailabilitySlot[] = [
    { day: 'Tue', start: '15:00', end: '18:00' },
    { day: 'Thu', start: '15:00', end: '18:00' },
  ];

  withTransaction(db, () => {
    db.prepare(
      `INSERT INTO users (id, name, email, password_hash, department, year_of_study, bio, timezone, avatar_url, availability_json, preferred_mode, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'UTC', NULL, ?, 'Live video & whiteboard', ?)`
    ).run(
      userId,
      name,
      email,
      hashPassword(password),
      department,
      yearOfStudy,
      bio,
      JSON.stringify(defaultAvailability),
      now
    );
    grantSignupBonus(db, userId);
  });

  const { token } = createAuthSession(userId);
  setSessionCookie(res, token);
  res.status(201).json({ user: formatPublicUser(db, userId) });
});

apiRouter.post('/auth/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid email and password.' });
    return;
  }

  const db = getDb();
  const row = db
    .prepare('SELECT id, password_hash, is_suspended, suspended_reason FROM users WHERE email = ?')
    .get(parsed.data.email) as { id: string; password_hash: string; is_suspended: number; suspended_reason: string } | undefined;

  if (!row || !verifyPassword(parsed.data.password, row.password_hash)) {
    res.status(401).json({ error: 'Email or password is incorrect.' });
    return;
  }
  if (row.is_suspended === 1) {
    res.status(403).json({
      error: row.suspended_reason
        ? `Account suspended: ${row.suspended_reason}`
        : 'Your account has been suspended by an administrator.',
    });
    return;
  }

  const { token } = createAuthSession(row.id);
  setSessionCookie(res, token);
  res.json({ user: formatPublicUser(db, row.id) });
});

apiRouter.post('/auth/logout', (req, res) => {
  const token = (req.cookies?.[COOKIE_NAME] as string | undefined) || undefined;
  destroyAuthSession(token);
  clearSessionCookie(res);
  res.json({ ok: true });
});

apiRouter.get('/auth/me', (req: AuthedRequest, res) => {
  if (!req.userId) {
    res.json({ user: null });
    return;
  }
  const db = getDb();
  res.json({ user: formatPublicUser(db, req.userId) });
});

// ---- SKILLS TAXONOMY & PROFILE ----
apiRouter.get('/skills', (_req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM skills ORDER BY category ASC, name ASC').all() as Array<Record<string, unknown>>;
  res.json({
    skills: rows.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      category: r.category,
      summary: r.summary,
      overviewBullets: safeJsonParse<string[]>(r.overview_bullets_json as string, []),
      prepTips: safeJsonParse<string[]>(r.prep_tips_json as string, []),
    })),
  });
});

apiRouter.put('/profile', requireAuth, (req: AuthedRequest, res) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile update' });
    return;
  }
  const db = getDb();
  const d = parsed.data;
  const cur = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId!) as Record<string, unknown>;
  if (!cur) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  db.prepare(
    `UPDATE users
     SET name = ?, department = ?, year_of_study = ?, bio = ?, timezone = ?,
         preferred_mode = ?, availability_json = ?
     WHERE id = ?`
  ).run(
    d.name ?? (cur.name as string),
    d.department ?? (cur.department as string),
    d.yearOfStudy ?? (cur.year_of_study as string),
    d.bio ?? (cur.bio as string),
    d.timezone ?? (cur.timezone as string),
    d.preferredMode ?? (cur.preferred_mode as string),
    d.availability ? JSON.stringify(d.availability) : (cur.availability_json as string),
    req.userId!
  );

  res.json({ user: formatPublicUser(db, req.userId!) });
});

apiRouter.post('/profile/skills', requireAuth, (req: AuthedRequest, res) => {
  const parsed = addUserSkillSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid skill data' });
    return;
  }

  const db = getDb();
  let skillId = parsed.data.skillId;

  if (!skillId) {
    if (!parsed.data.customSkillName) {
      res.status(400).json({ error: 'Choose a skill or enter a custom skill name.' });
      return;
    }
    const slug = parsed.data.customSkillName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const existingSkill = db.prepare('SELECT id FROM skills WHERE slug = ?').get(slug) as { id: string } | undefined;
    if (existingSkill) {
      skillId = existingSkill.id;
    } else {
      skillId = `sk-${crypto.randomUUID().slice(0, 8)}`;
      const overview = [
        `Core concepts and vocabulary in ${parsed.data.customSkillName}`,
        'Walkthrough of a concrete problem you bring',
        'Shared whiteboard sketch and Q&A',
      ];
      db.prepare(
        `INSERT INTO skills (id, name, slug, category, summary, overview_bullets_json, prep_tips_json)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        skillId,
        parsed.data.customSkillName,
        slug,
        parsed.data.customCategory || 'General',
        `Peer-led session covering ${parsed.data.customSkillName}.`,
        JSON.stringify(overview),
        JSON.stringify(['Bring one concrete question or sample to work through.'])
      );
    }
  }

  const dup = db
    .prepare('SELECT id FROM user_skills WHERE user_id = ? AND skill_id = ? AND role = ?')
    .get(req.userId!, skillId, parsed.data.role);
  if (dup) {
    db.prepare('UPDATE user_skills SET level = ?, note = ?, urgency = ? WHERE id = ?').run(
      parsed.data.level,
      parsed.data.note || '',
      parsed.data.urgency || 'Medium',
      (dup as { id: string }).id
    );
  } else {
    db.prepare(
      `INSERT INTO user_skills (id, user_id, skill_id, role, level, note, urgency, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `us-${crypto.randomUUID().slice(0, 8)}`,
      req.userId!,
      skillId,
      parsed.data.role,
      parsed.data.level,
      parsed.data.note || '',
      parsed.data.urgency || 'Medium',
      new Date().toISOString()
    );
  }

  res.status(201).json({ user: formatPublicUser(db, req.userId!) });
});

apiRouter.delete('/profile/skills/:id', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const row = db
    .prepare('SELECT id FROM user_skills WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.userId!);
  if (!row) {
    res.status(404).json({ error: 'Skill entry not found.' });
    return;
  }
  db.prepare('DELETE FROM user_skills WHERE id = ?').run(req.params.id);
  res.json({ user: formatPublicUser(db, req.userId!) });
});

// Public / peer Skill Passport
apiRouter.get('/passport/:userId', (req, res) => {
  const db = getDb();
  const profile = formatPublicUser(db, req.params.userId);
  if (!profile) {
    res.status(404).json({ error: 'Student passport not found.' });
    return;
  }

  // Never leak private email on another person's passport
  const { email: _hidden, ...publicProfile } = profile;

  const reviews = db
    .prepare(
      `SELECT f.id, f.rating, f.tags_json, f.comment, f.created_at, u.name AS reviewer_name, sk.name AS skill_name
       FROM feedback f
       JOIN sessions s ON s.id = f.session_id
       JOIN users u ON u.id = f.reviewer_id
       JOIN skills sk ON sk.id = s.skill_id
       WHERE f.reviewee_id = ?
       ORDER BY f.created_at DESC
       LIMIT 12`
    )
    .all(req.params.userId) as Array<Record<string, unknown>>;

  const learnedTopics = db
    .prepare(
      `SELECT st.title, st.duration_seconds, sk.name AS skill_name, s.ended_at
       FROM session_topics st
       JOIN sessions s ON s.id = st.session_id
       JOIN skills sk ON sk.id = s.skill_id
       WHERE s.learner_id = ? AND s.status = 'completed' AND st.parent_topic_id IS NULL AND st.is_default_intro = 0
       ORDER BY s.ended_at DESC, st.order_index ASC
       LIMIT 20`
    )
    .all(req.params.userId) as Array<Record<string, unknown>>;

  const quizSummary = db
    .prepare(
      `SELECT sk.name AS skill_name, qa.skill_id, MAX(qa.score_pct) AS best_score, COUNT(*) AS attempts
       FROM quiz_attempts qa
       JOIN skills sk ON sk.id = qa.skill_id
       WHERE qa.user_id = ?
       GROUP BY qa.skill_id`
    )
    .all(req.params.userId) as Array<Record<string, unknown>>;

  res.json({
    passport: {
      ...publicProfile,
      reviews: reviews.map((r) => ({
        id: r.id,
        rating: Number(r.rating),
        tags: safeJsonParse<string[]>(r.tags_json as string, []),
        comment: r.comment,
        reviewerName: r.reviewer_name,
        skillName: r.skill_name,
        createdAt: r.created_at,
      })),
      learnedTopics: learnedTopics.map((t) => ({
        title: t.title,
        durationSeconds: Number(t.duration_seconds),
        skillName: t.skill_name,
        endedAt: t.ended_at,
      })),
      quizSummary: quizSummary.map((q) => ({
        skillId: q.skill_id,
        skillName: q.skill_name,
        bestScore: Number(q.best_score),
        attempts: Number(q.attempts),
        mastery: Number(q.best_score) >= 85 ? 'Strong' : Number(q.best_score) >= 65 ? 'Solid' : 'Practicing',
      })),
    },
  });
});

// ---- MATCHING & CIRCULAR SKILL LOOPS ----
apiRouter.get('/matches', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const swapOnly = req.query.swapOnly === 'true';
  const category = typeof req.query.category === 'string' && req.query.category !== 'All' ? req.query.category : undefined;
  const search = typeof req.query.q === 'string' && req.query.q.trim() ? req.query.q.trim() : undefined;
  const minOverlap = req.query.hasOverlap === 'true' ? 1 : undefined;

  const matches = findMatchesForUser(db, req.userId!, { swapOnly, category, search, minOverlap });
  const loops = findSkillLoops(db, req.userId!);
  res.json({ matches, loops });
});

// ---- LEARNING REQUESTS ----
apiRouter.get('/requests', (req: AuthedRequest, res) => {
  const db = getDb();
  const status = typeof req.query.status === 'string' && req.query.status !== 'all' ? req.query.status : undefined;
  const category = typeof req.query.category === 'string' && req.query.category !== 'All' ? req.query.category : undefined;
  const urgency = typeof req.query.urgency === 'string' && req.query.urgency !== 'All' ? req.query.urgency : undefined;
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

  let sql = `
    SELECT r.*, sk.name AS skill_name, sk.category AS skill_category,
           u.name AS requester_name, u.department AS requester_department, u.avatar_url AS requester_avatar
    FROM learning_requests r
    JOIN skills sk ON sk.id = r.skill_id
    JOIN users u ON u.id = r.requester_id
    WHERE 1=1
  `;
  const params: string[] = [];
  if (status) {
    sql += ' AND r.status = ?';
    params.push(status);
  }
  if (category) {
    sql += ' AND sk.category = ?';
    params.push(category);
  }
  if (urgency) {
    sql += ' AND r.urgency = ?';
    params.push(urgency);
  }
  sql += ' ORDER BY CASE r.urgency WHEN \'High\' THEN 0 WHEN \'Medium\' THEN 1 ELSE 2 END, r.created_at DESC';

  // Load signed-in student's teaching expertise to prioritize matching requests first
  const teachSkillLevels = new Map<string, string>();
  const teachCategories = new Set<string>();
  if (req.userId && req.userRole !== 'admin') {
    const teachRows = db
      .prepare(
        `SELECT us.skill_id, us.level, sk.category
         FROM user_skills us
         JOIN skills sk ON sk.id = us.skill_id
         WHERE us.user_id = ? AND us.role = 'teach'`
      )
      .all(req.userId) as Array<{ skill_id: string; level: string; category: string }>;
    for (const tr of teachRows) {
      teachSkillLevels.set(tr.skill_id, tr.level);
      teachCategories.add(tr.category);
    }
  }

  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  const filtered = rows
    .filter((r) => {
      if (!q) return true;
      return `${r.title} ${r.description} ${r.skill_name} ${r.requester_name}`.toLowerCase().includes(q);
    })
    .map((r) => {
      const skillId = r.skill_id as string;
      const skillCat = r.skill_category as string;
      const isOwnRequest = Boolean(req.userId && r.requester_id === req.userId);
      const expertLevel = !isOwnRequest ? teachSkillLevels.get(skillId) || null : null;
      const isExpertDomain = Boolean(expertLevel);
      const isRelatedDomain = !isExpertDomain && !isOwnRequest && teachCategories.has(skillCat);
      return {
        id: r.id,
        requesterId: r.requester_id,
        requesterName: r.requester_name,
        requesterDepartment: r.requester_department,
        requesterAvatar: r.requester_avatar,
        skillId,
        skillName: r.skill_name,
        skillCategory: skillCat,
        title: r.title,
        description: r.description,
        targetLevel: r.target_level,
        preferredWindow: r.preferred_window,
        durationMins: Number(r.duration_mins),
        urgency: r.urgency,
        status: r.status,
        matchedSessionId: r.matched_session_id,
        createdAt: r.created_at,
        isExpertDomain,
        expertLevel,
        isRelatedDomain,
      };
    })
    .sort((a, b) => {
      const rankA = a.isExpertDomain ? 0 : a.isRelatedDomain ? 1 : 2;
      const rankB = b.isExpertDomain ? 0 : b.isRelatedDomain ? 1 : 2;
      return rankA - rankB;
    });

  res.json({ requests: filtered, teachingCount: teachSkillLevels.size });
});

apiRouter.post('/requests', requireAuth, (req: AuthedRequest, res) => {
  if (req.userRole === 'admin') {
    res.status(403).json({ error: 'Admins cannot post student learning requests.' });
    return;
  }
  const parsed = createRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid learning request' });
    return;
  }
  const db = getDb();
  const d = parsed.data;
  const skill = db.prepare('SELECT id FROM skills WHERE id = ?').get(d.skillId);
  if (!skill) {
    res.status(404).json({ error: 'Selected skill does not exist.' });
    return;
  }

  const id = `req-${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO learning_requests (id, requester_id, skill_id, title, description, target_level, preferred_window, duration_mins, urgency, status, matched_session_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', NULL, ?)`
  ).run(
    id,
    req.userId!,
    d.skillId,
    d.title,
    d.description,
    d.targetLevel,
    d.preferredWindow,
    d.durationMins,
    d.urgency,
    new Date().toISOString()
  );

  res.status(201).json({ id });
});

apiRouter.post('/requests/:id/accept', requireAuth, (req: AuthedRequest, res) => {
  const parsed = acceptRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid session date and time.' });
    return;
  }
  if (req.userRole === 'admin') {
    res.status(403).json({ error: 'Admins can browse and moderate requests, not offer to teach.' });
    return;
  }
  const db = getDb();
  try {
    const sessionId = withTransaction(db, () => {
      const requestRow = db
        .prepare('SELECT * FROM learning_requests WHERE id = ?')
        .get(req.params.id) as Record<string, unknown> | undefined;
      if (!requestRow) throw new Error('Learning request not found');
      if (requestRow.status !== 'open') throw new Error('This request is no longer open');
      if (requestRow.requester_id === req.userId!) throw new Error('You cannot teach your own learning request');

      const sId = `ses-${crypto.randomUUID().slice(0, 8)}`;
      const roomKey = `room-${crypto.randomUUID().slice(0, 10)}`;
      const now = new Date().toISOString();

      db.prepare(
        `INSERT INTO sessions (id, request_id, teacher_id, learner_id, skill_id, title, goal, status, scheduled_at, duration_mins, started_at, ended_at, actual_duration_seconds, room_key, settled_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, ?, NULL, NULL, 0, ?, NULL, ?)`
      ).run(
        sId,
        requestRow.id as string,
        req.userId!,
        requestRow.requester_id as string,
        requestRow.skill_id as string,
        requestRow.title as string,
        requestRow.description as string,
        parsed.data.scheduledAt,
        parsed.data.durationMins || Number(requestRow.duration_mins),
        roomKey,
        now
      );

      db.prepare(
        "UPDATE learning_requests SET status = 'scheduled', matched_session_id = ? WHERE id = ?"
      ).run(sId, requestRow.id as string);

      db.prepare(
        "INSERT OR IGNORE INTO session_participants (session_id, user_id, role, joined_at) VALUES (?, ?, 'teacher', ?), (?, ?, 'learner', ?)"
      ).run(sId, req.userId!, now, sId, requestRow.requester_id as string, now);

      return sId;
    });

    res.status(201).json({ session: hydrateSession(db, sessionId) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

apiRouter.delete('/requests/:id', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const row = db
    .prepare('SELECT id, requester_id, status FROM learning_requests WHERE id = ?')
    .get(req.params.id) as { id: string; requester_id: string; status: string } | undefined;
  if (!row || row.requester_id !== req.userId!) {
    res.status(404).json({ error: 'Request not found.' });
    return;
  }
  if (row.status === 'open') {
    db.prepare("UPDATE learning_requests SET status = 'cancelled' WHERE id = ?").run(row.id);
  }
  res.json({ ok: true });
});

// Personalized available sessions discovery (sorts by viewer's Want-to-Learn skills FIRST!)
apiRouter.get('/sessions/discover', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  const learnRows = db
    .prepare(
      `SELECT us.skill_id, sk.name, sk.category
       FROM user_skills us JOIN skills sk ON sk.id = us.skill_id
       WHERE us.user_id = ? AND us.role = 'learn'`
    )
    .all(userId) as Array<{ skill_id: string; name: string; category: string }>;

  const wantSkillIds = new Set(learnRows.map((l) => l.skill_id));
  const wantCategories = new Set(learnRows.map((l) => l.category));

  const rows = db
    .prepare(
      `SELECT s.id, s.title, s.goal, s.status, s.scheduled_at, s.duration_mins, s.actual_duration_seconds,
              s.skill_id, sk.name AS skill_name, sk.slug AS skill_slug, sk.category AS skill_category,
              t.id AS teacher_id, t.name AS teacher_name, t.avatar_url AS teacher_avatar,
              (SELECT COUNT(*) FROM session_topics st WHERE st.session_id = s.id) AS topic_count,
              (SELECT COUNT(*) FROM session_participants sp WHERE sp.session_id = s.id AND sp.role = 'learner') AS learner_count,
              (SELECT 1 FROM session_participants sp WHERE sp.session_id = s.id AND sp.user_id = ?) AS is_enrolled,
              (SELECT ROUND(AVG(rating), 1) FROM feedback f WHERE f.reviewee_id = t.id) AS mentor_avg_rating,
              (SELECT COUNT(*) FROM sessions s2 WHERE s2.teacher_id = t.id AND s2.status = 'completed') AS mentor_taught
       FROM sessions s
       JOIN skills sk ON sk.id = s.skill_id
       JOIN users t ON t.id = s.teacher_id
       WHERE s.status IN ('live', 'scheduled', 'completed') AND s.is_sample = 0 AND s.credit_hold = 0`
    )
    .all(userId) as Array<Record<string, unknown>>;

  const scored = rows
    .map((r) => {
      const sid = r.skill_id as string;
      const cat = r.skill_category as string;
      const preferenceMatch = wantSkillIds.has(sid)
        ? 'exact'
        : wantCategories.has(cat)
          ? 'category'
          : 'none';
      const prefRank = preferenceMatch === 'exact' ? 0 : preferenceMatch === 'category' ? 1 : 2;
      const statusRank = r.status === 'live' ? 0 : r.status === 'scheduled' ? 1 : 2;
      return {
        id: r.id as string,
        title: r.title as string,
        goal: r.goal as string,
        status: r.status as 'scheduled' | 'live' | 'completed',
        scheduledAt: r.scheduled_at as string,
        durationMins: Number(r.duration_mins),
        actualDurationSeconds: Number(r.actual_duration_seconds || 0),
        skillId: sid,
        skillSlug: r.skill_slug as string,
        skillName: r.skill_name as string,
        skillCategory: cat,
        thumbnailUrl: getSkillThumbnail(r.skill_slug as string, cat),
        teacherId: r.teacher_id as string,
        teacherName: r.teacher_name as string,
        teacherAvatar: (r.teacher_avatar as string | null) || null,
        topicCount: Number(r.topic_count || 0),
        learnerCount: Math.max(1, Number(r.learner_count || 1)),
        maxLearners: MAX_LEARNERS_PER_SESSION,
        isEnrolled: Boolean(r.is_enrolled),
        rating: Number(r.mentor_avg_rating || 0),
        mentorTier: getMentorTier(Number(r.mentor_taught || 0), Number(r.mentor_avg_rating || 0)),
        preferenceMatch,
        _prefRank: prefRank,
        _statusRank: statusRank,
      };
    })
    .sort((a, b) => a._prefRank - b._prefRank || a._statusRank - b._statusRank || b.rating - a.rating)
    .map(({ _prefRank, _statusRank, ...clean }) => clean);

  res.json({
    preferredSkills: learnRows.map((l) => l.name),
    sessions: scored,
  });
});

// ---- SESSIONS & LIVE ROOM ----
apiRouter.get('/sessions', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT DISTINCT s.id FROM sessions s
       LEFT JOIN session_participants sp ON sp.session_id = s.id
       WHERE s.teacher_id = ? OR s.learner_id = ? OR sp.user_id = ?
       ORDER BY
         s.is_sample DESC,
         CASE s.status WHEN 'live' THEN 0 WHEN 'scheduled' THEN 1 WHEN 'completed' THEN 2 ELSE 3 END,
         s.scheduled_at DESC`
    )
    .all(req.userId!, req.userId!, req.userId!) as Array<{ id: string }>;

  res.json({ sessions: rows.map((r) => hydrateSession(db, r.id, req.userId!)).filter(Boolean) });
});

// Enroll as a student in an existing session (up to MAX_LEARNERS_PER_SESSION = 10!)
apiRouter.post('/sessions/:id/join', requireAuth, (req: AuthedRequest, res) => {
  if (req.userRole === 'admin') {
    res.status(403).json({ error: 'Admins cannot join peer sessions as students.' });
    return;
  }
  const db = getDb();
  try {
    withTransaction(db, () => {
      const ses = db
        .prepare('SELECT id, teacher_id, status FROM sessions WHERE id = ?')
        .get(req.params.id) as { id: string; teacher_id: string; status: string } | undefined;
      if (!ses) throw new Error('Session not found.');
      if (ses.status === 'cancelled' || ses.status === 'completed') {
        throw new Error('This session is no longer open to join.');
      }
      if (ses.teacher_id === req.userId!) return;

      const existing = db
        .prepare('SELECT user_id FROM session_participants WHERE session_id = ? AND user_id = ?')
        .get(ses.id, req.userId!);
      if (existing) return;

      const countRow = db
        .prepare("SELECT COUNT(*) AS c FROM session_participants WHERE session_id = ? AND role = 'learner'")
        .get(ses.id) as { c: number };
      if (Number(countRow.c) >= MAX_LEARNERS_PER_SESSION) {
        throw new Error(`This session is full (max ${MAX_LEARNERS_PER_SESSION} students per teacher).`);
      }

      db.prepare(
        "INSERT INTO session_participants (session_id, user_id, role, joined_at) VALUES (?, ?, 'learner', ?)"
      ).run(ses.id, req.userId!, new Date().toISOString());
    });
    res.json({ session: hydrateSession(db, req.params.id, req.userId!) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

apiRouter.post('/sessions', requireAuth, (req: AuthedRequest, res) => {
  const parsed = createSessionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid session payload' });
    return;
  }
  if (req.userRole === 'admin') {
    res.status(403).json({ error: 'Admins cannot book peer learning sessions.' });
    return;
  }
  const d = parsed.data;
  if (d.teacherId === req.userId!) {
    res.status(400).json({ error: 'You cannot schedule a session with yourself.' });
    return;
  }
  const db = getDb();
  const teacher = db.prepare('SELECT id, role FROM users WHERE id = ?').get(d.teacherId) as { id: string; role: string } | undefined;
  const skill = db.prepare('SELECT id FROM skills WHERE id = ?').get(d.skillId);
  if (!teacher || !skill) {
    res.status(404).json({ error: 'Teacher or skill not found.' });
    return;
  }
  if (teacher.role === 'admin') {
    res.status(400).json({ error: 'Admin accounts do not teach peer sessions.' });
    return;
  }

  const sId = `ses-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO sessions (id, request_id, teacher_id, learner_id, skill_id, title, goal, status, scheduled_at, duration_mins, started_at, ended_at, actual_duration_seconds, room_key, settled_at, created_at)
     VALUES (?, NULL, ?, ?, ?, ?, ?, 'scheduled', ?, ?, NULL, NULL, 0, ?, NULL, ?)`
  ).run(sId, d.teacherId, req.userId!, d.skillId, d.title, d.goal, d.scheduledAt, d.durationMins, `room-${crypto.randomUUID().slice(0, 10)}`, now);

  db.prepare(
    "INSERT OR IGNORE INTO session_participants (session_id, user_id, role, joined_at) VALUES (?, ?, 'teacher', ?), (?, ?, 'learner', ?)"
  ).run(sId, d.teacherId, now, sId, req.userId!, now);

  res.status(201).json({ session: hydrateSession(db, sId, req.userId!) });
});

apiRouter.get('/sessions/:id', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const session = hydrateSession(db, req.params.id);
  if (!session) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  const isParticipant =
    session.teacherId === req.userId! ||
    session.learnerId === req.userId! ||
    session.participants.some((p) => p.userId === req.userId!) ||
    req.userRole === 'admin';
  if (!isParticipant) {
    res.status(403).json({ error: 'Join this session first to enter the room.' });
    return;
  }
  res.json({ session: hydrateSession(db, session.id, req.userId!) });
});

apiRouter.post('/sessions/:id/cancel', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const row = db
    .prepare('SELECT id, teacher_id, learner_id, status FROM sessions WHERE id = ?')
    .get(req.params.id) as { id: string; teacher_id: string; learner_id: string; status: string } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  if (row.teacher_id !== req.userId! && row.learner_id !== req.userId!) {
    res.status(403).json({ error: 'Only the teacher or booking learner can cancel this session.' });
    return;
  }
  if (row.status === 'completed') {
    res.status(400).json({ error: 'Completed sessions cannot be cancelled.' });
    return;
  }
  db.prepare("UPDATE sessions SET status = 'cancelled' WHERE id = ?").run(row.id);
  broadcastTimelineUpdate(row.id);
  res.json({ session: hydrateSession(db, row.id) });
});

// Teacher starts live session -> automatically starts default `Intro` topic!
apiRouter.post('/sessions/:id/start', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const row = db
    .prepare('SELECT id, teacher_id FROM sessions WHERE id = ?')
    .get(req.params.id) as { id: string; teacher_id: string } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  if (row.teacher_id !== req.userId!) {
    res.status(403).json({ error: 'Only the teacher can start the live session.' });
    return;
  }
  try {
    startSessionWithIntro(db, row.id);
    broadcastTimelineUpdate(row.id);
    res.json({ session: hydrateSession(db, row.id) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Teacher starts next topic or nested sub-topic
apiRouter.post('/sessions/:id/topics', requireAuth, (req: AuthedRequest, res) => {
  const parsed = startTopicSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Enter a topic title.' });
    return;
  }
  const db = getDb();
  const row = db
    .prepare('SELECT id, teacher_id FROM sessions WHERE id = ?')
    .get(req.params.id) as { id: string; teacher_id: string } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  if (row.teacher_id !== req.userId!) {
    res.status(403).json({ error: 'Only the teacher can manage live topics.' });
    return;
  }
  try {
    startTopic(db, row.id, parsed.data);
    broadcastTimelineUpdate(row.id);
    res.status(201).json({ session: hydrateSession(db, row.id) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Teacher finishes a topic or sub-topic
apiRouter.post('/sessions/:id/topics/:topicId/finish', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const row = db
    .prepare('SELECT id, teacher_id FROM sessions WHERE id = ?')
    .get(req.params.id) as { id: string; teacher_id: string } | undefined;
  if (!row || row.teacher_id !== req.userId!) {
    res.status(403).json({ error: 'Only the teacher can finish topics.' });
    return;
  }
  try {
    finishTopic(db, row.id, req.params.topicId);
    broadcastTimelineUpdate(row.id);
    res.json({ session: hydrateSession(db, row.id) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Teacher pauses / resumes a running topic
apiRouter.post('/sessions/:id/topics/:topicId/toggle-pause', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const row = db
    .prepare('SELECT id, teacher_id FROM sessions WHERE id = ?')
    .get(req.params.id) as { id: string; teacher_id: string } | undefined;
  if (!row || row.teacher_id !== req.userId!) {
    res.status(403).json({ error: 'Only the teacher can pause or resume topics.' });
    return;
  }
  try {
    togglePauseTopic(db, row.id, req.params.topicId);
    broadcastTimelineUpdate(row.id);
    res.json({ session: hydrateSession(db, row.id) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Update optional note/link on a topic
apiRouter.patch('/sessions/:id/topics/:topicId', requireAuth, (req: AuthedRequest, res) => {
  const parsed = updateTopicNoteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid note data.' });
    return;
  }
  const db = getDb();
  const row = db
    .prepare('SELECT id, teacher_id, learner_id FROM sessions WHERE id = ?')
    .get(req.params.id) as { id: string; teacher_id: string; learner_id: string } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  const enrolledWb = db.prepare('SELECT role FROM session_participants WHERE session_id = ? AND user_id = ?').get(row.id, req.userId!);
  if (row.teacher_id !== req.userId! && row.learner_id !== req.userId! && !enrolledWb) {
    res.status(403).json({ error: 'Not authorized.' });
    return;
  }
  const existing = db
    .prepare('SELECT note, resource_url FROM session_topics WHERE id = ? AND session_id = ?')
    .get(req.params.topicId, row.id) as { note: string; resource_url: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Topic not found.' });
    return;
  }
  db.prepare('UPDATE session_topics SET note = ?, resource_url = ? WHERE id = ?').run(
    parsed.data.note ?? existing.note,
    parsed.data.resourceUrl ?? existing.resource_url,
    req.params.topicId
  );
  broadcastTimelineUpdate(row.id);
  res.json({ session: hydrateSession(db, row.id) });
});

// Save Excalidraw whiteboard snapshot
apiRouter.put('/sessions/:id/whiteboard', requireAuth, (req: AuthedRequest, res) => {
  const parsed = whiteboardSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Whiteboard snapshot too large.' });
    return;
  }
  const db = getDb();
  const row = db
    .prepare('SELECT id, teacher_id, learner_id FROM sessions WHERE id = ?')
    .get(req.params.id) as { id: string; teacher_id: string; learner_id: string } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  const enrolledWb = db.prepare('SELECT role FROM session_participants WHERE session_id = ? AND user_id = ?').get(row.id, req.userId!);
  if (row.teacher_id !== req.userId! && row.learner_id !== req.userId! && !enrolledWb) {
    res.status(403).json({ error: 'Not authorized.' });
    return;
  }
  db.prepare('UPDATE sessions SET whiteboard_snapshot = ? WHERE id = ?').run(parsed.data.snapshot, row.id);
  res.json({ ok: true });
});

// End session -> cleanly closes all running topics & settles credits
apiRouter.post('/sessions/:id/end', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const row = db
    .prepare('SELECT id, teacher_id, learner_id FROM sessions WHERE id = ?')
    .get(req.params.id) as { id: string; teacher_id: string; learner_id: string } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  if (row.teacher_id !== req.userId!) {
    res.status(403).json({ error: 'Only the teacher can end the live session for everyone.' });
    return;
  }
  try {
    endLiveSession(db, row.id);
    const settlement = settleSessionCredits(db, row.id);
    broadcastTimelineUpdate(row.id);
    res.json({ session: hydrateSession(db, row.id), settlement });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Learner submits rating & feedback -> triggers idempotent bonus credit settlement!
apiRouter.post('/sessions/:id/feedback', requireAuth, (req: AuthedRequest, res) => {
  const parsed = feedbackSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid feedback data.' });
    return;
  }
  const db = getDb();
  const row = db
    .prepare('SELECT id, teacher_id, learner_id, status FROM sessions WHERE id = ?')
    .get(req.params.id) as { id: string; teacher_id: string; learner_id: string; status: string } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  const enrolled = db
    .prepare('SELECT role FROM session_participants WHERE session_id = ? AND user_id = ?')
    .get(row.id, req.userId!) as { role: string } | undefined;
  const isLearnerParticipant = row.learner_id === req.userId! || enrolled?.role === 'learner';
  if (req.userRole === 'admin' || !isLearnerParticipant || row.teacher_id === req.userId!) {
    res.status(403).json({ error: 'Only enrolled learners can submit session feedback.' });
    return;
  }
  if (row.status !== 'completed') {
    res.status(400).json({ error: 'Feedback can only be submitted after the session ends.' });
    return;
  }
  const exists = db.prepare('SELECT id FROM feedback WHERE session_id = ? AND reviewer_id = ?').get(row.id, req.userId!);
  if (exists) {
    res.status(409).json({ error: 'Feedback has already been submitted for this session.' });
    return;
  }

  db.prepare(
    `INSERT INTO feedback (id, session_id, reviewer_id, reviewee_id, rating, tags_json, comment, topics_achieved_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `fb-${crypto.randomUUID().slice(0, 8)}`,
    row.id,
    req.userId!,
    row.teacher_id,
    parsed.data.rating,
    JSON.stringify(parsed.data.tags),
    parsed.data.comment,
    JSON.stringify(parsed.data.topicsAchieved),
    new Date().toISOString()
  );

  const settlement = settleSessionCredits(db, row.id);
  res.status(201).json({ session: hydrateSession(db, row.id, req.userId!), settlement });
});

// Report a session for fake teaching, no-show, credit farming, or misconduct
apiRouter.post('/sessions/:id/report', requireAuth, (req: AuthedRequest, res) => {
  const parsed = createReportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Provide valid report details.' });
    return;
  }
  const db = getDb();
  const row = db
    .prepare('SELECT id, teacher_id, learner_id, status FROM sessions WHERE id = ?')
    .get(req.params.id) as { id: string; teacher_id: string; learner_id: string; status: string } | undefined;

  if (!row) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  const enrolledForReport = db
    .prepare('SELECT role FROM session_participants WHERE session_id = ? AND user_id = ?')
    .get(row.id, req.userId!);
  if (row.teacher_id !== req.userId! && row.learner_id !== req.userId! && !enrolledForReport) {
    res.status(403).json({ error: 'Only actual session participants can file a report.' });
    return;
  }
  if (row.status === 'scheduled' || row.status === 'cancelled') {
    res.status(400).json({ error: 'You can only report a session that has started or completed.' });
    return;
  }
  const reportedUserId = row.teacher_id === req.userId! ? row.learner_id : row.teacher_id;
  if (reportedUserId === req.userId!) {
    res.status(400).json({ error: 'You cannot report yourself.' });
    return;
  }

  const dup = db
    .prepare('SELECT id FROM reports WHERE session_id = ? AND reporter_id = ?')
    .get(row.id, req.userId!);
  if (dup) {
    res.status(409).json({ error: 'You have already submitted a report for this session.' });
    return;
  }

  const now = new Date().toISOString();
  const reportId = `rep-${crypto.randomUUID().slice(0, 8)}`;
  const isSeriousReport = ['no_teaching', 'no_show', 'fake_session'].includes(parsed.data.reason);
  let creditsHeld = 0;

  withTransaction(db, () => {
    db.prepare(
      `INSERT INTO reports (id, session_id, reporter_id, reported_user_id, reason, details, status, admin_note, credits_revoked, resolved_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'open', '', 0, NULL, ?, ?)`
    ).run(reportId, row.id, req.userId!, reportedUserId, parsed.data.reason, parsed.data.details, now, now);

    // Immediately reduce/escrow awarded credits & freeze settlement pending Admin review!
    if (isSeriousReport) {
      db.prepare('UPDATE sessions SET credit_hold = 1 WHERE id = ?').run(row.id);
    }
  });

  if (isSeriousReport) {
    creditsHeld = revokeSessionTeacherCredits(db, row.id, `Report: ${parsed.data.reason}`, 'report_escrow');
  }

  res.status(201).json({
    ok: true,
    reportId,
    creditHoldApplied: isSeriousReport,
    creditsHeld,
    session: hydrateSession(db, row.id, req.userId!),
  });
});

// ---- ADMIN CONSOLE (Strict RBAC: role === 'admin') ----
apiRouter.get('/admin/overview', requireAuth, requireAdmin, (_req, res) => {
  const db = getDb();

  const reports = db
    .prepare(
      `SELECT r.*,
              s.title AS session_title, s.actual_duration_seconds, s.status AS session_status, s.credit_hold,
              sk.name AS skill_name,
              rep.name AS reporter_name, rep.email AS reporter_email,
              tgt.name AS reported_name, tgt.email AS reported_email, tgt.is_suspended AS reported_suspended,
              (SELECT COUNT(*) FROM session_topics st WHERE st.session_id = s.id AND st.is_default_intro = 0) AS real_topic_count,
              (SELECT COALESCE(SUM(delta), 0) FROM credit_ledger cl WHERE cl.session_id = s.id AND cl.reason IN ('session_taught', 'rating_bonus')) AS credits_awarded
       FROM reports r
       JOIN sessions s ON s.id = r.session_id
       JOIN skills sk ON sk.id = s.skill_id
       JOIN users rep ON rep.id = r.reporter_id
       JOIN users tgt ON tgt.id = r.reported_user_id
       ORDER BY CASE r.status WHEN 'open' THEN 0 WHEN 'reviewing' THEN 1 WHEN 'resolved' THEN 2 ELSE 3 END, r.created_at DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const users = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, u.is_suspended, u.suspended_reason, u.department, u.year_of_study, u.created_at,
              (SELECT COUNT(*) FROM sessions s WHERE s.teacher_id = u.id AND s.status = 'completed') AS completed_taught,
              (SELECT COUNT(*) FROM sessions s WHERE s.learner_id = u.id AND s.status = 'completed') AS completed_learned,
              (SELECT ROUND(AVG(rating), 1) FROM feedback f WHERE f.reviewee_id = u.id) AS avg_rating,
              (SELECT COUNT(*) FROM reports r WHERE r.reported_user_id = u.id) AS reports_against
       FROM users u
       ORDER BY u.role DESC, reports_against DESC, completed_taught DESC, u.name ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const suspiciousSessions = db
    .prepare(
      `SELECT s.id, s.title, s.actual_duration_seconds, s.credit_hold, s.ended_at,
              sk.name AS skill_name, t.name AS teacher_name, l.name AS learner_name,
              (SELECT COUNT(*) FROM session_topics st WHERE st.session_id = s.id AND st.is_default_intro = 0) AS real_topic_count,
              (SELECT rating FROM feedback f WHERE f.session_id = s.id) AS rating
       FROM sessions s
       JOIN skills sk ON sk.id = s.skill_id
       JOIN users t ON t.id = s.teacher_id
       JOIN users l ON l.id = s.learner_id
       WHERE s.status = 'completed' AND s.is_sample = 0
         AND (
           (SELECT COUNT(*) FROM session_topics st WHERE st.session_id = s.id AND st.is_default_intro = 0) = 0
           OR s.credit_hold = 1
           OR COALESCE((SELECT rating FROM feedback f WHERE f.session_id = s.id), 5) <= 2
         )
       ORDER BY s.ended_at DESC
       LIMIT 15`
    )
    .all();

  res.json({
    kpis: {
      totalUsers: users.length,
      suspendedUsers: users.filter((u) => Number(u.is_suspended) === 1).length,
      openReports: reports.filter((r) => r.status === 'open' || r.status === 'reviewing').length,
      resolvedReports: reports.filter((r) => r.status === 'resolved').length,
      heldSessions: Number((db.prepare('SELECT COUNT(*) AS c FROM sessions WHERE credit_hold = 1').get() as { c: number }).c),
      completedSessions: Number((db.prepare("SELECT COUNT(*) AS c FROM sessions WHERE status = 'completed'").get() as { c: number }).c),
    },
    reports: reports.map((r) => ({
      id: r.id,
      sessionId: r.session_id,
      sessionTitle: r.session_title,
      skillName: r.skill_name,
      actualDurationSeconds: Number(r.actual_duration_seconds || 0),
      realTopicCount: Number(r.real_topic_count || 0),
      creditHold: Number(r.credit_hold || 0) === 1,
      creditsAwarded: Number(r.credits_awarded || 0),
      creditsRevoked: Number(r.credits_revoked || 0),
      reporterName: r.reporter_name,
      reporterEmail: r.reporter_email,
      reportedUserId: r.reported_user_id,
      reportedName: r.reported_name,
      reportedEmail: r.reported_email,
      reportedSuspended: Number(r.reported_suspended || 0) === 1,
      reason: r.reason,
      details: r.details,
      status: r.status,
      adminNote: r.admin_note,
      createdAt: r.created_at,
    })),
    users: users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      isSuspended: Number(u.is_suspended) === 1,
      suspendedReason: u.suspended_reason,
      department: u.department,
      yearOfStudy: u.year_of_study,
      completedTaught: Number(u.completed_taught || 0),
      completedLearned: Number(u.completed_learned || 0),
      avgRating: Number(u.avg_rating || 0),
      reportsAgainst: Number(u.reports_against || 0),
      creditBalance: getCreditBalance(db, u.id as string),
      mentorTier: getMentorTier(Number(u.completed_taught || 0), Number(u.avg_rating || 0)),
    })),
    suspiciousSessions,
    allRequests: db
      .prepare(
        `SELECT r.id, r.title, r.status, r.urgency, sk.name AS skill_name, u.name AS requester_name, r.created_at
         FROM learning_requests r JOIN skills sk ON sk.id = r.skill_id JOIN users u ON u.id = r.requester_id
         ORDER BY r.created_at DESC LIMIT 50`
      )
      .all(),
    allSessions: db
      .prepare(
        `SELECT s.id, s.title, s.status, s.is_sample, s.credit_hold, s.actual_duration_seconds, sk.name AS skill_name,
                t.name AS teacher_name, l.name AS learner_name
         FROM sessions s JOIN skills sk ON sk.id = s.skill_id JOIN users t ON t.id = s.teacher_id JOIN users l ON l.id = s.learner_id
         ORDER BY s.created_at DESC LIMIT 50`
      )
      .all(),
  });
});

apiRouter.delete('/admin/requests/:id', requireAuth, requireAdmin, (req, res) => {
  const db = getDb();
  const r = db.prepare('DELETE FROM learning_requests WHERE id = ?').run(req.params.id);
  if (Number(r.changes) === 0) {
    res.status(404).json({ error: 'Learning request not found.' });
    return;
  }
  res.json({ ok: true });
});

apiRouter.delete('/admin/sessions/:id', requireAuth, requireAdmin, (req, res) => {
  const db = getDb();
  const s = db.prepare('DELETE FROM sessions WHERE id = ?').run(req.params.id);
  if (Number(s.changes) === 0) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  res.json({ ok: true });
});

apiRouter.post('/admin/reports/:id/resolve', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const parsed = adminResolveReportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid resolution data.' });
    return;
  }
  const db = getDb();
  const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.id) as
    | Record<string, unknown>
    | undefined;
  if (!report) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }

  let revoked = 0;
  let refunded = 0;
  if (parsed.data.status === 'resolved' && parsed.data.revokeTeacherCredits) {
    revoked = revokeSessionTeacherCredits(db, report.session_id as string, parsed.data.adminNote, 'clawback');
  }
  if (parsed.data.status === 'dismissed') {
    refunded = refundEscrowedCredits(db, report.session_id as string);
  }
  if (parsed.data.status === 'resolved' && parsed.data.suspendReportedUser) {
    db.prepare('UPDATE users SET is_suspended = 1, suspended_reason = ? WHERE id = ? AND role != ?').run(
      parsed.data.adminNote || 'Confirmed session policy violation',
      report.reported_user_id as string,
      'admin'
    );
  }

  db.prepare(
    `UPDATE reports
     SET status = ?, admin_note = ?, credits_revoked = MAX(credits_revoked, ?), resolved_by = ?, updated_at = ?
     WHERE id = ?`
  ).run(parsed.data.status, parsed.data.adminNote, revoked, req.userId!, new Date().toISOString(), report.id as string);

  res.json({ ok: true, creditsRevoked: revoked, creditsRefunded: refunded });
});

apiRouter.patch('/admin/users/:id/status', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const parsed = adminUserStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status payload.' });
    return;
  }
  if (req.params.id === req.userId!) {
    res.status(400).json({ error: 'You cannot suspend your own admin account.' });
    return;
  }
  const db = getDb();
  const target = db.prepare('SELECT id, role FROM users WHERE id = ?').get(req.params.id) as
    | { id: string; role: string }
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (target.role === 'admin' && parsed.data.suspended) {
    res.status(400).json({ error: 'Admin accounts cannot be suspended here.' });
    return;
  }

  db.prepare('UPDATE users SET is_suspended = ?, suspended_reason = ? WHERE id = ?').run(
    parsed.data.suspended ? 1 : 0,
    parsed.data.suspended ? parsed.data.reason || 'Suspended by admin' : '',
    target.id
  );
  res.json({ ok: true });
});

// ---- DASHBOARD & LEDGER ----
apiRouter.get('/dashboard', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  const user = formatPublicUser(db, userId);

  const sessionIds = db
    .prepare(
      `SELECT id FROM sessions
       WHERE teacher_id = ? OR learner_id = ?
       ORDER BY scheduled_at DESC`
    )
    .all(userId, userId) as Array<{ id: string }>;

  const allSessions = sessionIds.map((r) => hydrateSession(db, r.id)).filter(Boolean) as NonNullable<
    ReturnType<typeof hydrateSession>
  >[];

  const upcomingSessions = allSessions.filter((s) => s.status === 'scheduled' || s.status === 'live');
  const completedSessions = allSessions.filter((s) => s.status === 'completed');

  const learnedSecs = completedSessions
    .filter((s) => s.learnerId === userId)
    .reduce((sum, s) => sum + s.actualDurationSeconds, 0);
  const taughtSecs = completedSessions
    .filter((s) => s.teacherId === userId)
    .reduce((sum, s) => sum + s.actualDurationSeconds, 0);

  const ledger = db
    .prepare(
      `SELECT id, session_id AS sessionId, delta, reason, description, created_at AS createdAt
       FROM credit_ledger
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 30`
    )
    .all(userId);

  // Per-skill learning progress monitor
  const learnSkills = db
    .prepare(
      `SELECT us.skill_id, sk.name, sk.category, us.level, us.urgency
       FROM user_skills us
       JOIN skills sk ON sk.id = us.skill_id
       WHERE us.user_id = ? AND us.role = 'learn'`
    )
    .all(userId) as Array<{ skill_id: string; name: string; category: string; level: string; urgency: string }>;

  const progress = learnSkills.map((ls) => {
    const matchingSessions = completedSessions.filter((s) => s.learnerId === userId && s.skillId === ls.skill_id);
    const totalMinutes = Math.round(
      matchingSessions.reduce((sum, s) => sum + s.actualDurationSeconds, 0) / 60
    );
    const topicsCovered = matchingSessions
      .flatMap((s) => s.timeline.filter((t) => !t.isDefaultIntro).map((t) => t.title))
      .slice(0, 6);

    const quizAttempts = db
      .prepare(
        `SELECT score_pct, weak_topics_json, created_at
         FROM quiz_attempts
         WHERE user_id = ? AND skill_id = ?
         ORDER BY created_at DESC`
      )
      .all(userId, ls.skill_id) as Array<{ score_pct: number; weak_topics_json: string; created_at: string }>;

    const bestScore = quizAttempts.length > 0 ? Math.max(...quizAttempts.map((q) => q.score_pct)) : null;
    const latestWeakTopics =
      quizAttempts.length > 0 ? safeJsonParse<string[]>(quizAttempts[0].weak_topics_json, []) : [];
    const quizAvailable =
      Number(
        (db.prepare('SELECT COUNT(*) AS c FROM quiz_questions WHERE skill_id = ?').get(ls.skill_id) as { c: number }).c
      ) > 0;

    return {
      skillId: ls.skill_id,
      name: ls.name,
      category: ls.category,
      targetLevel: ls.level,
      urgency: ls.urgency,
      sessionsCompleted: matchingSessions.length,
      totalMinutes,
      topicsCovered,
      bestQuizScore: bestScore,
      latestWeakTopics,
      quizAvailable,
      mastery:
        bestScore !== null && bestScore >= 85
          ? 'Strong'
          : bestScore !== null && bestScore >= 65
          ? 'Solid'
          : totalMinutes > 0
          ? 'In progress'
          : 'Not started',
    };
  });

  const activeRequests = db
    .prepare(
      `SELECT r.id, r.title, r.status, r.urgency, r.preferred_window AS preferredWindow, sk.name AS skillName
       FROM learning_requests r
       JOIN skills sk ON sk.id = r.skill_id
       WHERE r.requester_id = ? AND r.status IN ('open', 'scheduled')
       ORDER BY r.created_at DESC`
    )
    .all(userId);

  const loops = findSkillLoops(db, userId);

  // Per-skill teaching expertise summary (so Dashboard prioritizes Skills & Expertise BEFORE credits!)
  const teachSkillRows = db
    .prepare(
      `SELECT us.skill_id, sk.name, sk.slug, sk.category, us.level, us.note
       FROM user_skills us
       JOIN skills sk ON sk.id = us.skill_id
       WHERE us.user_id = ? AND us.role = 'teach'`
    )
    .all(userId) as Array<{ skill_id: string; name: string; slug: string; category: string; level: string; note: string }>;

  const teachingExpertise = teachSkillRows.map((ts) => {
    const taughtHere = completedSessions.filter((s) => s.teacherId === userId && s.skillId === ts.skill_id);
    const openDemand = Number(
      (
        db
          .prepare("SELECT COUNT(*) AS c FROM learning_requests WHERE skill_id = ? AND status = 'open' AND requester_id != ?")
          .get(ts.skill_id, userId) as { c: number }
      ).c
    );
    const ratingsHere = taughtHere.filter((s) => s.feedback).map((s) => s.feedback!.rating);
    const avg = ratingsHere.length ? Math.round((ratingsHere.reduce((a, b) => a + b, 0) / ratingsHere.length) * 10) / 10 : 0;
    return {
      skillId: ts.skill_id,
      name: ts.name,
      category: ts.category,
      thumbnailUrl: getSkillThumbnail(ts.slug, ts.category),
      level: ts.level,
      note: ts.note,
      sessionsTaught: taughtHere.length,
      minutesTaught: Math.round(taughtHere.reduce((sum, s) => sum + s.actualDurationSeconds, 0) / 60),
      avgRating: avg,
      openDemandCount: openDemand,
    };
  });

  // Also include thumbnailUrl on progress items
  const progressWithMedia = progress.map((p) => {
    const sk = db.prepare('SELECT slug FROM skills WHERE id = ?').get(p.skillId) as { slug: string } | undefined;
    return {
      ...p,
      thumbnailUrl: getSkillThumbnail(sk?.slug || p.name, p.category),
    };
  });

  res.json({
    user,
    kpis: {
      creditBalance: user?.creditBalance || 0,
      completedSessions: completedSessions.length,
      avgRating: user?.avgRating || 0,
      reviewCount: user?.reviewCount || 0,
      hoursLearned: Math.round((learnedSecs / 3600) * 10) / 10,
      hoursTaught: Math.round((taughtSecs / 3600) * 10) / 10,
      mentorTier: user?.mentorTier || 'New Mentor',
      activeLoopsCount: loops.length,
      skillsTeaching: teachSkillRows.length,
      skillsLearning: learnSkills.length,
    },
    upcomingSessions,
    completedSessions: completedSessions.slice(0, 8),
    activeRequests,
    progress: progressWithMedia,
    teachingExpertise,
    ledger,
    topLoop: loops[0] || null,
  });
});

// ---- OPTIONAL LIGHTWEIGHT SELF-CHECK QUIZ ----
apiRouter.get('/quizzes', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT sk.id AS skillId, sk.name AS skillName, sk.category, COUNT(q.id) AS questionCount,
              (SELECT MAX(score_pct) FROM quiz_attempts qa WHERE qa.skill_id = sk.id AND qa.user_id = ?) AS bestScore,
              (SELECT COUNT(*) FROM quiz_attempts qa WHERE qa.skill_id = sk.id AND qa.user_id = ?) AS attemptCount
       FROM skills sk
       JOIN quiz_questions q ON q.skill_id = sk.id
       GROUP BY sk.id
       ORDER BY sk.name ASC`
    )
    .all(req.userId!, req.userId!);
  res.json({ quizzes: rows });
});

apiRouter.get('/quizzes/:skillId', requireAuth, (req, res) => {
  const db = getDb();
  const skill = db.prepare('SELECT id, name, category FROM skills WHERE id = ?').get(req.params.skillId) as
    | { id: string; name: string; category: string }
    | undefined;
  if (!skill) {
    res.status(404).json({ error: 'Quiz not found.' });
    return;
  }
  const questions = db
    .prepare('SELECT id, topic_tag, prompt, options_json FROM quiz_questions WHERE skill_id = ?')
    .all(req.params.skillId) as Array<{ id: string; topic_tag: string; prompt: string; options_json: string }>;
  res.json({
    skill,
    questions: questions.map((q) => ({
      id: q.id,
      topicTag: q.topic_tag,
      prompt: q.prompt,
      options: safeJsonParse<string[]>(q.options_json, []),
    })),
  });
});

apiRouter.post('/quizzes/submit', requireAuth, (req: AuthedRequest, res) => {
  const parsed = quizSubmitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Answer all questions before submitting.' });
    return;
  }
  const db = getDb();
  const questions = db
    .prepare('SELECT id, topic_tag, prompt, options_json, correct_index, explanation FROM quiz_questions WHERE skill_id = ?')
    .all(parsed.data.skillId) as Array<{
    id: string;
    topic_tag: string;
    prompt: string;
    options_json: string;
    correct_index: number;
    explanation: string;
  }>;

  if (questions.length === 0) {
    res.status(404).json({ error: 'No quiz questions available for this skill.' });
    return;
  }

  const answerMap = new Map(parsed.data.answers.map((a) => [a.questionId, a.selectedIndex]));
  let correctCount = 0;
  const weakTopicSet = new Set<string>();
  const review: Array<{
    questionId: string;
    topicTag: string;
    prompt: string;
    selectedIndex: number;
    correctIndex: number;
    correct: boolean;
    explanation: string;
  }> = [];

  for (const q of questions) {
    const picked = answerMap.get(q.id) ?? -1;
    const isCorrect = picked === q.correct_index;
    if (isCorrect) correctCount++;
    else weakTopicSet.add(q.topic_tag);
    review.push({
      questionId: q.id,
      topicTag: q.topic_tag,
      prompt: q.prompt,
      selectedIndex: picked,
      correctIndex: q.correct_index,
      correct: isCorrect,
      explanation: q.explanation,
    });
  }

  const scorePct = Math.round((correctCount / questions.length) * 100);
  const weakTopics = Array.from(weakTopicSet);

  db.prepare(
    `INSERT INTO quiz_attempts (id, user_id, skill_id, score_pct, total_questions, correct_count, weak_topics_json, answers_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `qa-${crypto.randomUUID().slice(0, 8)}`,
    req.userId!,
    parsed.data.skillId,
    scorePct,
    questions.length,
    correctCount,
    JSON.stringify(weakTopics),
    JSON.stringify(parsed.data.answers),
    new Date().toISOString()
  );

  // Suggest mentors who teach this skill if the learner scored below 65%
  const suggestedMentors =
    scorePct < 65
      ? findMatchesForUser(db, req.userId!)
          .filter((m) => m.skillsTheyTeachMe.some((s) => s.skillId === parsed.data.skillId))
          .slice(0, 3)
      : [];

  res.status(201).json({
    scorePct,
    totalQuestions: questions.length,
    correctCount,
    passed: scorePct >= 65,
    weakTopics,
    review,
    suggestedMentors,
  });
});
