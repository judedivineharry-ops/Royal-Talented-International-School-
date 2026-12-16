import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowRightLeft,
  Download,
  Edit3,
  Eye,
  Plus,
  Printer,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiRequest, downloadCsv, uploadImageFile } from '../../lib/api';
import {
  ClassRecord,
  INSTITUTION_NAME,
  ParentRecord,
  PermissionAction,
  RecordSource,
  SCHOOL_DIVISIONS,
  SchoolDivision,
  StudentHistoryRecord,
  StudentRecord,
} from '../../types/school';
import {
  PaginationBar,
  RecordSourceText,
  SearchAndFilterBar,
  StatusText,
} from '../ui/DataTableControls';
import { ConfirmDialog, Modal } from '../ui/Modal';

export function StudentsModule({ permissions }: { permissions: PermissionAction[] }) {
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [parents, setParents] = useState<ParentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [divisionFilter, setDivisionFilter] = useState<'all' | SchoolDivision>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | StudentRecord['status']>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | RecordSource>('all');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StudentRecord | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [surname, setSurname] = useState('');
  const [admissionNo, setAdmissionNo] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female'>('Female');
  const [dob, setDob] = useState('2016-05-12');
  const [division, setDivision] = useState<SchoolDivision>('Primary School');
  const [classId, setClassId] = useState<string>('');
  const [guardianId, setGuardianId] = useState<string>('');
  const [guardianName, setGuardianName] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [status, setStatus] = useState<StudentRecord['status']>('Active');
  const [address, setAddress] = useState('');
  const [nationality, setNationality] = useState('Nigerian');
  const [stateOfOrigin, setStateOfOrigin] = useState('Lagos');
  const [previousSchool, setPreviousSchool] = useState('');
  const [admissionType, setAdmissionType] = useState('Regular Intake');
  const [academicSession, setAcademicSession] = useState('2026/2027');
  const [termName, setTermName] = useState('First Term');
  const [photoUrl, setPhotoUrl] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Profile & Academic History Modal
  const [profileStudent, setProfileStudent] = useState<StudentRecord | null>(null);
  const [historyLogs, setHistoryLogs] = useState<StudentHistoryRecord[]>([]);

  // Lifecycle Action Modal (Promote / Transfer / Withdraw / Archive)
  const [actionStudent, setActionStudent] = useState<StudentRecord | null>(null);
  const [lifecycleAction, setLifecycleAction] = useState<'promote' | 'transfer' | 'withdraw' | 'archive' | 'restore'>('promote');
  const [actionTargetDiv, setActionTargetDiv] = useState<SchoolDivision>('Primary School');
  const [actionTargetClassId, setActionTargetClassId] = useState('');
  const [actionSession, setActionSession] = useState('2026/2027');
  const [actionTerm, setActionTerm] = useState('First Term');
  const [actionNotes, setActionNotes] = useState('');

  // Confirm Delete
  const [deleteTarget, setDeleteTarget] = useState<StudentRecord | null>(null);

  const canCreate = permissions.includes('create');
  const canUpdate = permissions.includes('update');
  const canDelete = permissions.includes('delete');

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [stuRows, clsRows, parRows] = await Promise.all([
        apiRequest<StudentRecord[]>('/api/students'),
        apiRequest<ClassRecord[]>('/api/classes'),
        apiRequest<ParentRecord[]>('/api/parents').catch(() => [] as ParentRecord[]),
      ]);
      setStudents(stuRows);
      setClasses(clsRows);
      setParents(parRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load students.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (divisionFilter !== 'all' && s.division !== divisionFilter) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (sourceFilter !== 'all' && s.record_source !== sourceFilter) return false;
      if (!q) return true;
      return (
        s.full_name.toLowerCase().includes(q) ||
        s.admission_no.toLowerCase().includes(q) ||
        s.class_name.toLowerCase().includes(q) ||
        s.guardian_name.toLowerCase().includes(q)
      );
    });
  }, [students, search, divisionFilter, statusFilter, sourceFilter]);

  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openCreate = () => {
    setEditing(null);
    setFirstName('');
    setMiddleName('');
    setSurname('');
    setAdmissionNo('');
    setGender('Female');
    setDob('2016-05-12');
    setDivision('Primary School');
    const firstMatch = classes.find((c) => c.division === 'Primary School');
    setClassId(firstMatch ? String(firstMatch.id) : '');
    setGuardianId('');
    setGuardianName('');
    setGuardianPhone('');
    setStatus('Active');
    setAddress('');
    setNationality('Nigerian');
    setStateOfOrigin('Lagos');
    setPreviousSchool('');
    setAdmissionType('Regular Intake');
    setAcademicSession('2026/2027');
    setTermName('First Term');
    setPhotoUrl('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (s: StudentRecord) => {
    const parts = s.full_name.split(/\s+/);
    setEditing(s);
    setFirstName(s.first_name || parts[0] || '');
    setMiddleName(s.middle_name || (parts.length > 2 ? parts.slice(1, -1).join(' ') : ''));
    setSurname(s.surname || (parts.length > 1 ? parts[parts.length - 1] : ''));
    setAdmissionNo(s.admission_no);
    setGender(s.gender);
    setDob(s.date_of_birth);
    setDivision(s.division);
    setClassId(s.class_id ? String(s.class_id) : '');
    setGuardianId(s.guardian_id ? String(s.guardian_id) : '');
    setGuardianName(s.guardian_name);
    setGuardianPhone(s.guardian_phone);
    setStatus(s.status);
    setAddress(s.address);
    setNationality(s.nationality || 'Nigerian');
    setStateOfOrigin(s.state_of_origin || '');
    setPreviousSchool(s.previous_school || '');
    setAdmissionType(s.admission_type || 'Regular Intake');
    setAcademicSession(s.academic_session || '2026/2027');
    setTermName(s.term_name || 'First Term');
    setPhotoUrl(s.photo_url || '');
    setFormError(null);
    setModalOpen(true);
  };

  const openProfile = async (s: StudentRecord) => {
    setProfileStudent(s);
    const logs = await apiRequest<StudentHistoryRecord[]>(`/api/students/${s.id}/history`).catch(() => []);
    setHistoryLogs(logs);
  };

  const openLifecycle = (s: StudentRecord) => {
    setActionStudent(s);
    setLifecycleAction(s.status === 'Archived' ? 'restore' : 'promote');
    setActionTargetDiv(s.division);
    const match = classes.find((c) => c.division === s.division);
    setActionTargetClassId(match ? String(match.id) : '');
    setActionSession('2026/2027');
    setActionTerm('First Term');
    setActionNotes('');
  };

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    setFormError(null);
    setUploadingPhoto(true);
    try {
      const url = await uploadImageFile(file);
      setPhotoUrl(url);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to upload passport photograph.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const composedName = [firstName, middleName, surname].map((p) => p.trim()).filter(Boolean).join(' ');
    if (composedName.length < 2 || !guardianName.trim()) {
      setFormError('First name, surname, and guardian name are required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        admission_no: admissionNo.trim() || undefined,
        full_name: composedName,
        first_name: firstName.trim(),
        middle_name: middleName.trim(),
        surname: surname.trim(),
        gender,
        date_of_birth: dob,
        division,
        class_id: classId ? Number(classId) : null,
        guardian_id: guardianId ? Number(guardianId) : null,
        guardian_name: guardianName.trim(),
        guardian_phone: guardianPhone.trim(),
        status,
        address: address.trim(),
        nationality: nationality.trim(),
        state_of_origin: stateOfOrigin.trim(),
        previous_school: previousSchool.trim(),
        admission_type: admissionType.trim(),
        academic_session: academicSession.trim(),
        term_name: termName.trim(),
        photo_url: photoUrl,
      };
      if (editing) {
        await apiRequest(`/api/students/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/students', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save student.');
    } finally {
      setSaving(false);
    }
  };

  const handleLifecycleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!actionStudent) return;
    setError(null);
    try {
      await apiRequest(`/api/students/${actionStudent.id}/action`, {
        method: 'POST',
        body: JSON.stringify({
          action: lifecycleAction,
          target_division: actionTargetDiv,
          target_class_id: actionTargetClassId ? Number(actionTargetClassId) : null,
          session_name: actionSession,
          term_name: actionTerm,
          notes: actionNotes,
        }),
      });
      setActionStudent(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to apply student lifecycle action.');
      setActionStudent(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/api/students/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
      setDeleteTarget(null);
    }
  };

  const divisionClasses = classes.filter((c) => c.division === division);
  const lifecycleClasses = classes.filter((c) => c.division === actionTargetDiv);

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-lg font-display font-bold text-[#0B1F3A] dark:text-white">
              Student Registry &amp; Enrollment
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {students.length} total learners across Nursery, Primary, Junior Secondary, and Senior Secondary
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'rtis-students.csv',
                  [
                    'Admission No',
                    'Full Name',
                    'Division',
                    'Class',
                    'Gender',
                    'Nationality',
                    'Guardian',
                    'Phone',
                    'Status',
                    'Origin',
                  ],
                  filtered.map((s) => [
                    s.admission_no,
                    s.full_name,
                    s.division,
                    s.class_name,
                    s.gender,
                    s.nationality || 'Nigerian',
                    s.guardian_name,
                    s.guardian_phone,
                    s.status,
                    s.record_source,
                  ])
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
            {canCreate && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] dark:bg-[#C59B27] text-white dark:text-[#0B1F3A] text-xs font-semibold hover:bg-[#132E54] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-[#C59B27] dark:text-[#0B1F3A]" aria-hidden="true" />
                <span>Register Student</span>
              </button>
            )}
          </div>
        </div>

        <SearchAndFilterBar
          search={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          searchPlaceholder="Search by name, admission ID, class, or guardian..."
          recordSourceFilter={sourceFilter}
          onRecordSourceChange={(val) => {
            setSourceFilter(val);
            setPage(1);
          }}
          extraControls={
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={divisionFilter}
                onChange={(e) => {
                  setDivisionFilter(e.target.value as 'all' | SchoolDivision);
                  setPage(1);
                }}
                className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none"
              >
                <option value="all">All Divisions</option>
                {SCHOOL_DIVISIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as 'all' | StudentRecord['status']);
                  setPage(1);
                }}
                className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="Active">Active</option>
                <option value="Transferred">Transferred</option>
                <option value="Withdrawn">Withdrawn</option>
                <option value="Archived">Archived</option>
                <option value="Graduated">Graduated</option>
                <option value="Suspended">Suspended</option>
              </select>
            </div>
          }
        />

        {error && (
          <div className="mt-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            Loading student records...
          </div>
        ) : paginated.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            No students match the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto mt-2">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 pr-4 font-medium">Admission ID</th>
                  <th className="py-3 px-3 font-medium">Student</th>
                  <th className="py-3 px-3 font-medium">Division &amp; Class</th>
                  <th className="py-3 px-3 font-medium">Guardian</th>
                  <th className="py-3 px-3 font-medium">Status</th>
                  <th className="py-3 px-3 font-medium">Origin</th>
                  <th className="py-3 pl-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {paginated.map((student) => (
                  <tr key={student.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 pr-4 font-mono text-xs text-[#0B1F3A] dark:text-[#E5C158] whitespace-nowrap">
                      {student.admission_no}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5">
                        {student.photo_url ? (
                          <img
                            src={student.photo_url}
                            alt={student.full_name}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-[#0B1F3A] text-[#E5C158] flex items-center justify-center text-xs font-semibold shrink-0">
                            {student.full_name.charAt(0)}
                          </div>
                        )}
                        <div>
                          <div className="font-medium text-slate-900 dark:text-white">
                            {student.full_name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {student.gender} · DOB {student.date_of_birth}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="text-slate-800 dark:text-slate-200 font-medium">
                        {student.class_name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{student.division}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="text-slate-800 dark:text-slate-200">{student.guardian_name}</div>
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        {student.guardian_phone}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <StatusText
                        status={student.status}
                        tone={
                          student.status === 'Active'
                            ? 'positive'
                            : student.status === 'Archived' || student.status === 'Withdrawn'
                            ? 'danger'
                            : 'warning'
                        }
                      />
                    </td>
                    <td className="py-3 px-3">
                      <RecordSourceText source={student.record_source} />
                    </td>
                    <td className="py-3 pl-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openProfile(student)}
                          title="View profile & academic history"
                          className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-[#0B1F3A] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Eye className="w-4 h-4" aria-hidden="true" />
                        </button>
                        {canUpdate && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(student)}
                              title="Edit student"
                              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-[#0B1F3A] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openLifecycle(student)}
                              title="Promote, transfer, withdraw, or archive"
                              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-[#8F6D10] dark:hover:text-[#E5C158] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <ArrowRightLeft className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(student)}
                            title="Delete student"
                            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <PaginationBar
          page={page}
          pageSize={pageSize}
          totalItems={filtered.length}
          onPageChange={setPage}
        />
      </div>

      {/* Registration / Edit Modal */}
      <Modal
        open={modalOpen}
        title={editing ? 'Update Student Record' : 'Register New Student'}
        subtitle="Complete academic, guardian, and demographic details. Saved directly to the database."
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {formError}
            </div>
          )}

          {/* Passport Photograph Upload */}
          <div className="flex flex-wrap items-center gap-4 p-3 rounded-lg bg-[#F4F6F9] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            {photoUrl ? (
              <img
                src={photoUrl}
                alt="Student passport"
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-lg object-cover border border-slate-300"
              />
            ) : (
              <div className="w-14 h-14 rounded-lg bg-[#0B1F3A] text-[#E5C158] flex items-center justify-center text-xs font-bold">
                PHOTO
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="text-xs font-medium text-slate-700 dark:text-slate-200">
                Student Passport Photograph (JPEG/PNG/WEBP, max 2MB)
              </div>
              <label className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B1F3A] dark:text-[#E5C158] cursor-pointer hover:underline">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{uploadingPhoto ? 'Uploading...' : 'Select Passport Photo'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                First Name *
              </label>
              <input
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Middle Name
              </label>
              <input
                value={middleName}
                onChange={(e) => setMiddleName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Surname *
              </label>
              <input
                required
                value={surname}
                onChange={(e) => setSurname(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Admission ID (Auto RTIS-YYYY-XXXX)
              </label>
              <input
                disabled={Boolean(editing)}
                value={admissionNo}
                onChange={(e) => setAdmissionNo(e.target.value)}
                placeholder="Auto-generated if blank"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:bg-slate-50 dark:disabled:bg-slate-800/50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Gender
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as 'Male' | 'Female')}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Date of Birth
              </label>
              <input
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                School Division
              </label>
              <select
                value={division}
                onChange={(e) => {
                  const nextDiv = e.target.value as SchoolDivision;
                  setDivision(nextDiv);
                  const first = classes.find((c) => c.division === nextDiv);
                  setClassId(first ? String(first.id) : '');
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {SCHOOL_DIVISIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Assigned Class
              </label>
              <select
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="">Unassigned</option>
                {divisionClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Admission Type
              </label>
              <select
                value={admissionType}
                onChange={(e) => setAdmissionType(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="Regular Intake">Regular Intake</option>
                <option value="Transfer Student">Transfer Student</option>
                <option value="Scholarship Scholar">Scholarship Scholar</option>
                <option value="Mid-Term Placement">Mid-Term Placement</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Nationality
              </label>
              <input
                value={nationality}
                onChange={(e) => setNationality(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                State of Origin
              </label>
              <input
                value={stateOfOrigin}
                onChange={(e) => setStateOfOrigin(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Previous School
              </label>
              <input
                value={previousSchool}
                onChange={(e) => setPreviousSchool(e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Link Existing Guardian (Optional)
              </label>
              <select
                value={guardianId}
                onChange={(e) => {
                  const idVal = e.target.value;
                  setGuardianId(idVal);
                  const found = parents.find((p) => String(p.id) === idVal);
                  if (found) {
                    setGuardianName(found.full_name);
                    setGuardianPhone(found.phone);
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="">Manual Guardian Entry</option>
                {parents.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.relationship})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Guardian Name *
              </label>
              <input
                required
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Guardian Phone
              </label>
              <input
                value={guardianPhone}
                onChange={(e) => setGuardianPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Academic Session
              </label>
              <input
                value={academicSession}
                onChange={(e) => setAcademicSession(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Entry Term
              </label>
              <select
                value={termName}
                onChange={(e) => setTermName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="First Term">First Term</option>
                <option value="Second Term">Second Term</option>
                <option value="Third Term">Third Term</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as StudentRecord['status'])}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="Active">Active</option>
                <option value="Transferred">Transferred</option>
                <option value="Withdrawn">Withdrawn</option>
                <option value="Archived">Archived</option>
                <option value="Graduated">Graduated</option>
                <option value="Suspended">Suspended</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Residential Address
              </label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="pt-3 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploadingPhoto}
              className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132E54] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Register Student'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Student Profile & Printable Academic History Modal */}
      <Modal
        open={Boolean(profileStudent)}
        onClose={() => setProfileStudent(null)}
        title={profileStudent ? `Student Dossier — ${profileStudent.full_name}` : 'Student Profile'}
        maxWidth="max-w-2xl"
      >
        {profileStudent && (
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-4">
                {profileStudent.photo_url ? (
                  <img
                    src={profileStudent.photo_url}
                    alt={profileStudent.full_name}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-xl object-cover border border-slate-200"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-xl bg-[#0B1F3A] text-[#E5C158] flex items-center justify-center text-xl font-bold">
                    {profileStudent.full_name.charAt(0)}
                  </div>
                )}
                <div>
                  <div className="text-xs font-mono text-[#8F6D10] dark:text-[#E5C158]">
                    {INSTITUTION_NAME} · {profileStudent.admission_no}
                  </div>
                  <h4 className="text-lg font-display font-bold text-[#0B1F3A] dark:text-white">
                    {profileStudent.full_name}
                  </h4>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {profileStudent.division} · {profileStudent.class_name} · Status: {profileStudent.status}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#0B1F3A] dark:text-white cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Print Profile</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-slate-500 dark:text-slate-400">Gender &amp; DOB:</span>
                <div className="font-medium text-slate-900 dark:text-white">
                  {profileStudent.gender} · {profileStudent.date_of_birth}
                </div>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Nationality / State:</span>
                <div className="font-medium text-slate-900 dark:text-white">
                  {profileStudent.nationality || 'Nigerian'} / {profileStudent.state_of_origin || '—'}
                </div>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Admission Type:</span>
                <div className="font-medium text-slate-900 dark:text-white">
                  {profileStudent.admission_type || 'Regular Intake'}
                </div>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Guardian:</span>
                <div className="font-medium text-slate-900 dark:text-white">
                  {profileStudent.guardian_name}
                </div>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Guardian Phone:</span>
                <div className="font-mono font-medium text-slate-900 dark:text-white">
                  {profileStudent.guardian_phone}
                </div>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Enrolled Date:</span>
                <div className="font-mono font-medium text-slate-900 dark:text-white">
                  {profileStudent.enrollment_date}
                </div>
              </div>
              <div className="col-span-2 sm:col-span-3">
                <span className="text-slate-500 dark:text-slate-400">Address &amp; Previous School:</span>
                <div className="font-medium text-slate-900 dark:text-white">
                  {profileStudent.address || '—'}
                  {profileStudent.previous_school ? ` · Prev: ${profileStudent.previous_school}` : ''}
                </div>
              </div>
            </div>

            <div>
              <h5 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2">
                Academic &amp; Enrollment History
              </h5>
              {historyLogs.length === 0 ? (
                <p className="text-xs text-slate-500">No historical transitions recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                  {historyLogs.map((h) => (
                    <div key={h.id} className="p-3 text-xs flex items-start justify-between gap-3">
                      <div>
                        <span className="font-semibold text-[#0B1F3A] dark:text-[#E5C158]">
                          {h.event_type}
                        </span>{' '}
                        · {h.session_name} ({h.term_name}) · {h.class_name}
                        <p className="text-slate-600 dark:text-slate-300 mt-0.5">{h.notes}</p>
                      </div>
                      <span className="font-mono text-slate-400 whitespace-nowrap">
                        {h.created_at.slice(0, 10)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Lifecycle Action Modal (Promote / Transfer / Withdraw / Archive) */}
      <Modal
        open={Boolean(actionStudent)}
        onClose={() => setActionStudent(null)}
        title={actionStudent ? `Lifecycle Action — ${actionStudent.full_name}` : 'Student Lifecycle'}
      >
        {actionStudent && (
          <form onSubmit={handleLifecycleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Select Action
              </label>
              <select
                value={lifecycleAction}
                onChange={(e) =>
                  setLifecycleAction(
                    e.target.value as 'promote' | 'transfer' | 'withdraw' | 'archive' | 'restore'
                  )
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="promote">Promote to Next Class / Division</option>
                <option value="transfer">Transfer Student</option>
                <option value="withdraw">Withdraw Student</option>
                <option value="archive">Archive Record</option>
                <option value="restore">Restore to Active Status</option>
              </select>
            </div>

            {(lifecycleAction === 'promote' || lifecycleAction === 'transfer') && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Target Division
                  </label>
                  <select
                    value={actionTargetDiv}
                    onChange={(e) => {
                      const d = e.target.value as SchoolDivision;
                      setActionTargetDiv(d);
                      const first = classes.find((c) => c.division === d);
                      setActionTargetClassId(first ? String(first.id) : '');
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    {SCHOOL_DIVISIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Target Class
                  </label>
                  <select
                    value={actionTargetClassId}
                    onChange={(e) => setActionTargetClassId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    {lifecycleClasses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Academic Session
                </label>
                <input
                  value={actionSession}
                  onChange={(e) => setActionSession(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Term
                </label>
                <select
                  value={actionTerm}
                  onChange={(e) => setActionTerm(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  <option value="First Term">First Term</option>
                  <option value="Second Term">Second Term</option>
                  <option value="Third Term">Third Term</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Official Notes / Reason
              </label>
              <textarea
                rows={2}
                value={actionNotes}
                onChange={(e) => setActionNotes(e.target.value)}
                placeholder="Logged to permanent student academic history..."
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActionStudent(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
                <span>Apply &amp; Record History</span>
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Delete Student Record"
        message={`Permanently delete "${deleteTarget?.full_name}" (${deleteTarget?.admission_no})? Consider archiving instead if historical records are needed.`}
        confirmLabel="Delete Permanently"
      />
    </div>
  );
}
