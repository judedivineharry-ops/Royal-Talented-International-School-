export const INSTITUTION_NAME = 'ROYAL TALENTED INTERNATIONAL SCHOOL';

export type SchoolDivision =
  | 'Nursery School'
  | 'Primary School'
  | 'Junior Secondary School'
  | 'Senior Secondary School';

export const SCHOOL_DIVISIONS: SchoolDivision[] = [
  'Nursery School',
  'Primary School',
  'Junior Secondary School',
  'Senior Secondary School',
];

export type AdminRole =
  | 'Super Administrator'
  | 'School Administrator'
  | 'Principal'
  | 'Vice Principal'
  | 'Accountant'
  | 'Teacher'
  | 'Admission Officer'
  | 'Librarian'
  | 'Parent'
  | 'Student';

export const ADMIN_ROLES: AdminRole[] = [
  'Super Administrator',
  'School Administrator',
  'Principal',
  'Vice Principal',
  'Accountant',
  'Teacher',
  'Admission Officer',
  'Librarian',
  'Parent',
  'Student',
];

export type ModuleKey =
  | 'dashboard'
  | 'parent-portal'
  | 'student-portal'
  | 'students'
  | 'staff'
  | 'classes'
  | 'academics'
  | 'attendance'
  | 'exams'
  | 'report-cards'
  | 'elearning'
  | 'finance'
  | 'admissions'
  | 'library'
  | 'transport'
  | 'parents'
  | 'announcements'
  | 'reports'
  | 'website'
  | 'roles'
  | 'settings';

export type PermissionAction = 'read' | 'create' | 'update' | 'delete';

export type RecordSource = 'demo' | 'live';

export interface AuthUser {
  id: number;
  full_name: string;
  email: string;
  username: string;
  actualRole: AdminRole;
  effectiveRole: AdminRole;
  department: string;
  linked_parent_id?: number | null;
  linked_student_id?: number | null;
  sessionId?: string;
  sessionExpiresAt?: number;
  permissions: Record<ModuleKey, PermissionAction[]>;
}

export interface StudentRecord {
  id: number;
  admission_no: string;
  full_name: string;
  first_name: string;
  middle_name: string;
  surname: string;
  gender: 'Male' | 'Female';
  date_of_birth: string;
  division: SchoolDivision;
  class_id: number | null;
  class_name: string;
  guardian_id: number | null;
  guardian_name: string;
  guardian_phone: string;
  status: 'Active' | 'Graduated' | 'Suspended' | 'Withdrawn' | 'Transferred' | 'Archived';
  enrollment_date: string;
  address: string;
  nationality: string;
  state_of_origin: string;
  previous_school: string;
  admission_type: string;
  academic_session: string;
  term_name: string;
  photo_url: string;
  archived_at: string | null;
  record_source: RecordSource;
  created_at: string;
}

export interface StudentHistoryRecord {
  id: number;
  student_id: number;
  session_name: string;
  term_name: string;
  division: string;
  class_name: string;
  event_type: string;
  notes: string;
  recorded_by: string;
  created_at: string;
}

export interface StaffRecord {
  id: number;
  staff_no: string;
  full_name: string;
  staff_type: 'Teaching' | 'Non-Teaching';
  role_title: string;
  department: string;
  division_scope: string;
  qualification: string;
  email: string;
  phone: string;
  employment_status: 'Active' | 'On Leave' | 'Inactive';
  hire_date: string;
  monthly_salary: number;
  photo_url: string;
  assigned_subjects: string;
  assigned_classes: string;
  record_source: RecordSource;
  created_at: string;
}

export interface StaffAttendanceRecord {
  id: number;
  staff_id: number;
  staff_name?: string;
  staff_no?: string;
  department?: string;
  attendance_date: string;
  status: 'Present' | 'Absent' | 'Late' | 'On Leave';
  check_in_time: string;
  remarks: string;
  recorded_by: string;
  record_source: RecordSource;
}

export interface StaffLeaveRecord {
  id: number;
  staff_id: number;
  staff_name?: string;
  department?: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  reason: string;
  status: 'Pending' | 'Approved' | 'Declined';
  approved_by: string;
  created_at: string;
  record_source: RecordSource;
}

