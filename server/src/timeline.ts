import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { withTransaction } from './db.js';

export interface TopicRow {
  id: string;
  session_id: string;
  parent_topic_id: string | null;
  title: string;
  note: string;
  resource_url: string;
  is_default_intro: number;
  status: 'running' | 'paused' | 'completed';
  started_at: string;
  paused_at: string | null;
  accumulated_paused_seconds: number;
  ended_at: string | null;
  duration_seconds: number;
  order_index: number;
}

export interface TimelineNode {
  id: string;
  sessionId: string;
  parentTopicId: string | null;
  title: string;
  note: string;
  resourceUrl: string;
  isDefaultIntro: boolean;
  status: 'running' | 'paused' | 'completed';
  startedAt: string;
  pausedAt: string | null;
  accumulatedPausedSeconds: number;
  endedAt: string | null;
  durationSeconds: number;
  liveElapsedSeconds: number;
  orderIndex: number;
  subTopics: TimelineNode[];
}

export function computeElapsedSeconds(topic: TopicRow, nowMs = Date.now()): number {
  if (topic.status === 'completed') {
    return Math.max(0, topic.duration_seconds);
  }
  const startMs = new Date(topic.started_at).getTime();
  const effectiveEndMs = topic.status === 'paused' && topic.paused_at
    ? new Date(topic.paused_at).getTime()
    : nowMs;
  const rawSeconds = Math.floor((effectiveEndMs - startMs) / 1000);
  return Math.max(0, rawSeconds - (topic.accumulated_paused_seconds || 0));
}

function finalizeTopicRow(db: DatabaseSync, topic: TopicRow, endIso: string): number {
  const endMs = new Date(endIso).getTime();
  let pausedExtra = topic.accumulated_paused_seconds || 0;
  if (topic.status === 'paused' && topic.paused_at) {
    pausedExtra += Math.max(0, Math.floor((endMs - new Date(topic.paused_at).getTime()) / 1000));
  }
  const totalSeconds = Math.max(
    0,
    Math.floor((endMs - new Date(topic.started_at).getTime()) / 1000) - pausedExtra
  );

  db.prepare(
    `UPDATE session_topics
     SET status = 'completed',
         paused_at = NULL,
         accumulated_paused_seconds = ?,
         ended_at = ?,
         duration_seconds = ?
     WHERE id = ?`
  ).run(pausedExtra, endIso, totalSeconds, topic.id);

  return totalSeconds;
}

