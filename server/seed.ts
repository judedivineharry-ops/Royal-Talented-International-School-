import { SCHOOL_DIVISIONS } from '../src/types/school.ts';
import { db } from './db.ts';

export function seedDemoData(force = false): void {
  const existingSettings = db.prepare('SELECT id FROM school_settings WHERE id = 1').get();
  if (!existingSettings) {
    db.prepare(
      `INSERT INTO school_settings (
        id, school_name, motto, address, email, phone, current_session, current_term, currency_symbol, pass_mark
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'ROYAL TALENTED INTERNATIONAL SCHOOL',
      'Excellence, Integrity, and Global Leadership',
      '1 Royal Avenue, Victoria Island Education District',
      'registry@royaltalented.edu',
      '+234 800 769 2500',
      '2026/2027',
      'First Term',
      '$',
      50
    );
  }

  // Ensure all public website CMS sections exist
  const upsertWeb = db.prepare(
    `INSERT OR IGNORE INTO website_content (section_key, section_title, headline, body_text, cta_label, is_published, updated_by)
     VALUES (?, ?, ?, ?, ?, 1, 'System')`
  );
  const webSections = [
    [
      'hero',
      'Campus Hero Banner',
      'Shaping Scholars of Character, Curiosity, and Global Distinction',
      'ROYAL TALENTED INTERNATIONAL SCHOOL delivers a unified international curriculum spanning Nursery, Primary, Junior Secondary, and Senior Secondary education in an inspiring campus environment.',
      'Apply for 2026/2027 Admission',
    ],
    [
      'principal_welcome',
      'Principal Welcome Address',
      'A Foundation Built on Academic Rigour and Moral Clarity',
      'From early literacy and Montessori discovery in Nursery School to Cambridge and national honours preparation in Senior Secondary, every learner receives attentive mentorship and structured intellectual challenge.',
      'Explore Academic Divisions',
    ],
    [
      'about_us',
      'About Us & Heritage',
      'A Premier International Learning Community Since 2008',
      'Founded to unite global academic benchmarks with strong ethical mentorship, ROYAL TALENTED INTERNATIONAL SCHOOL serves over 480 families across four purposefully structured academic divisions.',
      'Read School History',
    ],
    [
      'school_history',
      'School History',
      'Eighteen Years of Distinction Across Four Divisions',
      'Established in 2008 with a single Early Years wing of 42 pupils, our Victoria Island campus has expanded into a full Nursery-to-Senior-Secondary institution recognized for STEM innovation, literary excellence, and 100% university placement.',
      'Explore Programmes',
    ],
    [
      'vision_mission',
      'Vision & Mission',
      'Vision, Mission & Core Institutional Values',
      'Vision: To be a benchmark international academy raising intellectually resilient and compassionate leaders. Mission: To cultivate curiosity, integrity, and global competence through dedicated faculty and modern learning infrastructure.',
      'Meet Leadership Team',
    ],
    [
      'management_team',
      'School Management Team',
      'Dedicated Executive & Academic Leadership',
      'Led by Principal Dr. Evelyn Okonkwo, Vice Principal Mr. Samuel Adebayo, Bursar Mrs. Beatrice Balogun, and Heads of Division across Early Years, Primary, and Secondary schools.',
      'Contact Administration',
    ],
    [
      'academic_programmes',
      'Academic Programmes',
      'Cambridge-Aligned Pathways from Early Years to Senior Honours',
      'Our curriculum integrates Montessori inquiry, Singapore Mathematics, Cambridge Primary & Lower Secondary frameworks, and WAEC / IGCSE Senior Secondary STEM and Humanities specialization.',
      'Begin Online Application',
    ],
    [
      'admissions_banner',
      'Admissions Callout',
      '2026/2027 Entrance Assessments Now Open Across All Four Divisions',
      'Prospective families may submit applications for Nursery, Primary, Junior Secondary, and Senior Secondary placement. Campus tours and placement interviews are scheduled weekly.',
      'Begin Application Inquiry',
    ],
    [
      'campus_life',
      'Library, STEM & Co-Curricular Life',
      'Purpose-Built Laboratories, Glass Library Pavilion, and Safe Campus Transit',
      'Our learners thrive across modern science laboratories, a 14,000-volume digital and print library, supervised school transport routes, and leadership societies.',
      'View School Calendar',
    ],
    [
      'contact_info',
      'Contact Us & Campus Visits',
      'Admissions Desk & Campus Office Hours',
      'Visit 1 Royal Avenue, Victoria Island Education District Monday–Friday, 7:30 AM – 4:30 PM, or call +234 800 769 2500 to schedule a private family tour.',
      'Schedule Campus Visit',
    ],
  ];
  for (const s of webSections) {
    upsertWeb.run(...s);
  }

  // Grading Rules per Division
  const gradingCount = (db.prepare('SELECT COUNT(*) as c FROM grading_rules').get() as { c: number }).c;
  if (gradingCount === 0) {
    const insertGrade = db.prepare(
      `INSERT OR IGNORE INTO grading_rules (division, grade_letter, min_score, max_score, remark, gpa_point)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    const defaultScale: Array<[string, number, number, string, number]> = [
      ['A+', 85, 100, 'Distinction / Exceptional Mastery', 4.0],
      ['A', 75, 84.9, 'Excellent Performance', 3.7],
      ['B', 65, 74.9, 'Very Good Achievement', 3.2],
      ['C', 55, 64.9, 'Good / Credit Pass', 2.6],
      ['D', 50, 54.9, 'Pass — Further Revision Advised', 2.0],
      ['F', 0, 49.9, 'Needs Academic Intervention', 0.0],
    ];
    for (const div of SCHOOL_DIVISIONS) {
      for (const g of defaultScale) {
        insertGrade.run(div, ...g);
      }
    }
  }

  // Fee Categories
  const feeCatCount = (db.prepare('SELECT COUNT(*) as c FROM fee_categories').get() as { c: number }).c;
  if (feeCatCount === 0) {
    const insertCat = db.prepare(
      `INSERT OR IGNORE INTO fee_categories (name, division, default_amount, frequency, description) VALUES (?, ?, ?, ?, ?)`
    );
    insertCat.run('Tuition & Development Levy', 'All Divisions', 2200, 'Per Term', 'Core instructional tuition, STEM laboratory access, and facility levy.');
    insertCat.run('School Transport & Bus Shuttle', 'All Divisions', 190, 'Per Term', 'Supervised morning pickup and afternoon drop-off transit route.');
    insertCat.run('Library, Lab & Digital Learning Fee', 'All Divisions', 140, 'Per Term', 'Digital library subscription, e-learning portal, and science consumables.');
    insertCat.run('Examination & Assessment Registration', 'Senior Secondary School', 350, 'Annual', 'IGCSE / WAEC mock and external certification administration.');
    insertCat.run('Admission Application & Placement Fee', 'All Divisions', 85, 'One-Time', 'Entrance evaluation and student dossier setup.');
  }

  // Website Events & Gallery
  const webEventsCount = (db.prepare('SELECT COUNT(*) as c FROM website_events').get() as { c: number }).c;
  if (webEventsCount === 0) {
    const insertWE = db.prepare(
      `INSERT INTO website_events (title, event_date, event_time, venue, division_scope, summary, is_published) VALUES (?, ?, ?, ?, ?, ?, 1)`
    );
    insertWE.run('2026/2027 Open House & Campus Tour', '2026-12-19', '09:30 AM', 'Royal Main Auditorium', 'All Divisions', 'Meet division principals, tour STEM laboratories, and preview Nursery-to-SSS classrooms.');
    insertWE.run('Annual Honours & Carols Festival', '2026-12-18', '11:00 AM', 'Royal Assembly Hall', 'All Divisions', 'Term 1 academic prize-giving ceremony and choral showcase for parents and families.');
    insertWE.run('Second Term Resumption & Orientation', '2027-01-11', '07:45 AM', 'All Division Wings', 'All Divisions', 'Full academic resumption for Nursery, Primary, JSS, and SSS students.');
  }

  const galleryCount = (db.prepare('SELECT COUNT(*) as c FROM website_gallery').get() as { c: number }).c;
  if (galleryCount === 0) {
    const insertWG = db.prepare(
      `INSERT INTO website_gallery (title, category, image_url, caption, is_published) VALUES (?, ?, ?, ?, 1)`
    );
    insertWG.run('Main Victoria Island Campus Courtyard', 'Campus Architecture', '/src/assets/images/school_campus_hero_1797412025496.jpg', 'Sunlit academic quadrangles connecting Primary and Secondary wings.');
    insertWG.run('Royal Crest & Leadership Honour Roll', 'Heritage & Identity', '/src/assets/images/school_crest_emblem_1797412025520.jpg', 'Our institutional crest symbolizing scholarship, integrity, and global citizenship.');
    insertWG.run('Executive Academic Leadership', 'Leadership', '/src/assets/images/admin_portrait_1797412025508.jpg', 'Dedicated educators guiding student excellence across all four divisions.');
  }

  const studentCount = (db.prepare('SELECT COUNT(*) as c FROM students').get() as { c: number }).c;
  if (studentCount > 0 && !force) {
    // Ensure secondary module demo tables are populated on upgraded existing DBs
    seedOperationalExtras();
    return;
  }

  if (force) {
    db.exec(`
      DELETE FROM activity_logs;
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
  }

  // Academic Terms
  const insertTerm = db.prepare(
    `INSERT OR IGNORE INTO academic_terms (session_name, term_name, start_date, end_date, is_current, record_source)
     VALUES (?, ?, ?, ?, ?, 'demo')`
  );
  insertTerm.run('2026/2027', 'First Term', '2026-09-07', '2026-12-18', 1);
  insertTerm.run('2026/2027', 'Second Term', '2027-01-11', '2027-04-02', 0);
  insertTerm.run('2026/2027', 'Third Term', '2027-04-26', '2027-07-23', 0);

  // Staff
  const insertStaff = db.prepare(
    `INSERT OR IGNORE INTO staff (
      staff_no, full_name, staff_type, role_title, department, division_scope,
      qualification, email, phone, employment_status, hire_date, monthly_salary,
      assigned_subjects, assigned_classes, record_source
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'demo')`
  );

  const staffSeed = [
    ['RTIS-STF-001', 'Dr. Evelyn Okonkwo', 'Teaching', 'Principal', 'Executive Leadership', 'All Divisions', 'Ph.D. Educational Leadership', 'e.okonkwo@royaltalented.edu', '+234 803 101 4401', 'Active', '2018-09-01', 4200, 'Academic Oversight', 'All Divisions'],
    ['RTIS-STF-002', 'Mr. Samuel Adebayo', 'Teaching', 'Vice Principal (Academics)', 'Academic Affairs', 'Junior & Senior Secondary', 'M.Ed. Curriculum Studies', 's.adebayo@royaltalented.edu', '+234 803 101 4402', 'Active', '2019-09-01', 3600, 'Use of English & Rhetoric', 'JSS 3 Honors, SSS 3 Executive'],
    ['RTIS-STF-003', 'Mrs. Grace Mensah', 'Teaching', 'Head of Nursery & Early Years', 'Early Years', 'Nursery School', 'B.Ed. Early Childhood', 'g.mensah@royaltalented.edu', '+234 803 101 4403', 'Active', '2020-01-15', 2400, 'Early Phonics, Montessori Numeracy', 'Nursery 1 Royal, Nursery 2 Gold'],
    ['RTIS-STF-004', 'Mr. David Kalu', 'Teaching', 'Senior Mathematics Educator', 'Sciences & Mathematics', 'Senior Secondary School', 'M.Sc. Applied Mathematics', 'd.kalu@royaltalented.edu', '+234 803 101 4404', 'Active', '2020-09-01', 2800, 'Further & Core Mathematics', 'JSS 1 Alpha, SSS 1 Science'],
    ['RTIS-STF-005', 'Ms. Amina Ibrahim', 'Teaching', 'Primary Literacy Lead', 'Primary Humanities', 'Primary School', 'B.A. English Education', 'a.ibrahim@royaltalented.edu', '+234 803 101 4405', 'Active', '2021-04-12', 2350, 'English Language & Reading', 'Primary 2 Sapphire, JSS 1 Alpha'],
    ['RTIS-STF-006', 'Mr. Victor Osei', 'Teaching', 'Physics & STEM Coordinator', 'Sciences & Mathematics', 'Junior & Senior Secondary', 'M.Sc. Physics', 'v.osei@royaltalented.edu', '+234 803 101 4406', 'Active', '2021-09-06', 2750, 'Senior Physics, Basic Science', 'JSS 1 Alpha, SSS 1 Science'],
    ['RTIS-STF-007', 'Mrs. Claire Nwachukwu', 'Teaching', 'Primary STEM Teacher', 'Primary Sciences', 'Primary School', 'B.Sc. Ed. Integrated Science', 'c.nwachukwu@royaltalented.edu', '+234 803 101 4407', 'Active', '2022-09-01', 2250, 'Primary Mathematics, Elementary Science', 'Primary 5 Crown'],
    ['RTIS-STF-008', 'Mr. Chinedu Eze', 'Teaching', 'Economics & Commerce Teacher', 'Commercial & Humanities', 'Senior Secondary School', 'M.Sc. Economics', 'c.eze@royaltalented.edu', '+234 803 101 4408', 'Active', '2023-01-10', 2550, 'Economics & Global Trade', 'SSS 3 Executive'],
    ['RTIS-STF-009', 'Mrs. Beatrice Balogun', 'Non-Teaching', 'Chief Accountant / Bursar', 'Finance & Bursary', 'All Divisions', 'CPA, B.Sc. Accounting', 'b.balogun@royaltalented.edu', '+234 803 101 4409', 'Active', '2019-03-01', 3300, 'Finance Administration', 'Bursary'],
    ['RTIS-STF-010', 'Ms. Hannah Tetteh', 'Non-Teaching', 'Head Librarian', 'Library & Media Center', 'All Divisions', 'MLS Library Science', 'h.tetteh@royaltalented.edu', '+234 803 101 4410', 'Active', '2021-02-01', 2100, 'Library Services', 'Media Center'],
    ['RTIS-STF-011', 'Mr. Kelvin Peters', 'Non-Teaching', 'Admissions Registrar', 'Admissions Office', 'All Divisions', 'B.Sc. Public Administration', 'k.peters@royaltalented.edu', '+234 803 101 4411', 'Active', '2022-05-01', 2300, 'Enrollment Registry', 'Admissions'],
    ['RTIS-STF-012', 'Mr. Raymond Musa', 'Non-Teaching', 'Fleet & Transport Supervisor', 'Campus Operations', 'All Divisions', 'Diploma Fleet Logistics', 'r.musa@royaltalented.edu', '+234 803 101 4412', 'Active', '2020-11-01', 1850, 'Transport Operations', 'Campus Fleet'],
  ];
  for (const s of staffSeed) {
    insertStaff.run(...s);
  }

  // Parents
  const insertParent = db.prepare(
    `INSERT INTO parents (full_name, relationship, email, phone, occupation, address, emergency_contact, record_source)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'demo')`
  );
  const parentSeed = [
    ['Chief & Mrs. Adeyemi Oluwaseun', 'Father', 'adeyemi.family@example.com', '+234 802 550 1101', 'Civil Engineer', '14 Admiralty Way, Lekki Phase 1', '+234 802 550 1199'],
    ['Dr. Ngozi Nwosu', 'Mother', 'ngozi.nwosu@example.com', '+234 802 550 1102', 'Consultant Pediatrician', '8 Bourdillon Road, Ikoyi', '+234 802 550 1188'],
    ['Mr. Tariq Danjuma', 'Father', 't.danjuma@example.com', '+234 802 550 1103', 'Maritime Executive', '22 Glover Road, Ikoyi', '+234 802 550 1177'],
    ['Mrs. Abimbola Lawson', 'Mother', 'abimbola.lawson@example.com', '+234 802 550 1104', 'Corporate Counsel', '5 Akin Adesola St, Victoria Island', '+234 802 550 1166'],
    ['Engr. Emeka Okafor', 'Father', 'emeka.okafor@example.com', '+234 802 550 1105', 'Energy Systems Director', '19 Banana Island Road', '+234 802 550 1155'],
    ['Mrs. Zainab Bello', 'Mother', 'zainab.bello@example.com', '+234 802 550 1106', 'Architect', '31 Adeola Odeku, Victoria Island', '+234 802 550 1144'],
    ['Mr. Patrick Boateng', 'Father', 'p.boateng@example.com', '+234 802 550 1107', 'Investment Banker', '11 Walter Carrington Crescent', '+234 802 550 1133'],
    ['Dr. Folake Shonibare', 'Mother', 'folake.shonibare@example.com', '+234 802 550 1108', 'University Professor', '7 Osborne Foreshore Estate', '+234 802 550 1122'],
  ];
  for (const p of parentSeed) {
    insertParent.run(...p);
  }

  const staffRows = db.prepare('SELECT id, full_name FROM staff').all() as Array<{ id: number; full_name: string }>;
  const staffByName = new Map(staffRows.map((r) => [r.full_name, r.id]));
  const parentRows = db.prepare('SELECT id, full_name, phone FROM parents').all() as Array<{ id: number; full_name: string; phone: string }>;

  // Classes
  const insertClass = db.prepare(
    `INSERT OR IGNORE INTO classes (name, division, grade_level, arm, class_teacher_id, class_teacher_name, room_number, capacity, record_source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'demo')`
  );
  const classSeed = [
    ['Nursery 1 Royal', 'Nursery School', 'Nursery 1', 'Royal', staffByName.get('Mrs. Grace Mensah') ?? null, 'Mrs. Grace Mensah', 'EY-101', 20],
    ['Nursery 2 Gold', 'Nursery School', 'Nursery 2', 'Gold', staffByName.get('Mrs. Grace Mensah') ?? null, 'Mrs. Grace Mensah', 'EY-104', 22],
    ['Primary 2 Sapphire', 'Primary School', 'Primary 2', 'Sapphire', staffByName.get('Ms. Amina Ibrahim') ?? null, 'Ms. Amina Ibrahim', 'PR-202', 26],
    ['Primary 5 Crown', 'Primary School', 'Primary 5', 'Crown', staffByName.get('Mrs. Claire Nwachukwu') ?? null, 'Mrs. Claire Nwachukwu', 'PR-208', 28],
    ['JSS 1 Alpha', 'Junior Secondary School', 'JSS 1', 'Alpha', staffByName.get('Mr. Victor Osei') ?? null, 'Mr. Victor Osei', 'JS-301', 30],
    ['JSS 3 Honors', 'Junior Secondary School', 'JSS 3', 'Honors', staffByName.get('Mr. Samuel Adebayo') ?? null, 'Mr. Samuel Adebayo', 'JS-306', 30],
    ['SSS 1 Science', 'Senior Secondary School', 'SSS 1', 'Science', staffByName.get('Mr. David Kalu') ?? null, 'Mr. David Kalu', 'SS-401', 30],
    ['SSS 3 Executive', 'Senior Secondary School', 'SSS 3', 'Executive', staffByName.get('Mr. Chinedu Eze') ?? null, 'Mr. Chinedu Eze', 'SS-405', 28],
  ];
  for (const c of classSeed) {
    insertClass.run(...c);
  }

  const classRows = db.prepare('SELECT id, name, division FROM classes').all() as Array<{ id: number; name: string; division: string }>;
  const classByName = new Map(classRows.map((c) => [c.name, c]));

  // Subjects
  const insertSubject = db.prepare(
    `INSERT OR IGNORE INTO subjects (code, title, division, department, weekly_periods, lead_teacher_name, is_core, record_source)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'demo')`
  );
  const subjectSeed = [
    ['NUR-LIT', 'Early Phonics & Literacy', 'Nursery School', 'Early Years', 5, 'Mrs. Grace Mensah', 1],
    ['NUR-NUM', 'Montessori Numeracy', 'Nursery School', 'Early Years', 5, 'Mrs. Grace Mensah', 1],
    ['PRI-ENG', 'English Language & Reading', 'Primary School', 'Primary Humanities', 6, 'Ms. Amina Ibrahim', 1],
    ['PRI-MTH', 'Primary Mathematics', 'Primary School', 'Primary Sciences', 6, 'Mrs. Claire Nwachukwu', 1],
    ['PRI-SCI', 'Elementary Science & Discovery', 'Primary School', 'Primary Sciences', 4, 'Mrs. Claire Nwachukwu', 1],
    ['JSS-MTH', 'Junior Secondary Mathematics', 'Junior Secondary School', 'Sciences & Mathematics', 5, 'Mr. David Kalu', 1],
    ['JSS-ENG', 'English Studies & Literature', 'Junior Secondary School', 'Commercial & Humanities', 5, 'Ms. Amina Ibrahim', 1],
    ['JSS-BSC', 'Basic Science & Technology', 'Junior Secondary School', 'Sciences & Mathematics', 4, 'Mr. Victor Osei', 1],
    ['SSS-MTH', 'Further & Core Mathematics', 'Senior Secondary School', 'Sciences & Mathematics', 6, 'Mr. David Kalu', 1],
    ['SSS-PHY', 'Senior Physics', 'Senior Secondary School', 'Sciences & Mathematics', 5, 'Mr. Victor Osei', 1],
    ['SSS-ENG', 'Use of English & Rhetoric', 'Senior Secondary School', 'Academic Affairs', 5, 'Mr. Samuel Adebayo', 1],
    ['SSS-ECO', 'Economics & Global Trade', 'Senior Secondary School', 'Commercial & Humanities', 4, 'Mr. Chinedu Eze', 0],
  ];
  for (const sub of subjectSeed) {
    insertSubject.run(...sub);
  }

  // Students (16 across all 4 divisions with structured RTIS-YYYY-0001 IDs)
  const insertStudent = db.prepare(
    `INSERT OR IGNORE INTO students (
      admission_no, full_name, first_name, middle_name, surname, gender, date_of_birth,
      division, class_id, class_name, guardian_id, guardian_name, guardian_phone,
      status, enrollment_date, address, nationality, state_of_origin, previous_school,
      admission_type, academic_session, term_name, record_source
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?, ?, 'Nigerian', ?, ?, 'Regular Intake', '2026/2027', 'First Term', 'demo')`
  );

  const studentSeed = [
    ['RTIS-2026-0001', 'Toluwanimi Oluwaseun', 'Toluwanimi', 'Grace', 'Oluwaseun', 'Female', '2022-03-14', 'Nursery School', 'Nursery 1 Royal', 0, '2026-09-07', '14 Admiralty Way, Lekki Phase 1', 'Ogun', 'Early Care Center'],
    ['RTIS-2026-0002', 'Kamsiyochukwu Nwosu', 'Kamsiyochukwu', 'David', 'Nwosu', 'Male', '2022-06-21', 'Nursery School', 'Nursery 1 Royal', 1, '2026-09-07', '8 Bourdillon Road, Ikoyi', 'Anambra', 'Home Care'],
    ['RTIS-2026-0003', 'Farida Danjuma', 'Farida', 'Amina', 'Danjuma', 'Female', '2021-01-11', 'Nursery School', 'Nursery 2 Gold', 2, '2025-09-08', '22 Glover Road, Ikoyi', 'Taraba', 'Royal Crèche'],
    ['RTIS-2026-0004', 'Jason Boateng', 'Jason', 'Kwame', 'Boateng', 'Male', '2021-04-02', 'Nursery School', 'Nursery 2 Gold', 6, '2025-09-08', '11 Walter Carrington Crescent', 'Lagos', 'Sunshine Nursery'],
    ['RTIS-2026-0005', 'Chisom Okafor', 'Chisom', 'Ada', 'Okafor', 'Female', '2018-08-19', 'Primary School', 'Primary 2 Sapphire', 4, '2024-09-09', '19 Banana Island Road', 'Enugu', 'RTIS Nursery'],
    ['RTIS-2026-0006', 'Damilare Lawson', 'Damilare', 'Tunde', 'Lawson', 'Male', '2018-11-05', 'Primary School', 'Primary 2 Sapphire', 3, '2024-09-09', '5 Akin Adesola St, Victoria Island', 'Lagos', 'RTIS Nursery'],
    ['RTIS-2026-0007', 'Aisha Bello', 'Aisha', 'Zainab', 'Bello', 'Female', '2015-05-23', 'Primary School', 'Primary 5 Crown', 5, '2022-09-05', '31 Adeola Odeku, Victoria Island', 'Kano', 'Crestwood Prep'],
    ['RTIS-2026-0008', 'Ethan Shonibare', 'Ethan', 'Olu', 'Shonibare', 'Male', '2015-09-12', 'Primary School', 'Primary 5 Crown', 7, '2022-09-05', '7 Osborne Foreshore Estate', 'Oyo', 'St. Saviours Primary'],
    ['RTIS-2026-0009', 'Moyosore Oluwaseun', 'Moyosore', 'Deborah', 'Oluwaseun', 'Female', '2013-02-28', 'Junior Secondary School', 'JSS 1 Alpha', 0, '2024-09-09', '14 Admiralty Way, Lekki Phase 1', 'Ogun', 'RTIS Primary'],
    ['RTIS-2026-0010', 'Chukwuemeka Nwosu', 'Chukwuemeka', 'Victor', 'Nwosu', 'Male', '2013-07-17', 'Junior Secondary School', 'JSS 1 Alpha', 1, '2024-09-09', '8 Bourdillon Road, Ikoyi', 'Anambra', 'RTIS Primary'],
    ['RTIS-2026-0011', 'Yasmin Danjuma', 'Yasmin', 'Halima', 'Danjuma', 'Female', '2011-10-09', 'Junior Secondary School', 'JSS 3 Honors', 2, '2022-09-05', '22 Glover Road, Ikoyi', 'Taraba', 'Horizon Primary'],
    ['RTIS-2026-0012', 'Nathaniel Lawson', 'Nathaniel', 'Segun', 'Lawson', 'Male', '2011-12-03', 'Junior Secondary School', 'JSS 3 Honors', 3, '2022-09-05', '5 Akin Adesola St, Victoria Island', 'Lagos', 'Corona School'],
    ['RTIS-2026-0013', 'Adanna Okafor', 'Adanna', 'Chidinma', 'Okafor', 'Female', '2010-04-16', 'Senior Secondary School', 'SSS 1 Science', 4, '2023-09-04', '19 Banana Island Road', 'Enugu', 'RTIS JSS'],
    ['RTIS-2026-0014', 'Ibrahim Bello', 'Ibrahim', 'Musa', 'Bello', 'Male', '2010-06-30', 'Senior Secondary School', 'SSS 1 Science', 5, '2023-09-04', '31 Adeola Odeku, Victoria Island', 'Kano', 'RTIS JSS'],
    ['RTIS-2026-0015', 'Nadia Boateng', 'Nadia', 'Abena', 'Boateng', 'Female', '2009-01-25', 'Senior Secondary School', 'SSS 3 Executive', 6, '2021-09-06', '11 Walter Carrington Crescent', 'Lagos', 'Accra International'],
    ['RTIS-2026-0016', 'Oluwatobi Shonibare', 'Oluwatobi', 'Samuel', 'Shonibare', 'Male', '2009-03-08', 'Senior Secondary School', 'SSS 3 Executive', 7, '2021-09-06', '7 Osborne Foreshore Estate', 'Oyo', 'RTIS JSS'],
  ] as const;

  for (const st of studentSeed) {
    const cls = classByName.get(st[8]);
    const parent = parentRows[st[9]] ?? parentRows[0];
    insertStudent.run(
      st[0], st[1], st[2], st[3], st[4], st[5], st[6], st[7],
      cls?.id ?? null, st[8],
      parent?.id ?? null, parent?.full_name ?? 'Registered Guardian', parent?.phone ?? '+234 800 000 0000',
      st[10], st[11], st[12], st[13]
    );
  }

  const allStudents = db.prepare('SELECT id, admission_no, full_name, division, class_id, class_name, enrollment_date FROM students').all() as Array<{
    id: number; admission_no: string; full_name: string; division: string; class_id: number; class_name: string; enrollment_date: string;
  }>;

  const allSubjects = db.prepare('SELECT id, code, title, division FROM subjects').all() as Array<{
    id: number; code: string; title: string; division: string;
  }>;

  // Student History
  const insertHistory = db.prepare(
    `INSERT INTO student_history (student_id, session_name, term_name, division, class_name, event_type, notes, recorded_by)
     VALUES (?, '2026/2027', 'First Term', ?, ?, 'Enrollment', ?, 'Academic Registry')`
  );
  for (const s of allStudents) {
    insertHistory.run(s.id, s.division, s.class_name, `Active placement in ${s.class_name} (${s.admission_no}).`);
  }

  // Attendance for recent school days
  const insertAtt = db.prepare(
    `INSERT OR IGNORE INTO attendance (student_id, class_id, attendance_date, status, remarks, recorded_by, record_source)
     VALUES (?, ?, ?, ?, ?, ?, 'demo')`
  );
  const dates = ['2026-12-14', '2026-12-15', '2026-12-16'];
  allStudents.forEach((student, idx) => {
    dates.forEach((d, dIdx) => {
      let status: 'Present' | 'Absent' | 'Late' | 'Excused' = 'Present';
      let remark = '';
      if ((idx + dIdx) % 13 === 0) {
        status = 'Late';
        remark = 'Traffic delay on bridge';
      } else if ((idx + dIdx) % 19 === 0) {
        status = 'Excused';
        remark = 'Medical appointment';
      }
      insertAtt.run(student.id, student.class_id, d, status, remark, 'Academic Registry');
    });
  });

  // Exam results
  const insertExam = db.prepare(
    `INSERT OR IGNORE INTO exam_results (
      student_id, class_id, subject_id, term_name, session_name,
      ca1_score, ca2_score, exam_score, total_score, grade, teacher_remark, principal_remark, record_source
    ) VALUES (?, ?, ?, 'First Term', '2026/2027', ?, ?, ?, ?, ?, ?, ?, 'demo')`
  );

  allStudents.forEach((student, sIdx) => {
    const divSubjects = allSubjects.filter((sub) => sub.division === student.division);
    divSubjects.forEach((sub, subIdx) => {
      const ca1 = 15 + ((sIdx * 3 + subIdx * 2) % 5);
      const ca2 = 14 + ((sIdx * 2 + subIdx * 3) % 6);
      const exam = 44 + ((sIdx * 7 + subIdx * 5) % 15);
      const total = Math.min(99, ca1 + ca2 + exam);
      const grade =
        total >= 85 ? 'A+' : total >= 75 ? 'A' : total >= 65 ? 'B' : total >= 55 ? 'C' : total >= 50 ? 'D' : 'F';
      const remark =
        total >= 80
          ? 'Outstanding mastery and analytical clarity.'
          : total >= 70
          ? 'Strong academic engagement throughout the term.'
          : 'Steady progress; encouraged to deepen revision practice.';
      const pRemark =
        total >= 80
          ? 'Commendable scholar; maintain leadership and discipline.'
          : 'Satisfactory result; keep striving for higher distinction.';
      insertExam.run(student.id, student.class_id, sub.id, ca1, ca2, exam, total, grade, remark, pRemark);
    });
  });

  // Fee Transactions
  const insertFee = db.prepare(
    `INSERT OR IGNORE INTO fee_transactions (
      receipt_no, student_id, student_name, division, class_name, fee_category,
      term_name, session_name, amount_due, discount_amount, amount_paid, balance, payment_method,
      payment_status, transaction_date, notes, recorded_by, record_source
    ) VALUES (?, ?, ?, ?, ?, ?, 'First Term', '2026/2027', ?, ?, ?, ?, ?, ?, ?, ?, 'Mrs. Beatrice Balogun', 'demo')`
  );

  const feeDates = [
    '2026-09-10', '2026-09-14', '2026-09-21', '2026-10-04',
    '2026-10-18', '2026-11-03', '2026-11-19', '2026-12-02',
  ];

  allStudents.forEach((student, idx) => {
    const tuitionDue =
      student.division === 'Nursery School'
        ? 1800
        : student.division === 'Primary School'
        ? 2200
        : student.division === 'Junior Secondary School'
        ? 2700
        : 3200;

    const discount = idx % 6 === 0 ? 150 : 0;
    const netDue = tuitionDue - discount;
    let paid = netDue;
    let method = idx % 3 === 0 ? 'Bank Transfer' : idx % 3 === 1 ? 'Card' : 'Cheque';
    let status: 'Paid' | 'Partial' | 'Outstanding' = 'Paid';

    if (idx % 5 === 2) {
      paid = Math.round(netDue * 0.6);
      status = 'Partial';
    } else if (idx % 7 === 4) {
      paid = 0;
      method = 'Pending';
      status = 'Outstanding';
    }

    const balance = Math.max(0, netDue - paid);
    const txDate = feeDates[idx % feeDates.length];
    insertFee.run(
      `RCP-2026-${String(idx + 101).padStart(4, '0')}`,
      student.id,
      student.full_name,
      student.division,
      student.class_name,
      'Tuition & Development Levy',
      tuitionDue,
      discount,
      paid,
      balance,
      method,
      status,
      txDate,
      discount > 0 ? 'Sibling Merit Scholarship Applied' : 'Standard Term Billing'
    );
  });

  // Admissions
  const insertAdmission = db.prepare(
    `INSERT OR IGNORE INTO admissions (
      application_no, applicant_name, gender, date_of_birth, applying_division, target_class,
      guardian_name, guardian_phone, guardian_email, previous_school, assessment_score,
      status, submitted_date, notes, record_source
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'demo')`
  );
  const admissionSeed = [
    ['ADM-2026-401', 'Zara Adebola', 'Female', '2022-07-08', 'Nursery School', 'Nursery 1 Royal', 'Mrs. Ronke Adebola', '+234 805 400 1001', 'r.adebola@example.com', 'Little Stars Crèche', null, 'Under Review', '2026-12-12', 'Birth certificate and immunization record verified.'],
    ['ADM-2026-402', 'Daniel Chukwudi', 'Male', '2017-05-14', 'Primary School', 'Primary 3', 'Mr. Collins Chukwudi', '+234 805 400 1002', 'c.chukwudi@example.com', 'Crestwood Elementary', 84, 'Accepted', '2026-12-09', 'Strong literacy and numeracy placement score.'],
    ['ADM-2026-403', 'Mariam Suleiman', 'Female', '2013-09-22', 'Junior Secondary School', 'JSS 1 Alpha', 'Alhaji Musa Suleiman', '+234 805 400 1003', 'm.suleiman@example.com', 'Horizon International Primary', 79, 'Entrance Exam', '2026-12-10', 'Oral interview scheduled for Friday 10:00 AM.'],
    ['ADM-2026-404', 'Christopher Mensah-Bonsu', 'Male', '2010-11-18', 'Senior Secondary School', 'SSS 1 Science', 'Dr. Kwame Mensah-Bonsu', '+234 805 400 1004', 'k.mensah@example.com', 'St. Jude Grammar School', 91, 'Accepted', '2026-12-06', 'Honours STEM scholarship candidate.'],
    ['ADM-2026-405', 'Sophia Alabi', 'Female', '2021-08-30', 'Nursery School', 'Nursery 2 Gold', 'Mr. Femi Alabi', '+234 805 400 1005', 'f.alabi@example.com', 'Home Care', null, 'Submitted', '2026-12-15', 'Awaiting campus tour confirmation.'],
  ];
  for (const a of admissionSeed) {
    insertAdmission.run(...a);
  }

  // Library Books
  const insertBook = db.prepare(
    `INSERT OR IGNORE INTO library_books (isbn, title, author, category, division_level, shelf_location, total_copies, available_copies, record_source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'demo')`
  );
  const bookSeed = [
    ['978-0-19-839021-3', 'Cambridge Primary Mathematics Stage 5', 'Emma Low', 'Mathematics', 'Primary School', 'Rack B-04', 18, 16],
    ['978-1-108-43665-6', 'Cambridge IGCSE Physics Coursebook', 'David Sang', 'Sciences', 'Senior Secondary School', 'Rack D-12', 14, 12],
    ['978-0-14-136542-8', 'The Oxford Treasury of Classic Stories', 'Michael Harrison', 'Literature', 'Primary & JSS', 'Rack A-08', 10, 9],
    ['978-0-7232-9512-9', 'Early Years Phonics Discovery Pack', 'Ladybird Press', 'Early Literacy', 'Nursery School', 'Corner EY-02', 24, 24],
    ['978-0-521-18634-6', 'Principles of Economics for Senior Schools', 'Colin Bamford', 'Economics', 'Senior Secondary School', 'Rack E-03', 12, 11],
    ['978-0-19-912953-9', 'New General Mathematics for JSS 1', 'M.F. Macrae', 'Mathematics', 'Junior Secondary School', 'Rack C-01', 20, 19],
  ];
  for (const b of bookSeed) {
    insertBook.run(...b);
  }

  const books = db.prepare('SELECT id, title FROM library_books').all() as Array<{ id: number; title: string }>;
  if (books.length >= 3) {
    const insertLoan = db.prepare(
      `INSERT INTO library_loans (book_id, borrower_name, borrower_type, borrower_ref, issue_date, due_date, return_date, status, record_source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'demo')`
    );
    insertLoan.run(books[0].id, 'Aisha Bello', 'Student', 'RTIS-2026-0007', '2026-12-03', '2026-12-17', null, 'Borrowed');
    insertLoan.run(books[1].id, 'Adanna Okafor', 'Student', 'RTIS-2026-0013', '2026-11-28', '2026-12-12', null, 'Overdue');
    insertLoan.run(books[2].id, 'Moyosore Oluwaseun', 'Student', 'RTIS-2026-0009', '2026-11-20', '2026-12-04', '2026-12-03', 'Returned');
  }

  // Transport Routes
  const insertRoute = db.prepare(
    `INSERT OR IGNORE INTO transport_routes (
      route_code, route_name, bus_number, driver_name, driver_phone, attendant_name,
      pickup_schedule, dropoff_schedule, capacity, assigned_students, monthly_fee, status, record_source
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'demo')`
  );
  const routeSeed = [
    ['RTE-01', 'Ikoyi & Osborne Foreshore Loop', 'RTIS-BUS-01', 'Mr. Sunday Peters', '+234 809 300 2101', 'Ms. Joy Udoh', '06:45 AM', '03:30 PM', 32, 24, 180, 'Active'],
    ['RTE-02', 'Lekki Phase 1 Express', 'RTIS-BUS-02', 'Mr. Godwin Akpan', '+234 809 300 2102', 'Mrs. Comfort Obi', '06:30 AM', '03:45 PM', 36, 31, 210, 'Active'],
    ['RTE-03', 'Victoria Island & Eko Atlantic', 'RTIS-BUS-03', 'Mr. Musa Abdullahi', '+234 809 300 2103', 'Ms. Esther Dan', '07:00 AM', '03:20 PM', 28, 22, 165, 'Active'],
    ['RTE-04', 'Banana Island & Parkview Shuttle', 'RTIS-BUS-04', 'Mr. Ibrahim Sani', '+234 809 300 2104', 'Mrs. Peace Kola', '06:50 AM', '03:35 PM', 24, 16, 195, 'Active'],
  ];
  for (const r of routeSeed) {
    insertRoute.run(...r);
  }

  // Announcements
  const insertAnnouncement = db.prepare(
    `INSERT INTO announcements (title, message, audience, priority, is_public, author_name, author_role, published_at, record_source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'demo')`
  );
  insertAnnouncement.run(
    'First Term Terminal Examinations & Report Card Release',
    'End-of-term examinations conclude on December 16. Official terminal report cards will be published via the Academic Registry on December 18.',
    'All School',
    'Important',
    1,
    'Dr. Evelyn Okonkwo',
    'Principal',
    '2026-12-10 09:00:00'
  );
  insertAnnouncement.run(
    'Second Term Tuition Schedule & Early Settlement Rebate',
    'Parents and guardians are advised that Second Term invoices are now open in the Bursary Office. Early settlements before January 5 receive priority bus seat renewal.',
    'Parents',
    'Standard',
    1,
    'Mrs. Beatrice Balogun',
    'Accountant',
    '2026-12-13 11:30:00'
  );
  insertAnnouncement.run(
    'Faculty Moderation Workshop for Senior Secondary Scripts',
    'All Senior Secondary educators should submit moderated CA and Exam grade sheets before 4:00 PM on Thursday.',
    'Staff Only',
    'Urgent',
    0,
    'Mr. Samuel Adebayo',
    'Vice Principal',
    '2026-12-15 08:15:00'
  );

  // Direct Messages
  const insertMsg = db.prepare(
    `INSERT INTO direct_messages (sender_name, sender_role, recipient_group, subject, body, sent_at, record_source)
     VALUES (?, ?, ?, ?, ?, ?, 'demo')`
  );
  insertMsg.run(
    'Dr. Evelyn Okonkwo',
    'Principal',
    'All Division Heads',
    'Preparedness for End-of-Term Honors Assembly',
    'Please confirm top three academic and character award nominees for Nursery, Primary, JSS, and SSS by Wednesday noon.',
    '2026-12-15 10:20:00'
  );
  insertMsg.run(
    'Mr. Kelvin Peters',
    'Admission Officer',
    'School Administration',
    'Weekly Admissions Pipeline Summary',
    'Five new prospective applications received across Nursery and Senior Secondary divisions; two candidates scored above 80% in placement testing.',
    '2026-12-15 14:45:00'
  );

  // Initial Activity Logs
  const insertLog = db.prepare(
    `INSERT INTO activity_logs (actor_name, actor_role, module, action, summary, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  insertLog.run('Dr. Evelyn Okonkwo', 'Principal', 'academics', 'Published Schedule', 'Confirmed 2026/2027 First Term examination timetable across all divisions.', '2026-12-14 09:12:00');
  insertLog.run('Mrs. Beatrice Balogun', 'Accountant', 'finance', 'Recorded Payment', 'Posted First Term tuition settlement RCP-2026-0116 for Oluwatobi Shonibare.', '2026-12-14 13:40:00');
  insertLog.run('Mr. Kelvin Peters', 'Admission Officer', 'admissions', 'Reviewed Application', 'Updated placement assessment for Christopher Mensah-Bonsu (SSS 1 Science).', '2026-12-15 11:05:00');
  insertLog.run('Ms. Hannah Tetteh', 'Librarian', 'library', 'Updated Catalog', 'Flagged overdue library return reminder for Cambridge IGCSE Physics Coursebook.', '2026-12-15 15:20:00');

  seedOperationalExtras();
}

export function seedOperationalExtras(): void {
  const staffRows = db.prepare('SELECT id, full_name, role_title, monthly_salary FROM staff ORDER BY id ASC').all() as Array<{
    id: number; full_name: string; role_title: string; monthly_salary: number;
  }>;
  const classRows = db.prepare('SELECT id, name, division, room_number, class_teacher_name FROM classes ORDER BY id ASC').all() as Array<{
    id: number; name: string; division: string; room_number: string; class_teacher_name: string;
  }>;
  const subjectRows = db.prepare('SELECT id, title, division, lead_teacher_name FROM subjects ORDER BY id ASC').all() as Array<{
    id: number; title: string; division: string; lead_teacher_name: string;
  }>;
  const routeRows = db.prepare('SELECT id, bus_number FROM transport_routes ORDER BY id ASC').all() as Array<{
    id: number; bus_number: string;
  }>;

  // Staff Attendance
  const saCount = (db.prepare('SELECT COUNT(*) as c FROM staff_attendance').get() as { c: number }).c;
  if (saCount === 0 && staffRows.length > 0) {
    const insSA = db.prepare(
      `INSERT OR IGNORE INTO staff_attendance (staff_id, attendance_date, status, check_in_time, remarks, recorded_by, record_source)
       VALUES (?, '2026-12-16', ?, ?, ?, 'HR Registry', 'demo')`
    );
    staffRows.forEach((st, idx) => {
      const status = idx === 7 ? 'Late' : 'Present';
      insSA.run(st.id, status, status === 'Late' ? '08:15 AM' : '07:35 AM', status === 'Late' ? 'Bridge traffic' : 'On duty');
    });
  }

  // Staff Leaves
  const slCount = (db.prepare('SELECT COUNT(*) as c FROM staff_leaves').get() as { c: number }).c;
  if (slCount === 0 && staffRows.length >= 6) {
    const insSL = db.prepare(
      `INSERT INTO staff_leaves (staff_id, leave_type, start_date, end_date, reason, status, approved_by, record_source)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'demo')`
    );
    insSL.run(staffRows[4].id, 'Annual Leave', '2026-12-21', '2027-01-04', 'Scheduled winter family break', 'Approved', 'Dr. Evelyn Okonkwo');
    insSL.run(staffRows[5].id, 'Conference / CPD', '2027-01-14', '2027-01-16', 'Cambridge STEM Regional Educators Workshop', 'Pending', '');
  }

  // Staff Payroll
  const spCount = (db.prepare('SELECT COUNT(*) as c FROM staff_payroll').get() as { c: number }).c;
  if (spCount === 0 && staffRows.length > 0) {
    const insSP = db.prepare(
      `INSERT INTO staff_payroll (staff_id, pay_month, basic_salary, allowances, deductions, net_pay, payment_status, paid_date, recorded_by, record_source)
       VALUES (?, '2026-12', ?, ?, ?, ?, 'Paid', '2026-12-15', 'Mrs. Beatrice Balogun', 'demo')`
    );
    for (const st of staffRows) {
      const allow = Math.round(st.monthly_salary * 0.12);
      const ded = Math.round(st.monthly_salary * 0.05);
      insSP.run(st.id, st.monthly_salary, allow, ded, st.monthly_salary + allow - ded);
    }
  }

  // Staff Reviews
  const srCount = (db.prepare('SELECT COUNT(*) as c FROM staff_reviews').get() as { c: number }).c;
  if (srCount === 0 && staffRows.length >= 4) {
    const insSR = db.prepare(
      `INSERT INTO staff_reviews (staff_id, review_period, rating, strengths, goals, reviewer_name, review_date, record_source)
       VALUES (?, '2026/2027 First Term', ?, ?, ?, 'Dr. Evelyn Okonkwo', '2026-12-12', 'demo')`
    );
    insSR.run(staffRows[3].id, 5, 'Consistently elevates SSS Mathematics distinction rates and mentors STEM club finalists.', 'Lead Term 2 Olympiad preparation workshops.');
    insSR.run(staffRows[2].id, 5, 'Exemplary Early Years classroom warmth and parent communication.', 'Expand phonics audio pack library.');
  }

  // Timetables
  const ttCount = (db.prepare('SELECT COUNT(*) as c FROM timetables').get() as { c: number }).c;
  if (ttCount === 0 && classRows.length > 0 && subjectRows.length > 0) {
    const insTT = db.prepare(
      `INSERT INTO timetables (class_id, day_of_week, period_time, subject_id, subject_title, teacher_name, room, record_source)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'demo')`
    );
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
    const slots = ['08:00 - 09:00', '09:00 - 10:00', '10:30 - 11:30', '11:30 - 12:30'];
    for (const cls of classRows) {
      const divSubs = subjectRows.filter((s) => s.division === cls.division);
      const subsToUse = divSubs.length > 0 ? divSubs : subjectRows;
      days.forEach((day, dIdx) => {
        slots.slice(0, 3).forEach((slot, sIdx) => {
          const sub = subsToUse[(dIdx + sIdx) % subsToUse.length];
          insTT.run(cls.id, day, slot, sub.id, sub.title, sub.lead_teacher_name, cls.room_number);
        });
      });
    }
  }

  // Academic Calendar Events
  const aeCount = (db.prepare('SELECT COUNT(*) as c FROM academic_events').get() as { c: number }).c;
  if (aeCount === 0) {
    const insAE = db.prepare(
      `INSERT INTO academic_events (title, category, division_scope, start_date, end_date, description, record_source)
       VALUES (?, ?, ?, ?, ?, ?, 'demo')`
    );
    insAE.run('First Term Terminal Examinations', 'Examination', 'All Divisions', '2026-12-09', '2026-12-16', 'Formal summative examinations across Primary, JSS, and SSS.');
    insAE.run('End-of-Term Honours & Report Card Release', 'PTA & Governance', 'All Divisions', '2026-12-18', '2026-12-18', 'Term 1 closing assembly and official digital/printed report card issuance.');
    insAE.run('Winter Mid-Year Recess', 'Holiday', 'All Divisions', '2026-12-19', '2027-01-10', 'School closed for Christmas & New Year break.');
    insAE.run('Second Term Resumption', 'Resumption', 'All Divisions', '2027-01-11', '2027-01-11', 'Classes resume promptly at 7:45 AM across all four divisions.');
    insAE.run('Inter-House Athletics & STEM Fair', 'Sports & Culture', 'Primary & Secondary', '2027-02-19', '2027-02-20', 'Annual track & field championship combined with student science exhibition.');
  }

  // Expenses
  const expCount = (db.prepare('SELECT COUNT(*) as c FROM expenses').get() as { c: number }).c;
  if (expCount === 0) {
    const insExp = db.prepare(
      `INSERT OR IGNORE INTO expenses (voucher_no, category, description, vendor_name, amount, expense_date, payment_method, approved_by, recorded_by, record_source)
       VALUES (?, ?, ?, ?, ?, ?, 'Bank Transfer', 'Dr. Evelyn Okonkwo', 'Mrs. Beatrice Balogun', 'demo')`
    );
    insExp.run('EXP-2026-001', 'Laboratory & STEM Supplies', 'Physics optics benches and chemistry titration glassware', 'Apex Scientific Ltd', 1850, '2026-11-12');
    insExp.run('EXP-2026-002', 'Campus Utilities & Solar Power', 'Hybrid solar battery servicing & monthly power grid', 'Victoria Island Power Co.', 2400, '2026-11-28');
    insExp.run('EXP-2026-003', 'Library Acquisitions', 'Cambridge IGCSE and Early Phonics textbook restock', 'Oxford University Press', 1290, '2026-12-04');
  }

  // Vehicle Maintenance
  const vmCount = (db.prepare('SELECT COUNT(*) as c FROM vehicle_maintenance').get() as { c: number }).c;
  if (vmCount === 0 && routeRows.length >= 2) {
    const insVM = db.prepare(
      `INSERT INTO vehicle_maintenance (route_id, service_date, maintenance_type, cost, service_vendor, next_due_date, status, notes, record_source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'demo')`
    );
    insVM.run(routeRows[0].id, '2026-12-01', 'Quarterly Brake & Tire Inspection', 320, 'Royal Fleet Care Center', '2027-03-01', 'Completed', 'All safety checks certified.');
    insVM.run(routeRows[1].id, '2026-12-10', 'AC Compressor & Engine Oil Service', 410, 'Island Motors Workshop', '2027-03-10', 'Completed', 'Passed emissions and cabin cooling test.');
  }
}

export function ensureElearningSeed(): void {
  const count = (db.prepare('SELECT COUNT(*) as c FROM elearning_resources').get() as { c: number }).c;
  if (count === 0) {
    const insert = db.prepare(
      `INSERT OR IGNORE INTO elearning_resources (
        course_code, title, division, subject_title, resource_type, instructor_name,
        due_date, summary, status, enrolled_count, record_source
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'demo')`
    );
    insert.run('EL-NUR-101', 'Phonics Sound Blending & Picture Recognition', 'Nursery School', 'Early Phonics & Literacy', 'Lesson Module', 'Mrs. Grace Mensah', '2026-12-20', 'Interactive vowel-consonant sound cards and guided home audio activities for Nursery 1 & 2.', 'Published', 38);
    insert.run('EL-PRI-204', 'Fractions, Decimals & Word Problem Lab', 'Primary School', 'Primary Mathematics', 'Assignment', 'Mrs. Claire Nwachukwu', '2026-12-19', 'Structured 15-question practice workbook covering equivalent fractions and metric conversions.', 'Published', 54);
    insert.run('EL-JSS-302', 'States of Matter & Laboratory Safety Walkthrough', 'Junior Secondary School', 'Basic Science & Technology', 'Video Lecture', 'Mr. Victor Osei', '2026-12-22', 'Recorded classroom demonstration with pre-lab safety checklist for JSS 1–3 learners.', 'Published', 61);
    insert.run('EL-SSS-401', 'Mechanics: Kinematics & Projectile Motion Problem Set', 'Senior Secondary School', 'Senior Physics', 'Quiz Bank', 'Mr. Victor Osei', '2026-12-21', 'Timed Cambridge & WAEC standard problem bank with worked step-by-step solutions.', 'Published', 46);
    insert.run('EL-SSS-409', 'Calculus Differentiation & Curve Sketching Pack', 'Senior Secondary School', 'Further & Core Mathematics', 'Lesson Module', 'Mr. David Kalu', '2026-12-23', 'Comprehensive lecture slides and worked examples for Senior Secondary Mathematics.', 'Published', 44);
  }

  const subCount = (db.prepare('SELECT COUNT(*) as c FROM elearning_submissions').get() as { c: number }).c;
  if (subCount === 0) {
    const assign = db.prepare(`SELECT id FROM elearning_resources WHERE course_code = 'EL-PRI-204'`).get() as { id: number } | undefined;
    const stu = db.prepare(`SELECT id, full_name, admission_no FROM students LIMIT 1 OFFSET 6`).get() as
      | { id: number; full_name: string; admission_no: string }
      | undefined;
    if (assign && stu) {
      db.prepare(
        `INSERT INTO elearning_submissions (resource_id, student_id, student_name, admission_no, submission_text, score, teacher_feedback, status)
         VALUES (?, ?, ?, ?, ?, 92, 'Clear working shown on all 15 fraction conversions. Well done!', 'Graded')`
      ).run(assign.id, stu.id, stu.full_name, stu.admission_no, 'Completed exercises 1–15 with equivalent decimal tables.');
    }
  }
}