export interface StaffPayrollRecord {
  id: number;
  staff_id: number;
  staff_name?: string;
  staff_no?: string;
  role_title?: string;
  pay_month: string;
  basic_salary: number;
  allowances: number;
  deductions: number;
  net_pay: number;
  payment_status: 'Paid' | 'Pending';
  paid_date: string;
  recorded_by: string;
  record_source: RecordSource;
}

export interface StaffReviewRecord {
  id: number;
  staff_id: number;
  staff_name?: string;
  review_period: string;
  rating: number;
  strengths: string;
  goals: string;
  reviewer_name: string;
  review_date: string;
  record_source: RecordSource;
}

export interface ClassRecord {
  id: number;
  name: string;
  division: SchoolDivision;
  grade_level: string;
  arm: string;
  class_teacher_id: number | null;
  class_teacher_name: string;
  room_number: string;
  capacity: number;
  student_count?: number;
  record_source: RecordSource;
}

export interface SubjectRecord {
  id: number;
  code: string;
  title: string;
  division: SchoolDivision;
  department: string;
  weekly_periods: number;
  lead_teacher_name: string;
  is_core: number;
  record_source: RecordSource;
}

export interface AcademicTerm {
  id: number;
  session_name: string;
  term_name: 'First Term' | 'Second Term' | 'Third Term';
  start_date: string;
  end_date: string;
  is_current: number;
  record_source: RecordSource;
}

export interface TimetableRecord {
  id: number;
  class_id: number;
  class_name?: string;
  division?: string;
  day_of_week: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday';
  period_time: string;
  subject_id: number | null;
  subject_title: string;
  teacher_name: string;
  room: string;
  record_source: RecordSource;
}

export interface AcademicEventRecord {
  id: number;
  title: string;
  category: 'Examination' | 'Holiday' | 'Resumption' | 'Sports & Culture' | 'PTA & Governance';
  division_scope: string;
  start_date: string;
  end_date: string;
  description: string;
  record_source: RecordSource;
}

export interface GradingRuleRecord {
  id: number;
  division: SchoolDivision;
  grade_letter: string;
  min_score: number;
  max_score: number;
  remark: string;
  gpa_point: number;
}

export interface AttendanceRecord {
  id: number;
  student_id: number;
  student_name?: string;
  admission_no?: string;
  class_id: number;
  class_name?: string;
  attendance_date: string;
  status: 'Present' | 'Absent' | 'Late' | 'Excused';
  remarks: string;
  recorded_by: string;
  record_source: RecordSource;
}

export interface ExamResultRecord {
  id: number;
  student_id: number;
  student_name: string;
  admission_no: string;
  class_id: number;
  class_name: string;
  division: SchoolDivision;
  subject_id: number;
  subject_title: string;
  term_name: string;
  session_name: string;
  ca1_score: number;
  ca2_score: number;
  exam_score: number;
  total_score: number;
  grade: string;
  subject_position?: number;
  teacher_remark: string;
  principal_remark?: string;
  record_source: RecordSource;
}

export interface FeeCategoryRecord {
  id: number;
  name: string;
  division: string;
  default_amount: number;
  frequency: 'Per Term' | 'Annual' | 'One-Time';
  description: string;
}

export interface FeeTransactionRecord {
  id: number;
  receipt_no: string;
  student_id: number | null;
  student_name: string;
  division: SchoolDivision;
  class_name: string;
  fee_category: string;
  term_name: string;
  session_name: string;
  amount_due: number;
  discount_amount: number;
  amount_paid: number;
  balance: number;
  payment_method: 'Bank Transfer' | 'Card' | 'Cash' | 'Cheque' | 'Pending';
  payment_status: 'Paid' | 'Partial' | 'Outstanding';
  transaction_date: string;
  notes: string;
  recorded_by: string;
  record_source: RecordSource;
}

export interface ExpenseRecord {
  id: number;
  voucher_no: string;
  category: string;
  description: string;
  vendor_name: string;
  amount: number;
  expense_date: string;
  payment_method: string;
  approved_by: string;
  recorded_by: string;
  record_source: RecordSource;
}

