import { useEffect, useState } from 'react';
import { Bell, Check, Download, Printer, Save } from 'lucide-react';
import { apiRequest, downloadCsv } from '../../lib/api';
import {
  AttendanceRecord,
  ClassRecord,
  PermissionAction,
  StudentRecord,
} from '../../types/school';
import { StatusText } from '../ui/DataTableControls';

type AttStatus = 'Present' | 'Absent' | 'Late' | 'Excused';

interface MonthlyReportRow {
  student_id: number;
  admission_no: string;
  student_name: string;
  class_name: string;
  division: string;
  total_days: number;
  present_days: number;
  late_days: number;
  absent_days: number;
  excused_days: number;
  percentage: number;
}

export function AttendanceModule({ permissions }: { permissions: PermissionAction[] }) {
  const [tab, setTab] = useState<'daily' | 'monthly'>('daily');
  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<number>(0);
  const [date, setDate] = useState('2026-12-16');
  const [draft, setDraft] = useState<Record<number, { status: AttStatus; remarks: string }>>({});
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [alertStatus, setAlertStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [monthFilter, setMonthFilter] = useState('2026-12');
  const [monthlyRows, setMonthlyRows] = useState<MonthlyReportRow[]>([]);

  const canMark = permissions.includes('create') || permissions.includes('update');

  const loadBase = async () => {
    setError(null);
    try {
      const [cls, stu] = await Promise.all([
        apiRequest<ClassRecord[]>('/api/classes'),
        apiRequest<StudentRecord[]>('/api/students'),
      ]);
      setClasses(cls);
      setStudents(stu);
      if (cls.length > 0 && selectedClassId === 0) {
        setSelectedClassId(cls[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load classes and students.');
    }
  };

  useEffect(() => {
    loadBase();
  }, []);

  const loadAttendance = async (cid: number, d: string) => {
    if (!cid) return;
    setError(null);
    try {
      const rows = await apiRequest<AttendanceRecord[]>(`/api/attendance?class_id=${cid}&date=${d}`);
      setRecords(rows);
      const classStudents = students.filter((s) => s.class_id === cid && s.status === 'Active');
      const nextDraft: Record<number, { status: AttStatus; remarks: string }> = {};
      for (const s of classStudents) {
        const existing = rows.find((r) => r.student_id === s.id);
        nextDraft[s.id] = {
          status: existing ? existing.status : 'Present',
          remarks: existing ? existing.remarks : '',
        };
      }
      setDraft(nextDraft);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load daily attendance register.');
    }
  };

  const loadMonthly = async () => {
    setError(null);
    try {
      const qs = new URLSearchParams({ month: monthFilter });
      if (selectedClassId) qs.set('class_id', String(selectedClassId));
      const rows = await apiRequest<MonthlyReportRow[]>(`/api/attendance/monthly?${qs.toString()}`);
      setMonthlyRows(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load monthly attendance report.');
    }
  };

  useEffect(() => {
    if (selectedClassId && students.length > 0) {
      loadAttendance(selectedClassId, date);
    }
  }, [selectedClassId, date, students.length]);

  useEffect(() => {
    if (tab === 'monthly') {
      loadMonthly();
    }
  }, [tab, monthFilter, selectedClassId]);

  const classStudents = students.filter((s) => s.class_id === selectedClassId && s.status === 'Active');

  const handleSaveRollCall = async () => {
    if (classStudents.length === 0) return;
    setSaving(true);
    setSavedNotice(false);
    setError(null);
    try {
      await apiRequest('/api/attendance/batch', {
        method: 'POST',
        body: JSON.stringify({
          class_id: selectedClassId,
          attendance_date: date,
          entries: classStudents.map((s) => ({
            student_id: s.id,
            status: draft[s.id]?.status || 'Present',
            remarks: draft[s.id]?.remarks || '',
          })),
        }),
      });
      setSavedNotice(true);
      await loadAttendance(selectedClassId, date);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save attendance roll call.');
    } finally {
      setSaving(false);
    }
  };

  const handleNotifyAbsent = async () => {
    setAlertStatus(null);
    setError(null);
    try {
      const res = await apiRequest<{ notified: number; message?: string }>('/api/attendance/notify-absent', {
        method: 'POST',
        body: JSON.stringify({ attendance_date: date, class_id: selectedClassId }),
      });
      setAlertStatus(
        res.notified > 0
          ? `Absence notification dispatched to ${res.notified} parent(s).`
          : res.message || 'No absent learners to notify.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send absence notifications.');
    }
  };

  const presentCount = classStudents.filter((s) => (draft[s.id]?.status || 'Present') === 'Present').length;

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300 no-print">
          {error}
        </div>
      )}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-display font-bold text-[#0B1F3A] dark:text-white">
              Attendance Management &amp; Registers
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {classStudents.length} enrolled in selected class · {presentCount} marked Present
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setTab('daily')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  tab === 'daily'
                    ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Daily Roll Call
              </button>
              <button
                type="button"
                onClick={() => setTab('monthly')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  tab === 'monthly'
                    ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Monthly Report
              </button>
            </div>

            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(Number(e.target.value))}
              className="px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-[#0B1F3A] dark:text-white"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.division})
                </option>
              ))}
            </select>

            {tab === 'daily' ? (
              <>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="px-3 py-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="no-print inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Print Register</span>
                </button>
                {canMark && (
                  <>
                    <button
                      type="button"
                      onClick={handleNotifyAbsent}
                      className="no-print inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-xs font-semibold text-amber-800 dark:text-amber-300 cursor-pointer whitespace-nowrap"
                    >
                      <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Notify Absent Parents</span>
                    </button>
                    <button
                      type="button"
                      disabled={saving || classStudents.length === 0}
                      onClick={handleSaveRollCall}
                      className="no-print inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132E54] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      {savedNotice ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
                          <span>Saved Roll Call</span>
                        </>
                      ) : (
                        <>
                          <Save className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
                          <span>{saving ? 'Saving...' : 'Save Roll Call'}</span>
                        </>
                      )}
                    </button>
                  </>
                )}
              </>
            ) : (
              <>
                <input
                  type="month"
                  value={monthFilter}
                  onChange={(e) => setMonthFilter(e.target.value)}
                  className="px-3 py-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      `rtis-attendance-${monthFilter}.csv`,
                      ['Admission No', 'Student', 'Class', 'Present', 'Late', 'Absent', 'Excused', 'Rate %'],
                      monthlyRows.map((r) => [
                        r.admission_no,
                        r.student_name,
                        r.class_name,
                        r.present_days,
                        r.late_days,
                        r.absent_days,
                        r.excused_days,
                        `${r.percentage}%`,
                      ])
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Export CSV</span>
                </button>
              </>
            )}
          </div>
        </div>

        {alertStatus && (
          <div className="mt-4 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300">
            {alertStatus}
          </div>
        )}

        {tab === 'daily' ? (
          classStudents.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              No active students assigned to this class arm yet.
            </div>
          ) : (
            <div className="overflow-x-auto mt-3">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-3 pr-4 font-medium">Admission ID</th>
                    <th className="py-3 px-3 font-medium">Student Name</th>
                    <th className="py-3 px-3 font-medium">Attendance Status</th>
                    <th className="py-3 pl-3 font-medium">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {classStudents.map((stu) => {
                    const current = draft[stu.id]?.status || 'Present';
                    return (
                      <tr key={stu.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 pr-4 font-mono text-xs text-[#0B1F3A] dark:text-[#E5C158]">
                          {stu.admission_no}
                        </td>
                        <td className="py-3 px-3 font-medium text-slate-900 dark:text-white">
                          {stu.full_name}
                        </td>
                        <td className="py-3 px-3">
                          {canMark ? (
                            <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                              {(['Present', 'Absent', 'Late', 'Excused'] as AttStatus[]).map((st) => (
                                <button
                                  key={st}
                                  type="button"
                                  onClick={() =>
                                    setDraft((prev) => ({
                                      ...prev,
                                      [stu.id]: { status: st, remarks: prev[stu.id]?.remarks || '' },
                                    }))
                                  }
                                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                                    current === st
                                      ? 'bg-[#0B1F3A] text-white'
                                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                                  }`}
                                >
                                  {st}
                                </button>
                              ))}
                            </div>
                          ) : (
                            <StatusText
                              status={current}
                              tone={
                                current === 'Present'
                                  ? 'positive'
                                  : current === 'Absent'
                                  ? 'danger'
                                  : 'warning'
                              }
                            />
                          )}
                        </td>
                        <td className="py-3 pl-3">
                          <input
                            disabled={!canMark}
                            value={draft[stu.id]?.remarks || ''}
                            onChange={(e) =>
                              setDraft((prev) => ({
                                ...prev,
                                [stu.id]: { status: current, remarks: e.target.value },
                              }))
                            }
                            placeholder="Optional note..."
                            className="w-full max-w-xs px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:bg-slate-50 dark:disabled:bg-slate-800/50"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <div className="overflow-x-auto mt-3">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">Admission ID</th>
                  <th className="py-2.5 px-3 font-medium">Student</th>
                  <th className="py-2.5 px-3 font-medium text-right">Present</th>
                  <th className="py-2.5 px-3 font-medium text-right">Late</th>
                  <th className="py-2.5 px-3 font-medium text-right">Absent</th>
                  <th className="py-2.5 px-3 font-medium text-right">Excused</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Attendance %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {monthlyRows.map((row) => (
                  <tr key={row.student_id}>
                    <td className="py-3 pr-3 font-mono text-[#0B1F3A] dark:text-[#E5C158]">
                      {row.admission_no}
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-900 dark:text-white">
                      {row.student_name}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {row.present_days}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400">
                      {row.late_days}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-red-700 dark:text-red-400">
                      {row.absent_days}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {row.excused_days}
                    </td>
                    <td className="py-3 pl-3 text-right font-mono tabular-nums font-bold text-[#0B1F3A] dark:text-white">
                      {row.percentage.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {records.length > 0 && tab === 'daily' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
          <h3 className="text-sm font-display font-semibold text-[#0B1F3A] dark:text-white mb-2">
            Saved Attendance Log ({date})
          </h3>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Last recorded by:{' '}
            <span className="font-medium text-slate-800 dark:text-slate-200">
              {records[0].recorded_by}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
