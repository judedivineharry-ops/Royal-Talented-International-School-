import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'rtis.db');

export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

function ensureColumn(table: string, col: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  const names = new Set(cols.map((c) => c.name));
  if (!names.has(col)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${definition};`);
  }
}

export function generateNextAdmissionNo(year = new Date().getFullYear()): string {
  const prefix = `RTIS-${year}-`;
  const rows = db
    .prepare(`SELECT admission_no FROM students WHERE admission_no LIKE ?`)
    .all(`${prefix}%`) as Array<{ admission_no: string }>;

  let maxNum = 0;
  for (const r of rows) {
    const tail = r.admission_no.slice(prefix.length);
    const parsed = Number.parseInt(tail, 10);
    if (!Number.isNaN(parsed) && parsed > maxNum) {
      maxNum = parsed;
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(4, '0')}`;
}

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      username TEXT,
      role TEXT NOT NULL,
      department TEXT NOT NULL DEFAULT 'Administration',
      linked_parent_id INTEGER,
      linked_student_id INTEGER,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      last_login_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS auth_sessions (
      sid TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      actual_role TEXT NOT NULL,
      effective_role TEXT NOT NULL,
      remember_me INTEGER NOT NULL DEFAULT 0,
      user_agent TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at INTEGER NOT NULL,
      revoked_at TEXT
    );

    CREATE TABLE IF NOT EXISTS password_reset_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      requested_identifier TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending',
      reset_code_hash TEXT,
      reset_code_salt TEXT,
      expires_at INTEGER,
      issued_by TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS school_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      school_name TEXT NOT NULL DEFAULT 'ROYAL TALENTED INTERNATIONAL SCHOOL',
      motto TEXT NOT NULL DEFAULT 'Excellence, Integrity, and Global Leadership',
      address TEXT NOT NULL DEFAULT '1 Royal Avenue, Victoria Island Education District',
      email TEXT NOT NULL DEFAULT 'registry@royaltalented.edu',
      phone TEXT NOT NULL DEFAULT '+234 800 769 2500',
      current_session TEXT NOT NULL DEFAULT '2026/2027',
      current_term TEXT NOT NULL DEFAULT 'First Term',
      currency_symbol TEXT NOT NULL DEFAULT '$',
      pass_mark INTEGER NOT NULL DEFAULT 50,
      logo_url TEXT NOT NULL DEFAULT '/src/assets/images/school_crest_emblem_1797412025520.jpg',
      banner_url TEXT NOT NULL DEFAULT '/src/assets/images/school_campus_hero_1797412025496.jpg',
      sms_sender_id TEXT NOT NULL DEFAULT 'ROYAL-TALENT',
      email_sender_name TEXT NOT NULL DEFAULT 'Royal Talented Registry',
      paystack_enabled INTEGER NOT NULL DEFAULT 1,
      bank_account_details TEXT NOT NULL DEFAULT 'Royal Crest Bank · Acct 0045891203 · Royal Talented International School',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS academic_terms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_name TEXT NOT NULL,
      term_name TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      is_current INTEGER NOT NULL DEFAULT 0,
      record_source TEXT NOT NULL DEFAULT 'live'
    );

    CREATE TABLE IF NOT EXISTS staff (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      staff_no TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      staff_type TEXT NOT NULL,
      role_title TEXT NOT NULL,
      department TEXT NOT NULL,
      division_scope TEXT NOT NULL,
      qualification TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      employment_status TEXT NOT NULL DEFAULT 'Active',
      hire_date TEXT NOT NULL,
      monthly_salary REAL NOT NULL DEFAULT 0,
      photo_url TEXT NOT NULL DEFAULT '',
      assigned_subjects TEXT NOT NULL DEFAULT '',
      assigned_classes TEXT NOT NULL DEFAULT '',
      record_source TEXT NOT NULL DEFAULT 'live',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS staff_attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      staff_id INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
      attendance_date TEXT NOT NULL,
      status TEXT NOT NULL,
      check_in_time TEXT NOT NULL DEFAULT '07:45 AM',
      remarks TEXT NOT NULL DEFAULT '',
      recorded_by TEXT NOT NULL,
      record_source TEXT NOT NULL DEFAULT 'live',
      UNIQUE(staff_id, attendance_date)
    );

    CREATE TABLE IF NOT EXISTS staff_leaves (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      staff_id INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
      leave_type TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Pending',
      approved_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      record_source TEXT NOT NULL DEFAULT 'live'
    );

    CREATE TABLE IF NOT EXISTS staff_payroll (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      staff_id INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
      pay_month TEXT NOT NULL,
      basic_salary REAL NOT NULL DEFAULT 0,
      allowances REAL NOT NULL DEFAULT 0,
      deductions REAL NOT NULL DEFAULT 0,
      net_pay REAL NOT NULL DEFAULT 0,
      payment_status TEXT NOT NULL DEFAULT 'Paid',
      paid_date TEXT NOT NULL DEFAULT '',
      recorded_by TEXT NOT NULL,
      record_source TEXT NOT NULL DEFAULT 'live'
    );

    CREATE TABLE IF NOT EXISTS staff_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      staff_id INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
      review_period TEXT NOT NULL,
      rating INTEGER NOT NULL DEFAULT 4,
      strengths TEXT NOT NULL DEFAULT '',
      goals TEXT NOT NULL DEFAULT '',
      reviewer_name TEXT NOT NULL,
      review_date TEXT NOT NULL,
      record_source TEXT NOT NULL DEFAULT 'live'
    );

    CREATE TABLE IF NOT EXISTS parents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      relationship TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      occupation TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      emergency_contact TEXT NOT NULL DEFAULT '',
      record_source TEXT NOT NULL DEFAULT 'live',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS classes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      division TEXT NOT NULL,
      grade_level TEXT NOT NULL,
      arm TEXT NOT NULL,
      class_teacher_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
      class_teacher_name TEXT NOT NULL DEFAULT 'Unassigned',
      room_number TEXT NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 30,
      record_source TEXT NOT NULL DEFAULT 'live'
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      division TEXT NOT NULL,
      department TEXT NOT NULL,
      weekly_periods INTEGER NOT NULL DEFAULT 4,
      lead_teacher_name TEXT NOT NULL DEFAULT 'Assigned Faculty',
      is_core INTEGER NOT NULL DEFAULT 1,
      record_source TEXT NOT NULL DEFAULT 'live'
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admission_no TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      first_name TEXT NOT NULL DEFAULT '',
      middle_name TEXT NOT NULL DEFAULT '',
      surname TEXT NOT NULL DEFAULT '',
      gender TEXT NOT NULL,
      date_of_birth TEXT NOT NULL,
      division TEXT NOT NULL,
      class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
      class_name TEXT NOT NULL,
      guardian_id INTEGER REFERENCES parents(id) ON DELETE SET NULL,
      guardian_name TEXT NOT NULL,
      guardian_phone TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      enrollment_date TEXT NOT NULL,
      address TEXT NOT NULL DEFAULT '',
      nationality TEXT NOT NULL DEFAULT 'Nigerian',
      state_of_origin TEXT NOT NULL DEFAULT 'Lagos',
      previous_school TEXT NOT NULL DEFAULT '',
      admission_type TEXT NOT NULL DEFAULT 'Regular Intake',
      academic_session TEXT NOT NULL DEFAULT '2026/2027',
      term_name TEXT NOT NULL DEFAULT 'First Term',
      photo_url TEXT NOT NULL DEFAULT '',
      archived_at TEXT,
      record_source TEXT NOT NULL DEFAULT 'live',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS student_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      session_name TEXT NOT NULL,
      term_name TEXT NOT NULL,
      division TEXT NOT NULL,
      class_name TEXT NOT NULL,
      event_type TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      recorded_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS timetables (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      day_of_week TEXT NOT NULL,
      period_time TEXT NOT NULL,
      subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
      subject_title TEXT NOT NULL,
      teacher_name TEXT NOT NULL DEFAULT 'Assigned Faculty',
      room TEXT NOT NULL DEFAULT '',
      record_source TEXT NOT NULL DEFAULT 'live'
    );

    CREATE TABLE IF NOT EXISTS academic_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      division_scope TEXT NOT NULL DEFAULT 'All Divisions',
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      record_source TEXT NOT NULL DEFAULT 'live'
    );

    CREATE TABLE IF NOT EXISTS grading_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      division TEXT NOT NULL,
      grade_letter TEXT NOT NULL,
      min_score REAL NOT NULL,
      max_score REAL NOT NULL,
      remark TEXT NOT NULL DEFAULT '',
      gpa_point REAL NOT NULL DEFAULT 0,
      UNIQUE(division, grade_letter)
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      attendance_date TEXT NOT NULL,
      status TEXT NOT NULL,
      remarks TEXT NOT NULL DEFAULT '',
      recorded_by TEXT NOT NULL,
      record_source TEXT NOT NULL DEFAULT 'live',
      UNIQUE(student_id, attendance_date)
    );

    CREATE TABLE IF NOT EXISTS exam_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      term_name TEXT NOT NULL,
      session_name TEXT NOT NULL,
      ca1_score REAL NOT NULL DEFAULT 0,
      ca2_score REAL NOT NULL DEFAULT 0,
      exam_score REAL NOT NULL DEFAULT 0,
      total_score REAL NOT NULL DEFAULT 0,
      grade TEXT NOT NULL,
      teacher_remark TEXT NOT NULL DEFAULT '',
      principal_remark TEXT NOT NULL DEFAULT '',
      record_source TEXT NOT NULL DEFAULT 'live',
      UNIQUE(student_id, subject_id, term_name, session_name)
    );

    CREATE TABLE IF NOT EXISTS fee_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      division TEXT NOT NULL DEFAULT 'All Divisions',
      default_amount REAL NOT NULL DEFAULT 0,
      frequency TEXT NOT NULL DEFAULT 'Per Term',
      description TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS fee_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      receipt_no TEXT NOT NULL UNIQUE,
      student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
      student_name TEXT NOT NULL,
      division TEXT NOT NULL,
      class_name TEXT NOT NULL,
      fee_category TEXT NOT NULL,
      term_name TEXT NOT NULL,
      session_name TEXT NOT NULL,
      amount_due REAL NOT NULL,
      discount_amount REAL NOT NULL DEFAULT 0,
      amount_paid REAL NOT NULL,
      balance REAL NOT NULL,
      payment_method TEXT NOT NULL,
      payment_status TEXT NOT NULL,
      transaction_date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      recorded_by TEXT NOT NULL,
      record_source TEXT NOT NULL DEFAULT 'live'
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      voucher_no TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      vendor_name TEXT NOT NULL DEFAULT '',
      amount REAL NOT NULL,
      expense_date TEXT NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'Bank Transfer',
      approved_by TEXT NOT NULL DEFAULT '',
      recorded_by TEXT NOT NULL,
      record_source TEXT NOT NULL DEFAULT 'live'
    );

    CREATE TABLE IF NOT EXISTS admissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_no TEXT NOT NULL UNIQUE,
      applicant_name TEXT NOT NULL,
      gender TEXT NOT NULL,
      date_of_birth TEXT NOT NULL,
      applying_division TEXT NOT NULL,
      target_class TEXT NOT NULL,
      guardian_name TEXT NOT NULL,
      guardian_phone TEXT NOT NULL,
      guardian_email TEXT NOT NULL,
      previous_school TEXT NOT NULL DEFAULT '',
      assessment_score REAL,
      status TEXT NOT NULL DEFAULT 'Submitted',
      submitted_date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      record_source TEXT NOT NULL DEFAULT 'live'
    );

    CREATE TABLE IF NOT EXISTS library_books (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      isbn TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      author TEXT NOT NULL,
      category TEXT NOT NULL,
      division_level TEXT NOT NULL,
      shelf_location TEXT NOT NULL,
      total_copies INTEGER NOT NULL DEFAULT 1,
      available_copies INTEGER NOT NULL DEFAULT 1,
      record_source TEXT NOT NULL DEFAULT 'live'
    );

    CREATE TABLE IF NOT EXISTS library_loans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id INTEGER NOT NULL REFERENCES library_books(id) ON DELETE CASCADE,
      borrower_name TEXT NOT NULL,
      borrower_type TEXT NOT NULL,
      borrower_ref TEXT NOT NULL,
      issue_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      return_date TEXT,
      status TEXT NOT NULL DEFAULT 'Borrowed',
      record_source TEXT NOT NULL DEFAULT 'live'
    );

    CREATE TABLE IF NOT EXISTS transport_routes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      route_code TEXT NOT NULL UNIQUE,
      route_name TEXT NOT NULL,
      bus_number TEXT NOT NULL,
      driver_name TEXT NOT NULL,
      driver_phone TEXT NOT NULL,
      attendant_name TEXT NOT NULL DEFAULT '',
      pickup_schedule TEXT NOT NULL,
      dropoff_schedule TEXT NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 32,
      assigned_students INTEGER NOT NULL DEFAULT 0,
      monthly_fee REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Active',
      record_source TEXT NOT NULL DEFAULT 'live'
    );

    CREATE TABLE IF NOT EXISTS vehicle_maintenance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      route_id INTEGER NOT NULL REFERENCES transport_routes(id) ON DELETE CASCADE,
      service_date TEXT NOT NULL,
      maintenance_type TEXT NOT NULL,
      cost REAL NOT NULL DEFAULT 0,
      service_vendor TEXT NOT NULL DEFAULT '',
      next_due_date TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Completed',
      notes TEXT NOT NULL DEFAULT '',
      record_source TEXT NOT NULL DEFAULT 'live'
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      audience TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'Standard',
      is_public INTEGER NOT NULL DEFAULT 0,
      author_name TEXT NOT NULL,
      author_role TEXT NOT NULL,
      published_at TEXT NOT NULL DEFAULT (datetime('now')),
      record_source TEXT NOT NULL DEFAULT 'live'
    );

    CREATE TABLE IF NOT EXISTS direct_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_name TEXT NOT NULL,
      sender_role TEXT NOT NULL,
      recipient_group TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      sent_at TEXT NOT NULL DEFAULT (datetime('now')),
      record_source TEXT NOT NULL DEFAULT 'live'
    );

    CREATE TABLE IF NOT EXISTS website_content (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      section_key TEXT NOT NULL UNIQUE,
      section_title TEXT NOT NULL,
      headline TEXT NOT NULL,
      body_text TEXT NOT NULL,
      cta_label TEXT NOT NULL,
      is_published INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT NOT NULL DEFAULT 'System'
    );

    CREATE TABLE IF NOT EXISTS website_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      event_date TEXT NOT NULL,
      event_time TEXT NOT NULL,
      venue TEXT NOT NULL,
      division_scope TEXT NOT NULL DEFAULT 'All Divisions',
      summary TEXT NOT NULL DEFAULT '',
      is_published INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS website_gallery (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      image_url TEXT NOT NULL,
      caption TEXT NOT NULL DEFAULT '',
      is_published INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS elearning_resources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      division TEXT NOT NULL,
      subject_title TEXT NOT NULL,
      resource_type TEXT NOT NULL,
      instructor_name TEXT NOT NULL,
      due_date TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Published',
      enrolled_count INTEGER NOT NULL DEFAULT 0,
      attachment_url TEXT NOT NULL DEFAULT '',
      record_source TEXT NOT NULL DEFAULT 'live',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS elearning_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      resource_id INTEGER NOT NULL REFERENCES elearning_resources(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      student_name TEXT NOT NULL,
      admission_no TEXT NOT NULL,
      submission_text TEXT NOT NULL DEFAULT '',
      attachment_url TEXT NOT NULL DEFAULT '',
      score REAL,
      teacher_feedback TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Submitted',
      submitted_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      module TEXT NOT NULL,
      action TEXT NOT NULL,
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Safe migrations for pre-existing databases
  ensureColumn('users', 'username', 'TEXT');
  ensureColumn('users', 'last_login_at', 'TEXT');
  ensureColumn('users', 'linked_parent_id', 'INTEGER');
  ensureColumn('users', 'linked_student_id', 'INTEGER');
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(username);`);

  ensureColumn('school_settings', 'logo_url', "TEXT NOT NULL DEFAULT '/src/assets/images/school_crest_emblem_1797412025520.jpg'");
  ensureColumn('school_settings', 'banner_url', "TEXT NOT NULL DEFAULT '/src/assets/images/school_campus_hero_1797412025496.jpg'");
  ensureColumn('school_settings', 'sms_sender_id', "TEXT NOT NULL DEFAULT 'ROYAL-TALENT'");
  ensureColumn('school_settings', 'email_sender_name', "TEXT NOT NULL DEFAULT 'Royal Talented Registry'");
  ensureColumn('school_settings', 'paystack_enabled', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('school_settings', 'bank_account_details', "TEXT NOT NULL DEFAULT 'Royal Crest Bank · Acct 0045891203 · Royal Talented International School'");

  ensureColumn('students', 'first_name', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('students', 'middle_name', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('students', 'surname', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('students', 'nationality', "TEXT NOT NULL DEFAULT 'Nigerian'");
  ensureColumn('students', 'state_of_origin', "TEXT NOT NULL DEFAULT 'Lagos'");
  ensureColumn('students', 'previous_school', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('students', 'admission_type', "TEXT NOT NULL DEFAULT 'Regular Intake'");
  ensureColumn('students', 'academic_session', "TEXT NOT NULL DEFAULT '2026/2027'");
  ensureColumn('students', 'term_name', "TEXT NOT NULL DEFAULT 'First Term'");
  ensureColumn('students', 'photo_url', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('students', 'archived_at', 'TEXT');

  ensureColumn('staff', 'photo_url', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('staff', 'assigned_subjects', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('staff', 'assigned_classes', "TEXT NOT NULL DEFAULT ''");

  ensureColumn('exam_results', 'principal_remark', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('fee_transactions', 'discount_amount', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('fee_transactions', 'notes', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('elearning_resources', 'attachment_url', "TEXT NOT NULL DEFAULT ''");

  // Backfill first_name / surname for existing student rows
  const needNameSplit = db
    .prepare(`SELECT id, full_name FROM students WHERE trim(first_name) = '' OR trim(surname) = ''`)
    .all() as Array<{ id: number; full_name: string }>;
  for (const st of needNameSplit) {
    const parts = st.full_name.trim().split(/\s+/);
    const first = parts[0] || '';
    const surname = parts.length > 1 ? parts[parts.length - 1] : '';
    const middle = parts.length > 2 ? parts.slice(1, -1).join(' ') : '';
    db.prepare(`UPDATE students SET first_name = ?, middle_name = ?, surname = ? WHERE id = ?`).run(
      first,
      middle,
      surname,
      st.id
    );
  }

  // Backfill missing usernames from existing emails safely
  const missingUsernames = db
    .prepare(`SELECT id, email FROM users WHERE username IS NULL OR trim(username) = ''`)
    .all() as Array<{ id: number; email: string }>;
  for (const row of missingUsernames) {
    const base = row.email.split('@')[0].toLowerCase().replace(/[^a-z0-9._-]/g, '');
    const candidate = base || `user${row.id}`;
    const conflict = db
      .prepare(`SELECT id FROM users WHERE LOWER(username) = ? AND id != ?`)
      .get(candidate, row.id);
    db.prepare(`UPDATE users SET username = ? WHERE id = ?`).run(
      conflict ? `${candidate}_${row.id}` : candidate,
      row.id
    );
  }
}

export function logActivity(
  actorName: string,
  actorRole: string,
  module: string,
  action: string,
  summary: string
): void {
  db.prepare(
    `INSERT INTO activity_logs (actor_name, actor_role, module, action, summary) VALUES (?, ?, ?, ?, ?)`
  ).run(actorName, actorRole, module, action, summary);
}