export interface AdmissionRecord {
  id: number;
  application_no: string;
  applicant_name: string;
  gender: 'Male' | 'Female';
  date_of_birth: string;
  applying_division: SchoolDivision;
  target_class: string;
  guardian_name: string;
  guardian_phone: string;
  guardian_email: string;
  previous_school: string;
  assessment_score: number | null;
  status: 'Submitted' | 'Under Review' | 'Entrance Exam' | 'Accepted' | 'Enrolled' | 'Waitlisted';
  submitted_date: string;
  notes: string;
  record_source: RecordSource;
}

export interface LibraryBookRecord {
  id: number;
  isbn: string;
  title: string;
  author: string;
  category: string;
  division_level: string;
  shelf_location: string;
  total_copies: number;
  available_copies: number;
  record_source: RecordSource;
}

export interface LibraryLoanRecord {
  id: number;
  book_id: number;
  book_title: string;
  borrower_name: string;
  borrower_type: 'Student' | 'Staff';
  borrower_ref: string;
  issue_date: string;
  due_date: string;
  return_date: string | null;
  status: 'Borrowed' | 'Returned' | 'Overdue';
  record_source: RecordSource;
}

export interface TransportRouteRecord {
  id: number;
  route_code: string;
  route_name: string;
  bus_number: string;
  driver_name: string;
  driver_phone: string;
  attendant_name: string;
  pickup_schedule: string;
  dropoff_schedule: string;
  capacity: number;
  assigned_students: number;
  monthly_fee: number;
  status: 'Active' | 'Maintenance';
  record_source: RecordSource;
}

export interface VehicleMaintenanceRecord {
  id: number;
  route_id: number;
  bus_number?: string;
  route_name?: string;
  service_date: string;
  maintenance_type: string;
  cost: number;
  service_vendor: string;
  next_due_date: string;
  status: 'Completed' | 'Scheduled';
  notes: string;
  record_source: RecordSource;
}

export interface ParentRecord {
  id: number;
  full_name: string;
  relationship: 'Father' | 'Mother' | 'Guardian';
  email: string;
  phone: string;
  occupation: string;
  address: string;
  emergency_contact: string;
  linked_students?: string;
  record_source: RecordSource;
}

export interface AnnouncementRecord {
  id: number;
  title: string;
  message: string;
  audience:
    | 'All School'
    | 'Nursery School'
    | 'Primary School'
    | 'Junior Secondary School'
    | 'Senior Secondary School'
    | 'Staff Only'
    | 'Parents'
    | 'Students';
  priority: 'Standard' | 'Important' | 'Urgent';
  is_public: number;
  author_name: string;
  author_role: string;
  published_at: string;
  record_source: RecordSource;
}

export interface DirectMessageRecord {
  id: number;
  sender_name: string;
  sender_role: string;
  recipient_group: string;
  subject: string;
  body: string;
  sent_at: string;
  record_source: RecordSource;
}

export interface WebsiteContentRecord {
  id: number;
  section_key: string;
  section_title: string;
  headline: string;
  body_text: string;
  cta_label: string;
  is_published: number;
  updated_at: string;
  updated_by: string;
}

export interface WebsiteEventRecord {
  id: number;
  title: string;
  event_date: string;
  event_time: string;
  venue: string;
  division_scope: string;
  summary: string;
  is_published: number;
}

export interface WebsiteGalleryRecord {
  id: number;
  title: string;
  category: string;
  image_url: string;
  caption: string;
  is_published: number;
}

export interface SchoolSettingsRecord {
  id: number;
  school_name: string;
  motto: string;
  address: string;
  email: string;
  phone: string;
  current_session: string;
  current_term: string;
  currency_symbol: string;
  pass_mark: number;
  logo_url: string;
  banner_url: string;
  sms_sender_id: string;
  email_sender_name: string;
  paystack_enabled: number;
  bank_account_details: string;
  updated_at: string;
}

