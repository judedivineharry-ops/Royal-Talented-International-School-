import { FormEvent, useEffect, useState } from 'react';
import { ArrowUpRight, CalendarDays, CheckCircle2, Clock, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  AcademicEventRecord,
  AcademicTerm,
  ClassRecord,
  PermissionAction,
  SCHOOL_DIVISIONS,
  SchoolDivision,
  StudentRecord,
  SubjectRecord,
  TimetableRecord,
} from '../../types/school';
import { StatusText } from '../ui/DataTableControls';
import { ConfirmDialog, Modal } from '../ui/Modal';

const DIVISION_PROFILES: Record<
  SchoolDivision,
  { ages: string; levels: string; focus: string }
> = {
  'Nursery School': {
    ages: 'Ages 2 – 5',
    levels: 'Playgroup · Nursery 1 · Nursery 2 · Reception',
    focus: 'Montessori sensory learning, phonics readiness, early numeracy, and social habits.',
  },
  'Primary School': {
    ages: 'Ages 6 – 11',
    levels: 'Primary 1 – Primary 6',
    focus: 'Core literacy, quantitative reasoning, elementary science, ICT, and civic character.',
  },
  'Junior Secondary School': {
    ages: 'Ages 11 – 14',
    levels: 'JSS 1 – JSS 3',
    focus: 'Broad foundational sciences, literature, mathematics, modern languages, and pre-vocational STEM.',
  },
  'Senior Secondary School': {
    ages: 'Ages 14 – 17',
    levels: 'SSS 1 – SSS 3 (Science · Arts · Commercial)',
    focus: 'Specialized WAEC/IGCSE preparation, laboratory research, economics, and university advisory.',
  },
};