export function getSessionTimeline(db: DatabaseSync, sessionId: string, nowMs = Date.now()): TimelineNode[] {
  const rows = db
    .prepare('SELECT * FROM session_topics WHERE session_id = ? ORDER BY order_index ASC, started_at ASC')
    .all(sessionId) as unknown as TopicRow[];

  const map = new Map<string, TimelineNode>();
  const roots: TimelineNode[] = [];

  for (const row of rows) {
    const node: TimelineNode = {
      id: row.id,
      sessionId: row.session_id,
      parentTopicId: row.parent_topic_id,
      title: row.title,
      note: row.note,
      resourceUrl: row.resource_url,
      isDefaultIntro: row.is_default_intro === 1,
      status: row.status,
      startedAt: row.started_at,
      pausedAt: row.paused_at,
      accumulatedPausedSeconds: row.accumulated_paused_seconds,
      endedAt: row.ended_at,
      durationSeconds: row.duration_seconds,
      liveElapsedSeconds: computeElapsedSeconds(row, nowMs),
      orderIndex: row.order_index,
      subTopics: [],
    };
    map.set(node.id, node);
  }

  for (const node of map.values()) {
    if (node.parentTopicId && map.has(node.parentTopicId)) {
      map.get(node.parentTopicId)!.subTopics.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

export function startSessionWithIntro(
  db: DatabaseSync,
  sessionId: string,
  nowIso = new Date().toISOString()
): TimelineNode[] {
  return withTransaction(db, () => {
    const session = db
      .prepare('SELECT id, status, started_at FROM sessions WHERE id = ?')
      .get(sessionId) as { id: string; status: string; started_at: string | null } | undefined;
    if (!session) throw new Error('Session not found');
    if (session.status === 'cancelled') throw new Error('Cannot start a cancelled session');

    if (session.status === 'scheduled') {
      db.prepare("UPDATE sessions SET status = 'live', started_at = ? WHERE id = ?").run(
        nowIso,
        sessionId
      );
    }

    // Automatically start default Intro if no topics exist yet
    const existingCount = db
      .prepare('SELECT COUNT(*) AS count FROM session_topics WHERE session_id = ?')
      .get(sessionId) as { count: number };

    if (Number(existingCount.count) === 0) {
      db.prepare(
        `INSERT INTO session_topics (
          id, session_id, parent_topic_id, title, note, resource_url, is_default_intro,
          status, started_at, paused_at, accumulated_paused_seconds, ended_at, duration_seconds, order_index
        ) VALUES (?, ?, NULL, 'Intro', 'Warm-up, goals check, and getting set up.', '', 1, 'running', ?, NULL, 0, NULL, 0, 0)`
      ).run(crypto.randomUUID(), sessionId, nowIso);
    }

    return getSessionTimeline(db, sessionId, new Date(nowIso).getTime());
  });
}

export function startTopic(
  db: DatabaseSync,
  sessionId: string,
  input: {
    title: string;
    note?: string;
    resourceUrl?: string;
    parentTopicId?: string | null;
    finishCurrent?: boolean;
  },
  nowIso = new Date().toISOString()
): TimelineNode[] {
  return withTransaction(db, () => {
    const session = db
      .prepare('SELECT id, status FROM sessions WHERE id = ?')
      .get(sessionId) as { id: string; status: string } | undefined;
    if (!session) throw new Error('Session not found');
    if (session.status !== 'live') throw new Error('Session must be live to start a topic');

    const parentId = input.parentTopicId || null;

    if (parentId) {
      // Starting a nested sub-topic under a currently active top-level topic
      const parent = db
        .prepare(
          'SELECT * FROM session_topics WHERE id = ? AND session_id = ? AND parent_topic_id IS NULL'
        )
        .get(parentId, sessionId) as unknown as TopicRow | undefined;
      if (!parent || parent.status === 'completed') {
        throw new Error('Parent topic must be active to start a sub-topic');
      }

      // Close any active sub-topic under this parent so at most 1 sub-topic runs at a time
      const activeSubs = db
        .prepare(
          `SELECT * FROM session_topics
           WHERE session_id = ? AND parent_topic_id = ? AND status IN ('running', 'paused')`
        )
        .all(sessionId, parentId) as unknown as TopicRow[];

      for (const sub of activeSubs) {
        if (input.finishCurrent !== false) {
          finalizeTopicRow(db, sub, nowIso);
        } else {
          throw new Error('Finish the current sub-topic before starting a new one');
        }
      }
    } else {
      // Starting a new top-level topic: close any active sub-topics & active top-level topics
      const activeRows = db
        .prepare(
          `SELECT * FROM session_topics
           WHERE session_id = ? AND status IN ('running', 'paused')`
        )
        .all(sessionId) as unknown as TopicRow[];

      if (activeRows.length > 0 && input.finishCurrent === false) {
        throw new Error('Finish the current topic before starting a new one');
      }
      for (const row of activeRows) {
        finalizeTopicRow(db, row, nowIso);
      }
    }

    const maxOrder = db
      .prepare('SELECT COALESCE(MAX(order_index), -1) AS max_order FROM session_topics WHERE session_id = ?')
      .get(sessionId) as { max_order: number };

    db.prepare(
      `INSERT INTO session_topics (
        id, session_id, parent_topic_id, title, note, resource_url, is_default_intro,
        status, started_at, paused_at, accumulated_paused_seconds, ended_at, duration_seconds, order_index
      ) VALUES (?, ?, ?, ?, ?, ?, 0, 'running', ?, NULL, 0, NULL, 0, ?)`
    ).run(
      crypto.randomUUID(),
      sessionId,
      parentId,
      input.title.trim(),
      (input.note || '').trim(),
      (input.resourceUrl || '').trim(),
      nowIso,
      Number(maxOrder.max_order) + 1
    );

    return getSessionTimeline(db, sessionId, new Date(nowIso).getTime());
  });
}

export function finishTopic(
  db: DatabaseSync,
  sessionId: string,
  topicId: string,
  nowIso = new Date().toISOString()
): TimelineNode[] {
  return withTransaction(db, () => {
    const topic = db
      .prepare('SELECT * FROM session_topics WHERE id = ? AND session_id = ?')
      .get(topicId, sessionId) as unknown as TopicRow | undefined;
    if (!topic) throw new Error('Topic not found');
    if (topic.status === 'completed') {
      return getSessionTimeline(db, sessionId, new Date(nowIso).getTime());
    }

    // If finishing a parent topic, close any still-running/paused sub-topics inside it first
    const childActives = db
      .prepare(
        `SELECT * FROM session_topics
         WHERE session_id = ? AND parent_topic_id = ? AND status IN ('running', 'paused')`
      )
      .all(sessionId, topicId) as unknown as TopicRow[];

    for (const child of childActives) {
      finalizeTopicRow(db, child, nowIso);
    }

    finalizeTopicRow(db, topic, nowIso);
    return getSessionTimeline(db, sessionId, new Date(nowIso).getTime());
  });
}

export function togglePauseTopic(
  db: DatabaseSync,
  sessionId: string,
  topicId: string,
  nowIso = new Date().toISOString()
): TimelineNode[] {
  return withTransaction(db, () => {
    const topic = db
      .prepare('SELECT * FROM session_topics WHERE id = ? AND session_id = ?')
      .get(topicId, sessionId) as unknown as TopicRow | undefined;
    if (!topic) throw new Error('Topic not found');
    if (topic.status === 'completed') throw new Error('Cannot pause a completed topic');

    const nowMs = new Date(nowIso).getTime();
    if (topic.status === 'running') {
      db.prepare(`UPDATE session_topics SET status = 'paused', paused_at = ? WHERE id = ?`).run(
        nowIso,
        topicId
      );
    } else {
      const pauseDelta = topic.paused_at
        ? Math.max(0, Math.floor((nowMs - new Date(topic.paused_at).getTime()) / 1000))
        : 0;
      db.prepare(
        `UPDATE session_topics
         SET status = 'running',
             paused_at = NULL,
             accumulated_paused_seconds = accumulated_paused_seconds + ?
         WHERE id = ?`
      ).run(pauseDelta, topicId);
    }

    return getSessionTimeline(db, sessionId, nowMs);
  });
}

export function endLiveSession(
  db: DatabaseSync,
  sessionId: string,
  nowIso = new Date().toISOString()
): { timeline: TimelineNode[]; actualDurationSeconds: number } {
  return withTransaction(db, () => {
    const session = db
      .prepare('SELECT id, status, started_at FROM sessions WHERE id = ?')
      .get(sessionId) as { id: string; status: string; started_at: string | null } | undefined;
    if (!session) throw new Error('Session not found');

    // Close every still-running/paused topic & sub-topic cleanly
    const activeRows = db
      .prepare(
        `SELECT * FROM session_topics
         WHERE session_id = ? AND status IN ('running', 'paused')`
      )
      .all(sessionId) as unknown as TopicRow[];

    for (const row of activeRows) {
      finalizeTopicRow(db, row, nowIso);
    }

    // Compute total actual duration from top-level topics (or wall clock fallback)
    const topSum = db
      .prepare(
        `SELECT COALESCE(SUM(duration_seconds), 0) AS total
         FROM session_topics
         WHERE session_id = ? AND parent_topic_id IS NULL`
      )
      .get(sessionId) as { total: number };

    let actualDurationSeconds = Number(topSum.total);
    if (actualDurationSeconds === 0 && session.started_at) {
      actualDurationSeconds = Math.max(
        0,
        Math.floor((new Date(nowIso).getTime() - new Date(session.started_at).getTime()) / 1000)
      );
    }

    db.prepare(
      `UPDATE sessions
       SET status = 'completed',
           ended_at = ?,
           actual_duration_seconds = ?
       WHERE id = ?`
    ).run(nowIso, actualDurationSeconds, sessionId);

    // If linked to a learning request, mark it completed too
    db.prepare(
      `UPDATE learning_requests
       SET status = 'completed'
       WHERE matched_session_id = ?`
    ).run(sessionId);

    return {
      timeline: getSessionTimeline(db, sessionId, new Date(nowIso).getTime()),
      actualDurationSeconds,
    };
  });
}
