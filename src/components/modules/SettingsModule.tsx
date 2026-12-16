import { FormEvent, useEffect, useState } from 'react';
import {
  Database,
  Download,
  ImagePlus,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Trash2,
} from 'lucide-react';
import { apiRequest, downloadJson, uploadImageFile } from '../../lib/api';
import {
  ADMIN_ROLES,
  AdminRole,
  INSTITUTION_NAME,
  ModuleKey,
  PermissionAction,
  SchoolSettingsRecord,
  StaffUserAccount,
} from '../../types/school';
import { StatusText } from '../ui/DataTableControls';
import { ConfirmDialog, Modal } from '../ui/Modal';

export function SettingsModule({
  permissions,
  currentUserRole,
}: {
  permissions: PermissionAction[];
  currentUserRole: AdminRole;
}) {
  const [settings, setSettings] = useState<SchoolSettingsRecord | null>(null);
  const [rbacMatrix, setRbacMatrix] = useState<
    Record<AdminRole, Record<ModuleKey, PermissionAction[]>> | null
  >(null);
  const [users, setUsers] = useState<StaffUserAccount[]>([]);
  const [savedNotice, setSavedNotice] = useState(false);
  const [demoMessage, setDemoMessage] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

  const [userModal, setUserModal] = useState(false);
  const [uName, setUName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uRole, setURole] = useState<AdminRole>('Teacher');
  const [uDept, setUDept] = useState('Academic Faculty');
  const [uPassword, setUPassword] = useState('');
  const [userError, setUserError] = useState<string | null>(null);

  const [confirmDemoAction, setConfirmDemoAction] = useState<'clear' | 'reset' | null>(null);

  const canCreate = permissions.includes('create');
  const canUpdate = permissions.includes('update');
  const canDelete = permissions.includes('delete');

  const loadData = async () => {
    setPageError(null);
    try {
      const [cfg, usr] = await Promise.all([
        apiRequest<{
          settings: SchoolSettingsRecord;
          rbacMatrix: Record<AdminRole, Record<ModuleKey, PermissionAction[]>>;
        }>('/api/settings'),
        apiRequest<StaffUserAccount[]>('/api/users'),
      ]);
      setSettings(cfg.settings);
      setRbacMatrix(cfg.rbacMatrix);
      setUsers(usr);
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Unable to load school settings.');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSavedNotice(false);
    setPageError(null);
    try {
      const updated = await apiRequest<SchoolSettingsRecord>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      setSettings(updated);
      setSavedNotice(true);
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Unable to save school settings.');
    }
  };

  const handleUploadAsset = async (field: 'logo_url' | 'banner_url', file: File) => {
    if (!settings) return;
    setUploadError(null);
    try {
      const url = await uploadImageFile(file);
      setSettings({ ...settings, [field]: url });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to upload image.');
    }
  };

  const handleDownloadBackup = async () => {
    setPageError(null);
    try {
      const snapshot = await apiRequest<Record<string, unknown>>('/api/settings/backup');
      downloadJson(
        `rtis-backup-${new Date().toISOString().slice(0, 10)}.json`,
        snapshot
      );
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Unable to download backup snapshot.');
    }
  };

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    setUserError(null);
    try {
      await apiRequest('/api/users', {
        method: 'POST',
        body: JSON.stringify({
          full_name: uName,
          email: uEmail,
          role: uRole,
          department: uDept,
          password: uPassword,
        }),
      });
      setUserModal(false);
      setUName('');
      setUEmail('');
      setUPassword('');
      await loadData();
    } catch (err) {
      setUserError(err instanceof Error ? err.message : 'Unable to create account.');
    }
  };

  const handleToggleUser = async (u: StaffUserAccount) => {
    setPageError(null);
    try {
      await apiRequest(`/api/users/${u.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          role: u.role,
          department: u.department,
          is_active: !u.is_active,
        }),
      });
      await loadData();
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Unable to update staff account status.');
    }
  };

  const handleDemoAction = async () => {
    if (!confirmDemoAction) return;
    setPageError(null);
    try {
      if (confirmDemoAction === 'clear') {
        await apiRequest('/api/demo/clear', { method: 'POST' });
        setDemoMessage('All demonstration sample records cleared. Live records remain intact.');
      } else {
        await apiRequest('/api/demo/reset', { method: 'POST' });
        setDemoMessage('Demonstration sample records restored alongside existing live records.');
      }
      setConfirmDemoAction(null);
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Unable to execute demonstration data action.');
      setConfirmDemoAction(null);
    }
  };

  return (
    <div className="space-y-6">
      {pageError && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300">
          {pageError}
        </div>
      )}
      {/* Institutional Profile Configuration */}
      {settings && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-lg font-display font-bold text-[#0B1F3A] dark:text-white">
                School Configuration, Branding &amp; Payment Gateways
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Institutional metadata, crest &amp; banner assets, SMS/Email gateways, and bursary payment channels
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(currentUserRole === 'Super Administrator' ||
                currentUserRole === 'School Administrator') && (
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#0B1F3A] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
                  <span>Download JSON Backup</span>
                </button>
              )}
              {canUpdate && (
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132E54] cursor-pointer whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
                  <span>Save Configuration</span>
                </button>
              )}
            </div>
          </div>

          {savedNotice && (
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300">
              Configuration saved successfully.
            </div>
          )}
          {uploadError && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {uploadError}
            </div>
          )}

          {/* Brand Media Uploads */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F6F9]/50 dark:bg-slate-800/40 flex items-center gap-4">
              <img
                src={settings.logo_url || '/src/assets/images/school_crest_emblem_1797412025520.jpg'}
                alt="School Logo Crest"
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-[#0B1F3A] dark:text-white">
                  Official School Crest / Logo
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {settings.logo_url}
                </div>
                {canUpdate && (
                  <label className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-[#0B1F3A] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
                    <span>Upload Logo</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleUploadAsset('logo_url', file);
                      }}
                    />
                  </label>
                )}
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F6F9]/50 dark:bg-slate-800/40 flex items-center gap-4">
              <img
                src={settings.banner_url || '/src/assets/images/campus_hero_building_1797412025505.jpg'}
                alt="Campus Hero Banner"
                referrerPolicy="no-referrer"
                className="w-24 h-16 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-[#0B1F3A] dark:text-white">
                  Public Website Hero Banner
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {settings.banner_url}
                </div>
                {canUpdate && (
                  <label className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-[#0B1F3A] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
                    <span>Upload Banner</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleUploadAsset('banner_url', file);
                      }}
                    />
                  </label>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Institution Name
              </label>
              <input
                disabled
                value={INSTITUTION_NAME}
                className="w-full px-3 py-2 text-sm font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-[#0B1F3A] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Institutional Motto
              </label>
              <input
                disabled={!canUpdate}
                value={settings.motto}
                onChange={(e) => setSettings({ ...settings, motto: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white disabled:bg-slate-50 dark:disabled:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Registry Email
              </label>
              <input
                disabled={!canUpdate}
                value={settings.email}
                onChange={(e) => setSettings({ ...settings, email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white disabled:bg-slate-50 dark:disabled:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Campus Address
              </label>
              <input
                disabled={!canUpdate}
                value={settings.address}
                onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white disabled:bg-slate-50 dark:disabled:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Phone
              </label>
              <input
                disabled={!canUpdate}
                value={settings.phone}
                onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white disabled:bg-slate-50 dark:disabled:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Pass Mark (%)
              </label>
              <input
                type="number"
                disabled={!canUpdate}
                value={settings.pass_mark}
                onChange={(e) => setSettings({ ...settings, pass_mark: Number(e.target.value) || 50 })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white disabled:bg-slate-50 dark:disabled:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                SMS Gateway Sender ID
              </label>
              <input
                disabled={!canUpdate}
                value={settings.sms_sender_id || ''}
                onChange={(e) => setSettings({ ...settings, sms_sender_id: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white disabled:bg-slate-50 dark:disabled:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Email Notification Sender Name
              </label>
              <input
                disabled={!canUpdate}
                value={settings.email_sender_name || ''}
                onChange={(e) => setSettings({ ...settings, email_sender_name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white disabled:bg-slate-50 dark:disabled:bg-slate-800"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canUpdate}
                  checked={Boolean(settings.paystack_enabled)}
                  onChange={(e) =>
                    setSettings({ ...settings, paystack_enabled: e.target.checked ? 1 : 0 })
                  }
                  className="rounded border-slate-300 accent-[#0B1F3A]"
                />
                <span>Enable Online Bursary Gateway (Card / Bank Transfer)</span>
              </label>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Official School Bank Account Details (Displayed on Parent Invoices)
              </label>
              <input
                disabled={!canUpdate}
                value={settings.bank_account_details || ''}
                onChange={(e) =>
                  setSettings({ ...settings, bank_account_details: e.target.value })
                }
                placeholder="e.g. Zenith Bank PLC · Account 1019283746 · Royal Talented International School"
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white disabled:bg-slate-50 dark:disabled:bg-slate-800"
              />
            </div>
          </div>
        </form>
      )}

      {/* User Accounts & Role Provisioning */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-display font-bold text-[#0B1F3A] dark:text-white">
              Portal User Accounts Summary
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Active Staff, Parent, and Student accounts verified against server-stored salted hashes
            </p>
          </div>
          {canCreate && (
            <button
              type="button"
              onClick={() => {
                setUserError(null);
                setUserModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132E54] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
              <span>Provision Account</span>
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Account Holder</th>
                <th className="py-2.5 px-3 font-medium">Email</th>
                <th className="py-2.5 px-3 font-medium">Assigned Role</th>
                <th className="py-2.5 px-3 font-medium">Department</th>
                <th className="py-2.5 px-3 font-medium">Status</th>
                {canUpdate && <th className="py-2.5 pl-3 font-medium text-right">Access Control</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-3 pr-4 font-medium text-[#0B1F3A] dark:text-white">
                    {u.full_name}
                  </td>
                  <td className="py-3 px-3 font-mono text-xs text-slate-600 dark:text-slate-400">
                    {u.email}
                  </td>
                  <td className="py-3 px-3 font-medium text-slate-800 dark:text-slate-200">
                    {u.role}
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-400">
                    {u.department}
                  </td>
                  <td className="py-3 px-3">
                    <StatusText
                      status={u.is_active ? 'Active' : 'Suspended'}
                      tone={u.is_active ? 'positive' : 'danger'}
                    />
                  </td>
                  {canUpdate && (
                    <td className="py-3 pl-3 text-right">
                      {!(
                        u.role === 'Super Administrator' &&
                        currentUserRole !== 'Super Administrator'
                      ) && (
                        <button
                          type="button"
                          onClick={() => handleToggleUser(u)}
                          className="px-3 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {u.is_active ? 'Suspend' : 'Activate'}
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Role-Based Access Control Matrix */}
      {rbacMatrix && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#8F6D10] dark:text-[#E5C158]" aria-hidden="true" />
            <h3 className="text-base font-display font-bold text-[#0B1F3A] dark:text-white">
              Server-Enforced Role Permissions Matrix
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3 font-medium">Role</th>
                  <th className="py-2 px-2 font-medium">Students</th>
                  <th className="py-2 px-2 font-medium">Staff</th>
                  <th className="py-2 px-2 font-medium">Exams</th>
                  <th className="py-2 px-2 font-medium">Finance</th>
                  <th className="py-2 px-2 font-medium">Admissions</th>
                  <th className="py-2 px-2 font-medium">Library</th>
                  <th className="py-2 pl-2 font-medium">Settings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {ADMIN_ROLES.map((r) => {
                  const p = rbacMatrix[r];
                  if (!p) return null;
                  const fmt = (arr: PermissionAction[]) => (arr.length === 0 ? '—' : arr.join('/'));
                  return (
                    <tr key={r}>
                      <td className="py-2.5 pr-3 font-semibold text-[#0B1F3A] dark:text-white whitespace-nowrap">
                        {r}
                      </td>
                      <td className="py-2.5 px-2 font-mono text-slate-600 dark:text-slate-400">
                        {fmt(p.students)}
                      </td>
                      <td className="py-2.5 px-2 font-mono text-slate-600 dark:text-slate-400">
                        {fmt(p.staff)}
                      </td>
                      <td className="py-2.5 px-2 font-mono text-slate-600 dark:text-slate-400">
                        {fmt(p.exams)}
                      </td>
                      <td className="py-2.5 px-2 font-mono text-slate-600 dark:text-slate-400">
                        {fmt(p.finance)}
                      </td>
                      <td className="py-2.5 px-2 font-mono text-slate-600 dark:text-slate-400">
                        {fmt(p.admissions)}
                      </td>
                      <td className="py-2.5 px-2 font-mono text-slate-600 dark:text-slate-400">
                        {fmt(p.library)}
                      </td>
                      <td className="py-2.5 pl-2 font-mono text-slate-600 dark:text-slate-400">
                        {fmt(p.settings)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Demonstration Data Management */}
      {canDelete && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Database
              className="w-5 h-5 text-[#8F6D10] dark:text-[#E5C158] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <h3 className="text-sm font-display font-bold text-[#0B1F3A] dark:text-white">
                Demonstration Sample Dataset Controls
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Demo records are tagged separately from Live records. Clear sample records before production go-live or restore them for training.
              </p>
              {demoMessage && (
                <p className="text-xs text-[#15803D] dark:text-emerald-400 mt-1 font-medium">
                  {demoMessage}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmDemoAction('reset')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#0B1F3A] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Restore Demo Samples</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmDemoAction('clear')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear Demo Samples</span>
            </button>
          </div>
        </div>
      )}

      <Modal open={userModal} title="Provision Portal User Account" onClose={() => setUserModal(false)}>
        <form onSubmit={handleCreateUser} className="space-y-4">
          {userError && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {userError}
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
                Role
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
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Department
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
              <input
                required
                type="password"
                minLength={8}
                value={uPassword}
                onChange={(e) => setUPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setUserModal(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
            >
              Create Account
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmDemoAction !== null}
        title={
          confirmDemoAction === 'clear'
            ? 'Clear Demonstration Sample Records'
            : 'Restore Demonstration Sample Records'
        }
        message={
          confirmDemoAction === 'clear'
            ? 'This will remove all records marked as "Demo" while preserving all real Live school records. Proceed?'
            : 'This will restore the demonstration sample dataset alongside any existing Live school records. Proceed?'
        }
        confirmLabel={confirmDemoAction === 'clear' ? 'Clear Demo Data' : 'Restore Samples'}
        tone={confirmDemoAction === 'clear' ? 'danger' : 'primary'}
        onConfirm={handleDemoAction}
        onCancel={() => setConfirmDemoAction(null)}
      />
    </div>
  );
}
