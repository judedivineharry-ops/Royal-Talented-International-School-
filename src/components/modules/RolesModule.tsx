import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MonitorSmartphone,
  Plus,
  Shield,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  ADMIN_ROLES,
  AdminRole,
  AuthSessionRecord,
  INSTITUTION_NAME,
  ModuleKey,
  ParentRecord,
  PasswordResetRequestRecord,
  PermissionAction,
  StaffUserAccount,
  StudentRecord,
} from '../../types/school';
import { NAV_MODULES } from '../LayoutShell';
import { SearchAndFilterBar, StatusText } from '../ui/DataTableControls';
import { ConfirmDialog, Modal } from '../ui/Modal';

const ROLE_DESCRIPTIONS: Record<AdminRole, string> = {
  'Super Administrator': 'Full system access, role provisioning, and security governance',
  'School Administrator': 'General school management across operations and website',
  Principal: 'Academic and administrative oversight across all divisions',
  'Vice Principal': 'Academic coordination, class structures, and attendance',
  Accountant: 'Financial records, school fee receipts, and payments',
  Teacher: 'Assigned classes, roll-call attendance, exams, and e-learning',
  'Admission Officer': 'Student applications, assessments, and admissions intake',
  Librarian: 'Library book catalog, borrowing, and circulation returns',
  Parent: 'Read-only Family Portal for linked wards, fees, attendance, and grades',
  Student: 'Self-service Student Portal for timetables, report cards, and e-learning',
};

