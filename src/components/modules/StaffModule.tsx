import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Plus,
  Save,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { apiRequest, formatCurrency, uploadImageFile } from '../../lib/api';
import {
  PermissionAction,
  RecordSource,
  StaffAttendanceRecord,
  StaffLeaveRecord,
  StaffPayrollRecord,
  StaffRecord,
  StaffReviewRecord,
} from '../../types/school';
import {
  PaginationBar,
  RecordSourceText,
  SearchAndFilterBar,
  StatusText,
} from '../ui/DataTableControls';
import { ConfirmDialog, Modal } from '../ui/Modal';

type StaffTab = 'directory' | 'attendance' | 'leaves' | 'payroll' | 'reviews';

export function StaffModule({ permissions }: { permissions: PermissionAction[] }) {
  const [tab, setTab] = useState<StaffTab>('directory');
  const [staff, setStaff] = useState<StaffRecord[]>([]);
  const [staffAttendance, setStaffAttendance] = useState<StaffAttendanceRecord[]>([]);
  const [leaves, setLeaves] = useState<StaffLeaveRecord[]>([]);
  const [payroll, setPayroll] = useState<StaffPayrollRecord[]>([]);
  const [reviews, setReviews] = useState<StaffReviewRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'Teaching' | 'Non-Teaching'>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | RecordSource>('all');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  // Staff Directory Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffRecord | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [fullName, setFullName] = useState('');
  const [staffType, setStaffType] = useState<'Teaching' | 'Non-Teaching'>('Teaching');
  const [roleTitle, setRoleTitle] = useState('');
  const [department, setDepartment] = useState('');
  const [divisionScope, setDivisionScope] = useState('All Divisions');
  const [qualification, setQualification] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [employmentStatus, setEmploymentStatus] = useState<StaffRecord['employment_status']>('Active');
  const [salary, setSalary] = useState('2400');
  const [assignedSubjects, setAssignedSubjects] = useState('');
  const [assignedClasses, setAssignedClasses] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<StaffRecord | null>(null);

  // Staff Attendance Roll Call state
  const [attDate, setAttDate] = useState('2026-12-16');
  const [attDraft, setAttDraft] = useState<Record<number, { status: StaffAttendanceRecord['status']; check_in_time: string; remarks: string }>>({});
  const [attSaved, setAttSaved] = useState(false);

  // Leave Request Modal
  const [leaveModal, setLeaveModal] = useState(false);
  const [leaveStaffId, setLeaveStaffId] = useState('');
  const [leaveType, setLeaveType] = useState('Annual Leave');
  const [leaveStart, setLeaveStart] = useState('2026-12-18');
  const [leaveEnd, setLeaveEnd] = useState('2026-12-22');
  const [leaveReason, setLeaveReason] = useState('');

  // Payroll Modal
  const [payModal, setPayModal] = useState(false);
  const [payStaffId, setPayStaffId] = useState('');
  const [payMonth, setPayMonth] = useState('2026-12');
  const [payBasic, setPayBasic] = useState('2400');
  const [payAllow, setPayAllow] = useState('250');
  const [payDed, setPayDed] = useState('50');

  // Review Modal
  const [revModal, setRevModal] = useState(false);
  const [revStaffId, setRevStaffId] = useState('');
  const [revPeriod, setRevPeriod] = useState('First Term 2026/2027');
  const [revRating, setRevRating] = useState('5');
  const [revStrengths, setRevStrengths] = useState('');
  const [revGoals, setRevGoals] = useState('');

  const canCreate = permissions.includes('create');
  const canUpdate = permissions.includes('update');
  const canDelete = permissions.includes('delete');

  const loadData = async () => {
    setLoading(true);
    try {
      const [stf, att, lvs, pay, rvs] = await Promise.all([
        apiRequest<StaffRecord[]>('/api/staff'),
        apiRequest<StaffAttendanceRecord[]>(`/api/staff-attendance?date=${attDate}`).catch(() => []),
        apiRequest<StaffLeaveRecord[]>('/api/staff-leaves').catch(() => []),
        apiRequest<StaffPayrollRecord[]>('/api/staff-payroll').catch(() => []),
        apiRequest<StaffReviewRecord[]>('/api/staff-reviews').catch(() => []),
      ]);
      setStaff(stf);
      setStaffAttendance(att);
      setLeaves(lvs);
      setPayroll(pay);
      setReviews(rvs);

      const nextDraft: typeof attDraft = {};
      for (const s of stf) {
        const match = att.find((a) => a.staff_id === s.id);
        nextDraft[s.id] = {
          status: match ? match.status : 'Present',
          check_in_time: match ? match.check_in_time : '07:45 AM',
          remarks: match ? match.remarks : '',
        };
      }
      setAttDraft(nextDraft);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load staff data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [attDate]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staff.filter((item) => {
      if (typeFilter !== 'all' && item.staff_type !== typeFilter) return false;
      if (sourceFilter !== 'all' && item.record_source !== sourceFilter) return false;
      if (!q) return true;
      return (
        item.full_name.toLowerCase().includes(q) ||
        item.staff_no.toLowerCase().includes(q) ||
        item.role_title.toLowerCase().includes(q) ||
        item.department.toLowerCase().includes(q)
      );
    });
  }, [staff, search, typeFilter, sourceFilter]);

  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openCreate = () => {
    setEditing(null);
    setFullName('');
    setStaffType('Teaching');
    setRoleTitle('');
    setDepartment('Sciences & Mathematics');
    setDivisionScope('Senior Secondary School');
    setQualification('B.Ed. / M.Sc.');
    setEmail('');
    setPhone('');
    setEmploymentStatus('Active');
    setSalary('2400');
    setAssignedSubjects('');
    setAssignedClasses('');
    setPhotoUrl('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (item: StaffRecord) => {
    setEditing(item);
    setFullName(item.full_name);
    setStaffType(item.staff_type);
    setRoleTitle(item.role_title);
    setDepartment(item.department);
    setDivisionScope(item.division_scope);
    setQualification(item.qualification);
    setEmail(item.email);
    setPhone(item.phone);
    setEmploymentStatus(item.employment_status);
    setSalary(String(item.monthly_salary));
    setAssignedSubjects(item.assigned_subjects || '');
    setAssignedClasses(item.assigned_classes || '');
    setPhotoUrl(item.photo_url || '');
    setFormError(null);
    setModalOpen(true);
  };

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const url = await uploadImageFile(file);
      setPhotoUrl(url);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveStaff = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (fullName.trim().length < 2 || !roleTitle.trim()) {
      setFormError('Full name and role title are required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        full_name: fullName.trim(),
        staff_type: staffType,
        role_title: roleTitle.trim(),
        department: department.trim(),
        division_scope: divisionScope.trim(),
        qualification: qualification.trim(),
        email: email.trim(),
        phone: phone.trim(),
        employment_status: employmentStatus,
        monthly_salary: Number(salary) || 0,
        assigned_subjects: assignedSubjects.trim(),
        assigned_classes: assignedClasses.trim(),
        photo_url: photoUrl,
      };
      if (editing) {
        await apiRequest(`/api/staff/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/staff', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save staff record.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setError(null);
    try {
      await apiRequest(`/api/staff/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete staff member.');
      setDeleteTarget(null);
    }
  };

  const handleSaveStaffAttendance = async () => {
    setAttSaved(false);
    setError(null);
    try {
      await apiRequest('/api/staff-attendance', {
        method: 'POST',
        body: JSON.stringify({
          attendance_date: attDate,
          entries: staff.map((s) => ({
            staff_id: s.id,
            status: attDraft[s.id]?.status || 'Present',
            check_in_time: attDraft[s.id]?.check_in_time || '07:45 AM',
            remarks: attDraft[s.id]?.remarks || '',
          })),
        }),
      });
      setAttSaved(true);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save staff attendance.');
    }
  };

  const handleCreateLeave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/staff-leaves', {
        method: 'POST',
        body: JSON.stringify({
          staff_id: Number(leaveStaffId || staff[0]?.id),
          leave_type: leaveType,
          start_date: leaveStart,
          end_date: leaveEnd,
          reason: leaveReason,
        }),
      });
      setLeaveModal(false);
      setLeaveReason('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit leave request.');
    }
  };

  const handleLeaveDecision = async (id: number, decision: 'Approved' | 'Declined') => {
    setError(null);
    try {
      await apiRequest(`/api/staff-leaves/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: decision }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update leave status.');
    }
  };

  const handleCreatePayroll = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/staff-payroll', {
        method: 'POST',
        body: JSON.stringify({
          staff_id: Number(payStaffId || staff[0]?.id),
          pay_month: payMonth,
          basic_salary: Number(payBasic),
          allowances: Number(payAllow),
          deductions: Number(payDed),
          payment_status: 'Paid',
        }),
      });
      setPayModal(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate payroll entry.');
    }
  };

  const handleCreateReview = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/staff-reviews', {
        method: 'POST',
        body: JSON.stringify({
          staff_id: Number(revStaffId || staff[0]?.id),
          review_period: revPeriod,
          rating: Number(revRating),
          strengths: revStrengths,
          goals: revGoals,
        }),
      });
      setRevModal(false);
      setRevStrengths('');
      setRevGoals('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record performance review.');
    }
  };

  return (
    <div className="space-y-5">
      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {/* Header & Tabs */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-display font-bold text-[#0B1F3A] dark:text-white">
              Teachers, Staff &amp; HR Management
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {staff.filter((s) => s.staff_type === 'Teaching').length} Teaching Faculty ·{' '}
              {staff.filter((s) => s.staff_type === 'Non-Teaching').length} Non-Teaching Personnel
            </p>
          </div>
          {canCreate && tab === 'directory' && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] dark:bg-[#C59B27] text-white dark:text-[#0B1F3A] text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Staff Member</span>
            </button>
          )}
          {canCreate && tab === 'leaves' && (
            <button
              type="button"
              onClick={() => {
                setLeaveStaffId(staff[0] ? String(staff[0].id) : '');
                setLeaveModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] dark:bg-[#C59B27] text-white dark:text-[#0B1F3A] text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Log Leave Request</span>
            </button>
          )}
          {canCreate && tab === 'payroll' && (
            <button
              type="button"
              onClick={() => {
                setPayStaffId(staff[0] ? String(staff[0].id) : '');
                if (staff[0]) setPayBasic(String(staff[0].monthly_salary));
                setPayModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] dark:bg-[#C59B27] text-white dark:text-[#0B1F3A] text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Process Payroll</span>
            </button>
          )}
          {canCreate && tab === 'reviews' && (
            <button
              type="button"
              onClick={() => {
                setRevStaffId(staff[0] ? String(staff[0].id) : '');
                setRevModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] dark:bg-[#C59B27] text-white dark:text-[#0B1F3A] text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Performance Review</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 w-fit">
          {[
            { id: 'directory' as const, label: 'Directory' },
            { id: 'attendance' as const, label: 'Staff Attendance' },
            { id: 'leaves' as const, label: `Leave Requests (${leaves.length})` },
            { id: 'payroll' as const, label: `Payroll (${payroll.length})` },
            { id: 'reviews' as const, label: `Reviews (${reviews.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                tab === t.id
                  ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {/* TAB 1: DIRECTORY */}
        {tab === 'directory' && (
          <>
            <SearchAndFilterBar
              search={search}
              onSearchChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              searchPlaceholder="Search staff by name, role, department, or ID..."
              recordSourceFilter={sourceFilter}
              onRecordSourceChange={(val) => {
                setSourceFilter(val);
                setPage(1);
              }}
              extraControls={
                <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                  {(['all', 'Teaching', 'Non-Teaching'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setTypeFilter(t);
                        setPage(1);
                      }}
                      className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        typeFilter === t
                          ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {t === 'all' ? 'All Staff' : t}
                    </button>
                  ))}
                </div>
              }
            />

            {loading ? (
              <div className="py-12 text-center text-sm text-slate-500">Loading staff directory...</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                      <th className="py-3 pr-4 font-medium">Staff ID</th>
                      <th className="py-3 px-3 font-medium">Name &amp; Qualification</th>
                      <th className="py-3 px-3 font-medium">Role &amp; Assignments</th>
                      <th className="py-3 px-3 font-medium">Category</th>
                      <th className="py-3 px-3 font-medium text-right">Monthly Pay</th>
                      <th className="py-3 px-3 font-medium">Status</th>
                      <th className="py-3 px-3 font-medium">Origin</th>
                      {(canUpdate || canDelete) && (
                        <th className="py-3 pl-3 font-medium text-right">Actions</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                    {paginated.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 pr-4 font-mono text-xs text-[#0B1F3A] dark:text-[#E5C158] whitespace-nowrap">
                          {item.staff_no}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2.5">
                            {item.photo_url ? (
                              <img
                                src={item.photo_url}
                                alt={item.full_name}
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-[#0B1F3A] text-[#E5C158] flex items-center justify-center text-xs font-semibold shrink-0">
                                {item.full_name.charAt(0)}
                              </div>
                            )}
                            <div>
                              <div className="font-medium text-slate-900 dark:text-white">
                                {item.full_name}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400">
                                {item.qualification || item.email}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="text-slate-800 dark:text-slate-200 font-medium">
                            {item.role_title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {item.department}
                            {item.assigned_classes ? ` · Classes: ${item.assigned_classes}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {item.staff_type}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {formatCurrency(item.monthly_salary)}
                        </td>
                        <td className="py-3 px-3">
                          <StatusText
                            status={item.employment_status}
                            tone={item.employment_status === 'Active' ? 'positive' : 'warning'}
                          />
                        </td>
                        <td className="py-3 px-3">
                          <RecordSourceText source={item.record_source} />
                        </td>
                        {(canUpdate || canDelete) && (
                          <td className="py-3 pl-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {canUpdate && (
                                <button
                                  type="button"
                                  onClick={() => openEdit(item)}
                                  className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-[#0B1F3A] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  <Edit3 className="w-4 h-4" aria-hidden="true" />
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(item)}
                                  className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <PaginationBar page={page} pageSize={pageSize} totalItems={filtered.length} onPageChange={setPage} />
          </>
        )}

        {/* TAB 2: STAFF ATTENDANCE */}
        {tab === 'attendance' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Attendance Date:
                </label>
                <input
                  type="date"
                  value={attDate}
                  onChange={(e) => setAttDate(e.target.value)}
                  className="px-3 py-1.5 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
              {canCreate && (
                <button
                  type="button"
                  onClick={handleSaveStaffAttendance}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
                  <span>{attSaved ? 'Saved Staff Roll Call' : 'Save Staff Attendance'}</span>
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-3 font-medium">Staff Member</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 px-3 font-medium">Check-in Time</th>
                    <th className="py-2.5 pl-3 font-medium">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {staff.map((s) => {
                    const row = attDraft[s.id] || { status: 'Present', check_in_time: '07:45 AM', remarks: '' };
                    return (
                      <tr key={s.id}>
                        <td className="py-3 pr-3 font-medium text-slate-900 dark:text-white">
                          {s.full_name} <span className="text-slate-400 font-mono">({s.staff_no})</span>
                        </td>
                        <td className="py-3 px-3">
                          <select
                            disabled={!canCreate}
                            value={row.status}
                            onChange={(e) =>
                              setAttDraft((prev) => ({
                                ...prev,
                                [s.id]: { ...row, status: e.target.value as StaffAttendanceRecord['status'] },
                              }))
                            }
                            className="px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                          >
                            <option value="Present">Present</option>
                            <option value="Late">Late</option>
                            <option value="Absent">Absent</option>
                            <option value="On Leave">On Leave</option>
                          </select>
                        </td>
                        <td className="py-3 px-3">
                          <input
                            disabled={!canCreate}
                            value={row.check_in_time}
                            onChange={(e) =>
                              setAttDraft((prev) => ({
                                ...prev,
                                [s.id]: { ...row, check_in_time: e.target.value },
                              }))
                            }
                            className="w-28 px-2.5 py-1.5 font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                          />
                        </td>
                        <td className="py-3 pl-3">
                          <input
                            disabled={!canCreate}
                            value={row.remarks}
                            onChange={(e) =>
                              setAttDraft((prev) => ({
                                ...prev,
                                [s.id]: { ...row, remarks: e.target.value },
                              }))
                            }
                            placeholder="Optional note"
                            className="w-full max-w-xs px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {staffAttendance.length > 0 && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Latest saved date log has {staffAttendance.length} recorded entries.
              </p>
            )}
          </div>
        )}

        {/* TAB 3: LEAVE REQUESTS */}
        {tab === 'leaves' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">Staff Member</th>
                  <th className="py-2.5 px-3 font-medium">Leave Type</th>
                  <th className="py-2.5 px-3 font-medium">Dates</th>
                  <th className="py-2.5 px-3 font-medium">Reason</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  {canUpdate && <th className="py-2.5 pl-3 font-medium text-right">Decision</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {leaves.map((lv) => (
                  <tr key={lv.id}>
                    <td className="py-3 pr-3 font-medium text-slate-900 dark:text-white">
                      {lv.staff_name}
                    </td>
                    <td className="py-3 px-3 text-slate-700 dark:text-slate-300">{lv.leave_type}</td>
                    <td className="py-3 px-3 font-mono text-slate-600 dark:text-slate-400">
                      {lv.start_date} → {lv.end_date}
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300">{lv.reason}</td>
                    <td className="py-3 px-3">
                      <StatusText
                        status={lv.status}
                        tone={
                          lv.status === 'Approved'
                            ? 'positive'
                            : lv.status === 'Declined'
                            ? 'danger'
                            : 'warning'
                        }
                      />
                    </td>
                    {canUpdate && (
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        {lv.status === 'Pending' && (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleLeaveDecision(lv.id, 'Approved')}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleLeaveDecision(lv.id, 'Declined')}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-red-50 text-red-700 hover:bg-red-100 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Decline</span>
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 4: PAYROLL */}
        {tab === 'payroll' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">Pay Month</th>
                  <th className="py-2.5 px-3 font-medium">Staff Member</th>
                  <th className="py-2.5 px-3 font-medium text-right">Basic</th>
                  <th className="py-2.5 px-3 font-medium text-right">Allowances</th>
                  <th className="py-2.5 px-3 font-medium text-right">Deductions</th>
                  <th className="py-2.5 px-3 font-medium text-right">Net Pay</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {payroll.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 pr-3 font-mono text-[#0B1F3A] dark:text-[#E5C158]">
                      {p.pay_month}
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-900 dark:text-white">
                      {p.staff_name} · <span className="text-slate-500">{p.role_title}</span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatCurrency(p.basic_salary)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      +{formatCurrency(p.allowances)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-red-700 dark:text-red-400">
                      -{formatCurrency(p.deductions)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-[#0B1F3A] dark:text-white">
                      {formatCurrency(p.net_pay)}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <StatusText
                        status={p.payment_status}
                        tone={p.payment_status === 'Paid' ? 'positive' : 'warning'}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 5: PERFORMANCE REVIEWS */}
        {tab === 'reviews' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {reviews.map((r) => (
              <div
                key={r.id}
                className="p-4 rounded-xl bg-[#F4F6F9] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-display font-semibold text-sm text-[#0B1F3A] dark:text-white">
                    {r.staff_name}
                  </div>
                  <div className="font-mono text-xs font-bold text-[#8F6D10] dark:text-[#E5C158]">
                    Rating: {r.rating} / 5
                  </div>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {r.review_period} · Reviewer: {r.reviewer_name} ({r.review_date})
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-200">
                  <strong>Strengths:</strong> {r.strengths}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  <strong>Goals:</strong> {r.goals}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add/Edit Staff Modal */}
      <Modal
        open={modalOpen}
        title={editing ? 'Update Staff Profile' : 'Add Teacher or Staff Member'}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveStaff} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {formError}
            </div>
          )}

          <div className="flex items-center gap-4 p-3 rounded-lg bg-[#F4F6F9] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            {photoUrl ? (
              <img
                src={photoUrl}
                alt="Staff portrait"
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-lg object-cover border border-slate-300"
              />
            ) : (
              <div className="w-12 h-12 rounded-lg bg-[#0B1F3A] text-[#E5C158] flex items-center justify-center text-xs font-bold">
                ID
              </div>
            )}
            <div>
              <div className="text-xs font-medium text-slate-700 dark:text-slate-200">
                Staff Portrait (Optional, JPEG/PNG/WEBP)
              </div>
              <label className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B1F3A] dark:text-[#E5C158] cursor-pointer hover:underline">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{uploadingPhoto ? 'Uploading...' : 'Upload Staff Photo'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Full Name
              </label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Category
              </label>
              <select
                value={staffType}
                onChange={(e) => setStaffType(e.target.value as 'Teaching' | 'Non-Teaching')}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="Teaching">Teaching</option>
                <option value="Non-Teaching">Non-Teaching</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Role / Job Title
              </label>
              <input
                required
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Department
              </label>
              <input
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Division Scope
              </label>
              <input
                value={divisionScope}
                onChange={(e) => setDivisionScope(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Qualification
              </label>
              <input
                value={qualification}
                onChange={(e) => setQualification(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Assigned Subjects
              </label>
              <input
                value={assignedSubjects}
                onChange={(e) => setAssignedSubjects(e.target.value)}
                placeholder="e.g. Mathematics, Physics"
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Assigned Classes
              </label>
              <input
                value={assignedClasses}
                onChange={(e) => setAssignedClasses(e.target.value)}
                placeholder="e.g. SSS 1 Science, SSS 2 Science"
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Phone
              </label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Status
              </label>
              <select
                value={employmentStatus}
                onChange={(e) => setEmploymentStatus(e.target.value as StaffRecord['employment_status'])}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="Active">Active</option>
                <option value="On Leave">On Leave</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Monthly Salary ($)
              </label>
              <input
                type="number"
                min={0}
                value={salary}
                onChange={(e) => setSalary(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="pt-3 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploadingPhoto}
              className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132E54] cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Staff'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Leave Modal */}
      <Modal open={leaveModal} onClose={() => setLeaveModal(false)} title="Submit Staff Leave Request">
        <form onSubmit={handleCreateLeave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Staff Member
            </label>
            <select
              value={leaveStaffId}
              onChange={(e) => setLeaveStaffId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name} ({s.role_title})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Leave Type
            </label>
            <select
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="Annual Leave">Annual Leave</option>
              <option value="Medical Leave">Medical Leave</option>
              <option value="Study / Exam Leave">Study / Exam Leave</option>
              <option value="Compassionate Leave">Compassionate Leave</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={leaveStart}
                onChange={(e) => setLeaveStart(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                End Date
              </label>
              <input
                type="date"
                value={leaveEnd}
                onChange={(e) => setLeaveEnd(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Reason
            </label>
            <textarea
              required
              rows={2}
              value={leaveReason}
              onChange={(e) => setLeaveReason(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setLeaveModal(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer">
              Submit Request
            </button>
          </div>
        </form>
      </Modal>

      {/* Payroll Modal */}
      <Modal open={payModal} onClose={() => setPayModal(false)} title="Process Staff Payroll Entry">
        <form onSubmit={handleCreatePayroll} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Staff Member
            </label>
            <select
              value={payStaffId}
              onChange={(e) => {
                setPayStaffId(e.target.value);
                const found = staff.find((s) => String(s.id) === e.target.value);
                if (found) setPayBasic(String(found.monthly_salary));
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Pay Month (YYYY-MM)
              </label>
              <input
                required
                value={payMonth}
                onChange={(e) => setPayMonth(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Basic Salary ($)
              </label>
              <input
                type="number"
                value={payBasic}
                onChange={(e) => setPayBasic(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Allowances ($)
              </label>
              <input
                type="number"
                value={payAllow}
                onChange={(e) => setPayAllow(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Deductions ($)
              </label>
              <input
                type="number"
                value={payDed}
                onChange={(e) => setPayDed(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPayModal(false)} className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer">
              Record Payroll
            </button>
          </div>
        </form>
      </Modal>

      {/* Review Modal */}
      <Modal open={revModal} onClose={() => setRevModal(false)} title="Log Staff Performance Review">
        <form onSubmit={handleCreateReview} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Staff Member
              </label>
              <select
                value={revStaffId}
                onChange={(e) => setRevStaffId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Rating (1–5)
              </label>
              <select
                value={revRating}
                onChange={(e) => setRevRating(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="5">5 — Exemplary</option>
                <option value="4">4 — Exceeds Expectations</option>
                <option value="3">3 — Satisfactory</option>
                <option value="2">2 — Needs Support</option>
                <option value="1">1 — Unsatisfactory</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Review Period
            </label>
            <input
              value={revPeriod}
              onChange={(e) => setRevPeriod(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Key Strengths
            </label>
            <textarea
              required
              rows={2}
              value={revStrengths}
              onChange={(e) => setRevStrengths(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Development Goals
            </label>
            <textarea
              required
              rows={2}
              value={revGoals}
              onChange={(e) => setRevGoals(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRevModal(false)} className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer">
              Save Review
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Remove Staff Member"
        message={`Delete "${deleteTarget?.full_name}" (${deleteTarget?.staff_no}) from the staff directory?`}
        confirmLabel="Remove"
      />
    </div>
  );
}
