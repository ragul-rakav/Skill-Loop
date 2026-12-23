import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { getDb } from './db.js';

const COOKIE_NAME = 'skillloop_session';
const SESSION_DAYS = 14;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function hashToken(token: string): string {
  const secret = process.env.SESSION_SECRET || 'skillloop-dev-secret-change-in-prod';
  return crypto.createHmac('sha256', secret).update(token).digest('hex');
}

export function createAuthSession(userId: string): { token: string; expiresAt: string } {
  const db = getDb();
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);

  db.prepare(
    'INSERT INTO auth_sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(tokenHash, userId, expires.toISOString(), now.toISOString());

  return { token, expiresAt: expires.toISOString() };
}

export function destroyAuthSession(token: string | undefined): void {
  if (!token) return;
  const db = getDb();
  db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(hashToken(token));
}

export function getUserIdFromToken(token: string | undefined): string | null {
  if (!token) return null;
  const db = getDb();
  const row = db
    .prepare('SELECT user_id, expires_at FROM auth_sessions WHERE token_hash = ?')
    .get(hashToken(token)) as { user_id: string; expires_at: string } | undefined;

  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(hashToken(token));
    return null;
  }
  return row.user_id;
}

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  });
}

export function extractTokenFromCookieHeader(header: string | undefined): string | undefined {
  if (!header) return undefined;
  const parts = header.split(';');
  for (const part of parts) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE_NAME) {
      return decodeURIComponent(v.join('='));
    }
  }
  return undefined;
}

export interface AuthedRequest extends Request {
  userId?: string;
  userRole?: 'student' | 'admin';
}

export function attachOptionalUser(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const token = (req.cookies?.[COOKIE_NAME] as string | undefined) || undefined;
  const userId = getUserIdFromToken(token);
  if (userId) {
    const db = getDb();
    const u = db
      .prepare('SELECT role, is_suspended FROM users WHERE id = ?')
      .get(userId) as { role: 'student' | 'admin'; is_suspended: number } | undefined;
    if (u && u.is_suspended === 0) {
      req.userId = userId;
      req.userRole = u.role;
    }
  }
  next();
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = (req.cookies?.[COOKIE_NAME] as string | undefined) || undefined;
  const userId = getUserIdFromToken(token);
  if (!userId) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  const db = getDb();
  const u = db
    .prepare('SELECT role, is_suspended, suspended_reason FROM users WHERE id = ?')
    .get(userId) as { role: 'student' | 'admin'; is_suspended: number; suspended_reason: string } | undefined;
  if (!u) {
    res.status(401).json({ error: 'Account not found.' });
    return;
  }
  if (u.is_suspended === 1) {
    res.status(403).json({
      error: u.suspended_reason
        ? `Account suspended: ${u.suspended_reason}`
        : 'Your account has been suspended by an administrator.',
    });
    return;
  }
  req.userId = userId;
  req.userRole = u.role;
  next();
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.userId || req.userRole !== 'admin') {
    res.status(403).json({ error: 'Administrator access required.' });
    return;
  }
  next();
}

export { COOKIE_NAME };
