import express from 'express';
import crypto from 'node:crypto';
import type { AdminRole, SchoolDivision } from '../src/types/school.ts';
import { ADMIN_ROLES, SCHOOL_DIVISIONS } from '../src/types/school.ts';
import {
  buildClientUser,
  clearRememberCookie,
  createAuthSession,
  getCookieValue,
  hashPassword,
  isEnvPasscodeConfigured,
  REMEMBER_COOKIE_NAME,
  requireAuth,
  requirePermission,
  revokeAuthSession,
  revokeUserSessions,
  setRememberCookie,
  signSessionToken,
  verifyEnvPasscode,
  verifyPassword,
  verifySameOriginRequest,
  verifySessionToken,
} from './auth.ts';
import type { AuthenticatedRequest } from './auth.ts';
import { db, generateNextAdmissionNo, logActivity } from './db.ts';
import { hasPermission, RBAC_MATRIX } from './rbac.ts';
import { computeGradeForDivision, registerExtraRoutes } from './routes_extras.ts';
import { ensureElearningSeed, seedDemoData } from './seed.ts';

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

const authAttempts = new Map<string, number[]>();

function isRateLimited(bucketKey: string, maxAttempts: number, windowMs: number): boolean {
  const now = Date.now();
  const cutoff = now - windowMs;
  const recent = (authAttempts.get(bucketKey) ?? []).filter((ts) => ts > cutoff);
  if (recent.length >= maxAttempts) {
    authAttempts.set(bucketKey, recent);
    return true;
  }
  recent.push(now);
  authAttempts.set(bucketKey, recent);
  return false;
}

function clearRateLimit(bucketKey: string): void {
  authAttempts.delete(bucketKey);
}

