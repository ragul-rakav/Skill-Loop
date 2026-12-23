import type { Server } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { extractTokenFromCookieHeader, getUserIdFromToken } from './auth.js';
import { getDb } from './db.js';
import { getSessionTimeline } from './timeline.js';

interface RoomMember {
  ws: WebSocket;
  userId: string;
  name: string;
  avatarUrl: string | null;
  role: 'teacher' | 'learner';
}

const rooms = new Map<string, Set<RoomMember>>();

export function broadcastTimelineUpdate(sessionId: string): void {
  const members = rooms.get(sessionId);
  if (!members || members.size === 0) return;
  const db = getDb();
  const timeline = getSessionTimeline(db, sessionId);
  const session = db
    .prepare('SELECT id, status, started_at, ended_at, actual_duration_seconds FROM sessions WHERE id = ?')
    .get(sessionId);
  const payload = JSON.stringify({ type: 'timeline:update', session, timeline });
  for (const m of members) {
    if (m.ws.readyState === WebSocket.OPEN) m.ws.send(payload);
  }
}

export function attachRealtimeServer(server: Server): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url || '/ws', 'http://localhost');
    const sessionId = url.searchParams.get('sessionId');
    const token = extractTokenFromCookieHeader(req.headers.cookie);
    const userId = getUserIdFromToken(token);

    if (!sessionId || !userId) {
      ws.close(4001, 'Unauthorized or missing session');
      return;
    }

    const db = getDb();
    const session = db
      .prepare('SELECT id, teacher_id, learner_id FROM sessions WHERE id = ?')
      .get(sessionId) as { id: string; teacher_id: string; learner_id: string } | undefined;

    if (!session) {
      ws.close(4004, 'Session not found');
      return;
    }

    const participant = db
      .prepare('SELECT role FROM session_participants WHERE session_id = ? AND user_id = ?')
      .get(sessionId, userId) as { role: 'teacher' | 'learner' } | undefined;

    const isAllowed = participant || session.teacher_id === userId || session.learner_id === userId;
    if (!isAllowed) {
      ws.close(4003, 'Not enrolled in this session');
      return;
    }

    const user = db.prepare('SELECT name, avatar_url FROM users WHERE id = ?').get(userId) as
      | { name: string; avatar_url: string | null }
      | undefined;

    if (!rooms.has(sessionId)) rooms.set(sessionId, new Set());
    const members = rooms.get(sessionId)!;

    // Close any stale duplicate socket for same user in same room to keep mesh clean
    for (const existing of members) {
      if (existing.userId === userId) {
        try {
          existing.ws.close(4009, 'Replaced by new connection');
        } catch {
          // ignore
        }
        members.delete(existing);
      }
    }

    const member: RoomMember = {
      ws,
      userId,
      name: user?.name || 'Peer',
      avatarUrl: user?.avatar_url || null,
      role: session.teacher_id === userId ? 'teacher' : 'learner',
    };
    members.add(member);

    const broadcastPresence = () => {
      const list = Array.from(members).map((m) => ({
        userId: m.userId,
        name: m.name,
        avatarUrl: m.avatarUrl,
        role: m.role,
      }));
      const msg = JSON.stringify({ type: 'presence', members: list });
      for (const m of members) {
        if (m.ws.readyState === WebSocket.OPEN) m.ws.send(msg);
      }
    };

    broadcastPresence();

    // Notify existing peers that this peer joined (for clean mesh WebRTC handshake)
    for (const other of members) {
      if (other !== member && other.ws.readyState === WebSocket.OPEN) {
        other.ws.send(
          JSON.stringify({
            type: 'peer:joined',
            peer: { userId: member.userId, name: member.name, avatarUrl: member.avatarUrl, role: member.role },
          })
        );
      }
    }

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');
      const toUserId = typeof msg.toUserId === 'string' ? msg.toUserId : null;

      // Targeted WebRTC signaling for reliable multi-peer conferencing (up to 10 students + teacher!)
      if (type === 'webrtc:offer' || type === 'webrtc:answer' || type === 'webrtc:ice' || type === 'webrtc:ready') {
        const outgoing = JSON.stringify({
          ...msg,
          fromUserId: userId,
          fromName: member.name,
          fromRole: member.role,
        });
        for (const other of members) {
          if (other.ws === ws || other.ws.readyState !== WebSocket.OPEN) continue;
          if (!toUserId || other.userId === toUserId) {
            other.ws.send(outgoing);
          }
        }
      } else if (type === 'whiteboard:update') {
        const outgoing = JSON.stringify({ ...msg, fromUserId: userId });
        for (const other of members) {
          if (other.ws !== ws && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(outgoing);
          }
        }
      }
    });

    ws.on('close', () => {
      members.delete(member);
      if (members.size === 0) {
        rooms.delete(sessionId);
      } else {
        for (const other of members) {
          if (other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ type: 'peer:left', userId: member.userId }));
          }
        }
        broadcastPresence();
      }
    });
  });

  return wss;
}
