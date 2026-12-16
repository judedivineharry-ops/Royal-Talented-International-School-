import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Edit3, Plus, Trash2, UserPlus } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  AdmissionRecord,
  PermissionAction,
  RecordSource,
  SCHOOL_DIVISIONS,
  SchoolDivision,
} from '../../types/school';
import {
  PaginationBar,
  RecordSourceText,
  SearchAndFilterBar,
  StatusText,
} from '../ui/DataTableControls';
import { ConfirmDialog, Modal } from '../ui/Modal';

export function AdmissionsModule({ permissions }: { permissions: PermissionAction[] }) {
  const [applications, setApplications] = useState<AdmissionRecord[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | RecordSource>('all');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [modalOpen, setModalOpen] = useState(false);
  const [applicantName, setApplicantName] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female'>('Female');
  const [division, setDivision] = useState<SchoolDivision>('Primary School');
  const [targetClass, setTargetClass] = useState('Primary 1');
  const [guardianName, setGuardianName] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [guardianEmail, setGuardianEmail] = useState('');
  const [prevSchool, setPrevSchool] = useState('');

  const [editingApp, setEditingApp] = useState<AdmissionRecord | null>(null);
  const [editScore, setEditScore] = useState('');
  const [editTargetClass, setEditTargetClass] = useState('');
  const [editStatus, setEditStatus] = useState<AdmissionRecord['status']>('Under Review');
  const [editNotes, setEditNotes] = useState('');

  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canCreate = permissions.includes('create');
  const canUpdate = permissions.includes('update');
  const canDelete = permissions.includes('delete');

  const loadData = async () => {
    setError(null);
    try {
      setApplications(await apiRequest<AdmissionRecord[]>('/api/admissions'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admissions pipeline.');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (sourceFilter !== 'all' && a.record_source !== sourceFilter) return false;
      if (!q) return true;
      return (
        a.applicant_name.toLowerCase().includes(q) ||
        a.application_no.toLowerCase().includes(q) ||
        a.guardian_name.toLowerCase().includes(q)
      );
    });
  }, [applications, search, statusFilter, sourceFilter]);

  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/admissions', {
        method: 'POST',
        body: JSON.stringify({
          applicant_name: applicantName,
          gender,
          applying_division: division,
          target_class: targetClass,
          guardian_name: guardianName,
          guardian_phone: guardianPhone,
          guardian_email: guardianEmail,
          previous_school: prevSchool,
        }),
      });
      setModalOpen(false);
      setApplicantName('');
      setGuardianName('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit application.');
    }
  };

  const handleStatusChange = async (app: AdmissionRecord, nextStatus: AdmissionRecord['status']) => {
    setError(null);
    try {
      await apiRequest(`/api/admissions/${app.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          status: nextStatus,
          assessment_score: app.assessment_score,
          target_class: app.target_class,
          notes: app.notes,
        }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update application status.');
    }
  };

  const handleSaveReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingApp) return;
    setError(null);
    try {
      await apiRequest(`/api/admissions/${editingApp.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          status: editStatus,
          assessment_score: editScore !== '' ? Number(editScore) : null,
          target_class: editTargetClass,
          notes: editNotes,
        }),
      });
      setEditingApp(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save admission review.');
    }
  };

  const handleEnroll = async (app: AdmissionRecord) => {
    setError(null);
    try {
      await apiRequest(`/api/admissions/${app.id}/enroll`, { method: 'POST' });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to enroll applicant.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteId) return;
    setError(null);
    try {
      await apiRequest(`/api/admissions/${confirmDeleteId}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete application.');
      setConfirmDeleteId(null);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-5">
      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-display font-bold text-[#0B1F3A] dark:text-white">
            Admissions &amp; Applications Pipeline
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Track prospective applicants from inquiry and entrance assessment to active student enrollment
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132E54] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
            <span>New Application</span>
          </button>
        )}
      </div>

      <SearchAndFilterBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Search applicant, ID, or guardian..."
        recordSourceFilter={sourceFilter}
        onRecordSourceChange={(val) => {
          setSourceFilter(val);
          setPage(1);
        }}
        extraControls={
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200"
          >
            <option value="all">All Stages</option>
            {['Submitted', 'Under Review', 'Entrance Exam', 'Accepted', 'Enrolled', 'Waitlisted'].map(
              (st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              )
            )}
          </select>
        }
      />

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              <th className="py-3 pr-4 font-medium">App ID</th>
              <th className="py-3 px-3 font-medium">Applicant</th>
              <th className="py-3 px-3 font-medium">Division &amp; Target</th>
              <th className="py-3 px-3 font-medium">Guardian</th>
              <th className="py-3 px-3 font-medium text-right">Exam Score</th>
              <th className="py-3 px-3 font-medium">Stage</th>
              <th className="py-3 px-3 font-medium">Origin</th>
              {(canUpdate || canDelete) && (
                <th className="py-3 pl-3 font-medium text-right">Actions</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {paginated.map((app) => (
              <tr key={app.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                <td className="py-3 pr-4 font-mono text-xs text-[#0B1F3A] dark:text-[#E5C158] whitespace-nowrap">
                  {app.application_no}
                </td>
                <td className="py-3 px-3">
                  <div className="font-medium text-slate-900 dark:text-white">
                    {app.applicant_name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {app.previous_school || 'Direct Intake'}
                  </div>
                </td>
                <td className="py-3 px-3">
                  <div className="text-slate-800 dark:text-slate-200">{app.applying_division}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Target: {app.target_class}
                  </div>
                </td>
                <td className="py-3 px-3">
                  <div className="text-slate-800 dark:text-slate-200">{app.guardian_name}</div>
                  <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {app.guardian_phone}
                  </div>
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                  {app.assessment_score !== null ? `${app.assessment_score}%` : '—'}
                </td>
                <td className="py-3 px-3">
                  {canUpdate && app.status !== 'Enrolled' ? (
                    <select
                      value={app.status}
                      onChange={(e) =>
                        handleStatusChange(app, e.target.value as AdmissionRecord['status'])
                      }
                      className="px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white"
                    >
                      {['Submitted', 'Under Review', 'Entrance Exam', 'Accepted', 'Waitlisted'].map(
                        (st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        )
                      )}
                    </select>
                  ) : (
                    <StatusText
                      status={app.status}
                      tone={
                        app.status === 'Enrolled' || app.status === 'Accepted'
                          ? 'positive'
                          : 'neutral'
                      }
                    />
                  )}
                </td>
                <td className="py-3 px-3">
                  <RecordSourceText source={app.record_source} />
                </td>
                {(canUpdate || canDelete) && (
                  <td className="py-3 pl-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {canUpdate && app.status !== 'Enrolled' && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingApp(app);
                            setEditScore(
                              app.assessment_score !== null ? String(app.assessment_score) : ''
                            );
                            setEditTargetClass(app.target_class);
                            setEditStatus(app.status);
                            setEditNotes(app.notes || '');
                          }}
                          title="Score & review application"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#0B1F3A] dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                      {canUpdate && app.status === 'Accepted' && (
                        <button
                          type="button"
                          onClick={() => handleEnroll(app)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0B1F3A] text-white text-xs font-medium hover:bg-[#132E54] cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
                          <span>Enroll</span>
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(app.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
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

      <PaginationBar page={page} pageSize={pageSize} totalItems={filtered.length} onPageChange={setPage} />

      <Modal open={modalOpen} title="Log Admission Application" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Applicant Name
              </label>
              <input
                required
                value={applicantName}
                onChange={(e) => setApplicantName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Gender
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as 'Male' | 'Female')}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Applying Division
              </label>
              <select
                value={division}
                onChange={(e) => setDivision(e.target.value as SchoolDivision)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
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
              <input
                value={targetClass}
                onChange={(e) => setTargetClass(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Guardian Name
              </label>
              <input
                required
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Guardian Phone
              </label>
              <input
                required
                value={guardianPhone}
                onChange={(e) => setGuardianPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Guardian Email
              </label>
              <input
                type="email"
                value={guardianEmail}
                onChange={(e) => setGuardianEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Previous School
              </label>
              <input
                value={prevSchool}
                onChange={(e) => setPrevSchool(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
            >
              Submit Application
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editingApp)}
        title="Assess & Review Admission Application"
        subtitle={editingApp ? `${editingApp.application_no} — ${editingApp.applicant_name}` : undefined}
        onClose={() => setEditingApp(null)}
      >
        <form onSubmit={handleSaveReview} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Pipeline Stage
              </label>
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as AdmissionRecord['status'])}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              >
                {['Submitted', 'Under Review', 'Entrance Exam', 'Accepted', 'Waitlisted'].map(
                  (st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  )
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Entrance Assessment Score (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={editScore}
                onChange={(e) => setEditScore(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Recommended Target Class
              </label>
              <input
                value={editTargetClass}
                onChange={(e) => setEditTargetClass(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Admissions Officer Notes
              </label>
              <textarea
                rows={3}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingApp(null)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
            >
              Save Assessment
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Delete Admission Application"
        message="Are you sure you want to permanently remove this applicant record?"
        confirmLabel="Delete Application"
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}