export function createApiRouter(): express.Router {
  const router = express.Router();

  // =========================================================================
  // PUBLIC PORTAL ENDPOINTS (No PII exposed)
  // =========================================================================
  router.get('/public/website', (_req, res) => {
    const settings = db
      .prepare(
        `SELECT school_name, motto, address, email, phone, current_session, current_term, logo_url, banner_url
         FROM school_settings WHERE id = 1`
      )
      .get();
    const sections = db
      .prepare(
        `SELECT id, section_key, section_title, headline, body_text, cta_label, updated_at
         FROM website_content WHERE is_published = 1 ORDER BY id ASC`
      )
      .all();
    const publicNotices = db
      .prepare(
        `SELECT id, title, message, audience, priority, published_at
         FROM announcements WHERE is_public = 1 ORDER BY published_at DESC LIMIT 8`
      )
      .all();
    const events = db
      .prepare(`SELECT * FROM website_events WHERE is_published = 1 ORDER BY event_date ASC LIMIT 8`)
      .all();
    const gallery = db
      .prepare(`SELECT * FROM website_gallery WHERE is_published = 1 ORDER BY id DESC LIMIT 12`)
      .all();
    const divisionStats = SCHOOL_DIVISIONS.map((div) => {
      const classesCount = (
        db.prepare('SELECT COUNT(*) as c FROM classes WHERE division = ?').get(div) as { c: number }
      ).c;
      const subjectsCount = (
        db.prepare('SELECT COUNT(*) as c FROM subjects WHERE division = ?').get(div) as { c: number }
      ).c;
      return { division: div, classesCount, subjectsCount };
    });

    res.json({ settings, sections, publicNotices, events, gallery, divisionStats });
  });

  router.post('/public/inquire', (req, res) => {
    const {
      applicant_name,
      gender,
      date_of_birth,
      applying_division,
      target_class,
      guardian_name,
      guardian_phone,
      guardian_email,
      previous_school,
    } = req.body ?? {};

    if (
      typeof applicant_name !== 'string' ||
      applicant_name.trim().length < 2 ||
      typeof guardian_name !== 'string' ||
      guardian_name.trim().length < 2 ||
      typeof guardian_email !== 'string' ||
      !isValidEmail(guardian_email.trim()) ||
      typeof guardian_phone !== 'string' ||
      guardian_phone.trim().length < 6 ||
      !SCHOOL_DIVISIONS.includes(applying_division)
    ) {
      res.status(400).json({ error: 'Please provide valid applicant, guardian, and division details.' });
      return;
    }

    const appNo = `ADM-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const today = new Date().toISOString().slice(0, 10);
    const safeGender = gender === 'Female' ? 'Female' : 'Male';

    db.prepare(
      `INSERT INTO admissions (
        application_no, applicant_name, gender, date_of_birth, applying_division, target_class,
        guardian_name, guardian_phone, guardian_email, previous_school, status, submitted_date, notes, record_source
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted', ?, 'Submitted via Public School Website', 'live')`
    ).run(
      appNo,
      applicant_name.trim(),
      safeGender,
      typeof date_of_birth === 'string' && date_of_birth ? date_of_birth : '2016-01-01',
      applying_division,
      typeof target_class === 'string' && target_class.trim() ? target_class.trim() : applying_division,
      guardian_name.trim(),
      guardian_phone.trim(),
      guardian_email.trim().toLowerCase(),
      typeof previous_school === 'string' ? previous_school.trim() : '',
      today
    );

    logActivity(guardian_name.trim(), 'Public Applicant', 'admissions', 'Submitted Application', `Online admission inquiry ${appNo} for ${applicant_name.trim()}`);
    res.status(201).json({ application_no: appNo, message: 'Application submitted successfully.' });
  });

  // =========================================================================
  // AUTHENTICATION, SESSIONS, PASSWORD RESET & ROLE-SWITCHING
  // =========================================================================
  router.get('/auth/status', (_req, res) => {
    const superAdmin = db
      .prepare(`SELECT id FROM users WHERE role = 'Super Administrator' AND is_active = 1 LIMIT 1`)
      .get();
    res.json({
      initialized: Boolean(superAdmin),
      envPasscodeConfigured: isEnvPasscodeConfigured(),
    });
  });

  router.post('/auth/bootstrap', (req, res) => {
    const existing = db
      .prepare(`SELECT id FROM users WHERE role = 'Super Administrator' LIMIT 1`)
      .get();
    if (existing) {
      res.status(409).json({ error: 'Super Administrator account has already been claimed. Please sign in.' });
      return;
    }

    const { full_name, email, username, password, remember_me } = req.body ?? {};
    if (
      typeof full_name !== 'string' ||
      full_name.trim().length < 2 ||
      typeof email !== 'string' ||
      !isValidEmail(email.trim()) ||
      typeof password !== 'string' ||
      password.length < 8
    ) {
      res.status(400).json({
        error: 'Provide full name, valid institutional email, and a password of at least 8 characters.',
      });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanUsername =
      typeof username === 'string' && username.trim().length >= 3
        ? username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '')
        : cleanEmail.split('@')[0].replace(/[^a-z0-9._-]/g, '') || 'superadmin';
    const { hash, salt } = hashPassword(password);

    const result = db
      .prepare(
        `INSERT INTO users (full_name, email, username, role, department, password_hash, salt, is_active, last_login_at)
         VALUES (?, ?, ?, 'Super Administrator', 'Executive Administration', ?, ?, 1, datetime('now'))`
      )
      .run(full_name.trim(), cleanEmail, cleanUsername, hash, salt);

    const uid = Number(result.lastInsertRowid);
    const rememberMe = Boolean(remember_me);
    const { token, payload } = createAuthSession({
      uid,
      email: cleanEmail,
      username: cleanUsername,
      full_name: full_name.trim(),
      actualRole: 'Super Administrator',
      effectiveRole: 'Super Administrator',
      department: 'Executive Administration',
      rememberMe,
      userAgent: req.headers['user-agent'],
    });

    if (rememberMe) {
      setRememberCookie(res, token);
    }

    logActivity(full_name.trim(), 'Super Administrator', 'settings', 'Claimed Admin Access', 'Initialized Super Administrator account.');
    res.status(201).json({
      token,
      user: buildClientUser(payload),
    });
  });

  router.post('/auth/login', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const rateKey = `login:${clientIp}`;
    if (isRateLimited(rateKey, 15, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many authentication attempts. Please wait 15 minutes before retrying.' });
      return;
    }

    const { identifier, email, password, passcode, remember_me } = req.body ?? {};
    const rememberMe = Boolean(remember_me);

    // Optional server-side ADMIN_PASSCODE login for Super Administrator
    if (typeof passcode === 'string' && passcode.length > 0) {
      if (!isEnvPasscodeConfigured() || !verifyEnvPasscode(passcode)) {
        res.status(401).json({ error: 'Invalid administrator passcode.' });
        return;
      }
      const existingAdmin = db
        .prepare(
          `SELECT id, full_name, email, username, department
           FROM users WHERE role = 'Super Administrator' AND is_active = 1 LIMIT 1`
        )
        .get() as
        | { id: number; full_name: string; email: string; username: string | null; department: string }
        | undefined;

      if (existingAdmin) {
        db.prepare(`UPDATE users SET last_login_at = datetime('now') WHERE id = ?`).run(existingAdmin.id);
      }

      const { token, payload } = createAuthSession({
        uid: existingAdmin ? existingAdmin.id : 0,
        email: existingAdmin ? existingAdmin.email : 'superadmin@royaltalented.edu',
        username: existingAdmin?.username || 'superadmin',
        full_name: existingAdmin ? existingAdmin.full_name : 'System Super Administrator',
        actualRole: 'Super Administrator',
        effectiveRole: 'Super Administrator',
        department: existingAdmin ? existingAdmin.department : 'Executive Administration',
        rememberMe,
        userAgent: req.headers['user-agent'],
      });

      if (rememberMe) {
        setRememberCookie(res, token);
      } else {
        clearRememberCookie(res);
      }

      res.json({
        token,
        user: buildClientUser(payload),
      });
      return;
    }

    const rawIdentifier =
      typeof identifier === 'string' && identifier.trim()
        ? identifier.trim().toLowerCase()
        : typeof email === 'string'
        ? email.trim().toLowerCase()
        : '';

    if (!rawIdentifier || typeof password !== 'string' || !password) {
      res.status(400).json({ error: 'Admin email or username and password are required.' });
      return;
    }

    const user = db
      .prepare(
        `SELECT id, full_name, email, username, role, department, linked_parent_id, linked_student_id, password_hash, salt, is_active
         FROM users WHERE LOWER(email) = ? OR LOWER(username) = ? LIMIT 1`
      )
      .get(rawIdentifier, rawIdentifier) as
      | {
          id: number;
          full_name: string;
          email: string;
          username: string | null;
          role: AdminRole;
          department: string;
          linked_parent_id: number | null;
          linked_student_id: number | null;
          password_hash: string;
          salt: string;
          is_active: number;
        }
      | undefined;

    if (!user) {
      res.status(401).json({ error: 'Invalid email/username or password.' });
      return;
    }

    if (user.is_active !== 1) {
      res.status(403).json({ error: 'This account has been deactivated. Contact your Super Administrator.' });
      return;
    }

    if (!verifyPassword(password, user.password_hash, user.salt)) {
      res.status(401).json({ error: 'Invalid email/username or password.' });
      return;
    }

    db.prepare(`UPDATE users SET last_login_at = datetime('now') WHERE id = ?`).run(user.id);

    const resolvedUsername = user.username || user.email.split('@')[0];
    const { token, payload } = createAuthSession({
      uid: user.id,
      email: user.email,
      username: resolvedUsername,
      full_name: user.full_name,
      actualRole: user.role,
      effectiveRole: user.role,
      department: user.department,
      linked_parent_id: user.linked_parent_id ?? null,
      linked_student_id: user.linked_student_id ?? null,
      rememberMe,
      userAgent: req.headers['user-agent'],
    });

    if (rememberMe) {
      setRememberCookie(res, token);
    } else {
      clearRememberCookie(res);
    }

    clearRateLimit(rateKey);
    logActivity(user.full_name, user.role, 'auth', 'Signed In', `Authenticated session started for ${user.role}.`);
    res.json({
      token,
      user: buildClientUser(payload),
    });
  });

  // Session restoration (Bearer token OR HttpOnly Remember-Me cookie)
  router.get('/auth/me', (req, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      const payload = verifySessionToken(token);
      if (!payload) {
        res.status(401).json({ error: 'Session expired or revoked.' });
        return;
      }
      db.prepare(`UPDATE auth_sessions SET last_seen_at = datetime('now') WHERE sid = ?`).run(payload.sid);
      res.json({ token, user: buildClientUser(payload) });
      return;
    }

    const rememberToken = getCookieValue(req, REMEMBER_COOKIE_NAME);
    if (!rememberToken) {
      res.status(401).json({ error: 'No active session.' });
      return;
    }

    const payload = verifySessionToken(rememberToken);
    if (!payload || !payload.rememberMe) {
      clearRememberCookie(res);
      res.status(401).json({ error: 'Remembered session expired or revoked.' });
      return;
    }

    db.prepare(`UPDATE auth_sessions SET last_seen_at = datetime('now') WHERE sid = ?`).run(payload.sid);
    res.json({
      token: signSessionToken(payload),
      user: buildClientUser(payload),
    });
  });

  router.post('/auth/logout', (req, res) => {
    const authHeader = req.headers.authorization;
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const cookieToken = getCookieValue(req, REMEMBER_COOKIE_NAME);

    if (!bearerToken && cookieToken && !verifySameOriginRequest(req)) {
      res.status(403).json({ error: 'Invalid logout request origin.' });
      return;
    }

    const token = bearerToken || cookieToken;
    if (token) {
      const payload = verifySessionToken(token);
      if (payload) {
        revokeAuthSession(payload.sid);
        logActivity(payload.full_name, payload.effectiveRole, 'auth', 'Signed Out', 'Terminated active session securely.');
      }
    }

    clearRememberCookie(res);
    res.json({ loggedOut: true });
  });

  router.post('/auth/logout-all', requireAuth, (req: AuthenticatedRequest, res) => {
    revokeUserSessions(req.user!.uid);
    clearRememberCookie(res);
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'auth', 'Revoked All Sessions', 'Signed out of all active browser sessions.');
    res.json({ revokedAll: true });
  });

  router.get('/auth/sessions', requireAuth, (req: AuthenticatedRequest, res) => {
    const canViewAll =
      req.user!.effectiveRole === 'Super Administrator' ||
      hasPermission(req.user!.effectiveRole, 'roles', 'read');

    const rows = canViewAll
      ? (db
          .prepare(
            `SELECT s.sid, s.user_id, COALESCE(u.full_name, 'System Super Administrator') as full_name,
                    COALESCE(u.email, 'superadmin@royaltalented.edu') as email,
                    s.actual_role, s.effective_role, s.remember_me, s.user_agent,
                    s.created_at, s.last_seen_at, s.expires_at
             FROM auth_sessions s
             LEFT JOIN users u ON u.id = s.user_id
             WHERE s.revoked_at IS NULL AND s.expires_at > ?
             ORDER BY s.last_seen_at DESC`
          )
          .all(Date.now()) as Array<Record<string, unknown>>)
      : (db
          .prepare(
            `SELECT s.sid, s.user_id, COALESCE(u.full_name, 'System Super Administrator') as full_name,
                    COALESCE(u.email, 'superadmin@royaltalented.edu') as email,
                    s.actual_role, s.effective_role, s.remember_me, s.user_agent,
                    s.created_at, s.last_seen_at, s.expires_at
             FROM auth_sessions s
             LEFT JOIN users u ON u.id = s.user_id
             WHERE s.user_id = ? AND s.revoked_at IS NULL AND s.expires_at > ?
             ORDER BY s.last_seen_at DESC`
          )
          .all(req.user!.uid, Date.now()) as Array<Record<string, unknown>>);

    res.json(
      rows.map((r) => ({
        ...r,
        is_current: r.sid === req.user!.sid,
      }))
    );
  });

  router.delete('/auth/sessions/:sid', requireAuth, (req: AuthenticatedRequest, res) => {
    const sid = String(req.params.sid || '');
    const target = db.prepare(`SELECT sid, user_id FROM auth_sessions WHERE sid = ?`).get(sid) as
      | { sid: string; user_id: number }
      | undefined;

    if (!target) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }

    if (
      target.user_id !== req.user!.uid &&
      req.user!.actualRole !== 'Super Administrator' &&
      !hasPermission(req.user!.effectiveRole, 'roles', 'update')
    ) {
      res.status(403).json({ error: 'Not authorized to terminate this session.' });
      return;
    }

    revokeAuthSession(sid);
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'auth', 'Revoked Session', `Terminated session ${sid.slice(0, 8)}...`);
    res.json({ revoked: true, revokingCurrent: sid === req.user!.sid });
  });

  router.post('/auth/forgot-password', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(`forgot:${clientIp}`, 10, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many password reset requests. Please try again later.' });
      return;
    }
    const { identifier } = req.body ?? {};
    if (typeof identifier !== 'string' || identifier.trim().length < 2) {
      res.status(400).json({ error: 'Please enter your institutional email or username.' });
      return;
    }

    const clean = identifier.trim().toLowerCase();
    const user = db
      .prepare(
        `SELECT id, full_name, email, role
         FROM users WHERE (LOWER(email) = ? OR LOWER(username) = ?) AND is_active = 1 LIMIT 1`
      )
      .get(clean, clean) as
      | { id: number; full_name: string; email: string; role: string }
      | undefined;

    if (user) {
      db.prepare(
        `UPDATE password_reset_requests SET status = 'Dismissed', resolved_at = datetime('now')
         WHERE user_id = ? AND status IN ('Pending', 'Code Issued')`
      ).run(user.id);

      db.prepare(
        `INSERT INTO password_reset_requests (user_id, requested_identifier, status)
         VALUES (?, ?, 'Pending')`
      ).run(user.id, clean);

      logActivity(
        user.full_name,
        user.role,
        'auth',
        'Requested Password Reset',
        `Submitted password reset request for ${user.email}.`
      );
    }

    res.json({
      submitted: true,
      message:
        'If an active staff account matches that email or username, a reset request has been logged for administrator verification. Obtain your one-time reset code from your Super Administrator to continue.',
    });
  });

  router.post('/auth/reset-password', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(`reset:${clientIp}`, 10, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many reset verification attempts. Please try again later.' });
      return;
    }
    const { identifier, reset_code, new_password } = req.body ?? {};
    if (
      typeof identifier !== 'string' ||
      !identifier.trim() ||
      typeof reset_code !== 'string' ||
      !reset_code.trim() ||
      typeof new_password !== 'string' ||
      new_password.length < 8
    ) {
      res.status(400).json({
        error: 'Provide your email/username, administrator reset code, and a new password (min. 8 characters).',
      });
      return;
    }

    const clean = identifier.trim().toLowerCase();
    const cleanCode = reset_code.trim().toUpperCase();

    const user = db
      .prepare(
        `SELECT id, full_name, role
         FROM users WHERE (LOWER(email) = ? OR LOWER(username) = ?) AND is_active = 1 LIMIT 1`
      )
      .get(clean, clean) as { id: number; full_name: string; role: string } | undefined;

    if (!user) {
      res.status(400).json({ error: 'Invalid reset code or account details.' });
      return;
    }

    const reqRow = db
      .prepare(
        `SELECT id, reset_code_hash, reset_code_salt, expires_at
         FROM password_reset_requests
         WHERE user_id = ? AND status = 'Code Issued'
         ORDER BY id DESC LIMIT 1`
      )
      .get(user.id) as
      | { id: number; reset_code_hash: string | null; reset_code_salt: string | null; expires_at: number | null }
      | undefined;

    if (
      !reqRow ||
      !reqRow.reset_code_hash ||
      !reqRow.reset_code_salt ||
      !reqRow.expires_at ||
      reqRow.expires_at < Date.now() ||
      !verifyPassword(cleanCode, reqRow.reset_code_hash, reqRow.reset_code_salt)
    ) {
      res.status(400).json({ error: 'Reset code is invalid or has expired. Request a fresh code from your administrator.' });
      return;
    }

    const { hash, salt } = hashPassword(new_password);
    db.prepare(`UPDATE users SET password_hash = ?, salt = ? WHERE id = ?`).run(hash, salt, user.id);
    db.prepare(
      `UPDATE password_reset_requests SET status = 'Completed', resolved_at = datetime('now') WHERE id = ?`
    ).run(reqRow.id);
    revokeUserSessions(user.id);

    logActivity(user.full_name, user.role, 'auth', 'Password Reset Completed', 'Completed password reset using verified one-time code.');
    res.json({ reset: true, message: 'Your password has been updated. Please sign in with your new password.' });
  });

  router.post('/auth/preview-role', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.user!.actualRole !== 'Super Administrator') {
      res.status(403).json({ error: 'Only Super Administrators can switch role perspectives.' });
      return;
    }
    const { role } = req.body ?? {};
    if (!ADMIN_ROLES.includes(role)) {
      res.status(400).json({ error: 'Invalid role selected.' });
      return;
    }

    db.prepare(`UPDATE auth_sessions SET effective_role = ? WHERE sid = ?`).run(role, req.user!.sid);

    const payload = {
      ...req.user!,
      effectiveRole: role as AdminRole,
    };
    const token = signSessionToken(payload);
    if (payload.rememberMe) {
      setRememberCookie(res, token);
    }

    res.json({
      token,
      user: buildClientUser(payload),
    });
  });

  // =========================================================================
  // DASHBOARD & ANALYTICS
  // =========================================================================
  router.get('/dashboard/summary', requireAuth, requirePermission('dashboard', 'read'), (req, res) => {
    const filterDivision =
      typeof req.query.division === 'string' && SCHOOL_DIVISIONS.includes(req.query.division as SchoolDivision)
        ? req.query.division
        : null;
    const filterSession = typeof req.query.session === 'string' && req.query.session.trim() ? req.query.session.trim() : null;
    const filterTerm = typeof req.query.term === 'string' && req.query.term.trim() ? req.query.term.trim() : null;
    const filterFrom =
      (typeof req.query.startDate === 'string' && req.query.startDate.trim()) ||
      (typeof req.query.from === 'string' && req.query.from.trim()) ||
      null;
    const filterTo =
      (typeof req.query.endDate === 'string' && req.query.endDate.trim()) ||
      (typeof req.query.to === 'string' && req.query.to.trim()) ||
      null;

    let studentSql = `SELECT COUNT(*) as c FROM students WHERE status = 'Active'`;
    const studentParams: string[] = [];
    if (filterDivision) {
      studentSql += ' AND division = ?';
      studentParams.push(filterDivision);
    }
    if (filterSession) {
      studentSql += ' AND academic_session = ?';
      studentParams.push(filterSession);
    }
    const totalStudents = (db.prepare(studentSql).get(...studentParams) as { c: number }).c;

    const totalTeachers = (db.prepare(`SELECT COUNT(*) as c FROM staff WHERE staff_type = 'Teaching' AND employment_status = 'Active'`).get() as { c: number }).c;
    const totalNonTeachingStaff = (db.prepare(`SELECT COUNT(*) as c FROM staff WHERE staff_type = 'Non-Teaching' AND employment_status = 'Active'`).get() as { c: number }).c;
    const totalStaff = totalTeachers + totalNonTeachingStaff;
    const totalParents = (db.prepare(`SELECT COUNT(*) as c FROM parents`).get() as { c: number }).c;
    const totalClasses = filterDivision
      ? (db.prepare(`SELECT COUNT(*) as c FROM classes WHERE division = ?`).get(filterDivision) as { c: number }).c
      : (db.prepare(`SELECT COUNT(*) as c FROM classes`).get() as { c: number }).c;

    let attSql = `
      SELECT COUNT(*) as total,
      SUM(CASE WHEN a.status IN ('Present', 'Late') THEN 1 ELSE 0 END) as attended
      FROM attendance a
      JOIN students s ON s.id = a.student_id
      WHERE 1=1
    `;
    const attParams: string[] = [];
    if (filterDivision) {
      attSql += ' AND s.division = ?';
      attParams.push(filterDivision);
    }
    if (filterFrom) {
      attSql += ' AND a.attendance_date >= ?';
      attParams.push(filterFrom);
    }
    if (filterTo) {
      attSql += ' AND a.attendance_date <= ?';
      attParams.push(filterTo);
    }
    const attTotals = db.prepare(attSql).get(...attParams) as { total: number; attended: number | null };
    const attendanceRate = attTotals.total > 0 ? Math.round(((attTotals.attended ?? 0) / attTotals.total) * 1000) / 10 : 0;

    let finSql = `SELECT COALESCE(SUM(amount_paid), 0) as paid, COALESCE(SUM(balance), 0) as outstanding FROM fee_transactions WHERE 1=1`;
    const finParams: string[] = [];
    if (filterDivision) {
      finSql += ' AND division = ?';
      finParams.push(filterDivision);
    }
    if (filterSession) {
      finSql += ' AND session_name = ?';
      finParams.push(filterSession);
    }
    if (filterTerm) {
      finSql += ' AND term_name = ?';
      finParams.push(filterTerm);
    }
    if (filterFrom) {
      finSql += ' AND transaction_date >= ?';
      finParams.push(filterFrom);
    }
    if (filterTo) {
      finSql += ' AND transaction_date <= ?';
      finParams.push(filterTo);
    }
    const finTotals = db.prepare(finSql).get(...finParams) as { paid: number; outstanding: number };

    const recentAdmissions = filterDivision
      ? db.prepare(`SELECT * FROM admissions WHERE applying_division = ? ORDER BY submitted_date DESC, id DESC LIMIT 5`).all(filterDivision)
      : db.prepare(`SELECT * FROM admissions ORDER BY submitted_date DESC, id DESC LIMIT 5`).all();

    const recentAdmissionsCount = filterDivision
      ? (db.prepare(`SELECT COUNT(*) as c FROM admissions WHERE status != 'Enrolled' AND applying_division = ?`).get(filterDivision) as { c: number }).c
      : (db.prepare(`SELECT COUNT(*) as c FROM admissions WHERE status != 'Enrolled'`).get() as { c: number }).c;

    const divisionsToShow = filterDivision ? [filterDivision as SchoolDivision] : SCHOOL_DIVISIONS;
    const divisionBreakdown = divisionsToShow.map((division) => {
      const divStuSql = filterSession
        ? `SELECT COUNT(*) as c FROM students WHERE division = ? AND status = 'Active' AND academic_session = ?`
        : `SELECT COUNT(*) as c FROM students WHERE division = ? AND status = 'Active'`;
      const students = (
        filterSession
          ? (db.prepare(divStuSql).get(division, filterSession) as { c: number })
          : (db.prepare(divStuSql).get(division) as { c: number })
      ).c;
      const classes = (db.prepare(`SELECT COUNT(*) as c FROM classes WHERE division = ?`).get(division) as { c: number }).c;

      let avgSql = `SELECT COALESCE(AVG(er.total_score), 0) as avgScore FROM exam_results er JOIN students s ON s.id = er.student_id WHERE s.division = ?`;
      const avgParams: string[] = [division];
      if (filterSession) {
        avgSql += ' AND er.session_name = ?';
        avgParams.push(filterSession);
      }
      if (filterTerm) {
        avgSql += ' AND er.term_name = ?';
        avgParams.push(filterTerm);
      }
      const avgRow = db.prepare(avgSql).get(...avgParams) as { avgScore: number };

      let divFinSql = `SELECT COALESCE(SUM(amount_paid), 0) as feesCollected, COALESCE(SUM(balance), 0) as outstanding FROM fee_transactions WHERE division = ?`;
      const divFinParams: string[] = [division];
      if (filterSession) {
        divFinSql += ' AND session_name = ?';
        divFinParams.push(filterSession);
      }
      if (filterTerm) {
        divFinSql += ' AND term_name = ?';
        divFinParams.push(filterTerm);
      }
      if (filterFrom) {
        divFinSql += ' AND transaction_date >= ?';
        divFinParams.push(filterFrom);
      }
      if (filterTo) {
        divFinSql += ' AND transaction_date <= ?';
        divFinParams.push(filterTo);
      }
      const finRow = db.prepare(divFinSql).get(...divFinParams) as { feesCollected: number; outstanding: number };

      return {
        division,
        students,
        classes,
        avgScore: Math.round(avgRow.avgScore * 10) / 10,
        feesCollected: finRow.feesCollected,
        outstanding: finRow.outstanding,
      };
    });

    let monthlySql = `
      SELECT substr(transaction_date, 1, 7) as ym,
      COALESCE(SUM(amount_paid), 0) as collected,
      COALESCE(SUM(balance), 0) as outstanding
      FROM fee_transactions WHERE 1=1
    `;
    const mParams: string[] = [];
    if (filterDivision) {
      monthlySql += ' AND division = ?';
      mParams.push(filterDivision);
    }
    if (filterSession) {
      monthlySql += ' AND session_name = ?';
      mParams.push(filterSession);
    }
    if (filterTerm) {
      monthlySql += ' AND term_name = ?';
      mParams.push(filterTerm);
    }
    if (filterFrom) {
      monthlySql += ' AND transaction_date >= ?';
      mParams.push(filterFrom);
    }
    if (filterTo) {
      monthlySql += ' AND transaction_date <= ?';
      mParams.push(filterTo);
    }
    monthlySql += ' GROUP BY ym ORDER BY ym ASC';
    const monthlyRows = db.prepare(monthlySql).all(...mParams) as Array<{ ym: string; collected: number; outstanding: number }>;

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthlyFinancials = monthlyRows.map((row) => {
      const parts = row.ym.split('-');
      const mIdx = Number(parts[1]) - 1;
      const label = monthNames[mIdx] ? `${monthNames[mIdx]} ${parts[0].slice(2)}` : row.ym;
      return { month: label, collected: row.collected, outstanding: row.outstanding };
    });

    const recentStudents = filterDivision
      ? db.prepare(`SELECT * FROM students WHERE division = ? ORDER BY enrollment_date DESC, id DESC LIMIT 6`).all(filterDivision)
      : db.prepare(`SELECT * FROM students ORDER BY enrollment_date DESC, id DESC LIMIT 6`).all();

    const recentTransactions = filterDivision
      ? db.prepare(`SELECT * FROM fee_transactions WHERE division = ? ORDER BY transaction_date DESC, id DESC LIMIT 6`).all(filterDivision)
      : db.prepare(`SELECT * FROM fee_transactions ORDER BY transaction_date DESC, id DESC LIMIT 6`).all();

    const attendanceBreakdown = divisionsToShow.map((division) => {
      let divAttSql = `
        SELECT COUNT(*) as total,
        SUM(CASE WHEN a.status = 'Present' THEN 1 ELSE 0 END) as present,
        SUM(CASE WHEN a.status = 'Late' THEN 1 ELSE 0 END) as late,
        SUM(CASE WHEN a.status = 'Absent' THEN 1 ELSE 0 END) as absent,
        SUM(CASE WHEN a.status = 'Excused' THEN 1 ELSE 0 END) as excused
        FROM attendance a
        JOIN students s ON s.id = a.student_id
        WHERE s.division = ?
      `;
      const divAttParams: string[] = [division];
      if (filterFrom) {
        divAttSql += ' AND a.attendance_date >= ?';
        divAttParams.push(filterFrom);
      }
      if (filterTo) {
        divAttSql += ' AND a.attendance_date <= ?';
        divAttParams.push(filterTo);
      }
      const row = db.prepare(divAttSql).get(...divAttParams) as {
        total: number;
        present: number | null;
        late: number | null;
        absent: number | null;
        excused: number | null;
      };
      const present = row.present ?? 0;
      const late = row.late ?? 0;
      const rate = row.total > 0 ? Math.round(((present + late) / row.total) * 1000) / 10 : 0;
      return {
        division,
        present,
        late,
        absent: row.absent ?? 0,
        excused: row.excused ?? 0,
        rate,
      };
    });

    const recentActivities = db
      .prepare(`SELECT * FROM activity_logs ORDER BY id DESC LIMIT 8`)
      .all();

    const demoCount =
      (db.prepare(`SELECT COUNT(*) as c FROM students WHERE record_source = 'demo'`).get() as { c: number }).c +
      (db.prepare(`SELECT COUNT(*) as c FROM fee_transactions WHERE record_source = 'demo'`).get() as { c: number }).c;
    const liveCount =
      (db.prepare(`SELECT COUNT(*) as c FROM students WHERE record_source = 'live'`).get() as { c: number }).c +
      (db.prepare(`SELECT COUNT(*) as c FROM fee_transactions WHERE record_source = 'live'`).get() as { c: number }).c;

    res.json({
      stats: {
        totalStudents,
        totalTeachers,
        totalNonTeachingStaff,
        totalStaff,
        totalParents,
        totalClasses,
        attendanceRate,
        feesCollected: finTotals.paid,
        outstandingPayments: finTotals.outstanding,
        recentAdmissionsCount,
      },
      divisionBreakdown,
      attendanceBreakdown,
      monthlyFinancials,
      recentStudents,
      recentAdmissions,
      recentTransactions,
      recentActivities,
      demoCount,
      liveCount,
    });
  });

  router.get('/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
    const role = req.user!.effectiveRole;
    if (role === 'Parent') {
      const notices = db
        .prepare(
          `SELECT id, title, audience, priority, published_at
           FROM announcements
           WHERE audience IN ('All School', 'Parents') OR is_public = 1
           ORDER BY id DESC LIMIT 5`
        )
        .all();
      res.json({ notices, activities: [] });
      return;
    }

    if (role === 'Student') {
      const notices = db
        .prepare(
          `SELECT id, title, audience, priority, published_at
           FROM announcements
           WHERE audience IN ('All School', 'Students') OR is_public = 1
           ORDER BY id DESC LIMIT 5`
        )
        .all();
      res.json({ notices, activities: [] });
      return;
    }

    const notices = db
      .prepare(`SELECT id, title, audience, priority, published_at FROM announcements ORDER BY id DESC LIMIT 5`)
      .all();
    const activities = db
      .prepare(`SELECT id, actor_name, action, summary, created_at FROM activity_logs ORDER BY id DESC LIMIT 5`)
      .all();
    res.json({ notices, activities });
  });

  router.get('/reports/analytics', requireAuth, requirePermission('reports', 'read'), (req, res) => {
    const filterDivision =
      typeof req.query.division === 'string' && SCHOOL_DIVISIONS.includes(req.query.division as SchoolDivision)
        ? req.query.division
        : null;
    const filterSession = typeof req.query.session === 'string' && req.query.session.trim() ? req.query.session.trim() : null;
    const filterTerm = typeof req.query.term === 'string' && req.query.term.trim() ? req.query.term.trim() : null;
    const filterFrom =
      (typeof req.query.startDate === 'string' && req.query.startDate.trim()) ||
      (typeof req.query.from === 'string' && req.query.from.trim()) ||
      null;
    const filterTo =
      (typeof req.query.endDate === 'string' && req.query.endDate.trim()) ||
      (typeof req.query.to === 'string' && req.query.to.trim()) ||
      null;

    let gradeSql = `
      SELECT er.grade, COUNT(*) as count
      FROM exam_results er
      JOIN students s ON s.id = er.student_id
      WHERE 1=1
    `;
    const gradeParams: string[] = [];
    if (filterDivision) {
      gradeSql += ' AND s.division = ?';
      gradeParams.push(filterDivision);
    }
    if (filterSession) {
      gradeSql += ' AND er.session_name = ?';
      gradeParams.push(filterSession);
    }
    if (filterTerm) {
      gradeSql += ' AND er.term_name = ?';
      gradeParams.push(filterTerm);
    }
    gradeSql += ' GROUP BY er.grade ORDER BY er.grade ASC';
    const gradeDist = db.prepare(gradeSql).all(...gradeParams);

    const divisionsToShow = filterDivision ? [filterDivision as SchoolDivision] : SCHOOL_DIVISIONS;
    const attendanceByDivision = divisionsToShow.map((division) => {
      let attSql = `
        SELECT COUNT(*) as total,
        SUM(CASE WHEN a.status = 'Present' THEN 1 ELSE 0 END) as present,
        SUM(CASE WHEN a.status = 'Late' THEN 1 ELSE 0 END) as late,
        SUM(CASE WHEN a.status = 'Absent' THEN 1 ELSE 0 END) as absent
        FROM attendance a
        JOIN students s ON s.id = a.student_id
        WHERE s.division = ?
      `;
      const attParams: string[] = [division];
      if (filterFrom) {
        attSql += ' AND a.attendance_date >= ?';
        attParams.push(filterFrom);
      }
      if (filterTo) {
        attSql += ' AND a.attendance_date <= ?';
        attParams.push(filterTo);
      }
      const row = db.prepare(attSql).get(...attParams) as {
        total: number;
        present: number | null;
        late: number | null;
        absent: number | null;
      };
      return {
        division,
        total: row.total,
        present: row.present ?? 0,
        late: row.late ?? 0,
        absent: row.absent ?? 0,
      };
    });

    let admSql = `SELECT status, COUNT(*) as count FROM admissions WHERE 1=1`;
    const admParams: string[] = [];
    if (filterDivision) {
      admSql += ' AND applying_division = ?';
      admParams.push(filterDivision);
    }
    if (filterFrom) {
      admSql += ' AND submitted_date >= ?';
      admParams.push(filterFrom);
    }
    if (filterTo) {
      admSql += ' AND submitted_date <= ?';
      admParams.push(filterTo);
    }
    admSql += ' GROUP BY status';
    const admissionPipeline = db.prepare(admSql).all(...admParams);

    const libraryStats = db
      .prepare(
        `SELECT COUNT(*) as titles, COALESCE(SUM(total_copies), 0) as totalCopies, COALESCE(SUM(available_copies), 0) as availableCopies FROM library_books`
      )
      .get();

    res.json({ gradeDist, attendanceByDivision, admissionPipeline, libraryStats });
  });

  // =========================================================================
  // STUDENTS
  // =========================================================================
  router.get('/students', requireAuth, requirePermission('students', 'read'), (_req, res) => {
    const rows = db.prepare(`SELECT * FROM students ORDER BY id DESC`).all();
    res.json(rows);
  });

  router.post('/students', requireAuth, requirePermission('students', 'create'), (req: AuthenticatedRequest, res) => {
    const {
      admission_no,
      full_name,
      first_name,
      middle_name,
      surname,
      gender,
      date_of_birth,
      division,
      class_id,
      guardian_id,
      guardian_name,
      guardian_phone,
      status,
      enrollment_date,
      address,
      nationality,
      state_of_origin,
      previous_school,
      admission_type,
      academic_session,
      term_name,
      photo_url,
    } = req.body ?? {};

    const composedFullName =
      typeof full_name === 'string' && full_name.trim().length >= 2
        ? full_name.trim()
        : [first_name, middle_name, surname]
            .map((p) => (typeof p === 'string' ? p.trim() : ''))
            .filter(Boolean)
            .join(' ');

    if (
      composedFullName.length < 2 ||
      !SCHOOL_DIVISIONS.includes(division) ||
      typeof guardian_name !== 'string' ||
      !guardian_name.trim()
    ) {
      res.status(400).json({ error: 'Student name, division, and guardian name are required.' });
      return;
    }

    const nameParts = composedFullName.split(/\s+/);
    const cleanFirst = typeof first_name === 'string' && first_name.trim() ? first_name.trim() : nameParts[0] || '';
    const cleanSurname = typeof surname === 'string' && surname.trim() ? surname.trim() : (nameParts.length > 1 ? nameParts[nameParts.length - 1] : '');
    const cleanMiddle = typeof middle_name === 'string' ? middle_name.trim() : (nameParts.length > 2 ? nameParts.slice(1, -1).join(' ') : '');

    const cls = class_id
      ? (db.prepare('SELECT id, name FROM classes WHERE id = ?').get(Number(class_id)) as { id: number; name: string } | undefined)
      : undefined;

    const admNo =
      typeof admission_no === 'string' && admission_no.trim()
        ? admission_no.trim().toUpperCase()
        : generateNextAdmissionNo();

    const safePhoto =
      typeof photo_url === 'string' && (photo_url.startsWith('/api/uploads/') || photo_url.startsWith('/src/assets/'))
        ? photo_url.trim()
        : '';

    const sess = typeof academic_session === 'string' && academic_session.trim() ? academic_session.trim() : '2026/2027';
    const term = typeof term_name === 'string' && term_name.trim() ? term_name.trim() : 'First Term';

    try {
      const result = db
        .prepare(
          `INSERT INTO students (
            admission_no, full_name, first_name, middle_name, surname, gender, date_of_birth,
            division, class_id, class_name, guardian_id, guardian_name, guardian_phone,
            status, enrollment_date, address, nationality, state_of_origin, previous_school,
            admission_type, academic_session, term_name, photo_url, record_source
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'live')`
        )
        .run(
          admNo,
          composedFullName,
          cleanFirst,
          cleanMiddle,
          cleanSurname,
          gender === 'Female' ? 'Female' : 'Male',
          typeof date_of_birth === 'string' && date_of_birth ? date_of_birth : '2015-01-01',
          division,
          cls?.id ?? null,
          cls?.name ?? 'Unassigned',
          guardian_id ? Number(guardian_id) : null,
          guardian_name.trim(),
          typeof guardian_phone === 'string' ? guardian_phone.trim() : '',
          status || 'Active',
          typeof enrollment_date === 'string' && enrollment_date ? enrollment_date : new Date().toISOString().slice(0, 10),
          typeof address === 'string' ? address.trim() : '',
          typeof nationality === 'string' && nationality.trim() ? nationality.trim() : 'Nigerian',
          typeof state_of_origin === 'string' ? state_of_origin.trim() : '',
          typeof previous_school === 'string' ? previous_school.trim() : '',
          typeof admission_type === 'string' && admission_type.trim() ? admission_type.trim() : 'Regular Intake',
          sess,
          term,
          safePhoto
        );

      const newId = Number(result.lastInsertRowid);
      db.prepare(
        `INSERT INTO student_history (student_id, session_name, term_name, division, class_name, event_type, notes, recorded_by)
         VALUES (?, ?, ?, ?, ?, 'Registration', ?, ?)`
      ).run(newId, sess, term, division, cls?.name ?? 'Unassigned', `Registered ${composedFullName} (${admNo}).`, req.user!.full_name);

      const created = db.prepare('SELECT * FROM students WHERE id = ?').get(newId);
      logActivity(req.user!.full_name, req.user!.effectiveRole, 'students', 'Registered Student', `Registered ${composedFullName} (${admNo}) in ${division}.`);
      res.status(201).json(created);
    } catch {
      res.status(409).json({ error: 'Admission number already exists. Please use a unique admission ID.' });
    }
  });

  router.put('/students/:id', requireAuth, requirePermission('students', 'update'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM students WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    const {
      full_name,
      first_name,
      middle_name,
      surname,
      gender,
      date_of_birth,
      division,
      class_id,
      guardian_id,
      guardian_name,
      guardian_phone,
      status,
      address,
      nationality,
      state_of_origin,
      previous_school,
      admission_type,
      academic_session,
      term_name,
      photo_url,
    } = req.body ?? {};

    const composedFullName =
      typeof full_name === 'string' && full_name.trim().length >= 2
        ? full_name.trim()
        : [first_name, middle_name, surname]
            .map((p) => (typeof p === 'string' ? p.trim() : ''))
            .filter(Boolean)
            .join(' ');

    if (composedFullName.length < 2 || !SCHOOL_DIVISIONS.includes(division)) {
      res.status(400).json({ error: 'Valid student name and division are required.' });
      return;
    }

    const nameParts = composedFullName.split(/\s+/);
    const cleanFirst = typeof first_name === 'string' && first_name.trim() ? first_name.trim() : nameParts[0] || '';
    const cleanSurname = typeof surname === 'string' && surname.trim() ? surname.trim() : (nameParts.length > 1 ? nameParts[nameParts.length - 1] : '');
    const cleanMiddle = typeof middle_name === 'string' ? middle_name.trim() : (nameParts.length > 2 ? nameParts.slice(1, -1).join(' ') : '');

    const cls = class_id
      ? (db.prepare('SELECT id, name FROM classes WHERE id = ?').get(Number(class_id)) as { id: number; name: string } | undefined)
      : undefined;

    const safePhoto =
      typeof photo_url === 'string' && (photo_url === '' || photo_url.startsWith('/api/uploads/') || photo_url.startsWith('/src/assets/'))
        ? photo_url.trim()
        : String(existing.photo_url || '');

    db.prepare(
      `UPDATE students SET full_name = ?, first_name = ?, middle_name = ?, surname = ?, gender = ?, date_of_birth = ?,
       division = ?, class_id = ?, class_name = ?, guardian_id = ?, guardian_name = ?, guardian_phone = ?, status = ?,
       address = ?, nationality = ?, state_of_origin = ?, previous_school = ?, admission_type = ?,
       academic_session = ?, term_name = ?, photo_url = ? WHERE id = ?`
    ).run(
      composedFullName,
      cleanFirst,
      cleanMiddle,
      cleanSurname,
      gender === 'Female' ? 'Female' : 'Male',
      date_of_birth || '2015-01-01',
      division,
      cls?.id ?? null,
      cls?.name ?? 'Unassigned',
      guardian_id ? Number(guardian_id) : (existing.guardian_id as number | null),
      typeof guardian_name === 'string' ? guardian_name.trim() : '',
      typeof guardian_phone === 'string' ? guardian_phone.trim() : '',
      status || 'Active',
      typeof address === 'string' ? address.trim() : '',
      typeof nationality === 'string' && nationality.trim() ? nationality.trim() : 'Nigerian',
      typeof state_of_origin === 'string' ? state_of_origin.trim() : '',
      typeof previous_school === 'string' ? previous_school.trim() : '',
      typeof admission_type === 'string' ? admission_type.trim() : 'Regular Intake',
      typeof academic_session === 'string' ? academic_session.trim() : '2026/2027',
      typeof term_name === 'string' ? term_name.trim() : 'First Term',
      safePhoto,
      id
    );

    const updated = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'students', 'Updated Student', `Updated profile for ${composedFullName}.`);
    res.json(updated);
  });

  router.delete('/students/:id', requireAuth, requirePermission('students', 'delete'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT full_name FROM students WHERE id = ?').get(id) as { full_name: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }
    db.prepare('DELETE FROM students WHERE id = ?').run(id);
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'students', 'Deleted Student', `Removed student record for ${existing.full_name}.`);
    res.json({ deleted: true });
  });

  // =========================================================================
  // TEACHERS & STAFF
  // =========================================================================
  router.get('/staff', requireAuth, requirePermission('staff', 'read'), (_req, res) => {
    res.json(db.prepare('SELECT * FROM staff ORDER BY id DESC').all());
  });

  router.post('/staff', requireAuth, requirePermission('staff', 'create'), (req: AuthenticatedRequest, res) => {
    const {
      staff_no,
      full_name,
      staff_type,
      role_title,
      department,
      division_scope,
      qualification,
      email,
      phone,
      employment_status,
      hire_date,
      monthly_salary,
      photo_url,
      assigned_subjects,
      assigned_classes,
    } = req.body ?? {};

    if (typeof full_name !== 'string' || full_name.trim().length < 2 || typeof role_title !== 'string' || !role_title.trim()) {
      res.status(400).json({ error: 'Staff full name and role title are required.' });
      return;
    }

    const code =
      typeof staff_no === 'string' && staff_no.trim()
        ? staff_no.trim().toUpperCase()
        : `RTIS-STF-${Math.floor(100 + Math.random() * 900)}`;

    const safePhoto =
      typeof photo_url === 'string' && (photo_url.startsWith('/api/uploads/') || photo_url.startsWith('/src/assets/'))
        ? photo_url.trim()
        : '';

    try {
      const result = db
        .prepare(
          `INSERT INTO staff (
            staff_no, full_name, staff_type, role_title, department, division_scope,
            qualification, email, phone, employment_status, hire_date, monthly_salary,
            photo_url, assigned_subjects, assigned_classes, record_source
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'live')`
        )
        .run(
          code,
          full_name.trim(),
          staff_type === 'Non-Teaching' ? 'Non-Teaching' : 'Teaching',
          role_title.trim(),
          typeof department === 'string' && department.trim() ? department.trim() : 'Academic Faculty',
          typeof division_scope === 'string' && division_scope.trim() ? division_scope.trim() : 'All Divisions',
          typeof qualification === 'string' ? qualification.trim() : '',
          typeof email === 'string' ? email.trim().toLowerCase() : '',
          typeof phone === 'string' ? phone.trim() : '',
          employment_status || 'Active',
          hire_date || new Date().toISOString().slice(0, 10),
          Number(monthly_salary) || 0,
          safePhoto,
          typeof assigned_subjects === 'string' ? assigned_subjects.trim() : '',
          typeof assigned_classes === 'string' ? assigned_classes.trim() : ''
        );

      const created = db.prepare('SELECT * FROM staff WHERE id = ?').get(Number(result.lastInsertRowid));
      logActivity(req.user!.full_name, req.user!.effectiveRole, 'staff', 'Added Staff', `Added ${full_name.trim()} (${role_title.trim()}).`);
      res.status(201).json(created);
    } catch {
      res.status(409).json({ error: 'Staff number already exists.' });
    }
  });

  router.put('/staff/:id', requireAuth, requirePermission('staff', 'update'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM staff WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Staff member not found.' });
      return;
    }
    const {
      full_name,
      staff_type,
      role_title,
      department,
      division_scope,
      qualification,
      email,
      phone,
      employment_status,
      monthly_salary,
      photo_url,
      assigned_subjects,
      assigned_classes,
    } = req.body ?? {};

    const safePhoto =
      typeof photo_url === 'string' && (photo_url === '' || photo_url.startsWith('/api/uploads/') || photo_url.startsWith('/src/assets/'))
        ? photo_url.trim()
        : String(existing.photo_url || '');

    db.prepare(
      `UPDATE staff SET full_name = ?, staff_type = ?, role_title = ?, department = ?, division_scope = ?,
       qualification = ?, email = ?, phone = ?, employment_status = ?, monthly_salary = ?,
       photo_url = ?, assigned_subjects = ?, assigned_classes = ? WHERE id = ?`
    ).run(
      String(full_name || '').trim(),
      staff_type === 'Non-Teaching' ? 'Non-Teaching' : 'Teaching',
      String(role_title || '').trim(),
      String(department || '').trim(),
      String(division_scope || 'All Divisions').trim(),
      String(qualification || '').trim(),
      String(email || '').trim().toLowerCase(),
      String(phone || '').trim(),
      employment_status || 'Active',
      Number(monthly_salary) || 0,
      safePhoto,
      String(assigned_subjects || '').trim(),
      String(assigned_classes || '').trim(),
      id
    );

    logActivity(req.user!.full_name, req.user!.effectiveRole, 'staff', 'Updated Staff', `Updated staff profile for ${String(full_name || '').trim()}.`);
    res.json(db.prepare('SELECT * FROM staff WHERE id = ?').get(id));
  });

  router.delete('/staff/:id', requireAuth, requirePermission('staff', 'delete'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT full_name FROM staff WHERE id = ?').get(id) as { full_name: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Staff member not found.' });
      return;
    }
    db.prepare('DELETE FROM staff WHERE id = ?').run(id);
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'staff', 'Removed Staff', `Removed staff record for ${existing.full_name}.`);
    res.json({ deleted: true });
  });

  // =========================================================================
  // CLASSES, SUBJECTS & ACADEMIC STRUCTURES
  // =========================================================================
  router.get('/classes', requireAuth, requirePermission('classes', 'read'), (_req, res) => {
    const rows = db
      .prepare(
        `SELECT c.*, (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id AND s.status = 'Active') as student_count
         FROM classes c ORDER BY c.id ASC`
      )
      .all();
    res.json(rows);
  });

  router.post('/classes', requireAuth, requirePermission('classes', 'create'), (req: AuthenticatedRequest, res) => {
    const { name, division, grade_level, arm, class_teacher_id, room_number, capacity } = req.body ?? {};
    if (typeof name !== 'string' || !name.trim() || !SCHOOL_DIVISIONS.includes(division)) {
      res.status(400).json({ error: 'Class name and valid division are required.' });
      return;
    }
    const teacher = class_teacher_id
      ? (db.prepare('SELECT id, full_name FROM staff WHERE id = ?').get(Number(class_teacher_id)) as { id: number; full_name: string } | undefined)
      : undefined;

    try {
      const result = db
        .prepare(
          `INSERT INTO classes (name, division, grade_level, arm, class_teacher_id, class_teacher_name, room_number, capacity, record_source)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'live')`
        )
        .run(
          name.trim(),
          division,
          typeof grade_level === 'string' && grade_level.trim() ? grade_level.trim() : name.trim(),
          typeof arm === 'string' && arm.trim() ? arm.trim() : 'A',
          teacher?.id ?? null,
          teacher?.full_name ?? 'Unassigned',
          typeof room_number === 'string' && room_number.trim() ? room_number.trim() : 'RM-101',
          Number(capacity) || 25
        );
      logActivity(req.user!.full_name, req.user!.effectiveRole, 'classes', 'Created Class', `Created class ${name.trim()} (${division}).`);
      res.status(201).json(db.prepare('SELECT * FROM classes WHERE id = ?').get(Number(result.lastInsertRowid)));
    } catch {
      res.status(409).json({ error: 'A class with that name already exists.' });
    }
  });

  router.put('/classes/:id', requireAuth, requirePermission('classes', 'update'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    if (!db.prepare('SELECT id FROM classes WHERE id = ?').get(id)) {
      res.status(404).json({ error: 'Class not found.' });
      return;
    }
    const { name, division, grade_level, arm, class_teacher_id, room_number, capacity } = req.body ?? {};
    const teacher = class_teacher_id
      ? (db.prepare('SELECT id, full_name FROM staff WHERE id = ?').get(Number(class_teacher_id)) as { id: number; full_name: string } | undefined)
      : undefined;
    db.prepare(
      `UPDATE classes SET name = ?, division = ?, grade_level = ?, arm = ?, class_teacher_id = ?, class_teacher_name = ?, room_number = ?, capacity = ? WHERE id = ?`
    ).run(
      String(name || '').trim(),
      division,
      String(grade_level || '').trim(),
      String(arm || '').trim(),
      teacher?.id ?? null,
      teacher?.full_name ?? 'Unassigned',
      String(room_number || '').trim(),
      Number(capacity) || 25,
      id
    );
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'classes', 'Updated Class', `Updated class ${String(name || '').trim()}.`);
    res.json(db.prepare('SELECT * FROM classes WHERE id = ?').get(id));
  });

  router.delete('/classes/:id', requireAuth, requirePermission('classes', 'delete'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM classes WHERE id = ?').run(id);
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'classes', 'Deleted Class', `Deleted class ID ${id}.`);
    res.json({ deleted: true });
  });

  router.get('/subjects', requireAuth, requirePermission('classes', 'read'), (_req, res) => {
    res.json(db.prepare('SELECT * FROM subjects ORDER BY division ASC, code ASC').all());
  });

  router.post('/subjects', requireAuth, requirePermission('classes', 'create'), (req: AuthenticatedRequest, res) => {
    const { code, title, division, department, weekly_periods, lead_teacher_name, is_core } = req.body ?? {};
    if (typeof code !== 'string' || !code.trim() || typeof title !== 'string' || !title.trim() || !SCHOOL_DIVISIONS.includes(division)) {
      res.status(400).json({ error: 'Subject code, title, and valid division are required.' });
      return;
    }
    try {
      const result = db
        .prepare(
          `INSERT INTO subjects (code, title, division, department, weekly_periods, lead_teacher_name, is_core, record_source)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'live')`
        )
        .run(
          code.trim().toUpperCase(),
          title.trim(),
          division,
          typeof department === 'string' && department.trim() ? department.trim() : 'General Studies',
          Number(weekly_periods) || 4,
          typeof lead_teacher_name === 'string' && lead_teacher_name.trim() ? lead_teacher_name.trim() : 'Assigned Faculty',
          is_core ? 1 : 0
        );
      logActivity(req.user!.full_name, req.user!.effectiveRole, 'classes', 'Added Subject', `Added subject ${code.trim().toUpperCase()} — ${title.trim()}.`);
      res.status(201).json(db.prepare('SELECT * FROM subjects WHERE id = ?').get(Number(result.lastInsertRowid)));
    } catch {
      res.status(409).json({ error: 'Subject code already exists.' });
    }
  });

  router.delete('/subjects/:id', requireAuth, requirePermission('classes', 'delete'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM subjects WHERE id = ?').run(id);
    res.json({ deleted: true });
  });

  router.get('/academic-terms', requireAuth, requirePermission('academics', 'read'), (_req, res) => {
    res.json(db.prepare('SELECT * FROM academic_terms ORDER BY id ASC').all());
  });

  router.post('/academic-terms', requireAuth, requirePermission('academics', 'create'), (req: AuthenticatedRequest, res) => {
    const { session_name, term_name, start_date, end_date } = req.body ?? {};
    if (typeof session_name !== 'string' || !session_name.trim() || !['First Term', 'Second Term', 'Third Term'].includes(term_name)) {
      res.status(400).json({ error: 'Valid academic session and term name are required.' });
      return;
    }
    const result = db
      .prepare(
        `INSERT INTO academic_terms (session_name, term_name, start_date, end_date, is_current, record_source)
         VALUES (?, ?, ?, ?, 0, 'live')`
      )
      .run(session_name.trim(), term_name, start_date || '2026-09-01', end_date || '2026-12-18');
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'academics', 'Added Term', `Added ${session_name.trim()} ${term_name}.`);
    res.status(201).json(db.prepare('SELECT * FROM academic_terms WHERE id = ?').get(Number(result.lastInsertRowid)));
  });

  router.put('/academic-terms/:id/activate', requireAuth, requirePermission('academics', 'update'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const term = db.prepare('SELECT * FROM academic_terms WHERE id = ?').get(id) as
      | { id: number; session_name: string; term_name: string }
      | undefined;
    if (!term) {
      res.status(404).json({ error: 'Term not found.' });
      return;
    }
    db.prepare('UPDATE academic_terms SET is_current = 0').run();
    db.prepare('UPDATE academic_terms SET is_current = 1 WHERE id = ?').run(id);
    db.prepare(`UPDATE school_settings SET current_session = ?, current_term = ?, updated_at = datetime('now') WHERE id = 1`).run(
      term.session_name,
      term.term_name
    );
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'academics', 'Activated Term', `Set active term to ${term.session_name} ${term.term_name}.`);
    res.json({ activated: true });
  });

  // =========================================================================
  // ATTENDANCE
  // =========================================================================
  router.get('/attendance', requireAuth, requirePermission('attendance', 'read'), (req, res) => {
    const classId = req.query.class_id ? Number(req.query.class_id) : null;
    const date = typeof req.query.date === 'string' ? req.query.date : null;

    let sql = `
      SELECT a.*, s.full_name as student_name, s.admission_no, c.name as class_name
      FROM attendance a
      JOIN students s ON s.id = a.student_id
      JOIN classes c ON c.id = a.class_id
      WHERE 1=1
    `;
    const params: (number | string)[] = [];
    if (classId) {
      sql += ' AND a.class_id = ?';
      params.push(classId);
    }
    if (date) {
      sql += ' AND a.attendance_date = ?';
      params.push(date);
    }
    sql += ' ORDER BY a.attendance_date DESC, s.full_name ASC';
    res.json(db.prepare(sql).all(...params));
  });

  router.post('/attendance/batch', requireAuth, requirePermission('attendance', 'create'), (req: AuthenticatedRequest, res) => {
    const { class_id, attendance_date, entries } = req.body ?? {};
    if (!class_id || typeof attendance_date !== 'string' || !Array.isArray(entries) || entries.length === 0) {
      res.status(400).json({ error: 'Class, attendance date, and student entries are required.' });
      return;
    }

    const upsert = db.prepare(`
      INSERT INTO attendance (student_id, class_id, attendance_date, status, remarks, recorded_by, record_source)
      VALUES (?, ?, ?, ?, ?, ?, 'live')
      ON CONFLICT(student_id, attendance_date) DO UPDATE SET
        status = excluded.status,
        remarks = excluded.remarks,
        recorded_by = excluded.recorded_by,
        record_source = 'live'
    `);

    for (const item of entries) {
      const validStatus = ['Present', 'Absent', 'Late', 'Excused'].includes(item.status) ? item.status : 'Present';
      upsert.run(
        Number(item.student_id),
        Number(class_id),
        attendance_date,
        validStatus,
        typeof item.remarks === 'string' ? item.remarks.trim() : '',
        req.user!.full_name
      );
    }

    logActivity(
      req.user!.full_name,
      req.user!.effectiveRole,
      'attendance',
      'Marked Roll Call',
      `Saved attendance for ${entries.length} students on ${attendance_date}.`
    );
    res.json({ saved: entries.length });
  });

  // =========================================================================
  // EXAMINATIONS & REPORT CARDS
  // =========================================================================
  router.get('/exams', requireAuth, requirePermission('exams', 'read'), (_req, res) => {
    const rows = db
      .prepare(
        `SELECT er.*, s.full_name as student_name, s.admission_no, s.division, c.name as class_name, sub.title as subject_title
         FROM exam_results er
         JOIN students s ON s.id = er.student_id
         JOIN classes c ON c.id = er.class_id
         JOIN subjects sub ON sub.id = er.subject_id
         ORDER BY er.id DESC`
      )
      .all();
    res.json(rows);
  });

  router.post('/exams', requireAuth, requirePermission('exams', 'create'), (req: AuthenticatedRequest, res) => {
    const { student_id, subject_id, term_name, session_name, ca1_score, ca2_score, exam_score, teacher_remark } = req.body ?? {};
    const student = db.prepare('SELECT id, full_name, division, class_id FROM students WHERE id = ?').get(Number(student_id)) as
      | { id: number; full_name: string; division: string; class_id: number | null }
      | undefined;

    if (!student || !student.class_id || !subject_id) {
      res.status(400).json({ error: 'Valid student (with assigned class) and subject are required.' });
      return;
    }

    const ca1 = Math.max(0, Math.min(20, Number(ca1_score) || 0));
    const ca2 = Math.max(0, Math.min(20, Number(ca2_score) || 0));
    const exam = Math.max(0, Math.min(60, Number(exam_score) || 0));
    const total = Math.round((ca1 + ca2 + exam) * 10) / 10;
    const grade = computeGradeForDivision(total, student.division);

    db.prepare(`
      INSERT INTO exam_results (
        student_id, class_id, subject_id, term_name, session_name,
        ca1_score, ca2_score, exam_score, total_score, grade, teacher_remark, record_source
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'live')
      ON CONFLICT(student_id, subject_id, term_name, session_name) DO UPDATE SET
        ca1_score = excluded.ca1_score,
        ca2_score = excluded.ca2_score,
        exam_score = excluded.exam_score,
        total_score = excluded.total_score,
        grade = excluded.grade,
        teacher_remark = excluded.teacher_remark,
        record_source = 'live'
    `).run(
      student.id,
      student.class_id,
      Number(subject_id),
      term_name || 'First Term',
      session_name || '2026/2027',
      ca1,
      ca2,
      exam,
      total,
      grade,
      typeof teacher_remark === 'string' ? teacher_remark.trim() : ''
    );

    logActivity(req.user!.full_name, req.user!.effectiveRole, 'exams', 'Recorded Score', `Saved exam score (${total}%, Grade ${grade}) for ${student.full_name}.`);
    res.status(201).json({ saved: true, total_score: total, grade });
  });

  router.delete('/exams/:id', requireAuth, requirePermission('exams', 'delete'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM exam_results WHERE id = ?').run(id);
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'exams', 'Deleted Score', `Removed exam result entry #${id}.`);
    res.json({ deleted: true });
  });

  router.get('/report-cards/:studentId', requireAuth, requirePermission('report-cards', 'read'), (req, res) => {
    const studentId = Number(req.params.studentId);
    const termName = typeof req.query.term === 'string' ? req.query.term : 'First Term';
    const sessionName = typeof req.query.session === 'string' ? req.query.session : '2026/2027';

    const student = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId) as
      | { id: number; class_id: number; full_name: string; admission_no: string; division: string; class_name: string; guardian_name: string; gender: string; photo_url: string }
      | undefined;

    if (!student) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    const rawSubjects = db
      .prepare(
        `SELECT er.*, sub.code as subject_code, sub.title as subject_title
         FROM exam_results er
         JOIN subjects sub ON sub.id = er.subject_id
         WHERE er.student_id = ? AND er.term_name = ? AND er.session_name = ?
         ORDER BY sub.title ASC`
      )
      .all(studentId, termName, sessionName) as Array<{
      id: number;
      subject_id: number;
      subject_code: string;
      subject_title: string;
      ca1_score: number;
      ca2_score: number;
      exam_score: number;
      total_score: number;
      grade: string;
      teacher_remark: string;
      principal_remark: string;
    }>;

    const subjects = rawSubjects.map((sub) => {
      const peerScores = db
        .prepare(
          `SELECT student_id, total_score FROM exam_results
           WHERE class_id = ? AND subject_id = ? AND term_name = ? AND session_name = ?
           ORDER BY total_score DESC`
        )
        .all(student.class_id, sub.subject_id, termName, sessionName) as Array<{ student_id: number; total_score: number }>;
      const pos = peerScores.findIndex((p) => p.student_id === studentId);
      return {
        ...sub,
        subject_position: pos >= 0 ? pos + 1 : 1,
      };
    });

    const totalPoints = subjects.reduce((sum, s) => sum + s.total_score, 0);
    const averageScore = subjects.length > 0 ? Math.round((totalPoints / subjects.length) * 10) / 10 : 0;

    // Class ranking
    const classRankings = db
      .prepare(
        `SELECT s.id as student_id, AVG(er.total_score) as avg_score
         FROM students s
         JOIN exam_results er ON er.student_id = s.id
         WHERE s.class_id = ? AND er.term_name = ? AND er.session_name = ?
         GROUP BY s.id
         ORDER BY avg_score DESC`
      )
      .all(student.class_id, termName, sessionName) as Array<{ student_id: number; avg_score: number }>;

    const rankIndex = classRankings.findIndex((r) => r.student_id === studentId);
    const attendanceSummary = db
      .prepare(
        `SELECT COUNT(*) as totalDays,
         SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) as daysPresent,
         SUM(CASE WHEN status = 'Late' THEN 1 ELSE 0 END) as daysLate,
         SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) as daysAbsent
         FROM attendance WHERE student_id = ?`
      )
      .get(studentId);

    const performanceHistory = db
      .prepare(
        `SELECT session_name, term_name, ROUND(AVG(total_score), 1) as avg_score, COUNT(*) as subjects_count
         FROM exam_results WHERE student_id = ?
         GROUP BY session_name, term_name
         ORDER BY session_name ASC, term_name ASC`
      )
      .all(studentId);

    const principalRemark =
      subjects.find((s) => s.principal_remark && s.principal_remark.trim())?.principal_remark ||
      (averageScore >= 80
        ? 'Distinguished performance across subjects. Keep setting an exemplary academic pace.'
        : averageScore >= 60
        ? 'Commendable term effort with strong steady progress.'
        : 'Requires structured revision support next term.');

    const settings = db.prepare('SELECT * FROM school_settings WHERE id = 1').get();

    res.json({
      student,
      termName,
      sessionName,
      subjects,
      averageScore,
      overallGrade: computeGradeForDivision(averageScore, student.division),
      classPosition: rankIndex >= 0 ? rankIndex + 1 : 1,
      classSize: Math.max(1, classRankings.length),
      principalRemark,
      performanceHistory,
      attendanceSummary,
      settings,
    });
  });

  // =========================================================================
  // FINANCE & SCHOOL FEES
  // =========================================================================
  router.get('/finance', requireAuth, requirePermission('finance', 'read'), (_req, res) => {
    res.json(db.prepare('SELECT * FROM fee_transactions ORDER BY transaction_date DESC, id DESC').all());
  });

  router.post('/finance', requireAuth, requirePermission('finance', 'create'), (req: AuthenticatedRequest, res) => {
    const {
      student_id,
      student_name,
      division,
      class_name,
      fee_category,
      term_name,
      session_name,
      amount_due,
      discount_amount,
      amount_paid,
      payment_method,
      transaction_date,
      notes,
    } = req.body ?? {};

    const due = Math.max(0, Number(amount_due) || 0);
    const discount = Math.max(0, Math.min(due, Number(discount_amount) || 0));
    const paid = Math.max(0, Number(amount_paid) || 0);
    const balance = Math.max(0, due - discount - paid);

    let resolvedName = typeof student_name === 'string' ? student_name.trim() : '';
    let resolvedDiv: SchoolDivision = SCHOOL_DIVISIONS.includes(division) ? division : 'Primary School';
    let resolvedClass = typeof class_name === 'string' ? class_name.trim() : 'General';

    if (student_id) {
      const stu = db.prepare('SELECT full_name, division, class_name FROM students WHERE id = ?').get(Number(student_id)) as
        | { full_name: string; division: SchoolDivision; class_name: string }
        | undefined;
      if (stu) {
        resolvedName = stu.full_name;
        resolvedDiv = stu.division;
        resolvedClass = stu.class_name;
      }
    }

    if (!resolvedName || due <= 0) {
      res.status(400).json({ error: 'Student name and positive fee amount are required.' });
      return;
    }

    const status = balance === 0 ? 'Paid' : paid > 0 ? 'Partial' : 'Outstanding';
    const receiptNo = `RCP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const result = db
      .prepare(
        `INSERT INTO fee_transactions (
          receipt_no, student_id, student_name, division, class_name, fee_category,
          term_name, session_name, amount_due, discount_amount, amount_paid, balance, payment_method,
          payment_status, transaction_date, notes, recorded_by, record_source
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'live')`
      )
      .run(
        receiptNo,
        student_id ? Number(student_id) : null,
        resolvedName,
        resolvedDiv,
        resolvedClass,
        typeof fee_category === 'string' && fee_category.trim() ? fee_category.trim() : 'Tuition Fee',
        term_name || 'First Term',
        session_name || '2026/2027',
        due,
        discount,
        paid,
        balance,
        payment_method || (paid > 0 ? 'Bank Transfer' : 'Pending'),
        status,
        transaction_date || new Date().toISOString().slice(0, 10),
        String(notes || '').trim(),
        req.user!.full_name
      );

    logActivity(req.user!.full_name, req.user!.effectiveRole, 'finance', 'Recorded Fee Entry', `Created ${receiptNo} for ${resolvedName} ($${paid} paid / $${due} due).`);
    res.status(201).json(db.prepare('SELECT * FROM fee_transactions WHERE id = ?').get(Number(result.lastInsertRowid)));
  });

  router.put('/finance/:id', requireAuth, requirePermission('finance', 'update'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM fee_transactions WHERE id = ?').get(id) as
      | { id: number; amount_due: number; discount_amount: number; student_name: string; receipt_no: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Transaction not found.' });
      return;
    }
    const { amount_paid, discount_amount, payment_method, notes } = req.body ?? {};
    const discount = discount_amount !== undefined ? Math.max(0, Math.min(existing.amount_due, Number(discount_amount) || 0)) : (existing.discount_amount || 0);
    const netDue = Math.max(0, existing.amount_due - discount);
    const paid = Math.max(0, Math.min(netDue, Number(amount_paid) || 0));
    const balance = Math.max(0, netDue - paid);
    const status = balance === 0 ? 'Paid' : paid > 0 ? 'Partial' : 'Outstanding';

    db.prepare(
      `UPDATE fee_transactions SET discount_amount = ?, amount_paid = ?, balance = ?, payment_method = ?, payment_status = ?, notes = COALESCE(?, notes) WHERE id = ?`
    ).run(discount, paid, balance, payment_method || 'Bank Transfer', status, typeof notes === 'string' ? notes.trim() : null, id);

    logActivity(req.user!.full_name, req.user!.effectiveRole, 'finance', 'Updated Payment', `Updated ${existing.receipt_no} for ${existing.student_name} (${status}).`);
    res.json(db.prepare('SELECT * FROM fee_transactions WHERE id = ?').get(id));
  });

  router.delete('/finance/:id', requireAuth, requirePermission('finance', 'delete'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM fee_transactions WHERE id = ?').run(id);
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'finance', 'Deleted Transaction', `Deleted fee record #${id}.`);
    res.json({ deleted: true });
  });

  // =========================================================================
  // ADMISSIONS
  // =========================================================================
  router.get('/admissions', requireAuth, requirePermission('admissions', 'read'), (_req, res) => {
    res.json(db.prepare('SELECT * FROM admissions ORDER BY id DESC').all());
  });

  router.post('/admissions', requireAuth, requirePermission('admissions', 'create'), (req: AuthenticatedRequest, res) => {
    const {
      applicant_name,
      gender,
      date_of_birth,
      applying_division,
      target_class,
      guardian_name,
      guardian_phone,
      guardian_email,
      previous_school,
      assessment_score,
      status,
      notes,
    } = req.body ?? {};

    if (typeof applicant_name !== 'string' || !applicant_name.trim() || !SCHOOL_DIVISIONS.includes(applying_division)) {
      res.status(400).json({ error: 'Applicant name and valid division are required.' });
      return;
    }

    const appNo = `ADM-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const result = db
      .prepare(
        `INSERT INTO admissions (
          application_no, applicant_name, gender, date_of_birth, applying_division, target_class,
          guardian_name, guardian_phone, guardian_email, previous_school, assessment_score,
          status, submitted_date, notes, record_source
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'live')`
      )
      .run(
        appNo,
        applicant_name.trim(),
        gender === 'Female' ? 'Female' : 'Male',
        date_of_birth || '2016-01-01',
        applying_division,
        target_class || applying_division,
        String(guardian_name || '').trim(),
        String(guardian_phone || '').trim(),
        String(guardian_email || '').trim().toLowerCase(),
        String(previous_school || '').trim(),
        assessment_score !== null && assessment_score !== undefined && assessment_score !== '' ? Number(assessment_score) : null,
        status || 'Submitted',
        new Date().toISOString().slice(0, 10),
        String(notes || '').trim()
      );

    logActivity(req.user!.full_name, req.user!.effectiveRole, 'admissions', 'Logged Application', `Created admission application ${appNo} for ${applicant_name.trim()}.`);
    res.status(201).json(db.prepare('SELECT * FROM admissions WHERE id = ?').get(Number(result.lastInsertRowid)));
  });

  router.put('/admissions/:id', requireAuth, requirePermission('admissions', 'update'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    if (!db.prepare('SELECT id FROM admissions WHERE id = ?').get(id)) {
      res.status(404).json({ error: 'Application not found.' });
      return;
    }
    const { status, assessment_score, target_class, notes } = req.body ?? {};
    db.prepare(`UPDATE admissions SET status = ?, assessment_score = ?, target_class = ?, notes = ? WHERE id = ?`).run(
      status || 'Under Review',
      assessment_score !== null && assessment_score !== undefined && assessment_score !== '' ? Number(assessment_score) : null,
      String(target_class || '').trim(),
      String(notes || '').trim(),
      id
    );
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'admissions', 'Updated Application', `Updated admission #${id} status to ${status}.`);
    res.json(db.prepare('SELECT * FROM admissions WHERE id = ?').get(id));
  });

  router.post('/admissions/:id/enroll', requireAuth, requirePermission('admissions', 'update'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const app = db.prepare('SELECT * FROM admissions WHERE id = ?').get(id) as
      | {
          id: number;
          applicant_name: string;
          gender: string;
          date_of_birth: string;
          applying_division: string;
          target_class: string;
          guardian_name: string;
          guardian_phone: string;
          status: string;
        }
      | undefined;

    if (!app) {
      res.status(404).json({ error: 'Application not found.' });
      return;
    }
    if (app.status === 'Enrolled') {
      res.status(409).json({ error: 'Applicant has already been enrolled.' });
      return;
    }

    const cls = db.prepare('SELECT id, name FROM classes WHERE division = ? LIMIT 1').get(app.applying_division) as
      | { id: number; name: string }
      | undefined;
    const admNo = generateNextAdmissionNo();
    const parts = app.applicant_name.trim().split(/\s+/);

    const stuRes = db
      .prepare(
        `INSERT INTO students (
          admission_no, full_name, first_name, middle_name, surname, gender, date_of_birth, division, class_id, class_name,
          guardian_name, guardian_phone, status, enrollment_date, address, record_source
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?, '', 'live')`
      )
      .run(
        admNo,
        app.applicant_name,
        parts[0] || '',
        parts.length > 2 ? parts.slice(1, -1).join(' ') : '',
        parts.length > 1 ? parts[parts.length - 1] : '',
        app.gender,
        app.date_of_birth,
        app.applying_division,
        cls?.id ?? null,
        cls?.name ?? app.target_class,
        app.guardian_name,
        app.guardian_phone,
        new Date().toISOString().slice(0, 10)
      );

    db.prepare(`UPDATE admissions SET status = 'Enrolled' WHERE id = ?`).run(id);
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'admissions', 'Enrolled Applicant', `Enrolled ${app.applicant_name} as student ${admNo}.`);
    res.status(201).json({
      enrolled: true,
      student: db.prepare('SELECT * FROM students WHERE id = ?').get(Number(stuRes.lastInsertRowid)),
    });
  });

  router.delete('/admissions/:id', requireAuth, requirePermission('admissions', 'delete'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM admissions WHERE id = ?').run(id);
    res.json({ deleted: true });
  });

  // =========================================================================
  // LIBRARY MANAGEMENT
  // =========================================================================
  router.get('/library/books', requireAuth, requirePermission('library', 'read'), (_req, res) => {
    res.json(db.prepare('SELECT * FROM library_books ORDER BY id DESC').all());
  });

  router.post('/library/books', requireAuth, requirePermission('library', 'create'), (req: AuthenticatedRequest, res) => {
    const { isbn, title, author, category, division_level, shelf_location, total_copies } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim() || typeof author !== 'string' || !author.trim()) {
      res.status(400).json({ error: 'Book title and author are required.' });
      return;
    }
    const copies = Math.max(1, Number(total_copies) || 1);
    const isbnCode = typeof isbn === 'string' && isbn.trim() ? isbn.trim() : `978-${Math.floor(100000000 + Math.random() * 900000000)}`;
    try {
      const result = db
        .prepare(
          `INSERT INTO library_books (isbn, title, author, category, division_level, shelf_location, total_copies, available_copies, record_source)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'live')`
        )
        .run(
          isbnCode,
          title.trim(),
          author.trim(),
          category || 'General Reference',
          division_level || 'All Divisions',
          shelf_location || 'Main Rack',
          copies,
          copies
        );
      logActivity(req.user!.full_name, req.user!.effectiveRole, 'library', 'Cataloged Book', `Added "${title.trim()}" (${copies} copies) to library.`);
      res.status(201).json(db.prepare('SELECT * FROM library_books WHERE id = ?').get(Number(result.lastInsertRowid)));
    } catch {
      res.status(409).json({ error: 'A book with that ISBN already exists.' });
    }
  });

  router.delete('/library/books/:id', requireAuth, requirePermission('library', 'delete'), (req: AuthenticatedRequest, res) => {
    db.prepare('DELETE FROM library_books WHERE id = ?').run(Number(req.params.id));
    res.json({ deleted: true });
  });

  router.get('/library/loans', requireAuth, requirePermission('library', 'read'), (_req, res) => {
    const rows = db
      .prepare(
        `SELECT l.*, b.title as book_title
         FROM library_loans l
         JOIN library_books b ON b.id = l.book_id
         ORDER BY l.id DESC`
      )
      .all();
    res.json(rows);
  });

  router.post('/library/loans', requireAuth, requirePermission('library', 'create'), (req: AuthenticatedRequest, res) => {
    const { book_id, borrower_name, borrower_type, borrower_ref, due_date } = req.body ?? {};
    const book = db.prepare('SELECT id, title, available_copies FROM library_books WHERE id = ?').get(Number(book_id)) as
      | { id: number; title: string; available_copies: number }
      | undefined;

    if (!book || book.available_copies <= 0) {
      res.status(400).json({ error: 'Selected book is unavailable for checkout.' });
      return;
    }
    if (typeof borrower_name !== 'string' || !borrower_name.trim()) {
      res.status(400).json({ error: 'Borrower name is required.' });
      return;
    }

    const issueDate = new Date().toISOString().slice(0, 10);
    const result = db
      .prepare(
        `INSERT INTO library_loans (book_id, borrower_name, borrower_type, borrower_ref, issue_date, due_date, status, record_source)
         VALUES (?, ?, ?, ?, ?, ?, 'Borrowed', 'live')`
      )
      .run(
        book.id,
        borrower_name.trim(),
        borrower_type === 'Staff' ? 'Staff' : 'Student',
        String(borrower_ref || 'ID-REF').trim(),
        issueDate,
        due_date || issueDate
      );

    db.prepare('UPDATE library_books SET available_copies = available_copies - 1 WHERE id = ?').run(book.id);
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'library', 'Issued Book', `Checked out "${book.title}" to ${borrower_name.trim()}.`);
    res.status(201).json(db.prepare('SELECT * FROM library_loans WHERE id = ?').get(Number(result.lastInsertRowid)));
  });

  router.put('/library/loans/:id/return', requireAuth, requirePermission('library', 'update'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const loan = db.prepare('SELECT * FROM library_loans WHERE id = ?').get(id) as
      | { id: number; book_id: number; status: string; borrower_name: string }
      | undefined;
    if (!loan || loan.status === 'Returned') {
      res.status(400).json({ error: 'Loan record not found or already returned.' });
      return;
    }
    const returnDate = new Date().toISOString().slice(0, 10);
    db.prepare(`UPDATE library_loans SET status = 'Returned', return_date = ? WHERE id = ?`).run(returnDate, id);
    db.prepare('UPDATE library_books SET available_copies = MIN(total_copies, available_copies + 1) WHERE id = ?').run(loan.book_id);
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'library', 'Returned Book', `Processed library book return from ${loan.borrower_name}.`);
    res.json({ returned: true });
  });

  // =========================================================================
  // TRANSPORT MANAGEMENT
  // =========================================================================
  router.get('/transport', requireAuth, requirePermission('transport', 'read'), (_req, res) => {
    res.json(db.prepare('SELECT * FROM transport_routes ORDER BY id ASC').all());
  });

  router.post('/transport', requireAuth, requirePermission('transport', 'create'), (req: AuthenticatedRequest, res) => {
    const {
      route_code,
      route_name,
      bus_number,
      driver_name,
      driver_phone,
      attendant_name,
      pickup_schedule,
      dropoff_schedule,
      capacity,
      assigned_students,
      monthly_fee,
      status,
    } = req.body ?? {};

    if (typeof route_name !== 'string' || !route_name.trim() || typeof driver_name !== 'string' || !driver_name.trim()) {
      res.status(400).json({ error: 'Route name and driver name are required.' });
      return;
    }
    const code = typeof route_code === 'string' && route_code.trim() ? route_code.trim().toUpperCase() : `RTE-${Math.floor(10 + Math.random() * 89)}`;
    try {
      const result = db
        .prepare(
          `INSERT INTO transport_routes (
            route_code, route_name, bus_number, driver_name, driver_phone, attendant_name,
            pickup_schedule, dropoff_schedule, capacity, assigned_students, monthly_fee, status, record_source
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'live')`
        )
        .run(
          code,
          route_name.trim(),
          String(bus_number || 'RTIS-BUS-NEW').trim(),
          driver_name.trim(),
          String(driver_phone || '').trim(),
          String(attendant_name || '').trim(),
          String(pickup_schedule || '06:45 AM').trim(),
          String(dropoff_schedule || '03:30 PM').trim(),
          Number(capacity) || 30,
          Number(assigned_students) || 0,
          Number(monthly_fee) || 150,
          status === 'Maintenance' ? 'Maintenance' : 'Active'
        );
      logActivity(req.user!.full_name, req.user!.effectiveRole, 'transport', 'Added Route', `Added transport route ${code} — ${route_name.trim()}.`);
      res.status(201).json(db.prepare('SELECT * FROM transport_routes WHERE id = ?').get(Number(result.lastInsertRowid)));
    } catch {
      res.status(409).json({ error: 'Route code already exists.' });
    }
  });

  router.put('/transport/:id', requireAuth, requirePermission('transport', 'update'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    if (!db.prepare('SELECT id FROM transport_routes WHERE id = ?').get(id)) {
      res.status(404).json({ error: 'Route not found.' });
      return;
    }
    const { route_name, bus_number, driver_name, driver_phone, pickup_schedule, dropoff_schedule, capacity, assigned_students, monthly_fee, status } = req.body ?? {};
    db.prepare(
      `UPDATE transport_routes SET route_name = ?, bus_number = ?, driver_name = ?, driver_phone = ?,
       pickup_schedule = ?, dropoff_schedule = ?, capacity = ?, assigned_students = ?, monthly_fee = ?, status = ? WHERE id = ?`
    ).run(
      String(route_name || '').trim(),
      String(bus_number || '').trim(),
      String(driver_name || '').trim(),
      String(driver_phone || '').trim(),
      String(pickup_schedule || '').trim(),
      String(dropoff_schedule || '').trim(),
      Number(capacity) || 30,
      Number(assigned_students) || 0,
      Number(monthly_fee) || 0,
      status === 'Maintenance' ? 'Maintenance' : 'Active',
      id
    );
    res.json(db.prepare('SELECT * FROM transport_routes WHERE id = ?').get(id));
  });

  router.delete('/transport/:id', requireAuth, requirePermission('transport', 'delete'), (req: AuthenticatedRequest, res) => {
    db.prepare('DELETE FROM transport_routes WHERE id = ?').run(Number(req.params.id));
    res.json({ deleted: true });
  });

  // =========================================================================
  // PARENTS & GUARDIANS
  // =========================================================================
  router.get('/parents', requireAuth, requirePermission('parents', 'read'), (_req, res) => {
    const rows = db
      .prepare(
        `SELECT p.*, (SELECT GROUP_CONCAT(s.full_name, ', ') FROM students s WHERE s.guardian_id = p.id) as linked_students
         FROM parents p ORDER BY p.id DESC`
      )
      .all();
    res.json(rows);
  });

  router.post('/parents', requireAuth, requirePermission('parents', 'create'), (req: AuthenticatedRequest, res) => {
    const { full_name, relationship, email, phone, occupation, address, emergency_contact } = req.body ?? {};
    if (typeof full_name !== 'string' || !full_name.trim() || typeof phone !== 'string' || !phone.trim()) {
      res.status(400).json({ error: 'Guardian full name and phone number are required.' });
      return;
    }
    const result = db
      .prepare(
        `INSERT INTO parents (full_name, relationship, email, phone, occupation, address, emergency_contact, record_source)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'live')`
      )
      .run(
        full_name.trim(),
        ['Father', 'Mother', 'Guardian'].includes(relationship) ? relationship : 'Guardian',
        String(email || '').trim().toLowerCase(),
        phone.trim(),
        String(occupation || '').trim(),
        String(address || '').trim(),
        String(emergency_contact || phone).trim()
      );
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'parents', 'Added Guardian', `Registered guardian ${full_name.trim()}.`);
    res.status(201).json(db.prepare('SELECT * FROM parents WHERE id = ?').get(Number(result.lastInsertRowid)));
  });

  router.put('/parents/:id', requireAuth, requirePermission('parents', 'update'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    if (!db.prepare('SELECT id FROM parents WHERE id = ?').get(id)) {
      res.status(404).json({ error: 'Guardian not found.' });
      return;
    }
    const { full_name, relationship, email, phone, occupation, address, emergency_contact } = req.body ?? {};
    db.prepare(
      `UPDATE parents SET full_name = ?, relationship = ?, email = ?, phone = ?, occupation = ?, address = ?, emergency_contact = ? WHERE id = ?`
    ).run(
      String(full_name || '').trim(),
      relationship || 'Guardian',
      String(email || '').trim().toLowerCase(),
      String(phone || '').trim(),
      String(occupation || '').trim(),
      String(address || '').trim(),
      String(emergency_contact || '').trim(),
      id
    );
    res.json(db.prepare('SELECT * FROM parents WHERE id = ?').get(id));
  });

  router.delete('/parents/:id', requireAuth, requirePermission('parents', 'delete'), (req: AuthenticatedRequest, res) => {
    db.prepare('DELETE FROM parents WHERE id = ?').run(Number(req.params.id));
    res.json({ deleted: true });
  });

  // =========================================================================
  // ANNOUNCEMENTS & MESSAGING
  // =========================================================================
  router.get('/announcements', requireAuth, requirePermission('announcements', 'read'), (_req, res) => {
    res.json(db.prepare('SELECT * FROM announcements ORDER BY published_at DESC, id DESC').all());
  });

  router.post('/announcements', requireAuth, requirePermission('announcements', 'create'), (req: AuthenticatedRequest, res) => {
    const { title, message, audience, priority, is_public } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim() || typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Announcement title and message are required.' });
      return;
    }
    const result = db
      .prepare(
        `INSERT INTO announcements (title, message, audience, priority, is_public, author_name, author_role, record_source)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'live')`
      )
      .run(
        title.trim(),
        message.trim(),
        audience || 'All School',
        ['Standard', 'Important', 'Urgent'].includes(priority) ? priority : 'Standard',
        is_public ? 1 : 0,
        req.user!.full_name,
        req.user!.effectiveRole
      );
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'announcements', 'Published Notice', `Published "${title.trim()}" to ${audience || 'All School'}.`);
    res.status(201).json(db.prepare('SELECT * FROM announcements WHERE id = ?').get(Number(result.lastInsertRowid)));
  });

  router.delete('/announcements/:id', requireAuth, requirePermission('announcements', 'delete'), (req: AuthenticatedRequest, res) => {
    db.prepare('DELETE FROM announcements WHERE id = ?').run(Number(req.params.id));
    res.json({ deleted: true });
  });

  router.get('/messages', requireAuth, requirePermission('announcements', 'read'), (_req, res) => {
    res.json(db.prepare('SELECT * FROM direct_messages ORDER BY sent_at DESC, id DESC').all());
  });

  router.post('/messages', requireAuth, requirePermission('announcements', 'create'), (req: AuthenticatedRequest, res) => {
    const { recipient_group, subject, body } = req.body ?? {};
    if (typeof subject !== 'string' || !subject.trim() || typeof body !== 'string' || !body.trim()) {
      res.status(400).json({ error: 'Subject and message body are required.' });
      return;
    }
    const result = db
      .prepare(
        `INSERT INTO direct_messages (sender_name, sender_role, recipient_group, subject, body, record_source)
         VALUES (?, ?, ?, ?, ?, 'live')`
      )
      .run(req.user!.full_name, req.user!.effectiveRole, String(recipient_group || 'All Staff').trim(), subject.trim(), body.trim());
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'announcements', 'Sent Message', `Sent message "${subject.trim()}" to ${recipient_group || 'All Staff'}.`);
    res.status(201).json(db.prepare('SELECT * FROM direct_messages WHERE id = ?').get(Number(result.lastInsertRowid)));
  });

  // =========================================================================
  // WEBSITE CONTENT MANAGEMENT
  // =========================================================================
  router.get('/website', requireAuth, requirePermission('website', 'read'), (_req, res) => {
    res.json(db.prepare('SELECT * FROM website_content ORDER BY id ASC').all());
  });

  router.put('/website/:id', requireAuth, requirePermission('website', 'update'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    if (!db.prepare('SELECT id FROM website_content WHERE id = ?').get(id)) {
      res.status(404).json({ error: 'Website section not found.' });
      return;
    }
    const { headline, body_text, cta_label, is_published } = req.body ?? {};
    db.prepare(
      `UPDATE website_content SET headline = ?, body_text = ?, cta_label = ?, is_published = ?, updated_at = datetime('now'), updated_by = ? WHERE id = ?`
    ).run(
      String(headline || '').trim(),
      String(body_text || '').trim(),
      String(cta_label || '').trim(),
      is_published ? 1 : 0,
      req.user!.full_name,
      id
    );
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'website', 'Updated Portal Content', `Updated public website section #${id}.`);
    res.json(db.prepare('SELECT * FROM website_content WHERE id = ?').get(id));
  });

  // =========================================================================
  // E-LEARNING & DIGITAL CLASSROOM
  // =========================================================================
  router.get('/elearning', requireAuth, requirePermission('elearning', 'read'), (_req, res) => {
    res.json(db.prepare('SELECT * FROM elearning_resources ORDER BY id DESC').all());
  });

  router.post('/elearning', requireAuth, requirePermission('elearning', 'create'), (req: AuthenticatedRequest, res) => {
    const {
      course_code,
      title,
      division,
      subject_title,
      resource_type,
      instructor_name,
      due_date,
      summary,
      status,
      enrolled_count,
    } = req.body ?? {};

    if (typeof title !== 'string' || title.trim().length < 3 || !SCHOOL_DIVISIONS.includes(division)) {
      res.status(400).json({ error: 'Module title and valid school division are required.' });
      return;
    }

    const code =
      typeof course_code === 'string' && course_code.trim()
        ? course_code.trim().toUpperCase()
        : `EL-${Math.floor(100 + Math.random() * 900)}`;

    try {
      const result = db
        .prepare(
          `INSERT INTO elearning_resources (
            course_code, title, division, subject_title, resource_type, instructor_name,
            due_date, summary, status, enrolled_count, record_source
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'live')`
        )
        .run(
          code,
          title.trim(),
          division,
          String(subject_title || 'General Studies').trim(),
          ['Lesson Module', 'Video Lecture', 'Assignment', 'Quiz Bank'].includes(resource_type)
            ? resource_type
            : 'Lesson Module',
          String(instructor_name || req.user!.full_name).trim(),
          String(due_date || '').trim(),
          String(summary || '').trim(),
          status === 'Draft' ? 'Draft' : 'Published',
          Number(enrolled_count) || 24
        );

      logActivity(
        req.user!.full_name,
        req.user!.effectiveRole,
        'elearning',
        'Published E-Learning Module',
        `Added ${code} — ${title.trim()} (${division}).`
      );
      res.status(201).json(
        db.prepare('SELECT * FROM elearning_resources WHERE id = ?').get(Number(result.lastInsertRowid))
      );
    } catch {
      res.status(409).json({ error: 'Course code already exists.' });
    }
  });

  router.put('/elearning/:id', requireAuth, requirePermission('elearning', 'update'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    if (!db.prepare('SELECT id FROM elearning_resources WHERE id = ?').get(id)) {
      res.status(404).json({ error: 'E-learning module not found.' });
      return;
    }
    const { title, division, subject_title, resource_type, due_date, summary, status } = req.body ?? {};
    db.prepare(
      `UPDATE elearning_resources SET title = ?, division = ?, subject_title = ?, resource_type = ?,
       due_date = ?, summary = ?, status = ? WHERE id = ?`
    ).run(
      String(title || '').trim(),
      SCHOOL_DIVISIONS.includes(division) ? division : 'Primary School',
      String(subject_title || '').trim(),
      String(resource_type || 'Lesson Module').trim(),
      String(due_date || '').trim(),
      String(summary || '').trim(),
      status === 'Draft' ? 'Draft' : 'Published',
      id
    );
    res.json(db.prepare('SELECT * FROM elearning_resources WHERE id = ?').get(id));
  });

  router.delete('/elearning/:id', requireAuth, requirePermission('elearning', 'delete'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM elearning_resources WHERE id = ?').run(id);
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'elearning', 'Removed Module', `Removed e-learning resource #${id}.`);
    res.json({ deleted: true });
  });

  // =========================================================================
  // SCHOOL SETTINGS, USER ROLES & PERMISSIONS, DEMO CONTROLS
  // =========================================================================
  router.get('/settings', requireAuth, (req: AuthenticatedRequest, res) => {
    const role = req.user!.effectiveRole;
    if (!hasPermission(role, 'settings', 'read') && !hasPermission(role, 'roles', 'read')) {
      res.status(403).json({ error: 'Access denied to settings or roles.' });
      return;
    }
    res.json({
      settings: db.prepare('SELECT * FROM school_settings WHERE id = 1').get(),
      rbacMatrix: RBAC_MATRIX,
    });
  });

  router.put('/settings', requireAuth, requirePermission('settings', 'update'), (req: AuthenticatedRequest, res) => {
    const {
      motto,
      address,
      email,
      phone,
      current_session,
      current_term,
      currency_symbol,
      pass_mark,
      logo_url,
      banner_url,
      sms_sender_id,
      email_sender_name,
      paystack_enabled,
      bank_account_details,
    } = req.body ?? {};
    const current = db.prepare('SELECT logo_url, banner_url FROM school_settings WHERE id = 1').get() as {
      logo_url: string;
      banner_url: string;
    };
    const nextLogo =
      typeof logo_url === 'string' && (logo_url.startsWith('/api/uploads/') || logo_url.startsWith('/src/assets/'))
        ? logo_url.trim()
        : current.logo_url;
    const nextBanner =
      typeof banner_url === 'string' && (banner_url.startsWith('/api/uploads/') || banner_url.startsWith('/src/assets/'))
        ? banner_url.trim()
        : current.banner_url;

    db.prepare(
      `UPDATE school_settings SET school_name = 'ROYAL TALENTED INTERNATIONAL SCHOOL', motto = ?, address = ?, email = ?, phone = ?,
       current_session = ?, current_term = ?, currency_symbol = ?, pass_mark = ?, logo_url = ?, banner_url = ?,
       sms_sender_id = ?, email_sender_name = ?, paystack_enabled = ?, bank_account_details = ?, updated_at = datetime('now') WHERE id = 1`
    ).run(
      String(motto || '').trim(),
      String(address || '').trim(),
      String(email || '').trim(),
      String(phone || '').trim(),
      String(current_session || '2026/2027').trim(),
      String(current_term || 'First Term').trim(),
      String(currency_symbol || '$').trim(),
      Number(pass_mark) || 50,
      nextLogo,
      nextBanner,
      String(sms_sender_id || 'ROYAL-TALENT').trim(),
      String(email_sender_name || 'Royal Talented Registry').trim(),
      paystack_enabled === false || paystack_enabled === 0 ? 0 : 1,
      String(bank_account_details || '').trim()
    );
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'settings', 'Updated Configuration', 'Saved institutional configuration settings.');
    res.json(db.prepare('SELECT * FROM school_settings WHERE id = 1').get());
  });

  router.get('/users', requireAuth, (req: AuthenticatedRequest, res) => {
    const role = req.user!.effectiveRole;
    if (!hasPermission(role, 'settings', 'read') && !hasPermission(role, 'roles', 'read')) {
      res.status(403).json({ error: 'Access denied to user accounts.' });
      return;
    }
    res.json(
      db
        .prepare(
          `SELECT id, full_name, email, COALESCE(username, '') as username, role, department,
                  linked_parent_id, linked_student_id, is_active, last_login_at, created_at
           FROM users ORDER BY id ASC`
        )
        .all()
    );
  });

  router.post('/users', requireAuth, (req: AuthenticatedRequest, res) => {
    const callerRole = req.user!.effectiveRole;
    if (!hasPermission(callerRole, 'settings', 'create') && !hasPermission(callerRole, 'roles', 'create')) {
      res.status(403).json({ error: 'Access denied to provision user accounts.' });
      return;
    }
    const { full_name, email, username, role, department, linked_parent_id, linked_student_id, password } = req.body ?? {};
    if (
      typeof full_name !== 'string' ||
      full_name.trim().length < 2 ||
      typeof email !== 'string' ||
      !isValidEmail(email.trim()) ||
      !ADMIN_ROLES.includes(role) ||
      typeof password !== 'string' ||
      password.length < 8
    ) {
      res.status(400).json({ error: 'Valid name, email, role, and 8+ character password are required.' });
      return;
    }

    if (role === 'Super Administrator' && req.user!.effectiveRole !== 'Super Administrator') {
      res.status(403).json({ error: 'Only a Super Administrator can create another Super Administrator.' });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanUsername =
      typeof username === 'string' && username.trim().length >= 3
        ? username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '')
        : cleanEmail.split('@')[0].replace(/[^a-z0-9._-]/g, '');

    const { hash, salt } = hashPassword(password);
    try {
      const result = db
        .prepare(
          `INSERT INTO users (full_name, email, username, role, department, linked_parent_id, linked_student_id, password_hash, salt, is_active)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
        )
        .run(
          full_name.trim(),
          cleanEmail,
          cleanUsername,
          role,
          typeof department === 'string' && department.trim() ? department.trim() : role,
          linked_parent_id ? Number(linked_parent_id) : null,
          linked_student_id ? Number(linked_student_id) : null,
          hash,
          salt
        );

      logActivity(req.user!.full_name, req.user!.effectiveRole, 'roles', 'Provisioned Account', `Created ${role} login (${cleanUsername}) for ${full_name.trim()}.`);
      res.status(201).json(
        db
          .prepare(
            `SELECT id, full_name, email, COALESCE(username, '') as username, role, department,
                    linked_parent_id, linked_student_id, is_active, last_login_at, created_at
             FROM users WHERE id = ?`
          )
          .get(Number(result.lastInsertRowid))
      );
    } catch {
      res.status(409).json({ error: 'An account with this email or username already exists.' });
    }
  });

  router.put('/users/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const callerRole = req.user!.effectiveRole;
    if (!hasPermission(callerRole, 'settings', 'update') && !hasPermission(callerRole, 'roles', 'update')) {
      res.status(403).json({ error: 'Access denied to update user accounts.' });
      return;
    }
    const id = Number(req.params.id);
    const target = db
      .prepare('SELECT id, role, full_name, email, username, department, linked_parent_id, linked_student_id, is_active FROM users WHERE id = ?')
      .get(id) as
      | {
          id: number;
          role: AdminRole;
          full_name: string;
          email: string;
          username: string | null;
          department: string;
          linked_parent_id: number | null;
          linked_student_id: number | null;
          is_active: number;
        }
      | undefined;
    if (!target) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }
    if (target.role === 'Super Administrator' && req.user!.effectiveRole !== 'Super Administrator') {
      res.status(403).json({ error: 'Only a Super Administrator can modify a Super Administrator account.' });
      return;
    }

    const { full_name, email, username, role, department, linked_parent_id, linked_student_id, is_active } = req.body ?? {};
    const nextRole = ADMIN_ROLES.includes(role) ? role : target.role;
    if (nextRole === 'Super Administrator' && req.user!.effectiveRole !== 'Super Administrator') {
      res.status(403).json({ error: 'Only a Super Administrator can assign the Super Administrator role.' });
      return;
    }

    const nextName =
      typeof full_name === 'string' && full_name.trim().length >= 2 ? full_name.trim() : target.full_name;
    const nextEmail =
      typeof email === 'string' && isValidEmail(email.trim()) ? email.trim().toLowerCase() : target.email;
    const nextUsername =
      typeof username === 'string' && username.trim().length >= 3
        ? username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '')
        : target.username || nextEmail.split('@')[0];
    const nextDept =
      typeof department === 'string' && department.trim() ? department.trim() : target.department || nextRole;
    const nextParentId = linked_parent_id !== undefined ? (linked_parent_id ? Number(linked_parent_id) : null) : target.linked_parent_id;
    const nextStudentId = linked_student_id !== undefined ? (linked_student_id ? Number(linked_student_id) : null) : target.linked_student_id;
    const nextActive = is_active !== undefined ? (is_active ? 1 : 0) : target.is_active;

    if (id === req.user!.uid && nextActive === 0) {
      res.status(400).json({ error: 'You cannot deactivate your own active administrator account.' });
      return;
    }

    try {
      db.prepare(
        `UPDATE users SET full_name = ?, email = ?, username = ?, role = ?, department = ?,
         linked_parent_id = ?, linked_student_id = ?, is_active = ? WHERE id = ?`
      ).run(nextName, nextEmail, nextUsername, nextRole, nextDept, nextParentId, nextStudentId, nextActive, id);
    } catch {
      res.status(409).json({ error: 'Email or username is already assigned to another user.' });
      return;
    }

    // Revoke active sessions if account is deactivated or role changed
    if (nextActive === 0 || nextRole !== target.role) {
      revokeUserSessions(id);
    }

    logActivity(
      req.user!.full_name,
      req.user!.effectiveRole,
      'roles',
      'Updated Account',
      `Updated ${nextName} (${nextRole}, ${nextActive ? 'Active' : 'Deactivated'}).`
    );
    res.json(
      db
        .prepare(
          `SELECT id, full_name, email, COALESCE(username, '') as username, role, department,
                  linked_parent_id, linked_student_id, is_active, last_login_at, created_at
           FROM users WHERE id = ?`
        )
        .get(id)
    );
  });

  router.post('/users/:id/reset-password', requireAuth, (req: AuthenticatedRequest, res) => {
    const callerRole = req.user!.effectiveRole;
    if (!hasPermission(callerRole, 'settings', 'update') && !hasPermission(callerRole, 'roles', 'update')) {
      res.status(403).json({ error: 'Access denied to reset user passwords.' });
      return;
    }
    const id = Number(req.params.id);
    const target = db.prepare('SELECT id, role, full_name FROM users WHERE id = ?').get(id) as
      | { id: number; role: AdminRole; full_name: string }
      | undefined;
    if (!target) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }
    if (target.role === 'Super Administrator' && req.user!.effectiveRole !== 'Super Administrator') {
      res.status(403).json({ error: 'Only a Super Administrator can reset a Super Administrator password.' });
      return;
    }

    const { new_password } = req.body ?? {};
    if (typeof new_password !== 'string' || new_password.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }

    const { hash, salt } = hashPassword(new_password);
    db.prepare(`UPDATE users SET password_hash = ?, salt = ? WHERE id = ?`).run(hash, salt, id);
    db.prepare(
      `UPDATE password_reset_requests SET status = 'Completed', resolved_at = datetime('now')
       WHERE user_id = ? AND status IN ('Pending', 'Code Issued')`
    ).run(id);
    revokeUserSessions(id);

    logActivity(req.user!.full_name, req.user!.effectiveRole, 'roles', 'Admin Password Reset', `Reset password and rotated sessions for ${target.full_name}.`);
    res.json({ updated: true });
  });

  router.get('/password-resets', requireAuth, (req: AuthenticatedRequest, res) => {
    const role = req.user!.effectiveRole;
    if (!hasPermission(role, 'settings', 'read') && !hasPermission(role, 'roles', 'read')) {
      res.status(403).json({ error: 'Access denied to password reset queue.' });
      return;
    }
    const rows = db
      .prepare(
        `SELECT r.id, r.user_id, u.full_name, u.email, COALESCE(u.username, '') as username, u.role,
                r.requested_identifier, r.status, r.expires_at, r.issued_by, r.created_at, r.resolved_at
         FROM password_reset_requests r
         JOIN users u ON u.id = r.user_id
         ORDER BY r.id DESC LIMIT 25`
      )
      .all();
    res.json(rows);
  });

  router.post('/password-resets/:id/issue-code', requireAuth, (req: AuthenticatedRequest, res) => {
    const callerRole = req.user!.effectiveRole;
    if (!hasPermission(callerRole, 'settings', 'update') && !hasPermission(callerRole, 'roles', 'update')) {
      res.status(403).json({ error: 'Access denied to issue password reset codes.' });
      return;
    }
    const reqId = Number(req.params.id);
    const row = db
      .prepare(
        `SELECT r.id, r.user_id, u.full_name, u.email, u.role
         FROM password_reset_requests r
         JOIN users u ON u.id = r.user_id
         WHERE r.id = ?`
      )
      .get(reqId) as
      | { id: number; user_id: number; full_name: string; email: string; role: AdminRole }
      | undefined;

    if (!row) {
      res.status(404).json({ error: 'Password reset request not found.' });
      return;
    }
    if (row.role === 'Super Administrator' && req.user!.effectiveRole !== 'Super Administrator') {
      res.status(403).json({ error: 'Only a Super Administrator can issue reset codes for a Super Administrator.' });
      return;
    }

    const oneTimeCode = crypto.randomBytes(4).toString('hex').toUpperCase();
    const { hash, salt } = hashPassword(oneTimeCode);
    const expiresAt = Date.now() + 1000 * 60 * 30; // 30 minutes

    db.prepare(
      `UPDATE password_reset_requests
       SET status = 'Code Issued', reset_code_hash = ?, reset_code_salt = ?, expires_at = ?, issued_by = ?
       WHERE id = ?`
    ).run(hash, salt, expiresAt, req.user!.full_name, reqId);

    logActivity(
      req.user!.full_name,
      req.user!.effectiveRole,
      'roles',
      'Issued Reset Code',
      `Issued 30-minute one-time reset code for ${row.full_name}.`
    );

    res.json({
      issued: true,
      oneTimeCode,
      expiresAt,
      targetName: row.full_name,
      targetEmail: row.email,
    });
  });

  router.put('/password-resets/:id/dismiss', requireAuth, (req: AuthenticatedRequest, res) => {
    const callerRole = req.user!.effectiveRole;
    if (!hasPermission(callerRole, 'settings', 'update') && !hasPermission(callerRole, 'roles', 'update')) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    const reqId = Number(req.params.id);
    db.prepare(
      `UPDATE password_reset_requests SET status = 'Dismissed', resolved_at = datetime('now') WHERE id = ?`
    ).run(reqId);
    res.json({ dismissed: true });
  });

  router.post('/demo/clear', requireAuth, requirePermission('settings', 'delete'), (req: AuthenticatedRequest, res) => {
    db.exec(`
      DELETE FROM elearning_submissions WHERE record_source = 'demo';
      DELETE FROM elearning_resources WHERE record_source = 'demo';
      DELETE FROM vehicle_maintenance WHERE record_source = 'demo';
      DELETE FROM expenses WHERE record_source = 'demo';
      DELETE FROM staff_reviews WHERE record_source = 'demo';
      DELETE FROM staff_payroll WHERE record_source = 'demo';
      DELETE FROM staff_leaves WHERE record_source = 'demo';
      DELETE FROM staff_attendance WHERE record_source = 'demo';
      DELETE FROM academic_events WHERE record_source = 'demo';
      DELETE FROM timetables WHERE record_source = 'demo';
      DELETE FROM direct_messages WHERE record_source = 'demo';
      DELETE FROM announcements WHERE record_source = 'demo';
      DELETE FROM library_loans WHERE record_source = 'demo';
      DELETE FROM library_books WHERE record_source = 'demo';
      DELETE FROM transport_routes WHERE record_source = 'demo';
      DELETE FROM admissions WHERE record_source = 'demo';
      DELETE FROM fee_transactions WHERE record_source = 'demo';
      DELETE FROM exam_results WHERE record_source = 'demo';
      DELETE FROM attendance WHERE record_source = 'demo';
      DELETE FROM students WHERE record_source = 'demo';
      DELETE FROM subjects WHERE record_source = 'demo';
      DELETE FROM classes WHERE record_source = 'demo';
      DELETE FROM parents WHERE record_source = 'demo';
      DELETE FROM staff WHERE record_source = 'demo';
      DELETE FROM academic_terms WHERE record_source = 'demo';
    `);
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'settings', 'Cleared Demo Data', 'Removed all demonstration sample records while preserving live records.');
    res.json({ cleared: true });
  });

  router.post('/demo/reset', requireAuth, requirePermission('settings', 'delete'), (req: AuthenticatedRequest, res) => {
    seedDemoData(true);
    ensureElearningSeed();
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'settings', 'Restored Demo Data', 'Restored demonstration sample dataset alongside live records.');
    res.json({ reset: true });
  });

  registerExtraRoutes(router);

  return router;
}
