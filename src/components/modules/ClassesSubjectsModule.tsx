import { FormEvent, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  ClassRecord,
  PermissionAction,
  SCHOOL_DIVISIONS,
  SchoolDivision,
  StaffRecord,
  SubjectRecord,
} from '../../types/school';
import { RecordSourceText } from '../ui/DataTableControls';
import { ConfirmDialog, Modal } from '../ui/Modal';

export function ClassesSubjectsModule({ permissions }: { permissions: PermissionAction[] }) {
  const [tab, setTab] = useState<'classes' | 'subjects'>('classes');
  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [teachers, setTeachers] = useState<StaffRecord[]>([]);
  const [divisionFilter, setDivisionFilter] = useState<'all' | SchoolDivision>('all');

  const [classModalOpen, setClassModalOpen] = useState(false);
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'class' | 'subject';
    id: number;
    label: string;
  } | null>(null);

  const [cName, setCName] = useState('');
  const [cDivision, setCDivision] = useState<SchoolDivision>('Primary School');
  const [cGrade, setCGrade] = useState('');
  const [cArm, setCArm] = useState('Royal');
  const [cTeacherId, setCTeacherId] = useState('');
  const [cRoom, setCRoom] = useState('RM-105');
  const [cCapacity, setCCapacity] = useState('28');

  const [sCode, setSCode] = useState('');
  const [sTitle, setSTitle] = useState('');
  const [sDivision, setSDivision] = useState<SchoolDivision>('Senior Secondary School');
  const [sDept, setSDept] = useState('Sciences & Mathematics');
  const [sPeriods, setSPeriods] = useState('5');
  const [sTeacher, setSTeacher] = useState('');
  const [sCore, setSCore] = useState(true);

  const canCreate = permissions.includes('create');
  const canDelete = permissions.includes('delete');
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setError(null);
    try {
      const [cls, subs, stf] = await Promise.all([
        apiRequest<ClassRecord[]>('/api/classes'),
        apiRequest<SubjectRecord[]>('/api/subjects'),
        apiRequest<StaffRecord[]>('/api/staff').catch(() => [] as StaffRecord[]),
      ]);
      setClasses(cls);
      setSubjects(subs);
      setTeachers(stf.filter((s) => s.staff_type === 'Teaching'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load classes and subjects.');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateClass = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/classes', {
        method: 'POST',
        body: JSON.stringify({
          name: cName,
          division: cDivision,
          grade_level: cGrade || cName,
          arm: cArm,
          class_teacher_id: cTeacherId ? Number(cTeacherId) : null,
          room_number: cRoom,
          capacity: Number(cCapacity) || 25,
        }),
      });
      setClassModalOpen(false);
      setCName('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create class arm.');
    }
  };

  const handleCreateSubject = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/subjects', {
        method: 'POST',
        body: JSON.stringify({
          code: sCode,
          title: sTitle,
          division: sDivision,
          department: sDept,
          weekly_periods: Number(sPeriods) || 4,
          lead_teacher_name: sTeacher || 'Assigned Faculty',
          is_core: sCore,
        }),
      });
      setSubjectModalOpen(false);
      setSCode('');
      setSTitle('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create subject.');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setError(null);
    try {
      if (deleteTarget.type === 'class') {
        await apiRequest(`/api/classes/${deleteTarget.id}`, { method: 'DELETE' });
      } else {
        await apiRequest(`/api/subjects/${deleteTarget.id}`, { method: 'DELETE' });
      }
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove record.');
      setDeleteTarget(null);
    }
  };

  const visibleClasses = classes.filter((c) => divisionFilter === 'all' || c.division === divisionFilter);
  const visibleSubjects = subjects.filter((s) => divisionFilter === 'all' || s.division === divisionFilter);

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
            Classes &amp; Subject Curriculum
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {classes.length} active class arms · {subjects.length} curriculum subjects
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setTab('classes')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                tab === 'classes'
                  ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Class Arms ({classes.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('subjects')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                tab === 'subjects'
                  ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Subjects ({subjects.length})
            </button>
          </div>

          <select
            value={divisionFilter}
            onChange={(e) => setDivisionFilter(e.target.value as 'all' | SchoolDivision)}
            className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200"
          >
            <option value="all">All Divisions</option>
            {SCHOOL_DIVISIONS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          {canCreate && (
            <button
              type="button"
              onClick={() => (tab === 'classes' ? setClassModalOpen(true) : setSubjectModalOpen(true))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132E54] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
              <span>{tab === 'classes' ? 'Add Class' : 'Add Subject'}</span>
            </button>
          )}
        </div>
      </div>

      {tab === 'classes' ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-3 pr-4 font-medium">Class Name</th>
                <th className="py-3 px-3 font-medium">School Division</th>
                <th className="py-3 px-3 font-medium">Class Teacher</th>
                <th className="py-3 px-3 font-medium">Room</th>
                <th className="py-3 px-3 font-medium text-right">Enrolled / Cap</th>
                <th className="py-3 px-3 font-medium">Origin</th>
                {canDelete && <th className="py-3 pl-3 font-medium text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {visibleClasses.map((cls) => (
                <tr key={cls.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-3 pr-4 font-semibold text-[#0B1F3A] dark:text-white">{cls.name}</td>
                  <td className="py-3 px-3 text-slate-600 dark:text-slate-300">{cls.division}</td>
                  <td className="py-3 px-3 text-slate-800 dark:text-slate-200">
                    {cls.class_teacher_name}
                  </td>
                  <td className="py-3 px-3 font-mono text-xs text-slate-600 dark:text-slate-400">
                    {cls.room_number}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {cls.student_count ?? 0} / {cls.capacity}
                  </td>
                  <td className="py-3 px-3">
                    <RecordSourceText source={cls.record_source} />
                  </td>
                  {canDelete && (
                    <td className="py-3 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ type: 'class', id: cls.id, label: cls.name })}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-3 pr-4 font-medium">Code</th>
                <th className="py-3 px-3 font-medium">Subject Title</th>
                <th className="py-3 px-3 font-medium">Division &amp; Department</th>
                <th className="py-3 px-3 font-medium">Lead Educator</th>
                <th className="py-3 px-3 font-medium text-right">Periods / Wk</th>
                <th className="py-3 px-3 font-medium">Type</th>
                {canDelete && <th className="py-3 pl-3 font-medium text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {visibleSubjects.map((sub) => (
                <tr key={sub.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-3 pr-4 font-mono text-xs font-semibold text-[#0B1F3A] dark:text-[#E5C158]">
                    {sub.code}
                  </td>
                  <td className="py-3 px-3 font-medium text-slate-900 dark:text-white">{sub.title}</td>
                  <td className="py-3 px-3">
                    <div className="text-slate-800 dark:text-slate-200">{sub.division}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">{sub.department}</div>
                  </td>
                  <td className="py-3 px-3 text-slate-700 dark:text-slate-300">
                    {sub.lead_teacher_name}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {sub.weekly_periods}
                  </td>
                  <td className="py-3 px-3 text-xs font-medium text-slate-600 dark:text-slate-400">
                    {sub.is_core ? 'Core Subject' : 'Elective'}
                  </td>
                  {canDelete && (
                    <td className="py-3 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({ type: 'subject', id: sub.id, label: sub.title })
                        }
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={classModalOpen} title="Create Class Arm" onClose={() => setClassModalOpen(false)}>
        <form onSubmit={handleCreateClass} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Class Name
              </label>
              <input
                required
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                placeholder="e.g. Primary 3 Royal"
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Division
              </label>
              <select
                value={cDivision}
                onChange={(e) => setCDivision(e.target.value as SchoolDivision)}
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
                Grade Level
              </label>
              <input
                value={cGrade}
                onChange={(e) => setCGrade(e.target.value)}
                placeholder="e.g. Primary 3"
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Class Teacher
              </label>
              <select
                value={cTeacherId}
                onChange={(e) => setCTeacherId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="">Unassigned</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Room Number
              </label>
              <input
                value={cRoom}
                onChange={(e) => setCRoom(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Capacity
              </label>
              <input
                type="number"
                value={cCapacity}
                onChange={(e) => setCCapacity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setClassModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
            >
              Create Class
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={subjectModalOpen} title="Add Curriculum Subject" onClose={() => setSubjectModalOpen(false)}>
        <form onSubmit={handleCreateSubject} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Subject Code
              </label>
              <input
                required
                value={sCode}
                onChange={(e) => setSCode(e.target.value)}
                placeholder="e.g. SSS-CHM"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Subject Title
              </label>
              <input
                required
                value={sTitle}
                onChange={(e) => setSTitle(e.target.value)}
                placeholder="e.g. Senior Chemistry"
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Division
              </label>
              <select
                value={sDivision}
                onChange={(e) => setSDivision(e.target.value as SchoolDivision)}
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
                Department
              </label>
              <input
                value={sDept}
                onChange={(e) => setSDept(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Lead Educator
              </label>
              <input
                value={sTeacher}
                onChange={(e) => setSTeacher(e.target.value)}
                placeholder="Teacher name"
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Weekly Periods
              </label>
              <input
                type="number"
                min={1}
                max={12}
                value={sPeriods}
                onChange={(e) => setSPeriods(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={sCore}
              onChange={(e) => setSCore(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Core compulsory subject for this division</span>
          </label>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSubjectModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
            >
              Add Subject
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Confirm Removal"
        message={`Delete "${deleteTarget?.label}"?`}
        confirmLabel="Delete"
      />
    </div>
  );
}