export function AcademicsModule({ permissions }: { permissions: PermissionAction[] }) {
  const [tab, setTab] = useState<'overview' | 'timetables' | 'calendar' | 'promotions'>('overview');
  const [terms, setTerms] = useState<AcademicTerm[]>([]);
  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [timetables, setTimetables] = useState<TimetableRecord[]>([]);
  const [events, setEvents] = useState<AcademicEventRecord[]>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [sessionName, setSessionName] = useState('2027/2028');
  const [termName, setTermName] = useState<'First Term' | 'Second Term' | 'Third Term'>('First Term');
  const [startDate, setStartDate] = useState('2027-09-06');
  const [endDate, setEndDate] = useState('2027-12-17');

  // Timetable filters & modal
  const [ttClassId, setTtClassId] = useState<number>(0);
  const [ttModal, setTtModal] = useState(false);
  const [ttDay, setTtDay] = useState<TimetableRecord['day_of_week']>('Monday');
  const [ttPeriod, setTtPeriod] = useState('08:00 - 09:00');
  const [ttSubjectId, setTtSubjectId] = useState('');
  const [ttTeacher, setTtTeacher] = useState('');
  const [ttRoom, setTtRoom] = useState('RM-101');

  // Academic Calendar modal
  const [evModal, setEvModal] = useState(false);
  const [evTitle, setEvTitle] = useState('');
  const [evCat, setEvCat] = useState<AcademicEventRecord['category']>('Examination');
  const [evScope, setEvScope] = useState('All Divisions');
  const [evStart, setEvStart] = useState('2026-12-07');
  const [evEnd, setEvEnd] = useState('2026-12-14');
  const [evDesc, setEvDesc] = useState('');

  // Batch Promotion state
  const [fromClassId, setFromClassId] = useState<number>(0);
  const [toClassId, setToClassId] = useState<number>(0);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [promoMsg, setPromoMsg] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<{ type: 'tt' | 'ev'; id: number; label: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canCreate = permissions.includes('create');
  const canUpdate = permissions.includes('update');
  const canDelete = permissions.includes('delete');

  const loadData = async () => {
    setError(null);
    try {
      const [tRows, cRows, sRows, stuRows, ttRows, evRows] = await Promise.all([
        apiRequest<AcademicTerm[]>('/api/academic-terms'),
        apiRequest<ClassRecord[]>('/api/classes').catch(() => [] as ClassRecord[]),
        apiRequest<SubjectRecord[]>('/api/subjects').catch(() => [] as SubjectRecord[]),
        apiRequest<StudentRecord[]>('/api/students').catch(() => [] as StudentRecord[]),
        apiRequest<TimetableRecord[]>('/api/timetables').catch(() => [] as TimetableRecord[]),
        apiRequest<AcademicEventRecord[]>('/api/academic-events').catch(() => [] as AcademicEventRecord[]),
      ]);
      setTerms(tRows);
      setClasses(cRows);
      setSubjects(sRows);
      setStudents(stuRows);
      setTimetables(ttRows);
      setEvents(evRows);
      if (cRows.length > 0 && ttClassId === 0) setTtClassId(cRows[0].id);
      if (cRows.length > 0 && fromClassId === 0) {
        setFromClassId(cRows[0].id);
        setToClassId(cRows[Math.min(1, cRows.length - 1)].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load academic structure data.');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAddTerm = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/academic-terms', {
        method: 'POST',
        body: JSON.stringify({
          session_name: sessionName,
          term_name: termName,
          start_date: startDate,
          end_date: endDate,
        }),
      });
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add academic term.');
    }
  };

  const handleActivate = async (id: number) => {
    setError(null);
    try {
      await apiRequest(`/api/academic-terms/${id}/activate`, { method: 'PUT' });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to activate academic term.');
    }
  };

  const handleAddTimetable = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const sub = subjects.find((s) => String(s.id) === ttSubjectId);
      await apiRequest('/api/timetables', {
        method: 'POST',
        body: JSON.stringify({
          class_id: ttClassId,
          day_of_week: ttDay,
          period_time: ttPeriod,
          subject_id: sub?.id || null,
          subject_title: sub?.title || 'General Study',
          teacher_name: ttTeacher || sub?.lead_teacher_name || 'Assigned Educator',
          room: ttRoom,
        }),
      });
      setTtModal(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add timetable slot.');
    }
  };

  const handleAddEvent = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/academic-events', {
        method: 'POST',
        body: JSON.stringify({
          title: evTitle,
          category: evCat,
          division_scope: evScope,
          start_date: evStart,
          end_date: evEnd,
          description: evDesc,
        }),
      });
      setEvTitle('');
      setEvDesc('');
      setEvModal(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create calendar event.');
    }
  };

  const handleBatchPromote = async () => {
    if (selectedIds.length === 0 || !toClassId) return;
    setPromoMsg(null);
    setError(null);
    try {
      const res = await apiRequest<{ promoted: number; targetClass: string }>('/api/students/promote-batch', {
        method: 'POST',
        body: JSON.stringify({
          student_ids: selectedIds,
          target_class_id: toClassId,
          session_name: '2026/2027',
          term_name: 'First Term',
        }),
      });
      setPromoMsg(`Promoted ${res.promoted} student(s) to ${res.targetClass}.`);
      setSelectedIds([]);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to promote selected students.');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setError(null);
    try {
      if (deleteTarget.type === 'tt') {
        await apiRequest(`/api/timetables/${deleteTarget.id}`, { method: 'DELETE' });
      } else {
        await apiRequest(`/api/academic-events/${deleteTarget.id}`, { method: 'DELETE' });
      }
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete record.');
      setDeleteTarget(null);
    }
  };

  const classTimetable = timetables.filter((t) => t.class_id === ttClassId);
  const promoStudents = students.filter((s) => s.class_id === fromClassId && s.status === 'Active');

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-display font-bold text-[#0B1F3A] dark:text-white">
            Academic Structure, Timetables &amp; Calendar
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Four-tier curriculum, active sessions, weekly timetables, and batch class promotions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
          {[
            { id: 'overview' as const, label: 'Divisions & Terms' },
            { id: 'timetables' as const, label: 'Class Timetables' },
            { id: 'calendar' as const, label: `Calendar (${events.length})` },
            { id: 'promotions' as const, label: 'Batch Promotion' },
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
      </div>

      {tab === 'overview' && (
        <>
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {SCHOOL_DIVISIONS.map((div, idx) => {
                const profile = DIVISION_PROFILES[div];
                const divClasses = classes.filter((c) => c.division === div);
                const divSubjects = subjects.filter((s) => s.division === div);
                const divStudents = students.filter((s) => s.division === div && s.status === 'Active');

                return (
                  <div
                    key={div}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 p-5 bg-[#F4F6F9]/50 dark:bg-slate-800/50"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="text-xs font-mono text-[#8F6D10] dark:text-[#E5C158]">
                          0{idx + 1}. {profile.ages}
                        </div>
                        <h3 className="text-base font-display font-bold text-[#0B1F3A] dark:text-white mt-0.5">
                          {div}
                        </h3>
                      </div>
                      <div className="text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                        <div>{divStudents.length} Students</div>
                        <div>
                          {divClasses.length} Classes · {divSubjects.length} Subjects
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 text-xs font-medium text-slate-800 dark:text-slate-200">
                      {profile.levels}
                    </div>
                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {profile.focus}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
              <div>
                <h3 className="text-base font-display font-bold text-[#0B1F3A] dark:text-white">
                  Academic Sessions &amp; Terms
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Control the active institutional calendar term for grading and billing
                </p>
              </div>
              {canCreate && (
                <button
                  type="button"
                  onClick={() => setModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132E54] cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
                  <span>Add Academic Term</span>
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-4 font-medium">Session</th>
                    <th className="py-2.5 px-3 font-medium">Term</th>
                    <th className="py-2.5 px-3 font-medium">Start Date</th>
                    <th className="py-2.5 px-3 font-medium">End Date</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    {canUpdate && <th className="py-2.5 pl-3 font-medium text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {terms.map((t) => (
                    <tr key={t.id}>
                      <td className="py-3 pr-4 font-mono font-semibold text-[#0B1F3A] dark:text-[#E5C158]">
                        {t.session_name}
                      </td>
                      <td className="py-3 px-3 text-slate-800 dark:text-slate-200">{t.term_name}</td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-600 dark:text-slate-400">
                        {t.start_date}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-600 dark:text-slate-400">
                        {t.end_date}
                      </td>
                      <td className="py-3 px-3">
                        <StatusText
                          status={t.is_current ? 'Active Current Term' : 'Scheduled'}
                          tone={t.is_current ? 'positive' : 'neutral'}
                        />
                      </td>
                      {canUpdate && (
                        <td className="py-3 pl-3 text-right">
                          {!t.is_current && (
                            <button
                              type="button"
                              onClick={() => handleActivate(t.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#0B1F3A] dark:text-white cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                              <span>Set Current</span>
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
        </>
      )}

      {/* TIMETABLES TAB */}
      {tab === 'timetables' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Select Class:
              </label>
              <select
                value={ttClassId}
                onChange={(e) => setTtClassId(Number(e.target.value))}
                className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0B1F3A] dark:text-white"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.division})
                  </option>
                ))}
              </select>
            </div>
            {canCreate && (
              <button
                type="button"
                onClick={() => {
                  const firstSub = subjects[0];
                  setTtSubjectId(firstSub ? String(firstSub.id) : '');
                  setTtTeacher(firstSub?.lead_teacher_name || '');
                  setTtModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
                <span>Add Period Slot</span>
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">Weekday</th>
                  <th className="py-2.5 px-3 font-medium">Period Time</th>
                  <th className="py-2.5 px-3 font-medium">Subject</th>
                  <th className="py-2.5 px-3 font-medium">Educator</th>
                  <th className="py-2.5 px-3 font-medium">Room</th>
                  {canDelete && <th className="py-2.5 pl-3 font-medium text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {classTimetable.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      No timetable slots scheduled for this class arm yet.
                    </td>
                  </tr>
                ) : (
                  classTimetable.map((slot) => (
                    <tr key={slot.id}>
                      <td className="py-3 pr-3 font-semibold text-[#0B1F3A] dark:text-[#E5C158]">
                        {slot.day_of_week}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-600 dark:text-slate-300">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-[#C59B27]" aria-hidden="true" />
                          {slot.period_time}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-900 dark:text-white">
                        {slot.subject_title}
                      </td>
                      <td className="py-3 px-3 text-slate-700 dark:text-slate-300">
                        {slot.teacher_name}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-500">{slot.room}</td>
                      {canDelete && (
                        <td className="py-3 pl-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                type: 'tt',
                                id: slot.id,
                                label: `${slot.day_of_week} ${slot.subject_title}`,
                              })
                            }
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CALENDAR TAB */}
      {tab === 'calendar' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-display font-semibold text-[#0B1F3A] dark:text-white">
                Academic Calendar Milestones
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Examinations, resumptions, holidays, and institutional events
              </p>
            </div>
            {canCreate && (
              <button
                type="button"
                onClick={() => setEvModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
                <span>Add Calendar Event</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="p-4 rounded-xl bg-[#F4F6F9] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs font-mono text-[#8F6D10] dark:text-[#E5C158]">
                    <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {ev.start_date}
                      {ev.end_date && ev.end_date !== ev.start_date ? ` → ${ev.end_date}` : ''}
                    </span>
                    <span>· {ev.category}</span>
                  </div>
                  <div className="text-sm font-display font-semibold text-[#0B1F3A] dark:text-white mt-1">
                    {ev.title}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{ev.description}</p>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                    Scope: {ev.division_scope}
                  </div>
                </div>
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget({ type: 'ev', id: ev.id, label: ev.title })}
                    className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* BATCH PROMOTION TAB */}
      {tab === 'promotions' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1 max-w-xl">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Promote From Class
                </label>
                <select
                  value={fromClassId}
                  onChange={(e) => {
                    setFromClassId(Number(e.target.value));
                    setSelectedIds([]);
                  }}
                  className="w-full px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.division})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Destination Class
                </label>
                <select
                  value={toClassId}
                  onChange={(e) => setToClassId(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.division})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {canUpdate && (
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={handleBatchPromote}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                <ArrowUpRight className="w-4 h-4 text-[#C59B27]" aria-hidden="true" />
                <span>Promote {selectedIds.length} Selected Student(s)</span>
              </button>
            )}
          </div>

          {promoMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300">
              {promoMsg}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-3">
                    <input
                      type="checkbox"
                      checked={promoStudents.length > 0 && selectedIds.length === promoStudents.length}
                      onChange={(e) =>
                        setSelectedIds(e.target.checked ? promoStudents.map((s) => s.id) : [])
                      }
                    />
                  </th>
                  <th className="py-2.5 px-3 font-medium">Admission ID</th>
                  <th className="py-2.5 px-3 font-medium">Student Name</th>
                  <th className="py-2.5 pl-3 font-medium">Current Class</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {promoStudents.map((stu) => (
                  <tr key={stu.id}>
                    <td className="py-2.5 pr-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(stu.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, stu.id] : prev.filter((x) => x !== stu.id)
                          )
                        }
                      />
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[#0B1F3A] dark:text-[#E5C158]">
                      {stu.admission_no}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">
                      {stu.full_name}
                    </td>
                    <td className="py-2.5 pl-3 text-slate-600 dark:text-slate-300">{stu.class_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Term Modal */}
      <Modal open={modalOpen} title="Add Academic Term" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleAddTerm} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Session
              </label>
              <input
                required
                value={sessionName}
                onChange={(e) => setSessionName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Term
              </label>
              <select
                value={termName}
                onChange={(e) => setTermName(e.target.value as AcademicTerm['term_name'])}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="First Term">First Term</option>
                <option value="Second Term">Second Term</option>
                <option value="Third Term">Third Term</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                End Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer">
              Add Term
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Timetable Modal */}
      <Modal open={ttModal} title="Add Timetable Period" onClose={() => setTtModal(false)}>
        <form onSubmit={handleAddTimetable} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Weekday
              </label>
              <select
                value={ttDay}
                onChange={(e) => setTtDay(e.target.value as TimetableRecord['day_of_week'])}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] as const).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Period Time
              </label>
              <input
                required
                value={ttPeriod}
                onChange={(e) => setTtPeriod(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Subject
              </label>
              <select
                value={ttSubjectId}
                onChange={(e) => {
                  setTtSubjectId(e.target.value);
                  const found = subjects.find((s) => String(s.id) === e.target.value);
                  if (found) setTtTeacher(found.lead_teacher_name);
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} ({s.division})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Room
              </label>
              <input
                value={ttRoom}
                onChange={(e) => setTtRoom(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Teacher Name
            </label>
            <input
              value={ttTeacher}
              onChange={(e) => setTtTeacher(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTtModal(false)} className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer">
              Save Slot
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Calendar Event Modal */}
      <Modal open={evModal} title="Schedule Academic Calendar Event" onClose={() => setEvModal(false)}>
        <form onSubmit={handleAddEvent} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Event Title
            </label>
            <input
              required
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Category
              </label>
              <select
                value={evCat}
                onChange={(e) => setEvCat(e.target.value as AcademicEventRecord['category'])}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="Examination">Examination</option>
                <option value="Holiday">Holiday</option>
                <option value="Resumption">Resumption</option>
                <option value="Sports & Culture">Sports &amp; Culture</option>
                <option value="PTA & Governance">PTA &amp; Governance</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Scope
              </label>
              <select
                value={evScope}
                onChange={(e) => setEvScope(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="All Divisions">All Divisions</option>
                {SCHOOL_DIVISIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={evStart}
                onChange={(e) => setEvStart(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                End Date
              </label>
              <input
                type="date"
                value={evEnd}
                onChange={(e) => setEvEnd(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Description
            </label>
            <textarea
              rows={2}
              value={evDesc}
              onChange={(e) => setEvDesc(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEvModal(false)} className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer">
              Save Event
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Confirm Removal"
        message={`Remove "${deleteTarget?.label}"?`}
        confirmLabel="Remove"
      />
    </div>
  );
}
