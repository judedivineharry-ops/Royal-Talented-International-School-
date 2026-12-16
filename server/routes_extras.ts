import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type express from 'express';
import { SCHOOL_DIVISIONS } from '../src/types/school.ts';
import { requireAuth, requirePermission } from './auth.ts';
import type { AuthenticatedRequest } from './auth.ts';
import { db, logActivity, UPLOADS_DIR } from './db.ts';
import { hasPermission } from './rbac.ts';

const ALLOWED_IMAGE_MIME: Record<string, 'jpg' | 'png' | 'webp'> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function verifyImageMagicBytes(buf: Buffer, ext: 'jpg' | 'png' | 'webp'): boolean {
  if (buf.length < 12) return false;
  if (ext === 'jpg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (ext === 'png') {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (ext === 'webp') {
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

export function computeGradeForDivision(total: number, division?: string): string {
  if (division) {
    const rule = db
      .prepare(
        `SELECT grade_letter FROM grading_rules
         WHERE division = ? AND ? >= min_score AND ? <= max_score
         ORDER BY min_score DESC LIMIT 1`
      )
      .get(division, total, total) as { grade_letter: string } | undefined;
    if (rule) return rule.grade_letter;
  }
  if (total >= 85) return 'A+';
  if (total >= 75) return 'A';
  if (total >= 65) return 'B';
  if (total >= 55) return 'C';
  if (total >= 50) return 'D';
  return 'F';
}

export function registerExtraRoutes(router: express.Router): void {
  // =========================================================================
  // SECURE FILE UPLOADS (Photos, School Logo, Campus Gallery)
  // =========================================================================
  router.post('/uploads', requireAuth, (req: AuthenticatedRequest, res) => {
    const role = req.user!.effectiveRole;
    if (role === 'Parent') {
      res.status(403).json({ error: 'Upload permission is restricted to authorized school users.' });
      return;
    }

    const { dataUrl } = req.body ?? {};
    if (typeof dataUrl !== 'string') {
      res.status(400).json({ error: 'Valid image data payload is required.' });
      return;
    }

    const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
    if (!match) {
      res.status(400).json({ error: 'Only JPEG, PNG, and WEBP image uploads are permitted.' });
      return;
    }

    const mime = match[1].toLowerCase();
    const ext = ALLOWED_IMAGE_MIME[mime];
    if (!ext) {
      res.status(400).json({ error: 'Unsupported image format.' });
      return;
    }

    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
      res.status(400).json({ error: 'Image size must be under 2 MB.' });
      return;
    }

    if (!verifyImageMagicBytes(buffer, ext)) {
      res.status(400).json({ error: 'Uploaded file signature does not match declared image type.' });
      return;
    }

    const filename = `${crypto.randomUUID()}.${ext}`;
    const baseDir = path.resolve(UPLOADS_DIR);
    const targetPath = path.resolve(baseDir, filename);
    if (!targetPath.startsWith(baseDir + path.sep)) {
      res.status(400).json({ error: 'Invalid upload destination.' });
      return;
    }

    fs.writeFileSync(targetPath, buffer);
    res.status(201).json({ url: `/api/uploads/${filename}`, size: buffer.length });
  });

  router.get('/uploads/:filename', (req, res) => {
    const raw = String(req.params.filename || '');
    if (!/^[a-f0-9-]+\.(jpg|png|webp)$/i.test(raw)) {
      res.status(400).json({ error: 'Invalid file identifier.' });
      return;
    }

    const baseDir = path.resolve(UPLOADS_DIR);
    const targetPath = path.resolve(baseDir, raw);
    if (!targetPath.startsWith(baseDir + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(targetPath);
  });

  // =========================================================================
  // DEDICATED PARENT & STUDENT PORTALS (STRICT OWNERSHIP ENFORCEMENT)
  // =========================================================================
  router.get(
    '/portal/parent',
    requireAuth,
    requirePermission('parent-portal', 'read'),
    (req: AuthenticatedRequest, res) => {
      const user = req.user!;
      let parentRow: Record<string, unknown> | undefined;

      if (user.linked_parent_id) {
        parentRow = db.prepare('SELECT * FROM parents WHERE id = ?').get(user.linked_parent_id) as
          | Record<string, unknown>
          | undefined;
      }
      if (!parentRow) {
        parentRow = db
          .prepare('SELECT * FROM parents WHERE LOWER(email) = ? LIMIT 1')
          .get(user.email.toLowerCase()) as Record<string, unknown> | undefined;
      }
      if (!parentRow && user.actualRole === 'Super Administrator') {
        parentRow = db.prepare('SELECT * FROM parents ORDER BY id ASC LIMIT 1').get() as
          | Record<string, unknown>
          | undefined;
      }

      const settings = db.prepare('SELECT * FROM school_settings WHERE id = 1').get() as {
        current_session: string;
        current_term: string;
      };
      const announcements = db
        .prepare(
          `SELECT * FROM announcements
           WHERE audience IN ('All School', 'Parents') OR is_public = 1
           ORDER BY published_at DESC LIMIT 12`
        )
        .all();
      const messages = db
        .prepare(
          `SELECT * FROM direct_messages
           WHERE recipient_group IN ('All School', 'Parents', 'Parents & Guardians', 'Parents of Absent Students')
              OR LOWER(recipient_group) LIKE '%parent%'
           ORDER BY sent_at DESC LIMIT 10`
        )
        .all();

      if (!parentRow) {
        res.json({ parent: null, children: [], announcements, messages, settings });
        return;
      }

      const parentId = Number(parentRow.id);
      const childStudents = db
        .prepare('SELECT * FROM students WHERE guardian_id = ? ORDER BY id ASC')
        .all(parentId) as Array<{ id: number; class_id: number | null }>;

      const children = childStudents.map((stu) => {
        const attRows = db
          .prepare(
            `SELECT a.*, c.name as class_name
             FROM attendance a
             LEFT JOIN classes c ON c.id = a.class_id
             WHERE a.student_id = ?
             ORDER BY a.attendance_date DESC LIMIT 20`
          )
          .all(stu.id) as Array<{ status: string }>;

        const totalDays = attRows.length;
        const daysPresent = attRows.filter((a) => a.status === 'Present').length;
        const daysLate = attRows.filter((a) => a.status === 'Late').length;
        const daysAbsent = attRows.filter((a) => a.status === 'Absent').length;
        const attendanceRate =
          totalDays > 0 ? Math.round(((daysPresent + daysLate) / totalDays) * 1000) / 10 : 100;

        const results = db
          .prepare(
            `SELECT er.*, sub.title as subject_title, c.name as class_name
             FROM exam_results er
             JOIN subjects sub ON sub.id = er.subject_id
             JOIN classes c ON c.id = er.class_id
             WHERE er.student_id = ?
             ORDER BY er.session_name DESC, er.term_name ASC, sub.title ASC`
          )
          .all(stu.id);

        const fees = db
          .prepare(
            `SELECT * FROM fee_transactions
             WHERE student_id = ?
             ORDER BY transaction_date DESC, id DESC`
          )
          .all(stu.id);

        const timetable = stu.class_id
          ? db
              .prepare(
                `SELECT t.*, c.name as class_name, c.division
                 FROM timetables t
                 JOIN classes c ON c.id = t.class_id
                 WHERE t.class_id = ?
                 ORDER BY CASE t.day_of_week
                   WHEN 'Monday' THEN 1 WHEN 'Tuesday' THEN 2 WHEN 'Wednesday' THEN 3
                   WHEN 'Thursday' THEN 4 ELSE 5 END, t.period_time ASC`
              )
              .all(stu.class_id)
          : [];

        return {
          student: stu,
          attendanceSummary: { totalDays, daysPresent, daysLate, daysAbsent, attendanceRate },
          recentAttendance: attRows.slice(0, 10),
          results,
          fees,
          timetable,
        };
      });

      res.json({ parent: parentRow, children, announcements, messages, settings });
    }
  );

  router.get(
    '/portal/student',
    requireAuth,
    requirePermission('student-portal', 'read'),
    (req: AuthenticatedRequest, res) => {
      const user = req.user!;
      let stuRow: (Record<string, unknown> & { id: number; division: string; class_id: number | null; admission_no: string }) | undefined;

      if (user.linked_student_id) {
        stuRow = db.prepare('SELECT * FROM students WHERE id = ?').get(user.linked_student_id) as typeof stuRow;
      }
      if (!stuRow && user.username) {
        stuRow = db
          .prepare('SELECT * FROM students WHERE LOWER(admission_no) = ? LIMIT 1')
          .get(user.username.toLowerCase()) as typeof stuRow;
      }
      if (!stuRow && user.actualRole === 'Super Administrator') {
        stuRow = db.prepare('SELECT * FROM students ORDER BY id DESC LIMIT 1').get() as typeof stuRow;
      }

      const settings = db.prepare('SELECT * FROM school_settings WHERE id = 1').get();
      const announcements = db
        .prepare(
          `SELECT * FROM announcements
           WHERE audience IN ('All School', 'Students') OR is_public = 1
           ORDER BY published_at DESC LIMIT 12`
        )
        .all();

      if (!stuRow) {
        res.json({
          student: null,
          attendanceSummary: { totalDays: 0, daysPresent: 0, daysLate: 0, daysAbsent: 0, attendanceRate: 0 },
          attendanceLog: [],
          results: [],
          timetable: [],
          fees: [],
          elearning: [],
          submissions: [],
          libraryLoans: [],
          announcements,
          settings,
        });
        return;
      }

      const attendanceLog = db
        .prepare(
          `SELECT a.*, c.name as class_name FROM attendance a
           LEFT JOIN classes c ON c.id = a.class_id
           WHERE a.student_id = ? ORDER BY a.attendance_date DESC LIMIT 30`
        )
        .all(stuRow.id) as Array<{ status: string }>;

      const totalDays = attendanceLog.length;
      const daysPresent = attendanceLog.filter((a) => a.status === 'Present').length;
      const daysLate = attendanceLog.filter((a) => a.status === 'Late').length;
      const daysAbsent = attendanceLog.filter((a) => a.status === 'Absent').length;
      const attendanceRate =
        totalDays > 0 ? Math.round(((daysPresent + daysLate) / totalDays) * 1000) / 10 : 100;

      const results = db
        .prepare(
          `SELECT er.*, sub.title as subject_title, c.name as class_name
           FROM exam_results er
           JOIN subjects sub ON sub.id = er.subject_id
           JOIN classes c ON c.id = er.class_id
           WHERE er.student_id = ?
           ORDER BY er.session_name DESC, er.term_name ASC, sub.title ASC`
        )
        .all(stuRow.id);

      const timetable = stuRow.class_id
        ? db
            .prepare(
              `SELECT t.*, c.name as class_name, c.division
               FROM timetables t
               JOIN classes c ON c.id = t.class_id
               WHERE t.class_id = ?
               ORDER BY CASE t.day_of_week
                 WHEN 'Monday' THEN 1 WHEN 'Tuesday' THEN 2 WHEN 'Wednesday' THEN 3
                 WHEN 'Thursday' THEN 4 ELSE 5 END, t.period_time ASC`
            )
            .all(stuRow.class_id)
        : [];

      const fees = db
        .prepare(`SELECT * FROM fee_transactions WHERE student_id = ? ORDER BY transaction_date DESC`)
        .all(stuRow.id);

      const elearning = db
        .prepare(
          `SELECT * FROM elearning_resources
           WHERE status = 'Published' AND division = ?
           ORDER BY id DESC`
        )
        .all(stuRow.division);

      const submissions = db
        .prepare(
          `SELECT sub.*, res.title as resource_title
           FROM elearning_submissions sub
           JOIN elearning_resources res ON res.id = sub.resource_id
           WHERE sub.student_id = ?
           ORDER BY sub.submitted_at DESC`
        )
        .all(stuRow.id);

      const libraryLoans = db
        .prepare(
          `SELECT l.*, b.title as book_title
           FROM library_loans l
           JOIN library_books b ON b.id = l.book_id
           WHERE l.borrower_ref = ?
           ORDER BY l.issue_date DESC`
        )
        .all(stuRow.admission_no);

      res.json({
        student: stuRow,
        attendanceSummary: { totalDays, daysPresent, daysLate, daysAbsent, attendanceRate },
        attendanceLog,
        results,
        timetable,
        fees,
        elearning,
        submissions,
        libraryLoans,
        announcements,
        settings,
      });
    }
  );

  // =========================================================================
  // STUDENT ACADEMIC HISTORY, ARCHIVE/PROMOTE/TRANSFER/WITHDRAW & BATCH PROMOTE
  // =========================================================================
  router.get('/students/:id/history', requireAuth, requirePermission('students', 'read'), (req, res) => {
    const id = Number(req.params.id);
    res.json(
      db.prepare('SELECT * FROM student_history WHERE student_id = ? ORDER BY id DESC').all(id)
    );
  });

  router.post('/students/:id/action', requireAuth, requirePermission('students', 'update'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const stu = db.prepare('SELECT * FROM students WHERE id = ?').get(id) as
      | {
          id: number;
          full_name: string;
          admission_no: string;
          division: string;
          class_name: string;
          academic_session: string;
          term_name: string;
        }
      | undefined;

    if (!stu) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    const { action, target_division, target_class_id, session_name, term_name, notes } = req.body ?? {};
    const sess = typeof session_name === 'string' && session_name.trim() ? session_name.trim() : stu.academic_session || '2026/2027';
    const term = typeof term_name === 'string' && term_name.trim() ? term_name.trim() : stu.term_name || 'First Term';

    if (action === 'promote' || action === 'transfer') {
      const nextDiv = SCHOOL_DIVISIONS.includes(target_division) ? target_division : stu.division;
      const cls = target_class_id
        ? (db.prepare('SELECT id, name FROM classes WHERE id = ?').get(Number(target_class_id)) as
            | { id: number; name: string }
            | undefined)
        : undefined;
      const nextStatus = action === 'transfer' ? 'Transferred' : 'Active';

      db.prepare(
        `UPDATE students SET division = ?, class_id = ?, class_name = ?, academic_session = ?, term_name = ?, status = ?
         WHERE id = ?`
      ).run(nextDiv, cls?.id ?? null, cls?.name ?? stu.class_name, sess, term, nextStatus, id);

      db.prepare(
        `INSERT INTO student_history (student_id, session_name, term_name, division, class_name, event_type, notes, recorded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        sess,
        term,
        nextDiv,
        cls?.name ?? stu.class_name,
        action === 'promote' ? 'Promoted' : 'Transferred',
        typeof notes === 'string' && notes.trim()
          ? notes.trim()
          : `${action === 'promote' ? 'Promoted' : 'Transferred'} from ${stu.class_name} to ${cls?.name ?? nextDiv}.`,
        req.user!.full_name
      );

      logActivity(
        req.user!.full_name,
        req.user!.effectiveRole,
        'students',
        action === 'promote' ? 'Promoted Student' : 'Transferred Student',
        `${stu.full_name} (${stu.admission_no}) -> ${cls?.name ?? nextDiv}.`
      );
      res.json(db.prepare('SELECT * FROM students WHERE id = ?').get(id));
      return;
    }

    if (action === 'withdraw' || action === 'archive' || action === 'restore') {
      const nextStatus =
        action === 'withdraw' ? 'Withdrawn' : action === 'archive' ? 'Archived' : 'Active';
      const archivedAt = action === 'archive' ? new Date().toISOString() : null;
      db.prepare(`UPDATE students SET status = ?, archived_at = ? WHERE id = ?`).run(
        nextStatus,
        archivedAt,
        id
      );

      db.prepare(
        `INSERT INTO student_history (student_id, session_name, term_name, division, class_name, event_type, notes, recorded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        sess,
        term,
        stu.division,
        stu.class_name,
        nextStatus,
        typeof notes === 'string' && notes.trim()
          ? notes.trim()
          : `Student status updated to ${nextStatus}.`,
        req.user!.full_name
      );

      logActivity(
        req.user!.full_name,
        req.user!.effectiveRole,
        'students',
        `Student ${nextStatus}`,
        `Changed status for ${stu.full_name} (${stu.admission_no}) to ${nextStatus}.`
      );
      res.json(db.prepare('SELECT * FROM students WHERE id = ?').get(id));
      return;
    }

    res.status(400).json({ error: 'Unsupported student lifecycle action.' });
  });

  router.post('/students/promote-batch', requireAuth, requirePermission('academics', 'update'), (req: AuthenticatedRequest, res) => {
    const { student_ids, target_class_id, session_name, term_name } = req.body ?? {};
    if (!Array.isArray(student_ids) || student_ids.length === 0 || !target_class_id) {
      res.status(400).json({ error: 'Select students and a target class for promotion.' });
      return;
    }
    const cls = db.prepare('SELECT id, name, division FROM classes WHERE id = ?').get(Number(target_class_id)) as
      | { id: number; name: string; division: string }
      | undefined;
    if (!cls) {
      res.status(404).json({ error: 'Target class not found.' });
      return;
    }

    const sess = typeof session_name === 'string' && session_name.trim() ? session_name.trim() : '2026/2027';
    const term = typeof term_name === 'string' && term_name.trim() ? term_name.trim() : 'First Term';

    let updatedCount = 0;
    for (const rawId of student_ids) {
      const sid = Number(rawId);
      const stu = db.prepare('SELECT id, class_name FROM students WHERE id = ?').get(sid) as
        | { id: number; class_name: string }
        | undefined;
      if (!stu) continue;
      db.prepare(
        `UPDATE students SET division = ?, class_id = ?, class_name = ?, academic_session = ?, term_name = ?, status = 'Active' WHERE id = ?`
      ).run(cls.division, cls.id, cls.name, sess, term, sid);
      db.prepare(
        `INSERT INTO student_history (student_id, session_name, term_name, division, class_name, event_type, notes, recorded_by)
         VALUES (?, ?, ?, ?, ?, 'Batch Promotion', ?, ?)`
      ).run(sid, sess, term, cls.division, cls.name, `Promoted from ${stu.class_name} to ${cls.name}.`, req.user!.full_name);
      updatedCount += 1;
    }

    logActivity(req.user!.full_name, req.user!.effectiveRole, 'academics', 'Batch Promotion', `Promoted ${updatedCount} students into ${cls.name}.`);
    res.json({ promoted: updatedCount, targetClass: cls.name });
  });

  // =========================================================================
  // STAFF ATTENDANCE, LEAVES, PAYROLL & PERFORMANCE REVIEWS
  // =========================================================================
  router.get('/staff-attendance', requireAuth, requirePermission('staff', 'read'), (req, res) => {
    const date = typeof req.query.date === 'string' ? req.query.date : null;
    let sql = `
      SELECT sa.*, st.full_name as staff_name, st.staff_no, st.department
      FROM staff_attendance sa
      JOIN staff st ON st.id = sa.staff_id
      WHERE 1=1
    `;
    const params: string[] = [];
    if (date) {
      sql += ' AND sa.attendance_date = ?';
      params.push(date);
    }
    sql += ' ORDER BY sa.attendance_date DESC, st.full_name ASC';
    res.json(db.prepare(sql).all(...params));
  });

  router.post('/staff-attendance', requireAuth, requirePermission('staff', 'create'), (req: AuthenticatedRequest, res) => {
    const { attendance_date, entries } = req.body ?? {};
    if (typeof attendance_date !== 'string' || !Array.isArray(entries) || entries.length === 0) {
      res.status(400).json({ error: 'Date and staff entries are required.' });
      return;
    }
    const upsert = db.prepare(`
      INSERT INTO staff_attendance (staff_id, attendance_date, status, check_in_time, remarks, recorded_by, record_source)
      VALUES (?, ?, ?, ?, ?, ?, 'live')
      ON CONFLICT(staff_id, attendance_date) DO UPDATE SET
        status = excluded.status,
        check_in_time = excluded.check_in_time,
        remarks = excluded.remarks,
        recorded_by = excluded.recorded_by,
        record_source = 'live'
    `);
    for (const item of entries) {
      const st = ['Present', 'Absent', 'Late', 'On Leave'].includes(item.status) ? item.status : 'Present';
      upsert.run(
        Number(item.staff_id),
        attendance_date,
        st,
        String(item.check_in_time || '07:45 AM').trim(),
        String(item.remarks || '').trim(),
        req.user!.full_name
      );
    }
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'staff', 'Staff Attendance', `Recorded staff roll call for ${entries.length} personnel on ${attendance_date}.`);
    res.json({ saved: entries.length });
  });

  router.get('/staff-leaves', requireAuth, requirePermission('staff', 'read'), (_req, res) => {
    res.json(
      db
        .prepare(
          `SELECT sl.*, st.full_name as staff_name, st.department
           FROM staff_leaves sl
           JOIN staff st ON st.id = sl.staff_id
           ORDER BY sl.id DESC`
        )
        .all()
    );
  });

  router.post('/staff-leaves', requireAuth, requirePermission('staff', 'create'), (req: AuthenticatedRequest, res) => {
    const { staff_id, leave_type, start_date, end_date, reason } = req.body ?? {};
    if (!staff_id || typeof leave_type !== 'string' || !start_date || !end_date) {
      res.status(400).json({ error: 'Staff member, leave type, and date range are required.' });
      return;
    }
    const result = db
      .prepare(
        `INSERT INTO staff_leaves (staff_id, leave_type, start_date, end_date, reason, status, record_source)
         VALUES (?, ?, ?, ?, ?, 'Pending', 'live')`
      )
      .run(Number(staff_id), leave_type.trim(), start_date, end_date, String(reason || '').trim());
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'staff', 'Logged Leave Request', `Submitted ${leave_type.trim()} request.`);
    res.status(201).json(db.prepare('SELECT * FROM staff_leaves WHERE id = ?').get(Number(result.lastInsertRowid)));
  });

  router.put('/staff-leaves/:id', requireAuth, requirePermission('staff', 'update'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const { status } = req.body ?? {};
    if (!['Pending', 'Approved', 'Declined'].includes(status)) {
      res.status(400).json({ error: 'Invalid leave decision.' });
      return;
    }
    db.prepare(`UPDATE staff_leaves SET status = ?, approved_by = ? WHERE id = ?`).run(status, req.user!.full_name, id);
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'staff', 'Leave Decision', `Marked staff leave #${id} as ${status}.`);
    res.json(db.prepare('SELECT * FROM staff_leaves WHERE id = ?').get(id));
  });

  router.get('/staff-payroll', requireAuth, requirePermission('staff', 'read'), (_req, res) => {
    res.json(
      db
        .prepare(
          `SELECT sp.*, st.full_name as staff_name, st.staff_no, st.role_title
           FROM staff_payroll sp
           JOIN staff st ON st.id = sp.staff_id
           ORDER BY sp.pay_month DESC, sp.id DESC`
        )
        .all()
    );
  });

  router.post('/staff-payroll', requireAuth, requirePermission('staff', 'create'), (req: AuthenticatedRequest, res) => {
    const { staff_id, pay_month, basic_salary, allowances, deductions, payment_status } = req.body ?? {};
    if (!staff_id || !pay_month) {
      res.status(400).json({ error: 'Staff member and payroll month are required.' });
      return;
    }
    const basic = Math.max(0, Number(basic_salary) || 0);
    const allow = Math.max(0, Number(allowances) || 0);
    const ded = Math.max(0, Number(deductions) || 0);
    const net = Math.max(0, basic + allow - ded);
    const status = payment_status === 'Pending' ? 'Pending' : 'Paid';
    const paidDate = status === 'Paid' ? new Date().toISOString().slice(0, 10) : '';

    const result = db
      .prepare(
        `INSERT INTO staff_payroll (
          staff_id, pay_month, basic_salary, allowances, deductions, net_pay, payment_status, paid_date, recorded_by, record_source
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'live')`
      )
      .run(Number(staff_id), String(pay_month), basic, allow, ded, net, status, paidDate, req.user!.full_name);

    logActivity(req.user!.full_name, req.user!.effectiveRole, 'staff', 'Processed Payroll', `Created payroll entry for ${pay_month} ($${net} net).`);
    res.status(201).json(db.prepare('SELECT * FROM staff_payroll WHERE id = ?').get(Number(result.lastInsertRowid)));
  });

  router.put('/staff-payroll/:id', requireAuth, requirePermission('staff', 'update'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const { payment_status } = req.body ?? {};
    const status = payment_status === 'Pending' ? 'Pending' : 'Paid';
    const paidDate = status === 'Paid' ? new Date().toISOString().slice(0, 10) : '';
    db.prepare(`UPDATE staff_payroll SET payment_status = ?, paid_date = ? WHERE id = ?`).run(status, paidDate, id);
    res.json(db.prepare('SELECT * FROM staff_payroll WHERE id = ?').get(id));
  });

  router.get('/staff-reviews', requireAuth, requirePermission('staff', 'read'), (_req, res) => {
    res.json(
      db
        .prepare(
          `SELECT sr.*, st.full_name as staff_name
           FROM staff_reviews sr
           JOIN staff st ON st.id = sr.staff_id
           ORDER BY sr.id DESC`
        )
        .all()
    );
  });

  router.post('/staff-reviews', requireAuth, requirePermission('staff', 'create'), (req: AuthenticatedRequest, res) => {
    const { staff_id, review_period, rating, strengths, goals } = req.body ?? {};
    if (!staff_id || !review_period) {
      res.status(400).json({ error: 'Staff member and review period are required.' });
      return;
    }
    const clampedRating = Math.max(1, Math.min(5, Number(rating) || 4));
    const result = db
      .prepare(
        `INSERT INTO staff_reviews (staff_id, review_period, rating, strengths, goals, reviewer_name, review_date, record_source)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'live')`
      )
      .run(
        Number(staff_id),
        String(review_period).trim(),
        clampedRating,
        String(strengths || '').trim(),
        String(goals || '').trim(),
        req.user!.full_name,
        new Date().toISOString().slice(0, 10)
      );
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'staff', 'Performance Review', `Logged ${clampedRating}/5 review for staff #${staff_id}.`);
    res.status(201).json(db.prepare('SELECT * FROM staff_reviews WHERE id = ?').get(Number(result.lastInsertRowid)));
  });

  // =========================================================================
  // TIMETABLES, ACADEMIC CALENDAR & GRADING SCALES
  // =========================================================================
  router.get('/timetables', requireAuth, requirePermission('academics', 'read'), (req, res) => {
    const classId = req.query.class_id ? Number(req.query.class_id) : null;
    let sql = `
      SELECT t.*, c.name as class_name, c.division
      FROM timetables t
      JOIN classes c ON c.id = t.class_id
      WHERE 1=1
    `;
    const params: number[] = [];
    if (classId) {
      sql += ' AND t.class_id = ?';
      params.push(classId);
    }
    sql += ` ORDER BY CASE t.day_of_week
      WHEN 'Monday' THEN 1 WHEN 'Tuesday' THEN 2 WHEN 'Wednesday' THEN 3
      WHEN 'Thursday' THEN 4 ELSE 5 END, t.period_time ASC`;
    res.json(db.prepare(sql).all(...params));
  });

  router.post('/timetables', requireAuth, requirePermission('academics', 'create'), (req: AuthenticatedRequest, res) => {
    const { class_id, day_of_week, period_time, subject_id, subject_title, teacher_name, room } = req.body ?? {};
    if (!class_id || !day_of_week || !period_time || !subject_title) {
      res.status(400).json({ error: 'Class, weekday, period time, and subject are required.' });
      return;
    }
    const result = db
      .prepare(
        `INSERT INTO timetables (class_id, day_of_week, period_time, subject_id, subject_title, teacher_name, room, record_source)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'live')`
      )
      .run(
        Number(class_id),
        String(day_of_week),
        String(period_time).trim(),
        subject_id ? Number(subject_id) : null,
        String(subject_title).trim(),
        String(teacher_name || 'Assigned Faculty').trim(),
        String(room || '').trim()
      );
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'academics', 'Updated Timetable', `Added ${day_of_week} ${period_time} (${subject_title}).`);
    res.status(201).json(db.prepare('SELECT * FROM timetables WHERE id = ?').get(Number(result.lastInsertRowid)));
  });

  router.delete('/timetables/:id', requireAuth, requirePermission('academics', 'delete'), (req, res) => {
    db.prepare('DELETE FROM timetables WHERE id = ?').run(Number(req.params.id));
    res.json({ deleted: true });
  });

  router.get('/academic-events', requireAuth, requirePermission('academics', 'read'), (_req, res) => {
    res.json(db.prepare('SELECT * FROM academic_events ORDER BY start_date ASC').all());
  });

  router.post('/academic-events', requireAuth, requirePermission('academics', 'create'), (req: AuthenticatedRequest, res) => {
    const { title, category, division_scope, start_date, end_date, description } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim() || !start_date) {
      res.status(400).json({ error: 'Event title and start date are required.' });
      return;
    }
    const result = db
      .prepare(
        `INSERT INTO academic_events (title, category, division_scope, start_date, end_date, description, record_source)
         VALUES (?, ?, ?, ?, ?, ?, 'live')`
      )
      .run(
        title.trim(),
        String(category || 'PTA & Governance'),
        String(division_scope || 'All Divisions'),
        start_date,
        end_date || start_date,
        String(description || '').trim()
      );
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'academics', 'Added Calendar Event', `Scheduled "${title.trim()}" on ${start_date}.`);
    res.status(201).json(db.prepare('SELECT * FROM academic_events WHERE id = ?').get(Number(result.lastInsertRowid)));
  });

  router.delete('/academic-events/:id', requireAuth, requirePermission('academics', 'delete'), (req, res) => {
    db.prepare('DELETE FROM academic_events WHERE id = ?').run(Number(req.params.id));
    res.json({ deleted: true });
  });

  router.get('/grading-rules', requireAuth, (req: AuthenticatedRequest, res) => {
    const role = req.user!.effectiveRole;
    if (!hasPermission(role, 'exams', 'read') && !hasPermission(role, 'settings', 'read')) {
      res.status(403).json({ error: 'Access denied to grading rules.' });
      return;
    }
    res.json(db.prepare('SELECT * FROM grading_rules ORDER BY division ASC, min_score DESC').all());
  });

  router.put('/grading-rules', requireAuth, (req: AuthenticatedRequest, res) => {
    const role = req.user!.effectiveRole;
    if (!hasPermission(role, 'exams', 'update') && !hasPermission(role, 'settings', 'update')) {
      res.status(403).json({ error: 'Access denied to modify grading rules.' });
      return;
    }
    const { division, rules } = req.body ?? {};
    if (!SCHOOL_DIVISIONS.includes(division) || !Array.isArray(rules) || rules.length === 0) {
      res.status(400).json({ error: 'Valid school division and grading rules array required.' });
      return;
    }

    const upsert = db.prepare(`
      INSERT INTO grading_rules (division, grade_letter, min_score, max_score, remark, gpa_point)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(division, grade_letter) DO UPDATE SET
        min_score = excluded.min_score,
        max_score = excluded.max_score,
        remark = excluded.remark,
        gpa_point = excluded.gpa_point
    `);
    for (const r of rules) {
      if (!r.grade_letter) continue;
      upsert.run(
        division,
        String(r.grade_letter).trim().toUpperCase(),
        Number(r.min_score) || 0,
        Number(r.max_score) || 100,
        String(r.remark || '').trim(),
        Number(r.gpa_point) || 0
      );
    }
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'exams', 'Updated Grading Scale', `Updated ${division} grading configuration.`);
    res.json(db.prepare('SELECT * FROM grading_rules WHERE division = ? ORDER BY min_score DESC').all(division));
  });

  // =========================================================================
  // ATTENDANCE REPORTS & ABSENT PARENT ALERTS
  // =========================================================================
  router.get('/attendance/monthly', requireAuth, requirePermission('attendance', 'read'), (req, res) => {
    const month = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month) ? req.query.month : '2026-12';
    const classId = req.query.class_id ? Number(req.query.class_id) : null;

    let sql = `
      SELECT s.id as student_id, s.admission_no, s.full_name as student_name, s.class_name, s.division,
             COUNT(a.id) as total_days,
             SUM(CASE WHEN a.status = 'Present' THEN 1 ELSE 0 END) as present_days,
             SUM(CASE WHEN a.status = 'Late' THEN 1 ELSE 0 END) as late_days,
             SUM(CASE WHEN a.status = 'Absent' THEN 1 ELSE 0 END) as absent_days,
             SUM(CASE WHEN a.status = 'Excused' THEN 1 ELSE 0 END) as excused_days
      FROM students s
      LEFT JOIN attendance a ON a.student_id = s.id AND substr(a.attendance_date, 1, 7) = ?
      WHERE s.status = 'Active'
    `;
    const params: (string | number)[] = [month];
    if (classId) {
      sql += ' AND s.class_id = ?';
      params.push(classId);
    }
    sql += ' GROUP BY s.id ORDER BY s.full_name ASC';
    const rows = db.prepare(sql).all(...params) as Array<{
      student_id: number;
      admission_no: string;
      student_name: string;
      class_name: string;
      division: string;
      total_days: number;
      present_days: number | null;
      late_days: number | null;
      absent_days: number | null;
      excused_days: number | null;
    }>;

    res.json(
      rows.map((r) => {
        const present = r.present_days ?? 0;
        const late = r.late_days ?? 0;
        const pct = r.total_days > 0 ? Math.round(((present + late) / r.total_days) * 1000) / 10 : 0;
        return {
          ...r,
          present_days: present,
          late_days: late,
          absent_days: r.absent_days ?? 0,
          excused_days: r.excused_days ?? 0,
          percentage: pct,
        };
      })
    );
  });

  router.post('/attendance/notify-absent', requireAuth, requirePermission('attendance', 'create'), (req: AuthenticatedRequest, res) => {
    const { attendance_date, class_id } = req.body ?? {};
    const date = typeof attendance_date === 'string' && attendance_date ? attendance_date : new Date().toISOString().slice(0, 10);

    let sql = `
      SELECT s.full_name, s.guardian_name, s.guardian_phone, c.name as class_name
      FROM attendance a
      JOIN students s ON s.id = a.student_id
      JOIN classes c ON c.id = a.class_id
      WHERE a.attendance_date = ? AND a.status = 'Absent'
    `;
    const params: (string | number)[] = [date];
    if (class_id) {
      sql += ' AND a.class_id = ?';
      params.push(Number(class_id));
    }
    const absentList = db.prepare(sql).all(...params) as Array<{
      full_name: string;
      guardian_name: string;
      guardian_phone: string;
      class_name: string;
    }>;

    if (absentList.length === 0) {
      res.json({ notified: 0, message: 'No unexcused absences recorded for that selection.' });
      return;
    }

    const summaryNames = absentList.map((a) => `${a.full_name} (${a.guardian_name})`).join(', ');
    db.prepare(
      `INSERT INTO direct_messages (sender_name, sender_role, recipient_group, subject, body, record_source)
       VALUES (?, ?, 'Parents of Absent Students', ?, ?, 'live')`
    ).run(
      req.user!.full_name,
      req.user!.effectiveRole,
      `Attendance Notice (${date})`,
      `Absence notification queued for guardians of: ${summaryNames}.`
    );

    logActivity(
      req.user!.full_name,
      req.user!.effectiveRole,
      'attendance',
      'Dispatched Absence Alerts',
      `Queued guardian attendance notifications for ${absentList.length} absent student(s) on ${date}.`
    );
    res.json({ notified: absentList.length, recipients: absentList });
  });

  // =========================================================================
  // PRINCIPAL REMARKS, FEE CATEGORIES, EXPENSES & VEHICLE MAINTENANCE
  // =========================================================================
  router.put('/exams/principal-remark', requireAuth, requirePermission('report-cards', 'update'), (req: AuthenticatedRequest, res) => {
    const { student_id, term_name, session_name, principal_remark } = req.body ?? {};
    if (!student_id || typeof principal_remark !== 'string') {
      res.status(400).json({ error: 'Student ID and principal remark are required.' });
      return;
    }
    db.prepare(
      `UPDATE exam_results SET principal_remark = ? WHERE student_id = ? AND term_name = ? AND session_name = ?`
    ).run(principal_remark.trim(), Number(student_id), term_name || 'First Term', session_name || '2026/2027');
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'report-cards', 'Updated Principal Remark', `Saved official principal remark for student #${student_id}.`);
    res.json({ updated: true });
  });

  router.get('/fee-categories', requireAuth, requirePermission('finance', 'read'), (_req, res) => {
    res.json(db.prepare('SELECT * FROM fee_categories ORDER BY id ASC').all());
  });

  router.post('/fee-categories', requireAuth, requirePermission('finance', 'create'), (req: AuthenticatedRequest, res) => {
    const { name, division, default_amount, frequency, description } = req.body ?? {};
    if (typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ error: 'Fee category name is required.' });
      return;
    }
    try {
      const result = db
        .prepare(
          `INSERT INTO fee_categories (name, division, default_amount, frequency, description) VALUES (?, ?, ?, ?, ?)`
        )
        .run(
          name.trim(),
          String(division || 'All Divisions'),
          Math.max(0, Number(default_amount) || 0),
          ['Per Term', 'Annual', 'One-Time'].includes(frequency) ? frequency : 'Per Term',
          String(description || '').trim()
        );
      res.status(201).json(db.prepare('SELECT * FROM fee_categories WHERE id = ?').get(Number(result.lastInsertRowid)));
    } catch {
      res.status(409).json({ error: 'Fee category already exists.' });
    }
  });

  router.delete('/fee-categories/:id', requireAuth, requirePermission('finance', 'delete'), (req, res) => {
    db.prepare('DELETE FROM fee_categories WHERE id = ?').run(Number(req.params.id));
    res.json({ deleted: true });
  });

  router.get('/expenses', requireAuth, requirePermission('finance', 'read'), (_req, res) => {
    res.json(db.prepare('SELECT * FROM expenses ORDER BY expense_date DESC, id DESC').all());
  });

  router.post('/expenses', requireAuth, requirePermission('finance', 'create'), (req: AuthenticatedRequest, res) => {
    const { category, description, vendor_name, amount, expense_date, payment_method, approved_by } = req.body ?? {};
    const numAmount = Math.max(0, Number(amount) || 0);
    if (!category || !description || numAmount <= 0) {
      res.status(400).json({ error: 'Expense category, description, and positive amount are required.' });
      return;
    }
    const voucherNo = `EXP-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
    const result = db
      .prepare(
        `INSERT INTO expenses (
          voucher_no, category, description, vendor_name, amount, expense_date, payment_method, approved_by, recorded_by, record_source
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'live')`
      )
      .run(
        voucherNo,
        String(category).trim(),
        String(description).trim(),
        String(vendor_name || '').trim(),
        numAmount,
        expense_date || new Date().toISOString().slice(0, 10),
        String(payment_method || 'Bank Transfer'),
        String(approved_by || req.user!.full_name).trim(),
        req.user!.full_name
      );
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'finance', 'Recorded Expense', `Logged expense voucher ${voucherNo} ($${numAmount}).`);
    res.status(201).json(db.prepare('SELECT * FROM expenses WHERE id = ?').get(Number(result.lastInsertRowid)));
  });

  router.delete('/expenses/:id', requireAuth, requirePermission('finance', 'delete'), (req, res) => {
    db.prepare('DELETE FROM expenses WHERE id = ?').run(Number(req.params.id));
    res.json({ deleted: true });
  });

  router.get('/transport/maintenance', requireAuth, requirePermission('transport', 'read'), (_req, res) => {
    res.json(
      db
        .prepare(
          `SELECT vm.*, tr.bus_number, tr.route_name
           FROM vehicle_maintenance vm
           JOIN transport_routes tr ON tr.id = vm.route_id
           ORDER BY vm.service_date DESC, vm.id DESC`
        )
        .all()
    );
  });

  router.post('/transport/maintenance', requireAuth, requirePermission('transport', 'create'), (req: AuthenticatedRequest, res) => {
    const { route_id, service_date, maintenance_type, cost, service_vendor, next_due_date, status, notes } = req.body ?? {};
    if (!route_id || !maintenance_type) {
      res.status(400).json({ error: 'Vehicle route and maintenance description are required.' });
      return;
    }
    const result = db
      .prepare(
        `INSERT INTO vehicle_maintenance (
          route_id, service_date, maintenance_type, cost, service_vendor, next_due_date, status, notes, record_source
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'live')`
      )
      .run(
        Number(route_id),
        service_date || new Date().toISOString().slice(0, 10),
        String(maintenance_type).trim(),
        Math.max(0, Number(cost) || 0),
        String(service_vendor || '').trim(),
        String(next_due_date || '').trim(),
        status === 'Scheduled' ? 'Scheduled' : 'Completed',
        String(notes || '').trim()
      );
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'transport', 'Logged Maintenance', `Recorded ${maintenance_type} for route #${route_id}.`);
    res.status(201).json(db.prepare('SELECT * FROM vehicle_maintenance WHERE id = ?').get(Number(result.lastInsertRowid)));
  });

  // =========================================================================
  // E-LEARNING ASSIGNMENT SUBMISSIONS & TEACHER FEEDBACK
  // =========================================================================
  router.get('/elearning/submissions', requireAuth, requirePermission('elearning', 'read'), (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    if (user.effectiveRole === 'Student') {
      const stu = user.linked_student_id
        ? { id: user.linked_student_id }
        : (db.prepare('SELECT id FROM students WHERE LOWER(admission_no) = ? LIMIT 1').get(user.username.toLowerCase()) as
            | { id: number }
            | undefined);
      if (!stu) {
        res.json([]);
        return;
      }
      res.json(
        db
          .prepare(
            `SELECT s.*, r.title as resource_title FROM elearning_submissions s
             JOIN elearning_resources r ON r.id = s.resource_id
             WHERE s.student_id = ? ORDER BY s.submitted_at DESC`
          )
          .all(stu.id)
      );
      return;
    }
    res.json(
      db
        .prepare(
          `SELECT s.*, r.title as resource_title FROM elearning_submissions s
           JOIN elearning_resources r ON r.id = s.resource_id
           ORDER BY s.submitted_at DESC`
        )
        .all()
    );
  });

  router.post('/elearning/:id/submit', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    if (user.effectiveRole !== 'Student' && !hasPermission(user.effectiveRole, 'elearning', 'create')) {
      res.status(403).json({ error: 'Not authorized to submit assignments.' });
      return;
    }

    const resourceId = Number(req.params.id);
    const resource = db.prepare('SELECT id, title FROM elearning_resources WHERE id = ?').get(resourceId) as
      | { id: number; title: string }
      | undefined;
    if (!resource) {
      res.status(404).json({ error: 'Assignment resource not found.' });
      return;
    }

    const { student_id, submission_text, attachment_url } = req.body ?? {};
    const rawAttachment = typeof attachment_url === 'string' ? attachment_url.trim() : '';
    if (
      rawAttachment &&
      !rawAttachment.startsWith('/api/uploads/') &&
      !/^https?:\/\//i.test(rawAttachment)
    ) {
      res.status(400).json({ error: 'Invalid attachment URL. Only HTTPS/HTTP links or uploaded files are allowed.' });
      return;
    }

    let targetStudentId = student_id ? Number(student_id) : null;

    if (user.effectiveRole === 'Student') {
      const owned = user.linked_student_id
        ? { id: user.linked_student_id }
        : (db.prepare('SELECT id FROM students WHERE LOWER(admission_no) = ? LIMIT 1').get(user.username.toLowerCase()) as
            | { id: number }
            | undefined);
      if (owned) {
        targetStudentId = owned.id;
      } else if (user.actualRole === 'Super Administrator') {
        const fallback = db.prepare('SELECT id FROM students ORDER BY id DESC LIMIT 1').get() as { id: number } | undefined;
        targetStudentId = fallback?.id ?? null;
      }
    }

    const stu = targetStudentId
      ? (db.prepare('SELECT id, full_name, admission_no FROM students WHERE id = ?').get(targetStudentId) as
          | { id: number; full_name: string; admission_no: string }
          | undefined)
      : undefined;
    if (!stu) {
      res.status(400).json({ error: 'Linked student profile is required to submit.' });
      return;
    }

    const result = db
      .prepare(
        `INSERT INTO elearning_submissions (resource_id, student_id, student_name, admission_no, submission_text, attachment_url, status)
         VALUES (?, ?, ?, ?, ?, ?, 'Submitted')`
      )
      .run(
        resourceId,
        stu.id,
        stu.full_name,
        stu.admission_no,
        String(submission_text || '').trim(),
        rawAttachment
      );
    logActivity(stu.full_name, user.effectiveRole, 'elearning', 'Submitted Assignment', `Submitted work for "${resource.title}".`);
    res.status(201).json(db.prepare('SELECT * FROM elearning_submissions WHERE id = ?').get(Number(result.lastInsertRowid)));
  });

  router.put('/elearning/submissions/:id', requireAuth, requirePermission('elearning', 'update'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const { score, teacher_feedback } = req.body ?? {};
    db.prepare(
      `UPDATE elearning_submissions SET score = ?, teacher_feedback = ?, status = 'Graded' WHERE id = ?`
    ).run(
      score !== null && score !== undefined && score !== '' ? Math.max(0, Math.min(100, Number(score))) : null,
      String(teacher_feedback || '').trim(),
      id
    );
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'elearning', 'Graded Submission', `Graded submission #${id}.`);
    res.json(db.prepare('SELECT * FROM elearning_submissions WHERE id = ?').get(id));
  });

  // =========================================================================
  // WEBSITE EVENTS, PHOTO GALLERY & FULL DATABASE BACKUP
  // =========================================================================
  router.get('/website/events', requireAuth, requirePermission('website', 'read'), (_req, res) => {
    res.json(db.prepare('SELECT * FROM website_events ORDER BY event_date ASC').all());
  });

  router.post('/website/events', requireAuth, requirePermission('website', 'create'), (req: AuthenticatedRequest, res) => {
    const { title, event_date, event_time, venue, division_scope, summary, is_published } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim() || !event_date) {
      res.status(400).json({ error: 'Event title and date are required.' });
      return;
    }
    const result = db
      .prepare(
        `INSERT INTO website_events (title, event_date, event_time, venue, division_scope, summary, is_published)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        title.trim(),
        event_date,
        String(event_time || '09:00 AM').trim(),
        String(venue || 'Royal Main Hall').trim(),
        String(division_scope || 'All Divisions').trim(),
        String(summary || '').trim(),
        is_published === false ? 0 : 1
      );
    res.status(201).json(db.prepare('SELECT * FROM website_events WHERE id = ?').get(Number(result.lastInsertRowid)));
  });

  router.delete('/website/events/:id', requireAuth, requirePermission('website', 'delete'), (req, res) => {
    db.prepare('DELETE FROM website_events WHERE id = ?').run(Number(req.params.id));
    res.json({ deleted: true });
  });

  router.get('/website/gallery', requireAuth, requirePermission('website', 'read'), (_req, res) => {
    res.json(db.prepare('SELECT * FROM website_gallery ORDER BY id DESC').all());
  });

  router.post('/website/gallery', requireAuth, requirePermission('website', 'create'), (req: AuthenticatedRequest, res) => {
    const { title, category, image_url, caption } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim() || typeof image_url !== 'string' || !image_url.trim()) {
      res.status(400).json({ error: 'Gallery title and photo URL are required.' });
      return;
    }
    const safeUrl = image_url.trim();
    if (!safeUrl.startsWith('/api/uploads/') && !safeUrl.startsWith('/src/assets/')) {
      res.status(400).json({ error: 'Please upload an image or select an approved campus asset.' });
      return;
    }
    const result = db
      .prepare(
        `INSERT INTO website_gallery (title, category, image_url, caption, is_published) VALUES (?, ?, ?, ?, 1)`
      )
      .run(title.trim(), String(category || 'Campus Life').trim(), safeUrl, String(caption || '').trim());
    res.status(201).json(db.prepare('SELECT * FROM website_gallery WHERE id = ?').get(Number(result.lastInsertRowid)));
  });

  router.delete('/website/gallery/:id', requireAuth, requirePermission('website', 'delete'), (req, res) => {
    db.prepare('DELETE FROM website_gallery WHERE id = ?').run(Number(req.params.id));
    res.json({ deleted: true });
  });

  router.get('/settings/backup', requireAuth, requirePermission('settings', 'read'), (req: AuthenticatedRequest, res) => {
    if (req.user!.effectiveRole !== 'Super Administrator' && req.user!.effectiveRole !== 'School Administrator') {
      res.status(403).json({ error: 'Only Administrators can export school data backups.' });
      return;
    }
    const backup = {
      exportedAt: new Date().toISOString(),
      institution: 'ROYAL TALENTED INTERNATIONAL SCHOOL',
      settings: db.prepare('SELECT * FROM school_settings WHERE id = 1').get(),
      academic_terms: db.prepare('SELECT * FROM academic_terms').all(),
      classes: db.prepare('SELECT * FROM classes').all(),
      subjects: db.prepare('SELECT * FROM subjects').all(),
      students: db.prepare('SELECT * FROM students').all(),
      parents: db.prepare('SELECT * FROM parents').all(),
      staff: db.prepare('SELECT * FROM staff').all(),
      attendance: db.prepare('SELECT * FROM attendance').all(),
      exam_results: db.prepare('SELECT * FROM exam_results').all(),
      fee_transactions: db.prepare('SELECT * FROM fee_transactions').all(),
      expenses: db.prepare('SELECT * FROM expenses').all(),
      admissions: db.prepare('SELECT * FROM admissions').all(),
      library_books: db.prepare('SELECT * FROM library_books').all(),
      transport_routes: db.prepare('SELECT * FROM transport_routes').all(),
    };
    logActivity(req.user!.full_name, req.user!.effectiveRole, 'settings', 'Exported Backup', 'Generated JSON institutional archive snapshot.');
    res.json(backup);
  });
}