export interface StaffUserAccount {
  id: number;
  full_name: string;
  email: string;
  username: string;
  role: AdminRole;
  department: string;
  linked_parent_id?: number | null;
  linked_student_id?: number | null;
  is_active: number;
  last_login_at: string | null;
  created_at: string;
}

export interface AuthSessionRecord {
  sid: string;
  user_id: number;
  full_name: string;
  email: string;
  actual_role: AdminRole;
  effective_role: AdminRole;
  remember_me: number;
  user_agent: string;
  created_at: string;
  last_seen_at: string;
  expires_at: number;
  is_current?: boolean;
}

export interface PasswordResetRequestRecord {
  id: number;
  user_id: number;
  full_name: string;
  email: string;
  username: string;
  role: AdminRole;
  requested_identifier: string;
  status: 'Pending' | 'Code Issued' | 'Completed' | 'Dismissed';
  expires_at: number | null;
  issued_by: string | null;
  created_at: string;
  resolved_at: string | null;
}

export interface ActivityLogRecord {
  id: number;
  actor_name: string;
  actor_role: string;
  module: string;
  action: string;
  summary: string;
  created_at: string;
}

export interface ElearningResourceRecord {
  id: number;
  course_code: string;
  title: string;
  division: SchoolDivision;
  subject_title: string;
  resource_type: 'Lesson Module' | 'Video Lecture' | 'Assignment' | 'Quiz Bank';
  instructor_name: string;
  due_date: string;
  summary: string;
  status: 'Published' | 'Draft';
  enrolled_count: number;
  attachment_url?: string;
  record_source: RecordSource;
  created_at: string;
}

export interface ElearningSubmissionRecord {
  id: number;
  resource_id: number;
  resource_title?: string;
  student_id: number;
  student_name: string;
  admission_no: string;
  submission_text: string;
  attachment_url: string;
  score: number | null;
  teacher_feedback: string;
  status: 'Submitted' | 'Graded';
  submitted_at: string;
}

export interface DashboardSummary {
  stats: {
    totalStudents: number;
    totalTeachers: number;
    totalNonTeachingStaff: number;
    totalStaff: number;
    totalParents: number;
    totalClasses: number;
    attendanceRate: number;
    feesCollected: number;
    outstandingPayments: number;
    recentAdmissionsCount: number;
  };
  divisionBreakdown: Array<{
    division: SchoolDivision;
    students: number;
    classes: number;
    avgScore: number;
    feesCollected: number;
    outstanding: number;
  }>;
  attendanceBreakdown: Array<{
    division: SchoolDivision;
    present: number;
    late: number;
    absent: number;
    excused: number;
    rate: number;
  }>;
  monthlyFinancials: Array<{
    month: string;
    collected: number;
    outstanding: number;
  }>;
  recentStudents: StudentRecord[];
  recentAdmissions: AdmissionRecord[];
  recentTransactions: FeeTransactionRecord[];
  recentActivities: ActivityLogRecord[];
  demoCount: number;
  liveCount: number;
}

export interface ParentPortalData {
  parent: ParentRecord | null;
  children: Array<{
    student: StudentRecord;
    attendanceSummary: {
      totalDays: number;
      daysPresent: number;
      daysLate: number;
      daysAbsent: number;
      attendanceRate: number;
    };
    recentAttendance: AttendanceRecord[];
    results: ExamResultRecord[];
    fees: FeeTransactionRecord[];
    timetable: TimetableRecord[];
  }>;
  announcements: AnnouncementRecord[];
  messages: DirectMessageRecord[];
  settings: SchoolSettingsRecord;
}

export interface StudentPortalData {
  student: StudentRecord | null;
  attendanceSummary: {
    totalDays: number;
    daysPresent: number;
    daysLate: number;
    daysAbsent: number;
    attendanceRate: number;
  };
  attendanceLog: AttendanceRecord[];
  results: ExamResultRecord[];
  timetable: TimetableRecord[];
  fees: FeeTransactionRecord[];
  elearning: ElearningResourceRecord[];
  submissions: ElearningSubmissionRecord[];
  libraryLoans: LibraryLoanRecord[];
  announcements: AnnouncementRecord[];
  settings: SchoolSettingsRecord;
}