export function RolesModule({
  permissions,
  currentUserRole,
}: {
  permissions: PermissionAction[];
  currentUserRole: AdminRole;
}) {
  const [users, setUsers] = useState<StaffUserAccount[]>([]);
  const [parents, setParents] = useState<ParentRecord[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [sessions, setSessions] = useState<AuthSessionRecord[]>([]);
  const [resetRequests, setResetRequests] = useState<PasswordResetRequestRecord[]>([]);
  const [rbacMatrix, setRbacMatrix] = useState<
    Record<AdminRole, Record<ModuleKey, PermissionAction[]>> | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [issuedCodeBanner, setIssuedCodeBanner] = useState<{
    code: string;
    targetName: string;
    targetEmail: string;
  } | null>(null);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | AdminRole>('all');
  const [moduleGroupFilter, setModuleGroupFilter] = useState<string>('all');

  // Create Account state
  const [createOpen, setCreateOpen] = useState(false);
  const [uName, setUName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uUsername, setUUsername] = useState('');
  const [uRole, setURole] = useState<AdminRole>('Teacher');
  const [uDept, setUDept] = useState('Academic Faculty');
  const [uParentId, setUParentId] = useState('');
  const [uStudentId, setUStudentId] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [showCreatePwd, setShowCreatePwd] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Edit Account state
  const [editingUser, setEditingUser] = useState<StaffUserAccount | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editRole, setEditRole] = useState<AdminRole>('Teacher');
  const [editDept, setEditDept] = useState('');
  const [editParentId, setEditParentId] = useState('');
  const [editStudentId, setEditStudentId] = useState('');
  const [editActive, setEditActive] = useState(true);

  // Admin Set Password state
  const [pwdUser, setPwdUser] = useState<StaffUserAccount | null>(null);
  const [nextPassword, setNextPassword] = useState('');
  const [showResetPwd, setShowResetPwd] = useState(false);

  const [revokeSid, setRevokeSid] = useState<string | null>(null);

  const canCreate = permissions.includes('create');
  const canUpdate = permissions.includes('update');

  const loadData = async () => {
    setLoading(true);
    try {
      const [usrRows, cfg, sessRows, reqRows, parRows, stuRows] = await Promise.all([
        apiRequest<StaffUserAccount[]>('/api/users'),
        apiRequest<{
          rbacMatrix: Record<AdminRole, Record<ModuleKey, PermissionAction[]>>;
        }>('/api/settings'),
        apiRequest<AuthSessionRecord[]>('/api/auth/sessions').catch(() => []),
        apiRequest<PasswordResetRequestRecord[]>('/api/password-resets').catch(() => []),
        apiRequest<ParentRecord[]>('/api/parents').catch(() => [] as ParentRecord[]),
        apiRequest<StudentRecord[]>('/api/students').catch(() => [] as StudentRecord[]),
      ]);
      setUsers(usrRows);
      setRbacMatrix(cfg.rbacMatrix);
      setSessions(sessRows);
      setResetRequests(reqRows);
      setParents(parRows);
      setStudents(stuRows);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.username || '').toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter]);

  const roleCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const r of ADMIN_ROLES) map[r] = 0;
    for (const u of users) {
      if (u.is_active) map[u.role] = (map[u.role] || 0) + 1;
    }
    return map;
  }, [users]);

  const displayedModules = useMemo(() => {
    if (moduleGroupFilter === 'all') return NAV_MODULES;
    return NAV_MODULES.filter((m) => m.group === moduleGroupFilter);
  }, [moduleGroupFilter]);

  const pendingResets = useMemo(
    () => resetRequests.filter((r) => r.status === 'Pending' || r.status === 'Code Issued'),
    [resetRequests]
  );

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      await apiRequest('/api/users', {
        method: 'POST',
        body: JSON.stringify({
          full_name: uName,
          email: uEmail,
          username: uUsername || undefined,
          role: uRole,
          department: uDept,
          linked_parent_id: uRole === 'Parent' && uParentId ? Number(uParentId) : null,
          linked_student_id: uRole === 'Student' && uStudentId ? Number(uStudentId) : null,
          password: uPassword,
        }),
      });
      setCreateOpen(false);
      setUName('');
      setUEmail('');
      setUUsername('');
      setUParentId('');
      setUStudentId('');
      setUPassword('');
      setBanner({ type: 'success', text: `Created ${uRole} account for ${uName}.` });
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to create user account.');
    }
  };

  const openEditModal = (u: StaffUserAccount) => {
    setEditingUser(u);
    setEditName(u.full_name);
    setEditEmail(u.email);
    setEditUsername(u.username || '');
    setEditRole(u.role);
    setEditDept(u.department);
    setEditParentId(u.linked_parent_id ? String(u.linked_parent_id) : '');
    setEditStudentId(u.linked_student_id ? String(u.linked_student_id) : '');
    setEditActive(Boolean(u.is_active));
    setFormError(null);
  };

  const handleUpdateUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setFormError(null);
    try {
      await apiRequest(`/api/users/${editingUser.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          full_name: editName,
          email: editEmail,
          username: editUsername,
          role: editRole,
          department: editDept,
          linked_parent_id: editRole === 'Parent' && editParentId ? Number(editParentId) : null,
          linked_student_id: editRole === 'Student' && editStudentId ? Number(editStudentId) : null,
          is_active: editActive,
        }),
      });
      setBanner({
        type: 'success',
        text: `Updated account details and role permissions for ${editName}.`,
      });
      setEditingUser(null);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to update user account.');
    }
  };

  const handleToggleUser = async (u: StaffUserAccount) => {
    setBanner(null);
    try {
      await apiRequest(`/api/users/${u.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          role: u.role,
          department: u.department,
          is_active: !u.is_active,
        }),
      });
      setBanner({
        type: 'success',
        text: `${u.full_name} has been ${u.is_active ? 'deactivated' : 'reactivated'}.`,
      });
      await loadData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not change account status.',
      });
    }
  };

  const handleAdminPasswordReset = async (e: FormEvent) => {
    e.preventDefault();
    if (!pwdUser) return;
    setFormError(null);
    try {
      await apiRequest(`/api/users/${pwdUser.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ new_password: nextPassword }),
      });
      setBanner({
        type: 'success',
        text: `Password updated and active sessions rotated for ${pwdUser.full_name}.`,
      });
      setPwdUser(null);
      setNextPassword('');
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to reset password.');
    }
  };

  const handleIssueResetCode = async (reqId: number) => {
    setBanner(null);
    try {
      const res = await apiRequest<{
        issued: boolean;
        oneTimeCode: string;
        targetName: string;
        targetEmail: string;
      }>(`/api/password-resets/${reqId}/issue-code`, { method: 'POST' });
      setIssuedCodeBanner({
        code: res.oneTimeCode,
        targetName: res.targetName,
        targetEmail: res.targetEmail,
      });
      await loadData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to issue reset code.',
      });
    }
  };

  const handleDismissReset = async (reqId: number) => {
    await apiRequest(`/api/password-resets/${reqId}/dismiss`, { method: 'PUT' });
    await loadData();
  };

  const handleConfirmRevoke = async () => {
    if (!revokeSid) return;
    await apiRequest(`/api/auth/sessions/${revokeSid}`, { method: 'DELETE' });
    setRevokeSid(null);
    setBanner({ type: 'success', text: 'Selected session has been terminated.' });
    await loadData();
  };

  return (
    <div className="space-y-6">
      {banner && (
        <div
          role="status"
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-semibold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {issuedCodeBanner && (
        <div className="p-4 rounded-xl bg-[#0B1F3A] text-white border border-[#C59B27]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs text-[#E5C158] font-semibold">
              One-Time Password Reset Code Issued (Valid 30 Minutes)
            </div>
            <div className="text-sm mt-1">
              Share this code securely with{' '}
              <span className="font-semibold">{issuedCodeBanner.targetName}</span> (
              {issuedCodeBanner.targetEmail}):{' '}
              <span className="ml-2 px-2.5 py-1 rounded bg-white text-[#0B1F3A] font-mono font-bold tracking-wider">
                {issuedCodeBanner.code}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIssuedCodeBanner(null)}
            className="px-3 py-1.5 rounded-lg border border-white/25 text-xs text-white hover:bg-white/10 cursor-pointer shrink-0 self-start sm:self-center"
          >
            Close Notice
          </button>
        </div>
      )}

      {/* Institutional Role Directory */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-display font-bold text-[#0B1F3A] dark:text-white">
              User Management, Roles &amp; Session Security
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Server-enforced 10-role hierarchy for {INSTITUTION_NAME}. Click any role card to filter accounts.
            </p>
          </div>
          {roleFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setRoleFilter('all')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#0B1F3A] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer self-start sm:self-auto"
            >
              Show All 10 Roles
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {ADMIN_ROLES.map((role) => {
            const activeSelected = roleFilter === role;
            const modCount = rbacMatrix
              ? Object.values(rbacMatrix[role] || {}).filter((acts) => acts.length > 0).length
              : 0;
            return (
              <button
                key={role}
                type="button"
                onClick={() => setRoleFilter(activeSelected ? 'all' : role)}
                className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                  activeSelected
                    ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                    : 'bg-[#F4F6F9]/55 dark:bg-slate-800/60 text-[#0B1F3A] dark:text-white border-slate-200 dark:border-slate-700 hover:border-[#C59B27]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-display font-bold truncate">{role}</span>
                  <KeyRound
                    className={`w-4 h-4 shrink-0 ${
                      activeSelected ? 'text-[#E5C158]' : 'text-[#8F6D10] dark:text-[#E5C158]'
                    }`}
                    aria-hidden="true"
                  />
                </div>
                <p
                  className={`text-xs mt-1.5 line-clamp-2 ${
                    activeSelected ? 'text-slate-300' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {ROLE_DESCRIPTIONS[role]}
                </p>
                <div
                  className={`mt-3 pt-2.5 border-t flex items-center justify-between text-[11px] font-mono tabular-nums ${
                    activeSelected
                      ? 'border-white/15 text-[#E5C158]'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <span>{roleCounts[role] || 0} active</span>
                  <span>{modCount} modules</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* User Accounts Table */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-[#8F6D10] dark:text-[#E5C158]" aria-hidden="true" />
            <div>
              <h3 className="text-base font-display font-bold text-[#0B1F3A] dark:text-white">
                Portal Login Accounts &amp; Role Assignments
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {users.length} provisioned accounts · {users.filter((u) => u.is_active).length}{' '}
                active
              </p>
            </div>
          </div>

          {canCreate && (
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setShowCreatePwd(false);
                setCreateOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132E54] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
              <span>Create Portal Account</span>
            </button>
          )}
        </div>

        <SearchAndFilterBar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search name, email, username, role, or department..."
          extraControls={
            <select
              aria-label="Filter accounts by role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'all' | AdminRole)}
              className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200"
            >
              <option value="all">All Roles</option>
              {ADMIN_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          }
        />

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Loading user accounts...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 pr-4 font-medium">Account Holder</th>
                  <th className="py-3 px-3 font-medium">Email &amp; Username</th>
                  <th className="py-3 px-3 font-medium">Assigned Role</th>
                  <th className="py-3 px-3 font-medium">Department / Link</th>
                  <th className="py-3 px-3 font-medium">Last Sign In</th>
                  <th className="py-3 px-3 font-medium">Status</th>
                  {canUpdate && <th className="py-3 pl-3 font-medium text-right">Controls</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filteredUsers.map((u) => {
                  const protectedSuper =
                    u.role === 'Super Administrator' && currentUserRole !== 'Super Administrator';
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 pr-4 font-medium text-[#0B1F3A] dark:text-white whitespace-nowrap">
                        {u.full_name}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-mono text-xs text-slate-700 dark:text-slate-300">
                          {u.email}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          @{u.username || u.email.split('@')[0]}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {u.role}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-400">
                        <div>{u.department}</div>
                        {u.linked_parent_id && (
                          <div className="font-mono text-[11px] text-[#8F6D10] dark:text-[#E5C158]">
                            Guardian #{u.linked_parent_id}
                          </div>
                        )}
                        {u.linked_student_id && (
                          <div className="font-mono text-[11px] text-[#8F6D10] dark:text-[#E5C158]">
                            Student #{u.linked_student_id}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                        {u.last_login_at ? u.last_login_at.slice(0, 16) : 'Never'}
                      </td>
                      <td className="py-3 px-3">
                        <StatusText
                          status={u.is_active ? 'Active' : 'Deactivated'}
                          tone={u.is_active ? 'positive' : 'danger'}
                        />
                      </td>
                      {canUpdate && (
                        <td className="py-3 pl-3 text-right whitespace-nowrap">
                          {!protectedSuper ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditModal(u)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#0B1F3A] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3" aria-hidden="true" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setPwdUser(u);
                                  setNextPassword('');
                                  setShowResetPwd(false);
                                  setFormError(null);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#8F6D10] dark:text-[#E5C158] hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <Lock className="w-3 h-3" aria-hidden="true" />
                                <span>Password</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleUser(u)}
                                className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                {u.is_active ? 'Deactivate' : 'Activate'}
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">Protected</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Password Reset Requests & Active Sessions */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-display font-bold text-[#0B1F3A] dark:text-white">
                Password Reset Queue
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Approve recovery requests by issuing a 30-minute one-time reset code
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#8F6D10] dark:text-[#E5C158] font-semibold">
              {pendingResets.length} open
            </span>
          </div>

          {pendingResets.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No pending password reset requests.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {pendingResets.map((req) => (
                <div
                  key={req.id}
                  className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-medium text-[#0B1F3A] dark:text-white">
                      {req.full_name}{' '}
                      <span className="text-xs text-slate-500 dark:text-slate-400">· {req.role}</span>
                    </div>
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                      {req.email} · {req.status} · {req.created_at.slice(0, 16)}
                    </div>
                  </div>
                  {canUpdate && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleIssueResetCode(req.id)}
                        className="px-3 py-1.5 rounded-md bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132E54] cursor-pointer whitespace-nowrap"
                      >
                        Issue Reset Code
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDismissReset(req.id)}
                        className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MonitorSmartphone
                className="w-4 h-4 text-[#8F6D10] dark:text-[#E5C158]"
                aria-hidden="true"
              />
              <div>
                <h3 className="text-base font-display font-bold text-[#0B1F3A] dark:text-white">
                  Active Authenticated Sessions
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Live server-verified sessions across workstations
                </p>
              </div>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#0B1F3A] dark:text-[#E5C158] font-semibold">
              {sessions.length} active
            </span>
          </div>

          {sessions.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No active sessions recorded.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
              {sessions.map((s) => (
                <div
                  key={s.sid}
                  className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#0B1F3A] dark:text-white truncate">
                      {s.full_name}{' '}
                      <span className="text-xs font-normal text-[#8F6D10] dark:text-[#E5C158]">
                        {s.is_current ? '(Current Session)' : ''}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {s.effective_role} · {s.remember_me ? 'Remembered (7d)' : 'Standard (12h)'} ·
                      Last active {s.last_seen_at.slice(0, 16)}
                    </div>
                  </div>
                  {canUpdate && !s.is_current && (
                    <button
                      type="button"
                      onClick={() => setRevokeSid(s.sid)}
                      title="Terminate session"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                      <span>Revoke</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Full Module Server-Enforced RBAC Matrix */}
      {rbacMatrix && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-[#8F6D10] dark:text-[#E5C158]" aria-hidden="true" />
              <div>
                <h3 className="text-base font-display font-bold text-[#0B1F3A] dark:text-white">
                  Complete Module Permissions Matrix (Server-Enforced)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Permissions validated on every API request: R (Read), C (Create), U (Update), D (Delete)
                </p>
              </div>
            </div>

            <select
              aria-label="Filter matrix by module group"
              value={moduleGroupFilter}
              onChange={(e) => setModuleGroupFilter(e.target.value)}
              className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200"
            >
              <option value="all">All {NAV_MODULES.length} Modules</option>
              <option value="Overview">Overview</option>
              <option value="Academic & Learning">Academic &amp; Learning</option>
              <option value="Campus & Finance">Campus &amp; Finance</option>
              <option value="Portal & Governance">Portal &amp; Governance</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Module</th>
                  {ADMIN_ROLES.map((r) => (
                    <th key={r} className="py-2.5 px-2 font-medium whitespace-nowrap">
                      {r.replace('Administrator', 'Admin').replace('Officer', 'Off.')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {displayedModules.map((mod) => (
                  <tr key={mod.key} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-4 font-semibold text-[#0B1F3A] dark:text-white whitespace-nowrap">
                      {mod.label}
                    </td>
                    {ADMIN_ROLES.map((r) => {
                      const acts = rbacMatrix[r]?.[mod.key] || [];
                      const code =
                        acts.length === 0
                          ? '—'
                          : acts.map((a) => a[0].toUpperCase()).join('');
                      return (
                        <td
                          key={r}
                          className={`py-2.5 px-2 font-mono whitespace-nowrap ${
                            acts.length === 0
                              ? 'text-slate-300 dark:text-slate-700'
                              : acts.includes('delete')
                              ? 'text-[#0B1F3A] dark:text-white font-semibold'
                              : 'text-[#8F6D10] dark:text-[#E5C158] font-medium'
                          }`}
                        >
                          {code}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Portal Account Modal */}
      <Modal
        open={createOpen}
        title="Create Portal Account"
        subtitle="Provision a role-scoped Staff, Parent, or Student login for ROYAL TALENTED INTERNATIONAL SCHOOL."
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Full Name
              </label>
              <input
                required
                value={uName}
                onChange={(e) => setUName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Email
              </label>
              <input
                required
                type="email"
                value={uEmail}
                onChange={(e) => setUEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Username (Auto if blank)
              </label>
              <input
                value={uUsername}
                onChange={(e) => setUUsername(e.target.value)}
                placeholder="e.g. j.adeyemi"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Assigned Role
              </label>
              <select
                value={uRole}
                onChange={(e) => setURole(e.target.value as AdminRole)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              >
                {ADMIN_ROLES.filter(
                  (r) => r !== 'Super Administrator' || currentUserRole === 'Super Administrator'
                ).map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            {uRole === 'Parent' && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Link Parent / Guardian Profile
                </label>
                <select
                  value={uParentId}
                  onChange={(e) => setUParentId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
                >
                  <option value="">Select guardian profile...</option>
                  {parents.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name} ({p.phone}) — Wards: {p.linked_students || 'None'}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {uRole === 'Student' && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Link Student Profile
                </label>
                <select
                  value={uStudentId}
                  onChange={(e) => setUStudentId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
                >
                  <option value="">Select enrolled student...</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.admission_no} — {s.full_name} ({s.class_name})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Department / Portal Group
              </label>
              <input
                value={uDept}
                onChange={(e) => setUDept(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Initial Password (min. 8 characters)
              </label>
              <div className="relative">
                <input
                  required
                  type={showCreatePwd ? 'text' : 'password'}
                  minLength={8}
                  value={uPassword}
                  onChange={(e) => setUPassword(e.target.value)}
                  className="w-full pl-3 pr-10 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowCreatePwd((s) => !s)}
                  aria-label={showCreatePwd ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#0B1F3A] dark:hover:text-white cursor-pointer"
                >
                  {showCreatePwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
              <span>Create Account</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Account Modal */}
      <Modal
        open={Boolean(editingUser)}
        title="Edit Account & Role"
        subtitle={editingUser ? `${editingUser.full_name} (@${editingUser.username})` : undefined}
        onClose={() => setEditingUser(null)}
      >
        <form onSubmit={handleUpdateUser} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Full Name
              </label>
              <input
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Email
              </label>
              <input
                required
                type="email"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Username
              </label>
              <input
                required
                value={editUsername}
                onChange={(e) => setEditUsername(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Assigned Role
              </label>
              <select
                value={editRole}
                onChange={(e) => setEditRole(e.target.value as AdminRole)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              >
                {ADMIN_ROLES.filter(
                  (r) => r !== 'Super Administrator' || currentUserRole === 'Super Administrator'
                ).map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Department
              </label>
              <input
                value={editDept}
                onChange={(e) => setEditDept(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            {editRole === 'Parent' && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Linked Parent Profile
                </label>
                <select
                  value={editParentId}
                  onChange={(e) => setEditParentId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
                >
                  <option value="">Select guardian...</option>
                  {parents.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name} ({p.phone})
                    </option>
                  ))}
                </select>
              </div>
            )}
            {editRole === 'Student' && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Linked Student Profile
                </label>
                <select
                  value={editStudentId}
                  onChange={(e) => setEditStudentId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
                >
                  <option value="">Select student...</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.admission_no} — {s.full_name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <label className="sm:col-span-2 flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 pt-1">
              <input
                type="checkbox"
                checked={editActive}
                onChange={(e) => setEditActive(e.target.checked)}
                className="rounded border-slate-300 accent-[#0B1F3A]"
              />
              <span>Account Active (deactivating immediately ends active login sessions)</span>
            </label>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingUser(null)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
              <span>Save Changes</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Admin Set Password Modal */}
      <Modal
        open={Boolean(pwdUser)}
        title="Reset Account Password"
        subtitle={pwdUser ? `Set a new password for ${pwdUser.full_name} (${pwdUser.email})` : undefined}
        onClose={() => setPwdUser(null)}
      >
        <form onSubmit={handleAdminPasswordReset} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {formError}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              New Password (min. 8 characters)
            </label>
            <div className="relative">
              <input
                required
                minLength={8}
                type={showResetPwd ? 'text' : 'password'}
                value={nextPassword}
                onChange={(e) => setNextPassword(e.target.value)}
                placeholder="Enter new strong password"
                className="w-full pl-3 pr-10 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() => setShowResetPwd((s) => !s)}
                aria-label={showResetPwd ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#0B1F3A] dark:hover:text-white cursor-pointer"
              >
                {showResetPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
              Existing browser sessions for this user will be terminated immediately.
            </p>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPwdUser(null)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
            >
              Update Password
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={revokeSid !== null}
        title="Revoke Authenticated Session"
        message="Are you sure you want to terminate this user session? They will be required to sign in again."
        confirmLabel="Revoke Session"
        onConfirm={handleConfirmRevoke}
        onCancel={() => setRevokeSid(null)}
      />
    </div>
  );
}
