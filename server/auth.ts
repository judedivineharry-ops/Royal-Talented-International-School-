import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { AdminRole, ModuleKey, PermissionAction } from '../src/types/school.ts';
import { ADMIN_ROLES } from '../src/types/school.ts';
import { db } from './db.ts';
import { getPermissionsForRole, hasPermission } from './rbac.ts';

const FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');
export const REMEMBER_COOKIE_NAME = 'rtis_remember';
const DEFAULT_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const REMEMBER_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

function getSigningSecret(): string {
  return process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : FALLBACK_SECRET;
}

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export interface TokenPayload {
  sid: string;
  uid: number;
  email: string;
  username: string;
  full_name: string;
  actualRole: AdminRole;
  effectiveRole: AdminRole;
  department: string;
  linked_parent_id?: number | null;
  linked_student_id?: number | null;
  rememberMe: boolean;
  exp: number;
}

export function signSessionToken(payload: TokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function createAuthSession(params: {
  uid: number;
  email: string;
  username: string;
  full_name: string;
  actualRole: AdminRole;
  effectiveRole: AdminRole;
  department: string;
  linked_parent_id?: number | null;
  linked_student_id?: number | null;
  rememberMe: boolean;
  userAgent?: string;
}): { token: string; payload: TokenPayload } {
  const sid = crypto.randomBytes(16).toString('hex');
  const ttlMs = params.rememberMe ? REMEMBER_TTL_MS : DEFAULT_TTL_MS;
  const exp = Date.now() + ttlMs;

  db.prepare(
    `INSERT INTO auth_sessions (
      sid, user_id, actual_role, effective_role, remember_me, user_agent, expires_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    sid,
    params.uid,
    params.actualRole,
    params.effectiveRole,
    params.rememberMe ? 1 : 0,
    (params.userAgent || '').slice(0, 180),
    exp
  );

  const payload: TokenPayload = {
    sid,
    uid: params.uid,
    email: params.email,
    username: params.username,
    full_name: params.full_name,
    actualRole: params.actualRole,
    effectiveRole: params.effectiveRole,
    department: params.department,
    linked_parent_id: params.linked_parent_id ?? null,
    linked_student_id: params.linked_student_id ?? null,
    rememberMe: params.rememberMe,
    exp,
  };

  return { token: signSessionToken(payload), payload };
}

export function revokeAuthSession(sid: string): void {
  db.prepare(`UPDATE auth_sessions SET revoked_at = datetime('now') WHERE sid = ? AND revoked_at IS NULL`).run(sid);
}

export function revokeUserSessions(userId: number): void {
  db.prepare(`UPDATE auth_sessions SET revoked_at = datetime('now') WHERE user_id = ? AND revoked_at IS NULL`).run(userId);
}

export function verifySessionToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed || typeof parsed.uid !== 'number' || !parsed.sid || parsed.exp < Date.now()) {
      return null;
    }
    if (!ADMIN_ROLES.includes(parsed.actualRole) || !ADMIN_ROLES.includes(parsed.effectiveRole)) {
      return null;
    }

    const sessionRow = db
      .prepare(`SELECT sid, expires_at, revoked_at, effective_role FROM auth_sessions WHERE sid = ?`)
      .get(parsed.sid) as
      | { sid: string; expires_at: number; revoked_at: string | null; effective_role: AdminRole }
      | undefined;

    if (!sessionRow || sessionRow.revoked_at !== null || sessionRow.expires_at < Date.now()) {
      return null;
    }

    if (parsed.uid > 0) {
      const userRow = db
        .prepare(
          `SELECT id, is_active, role, full_name, department, email, username, linked_parent_id, linked_student_id
           FROM users WHERE id = ?`
        )
        .get(parsed.uid) as
        | {
            id: number;
            is_active: number;
            role: AdminRole;
            full_name: string;
            department: string;
            email: string;
            username: string | null;
            linked_parent_id: number | null;
            linked_student_id: number | null;
          }
        | undefined;

      if (!userRow || userRow.is_active !== 1) {
        return null;
      }
      parsed.actualRole = userRow.role;
      parsed.full_name = userRow.full_name;
      parsed.department = userRow.department;
      parsed.email = userRow.email;
      parsed.username = userRow.username || userRow.email.split('@')[0];
      parsed.linked_parent_id = userRow.linked_parent_id ?? null;
      parsed.linked_student_id = userRow.linked_student_id ?? null;
      if (userRow.role !== 'Super Administrator') {
        parsed.effectiveRole = userRow.role;
      } else {
        parsed.effectiveRole = sessionRow.effective_role;
      }
    }

    return parsed;
  } catch {
    return null;
  }
}

export function getCookieValue(req: Request, name: string): string | null {
  const raw = req.headers.cookie;
  if (!raw) return null;
  const pairs = raw.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

export function setRememberCookie(res: Response, token: string): void {
  const maxAgeSec = Math.floor(REMEMBER_TTL_MS / 1000);
  res.setHeader(
    'Set-Cookie',
    `${REMEMBER_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/api/auth; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function clearRememberCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${REMEMBER_COOKIE_NAME}=; Path=/api/auth; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function verifySameOriginRequest(req: Request): boolean {
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
    } catch {
      return false;
    }
  }
  return req.headers['x-requested-with'] === 'XMLHttpRequest';
}

export interface AuthenticatedRequest extends Request {
  user?: TokenPayload;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or revoked. Please sign in again.' });
    return;
  }

  db.prepare(`UPDATE auth_sessions SET last_seen_at = datetime('now') WHERE sid = ?`).run(payload.sid);
  req.user = payload;
  next();
}

export function requirePermission(module: ModuleKey, action: PermissionAction) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!hasPermission(req.user.effectiveRole, module, action)) {
      res.status(403).json({
        error: `Access denied. Role "${req.user.effectiveRole}" does not have "${action}" permission on "${module}".`,
      });
      return;
    }
    next();
  };
}

export function buildClientUser(payload: TokenPayload) {
  return {
    id: payload.uid,
    full_name: payload.full_name,
    email: payload.email,
    username: payload.username,
    actualRole: payload.actualRole,
    effectiveRole: payload.effectiveRole,
    department: payload.department,
    linked_parent_id: payload.linked_parent_id ?? null,
    linked_student_id: payload.linked_student_id ?? null,
    sessionId: payload.sid,
    sessionExpiresAt: payload.exp,
    permissions: getPermissionsForRole(payload.effectiveRole),
  };
}

export function isEnvPasscodeConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
}

export function verifyEnvPasscode(candidate: string): boolean {
  const configured = process.env.ADMIN_PASSCODE?.trim();
  if (!configured) return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(configured);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
