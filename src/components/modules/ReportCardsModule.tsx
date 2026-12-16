import { useEffect, useState } from 'react';
import { Printer, Save } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { INSTITUTION_NAME, PermissionAction, StudentRecord } from '../../types/school';

const CREST_IMG = '/src/assets/images/school_crest_emblem_1797412025520.jpg';

interface ReportCardPayload {
  student: StudentRecord;
  termName: string;
  sessionName: string;
  subjects: Array<{
    id: number;
    subject_code: string;
    subject_title: string;
    ca1_score: number;
    ca2_score: number;
    exam_score: number;
    total_score: number;
    grade: string;
    subject_position?: number;
    teacher_remark: string;
  }>;
  averageScore: number;
  overallGrade: string;
  classPosition: number;
  classSize: number;
  principalRemark?: string;
  performanceHistory?: Array<{
    session_name: string;
    term_name: string;
    avg_score: number;
    subjects_count: number;
  }>;
  attendanceSummary: {
    totalDays: number;
    daysPresent: number | null;
    daysLate: number | null;
    daysAbsent: number | null;
  };
  settings: {
    motto: string;
    address: string;
    phone: string;
    email: string;
    logo_url?: string;
  };
}

export function ReportCardsModule({ permissions = [] }: { permissions?: PermissionAction[] }) {
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<number>(0);
  const [termName, setTermName] = useState('First Term');
  const [sessionName, setSessionName] = useState('2026/2027');
  const [report, setReport] = useState<ReportCardPayload | null>(null);
  const [principalComment, setPrincipalComment] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canUpdate = permissions.includes('update');

  useEffect(() => {
    apiRequest<StudentRecord[]>('/api/students')
      .then((rows) => {
        setStudents(rows);
        if (rows.length > 0) setSelectedStudentId(rows[0].id);
      })
      .catch((err) => {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load students.');
      });
  }, []);

  useEffect(() => {
    if (!selectedStudentId) return;
    setSavedNotice(null);
    setErrorMsg(null);
    apiRequest<ReportCardPayload>(
      `/api/report-cards/${selectedStudentId}?term=${encodeURIComponent(termName)}&session=${encodeURIComponent(sessionName)}`
    )
      .then((payload) => {
        setReport(payload);
        setPrincipalComment(
          payload.principalRemark ||
            'An exemplary scholar demonstrating consistent diligence, intellectual curiosity, and commendable conduct.'
        );
      })
      .catch((err) => {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load student report card.');
      });
  }, [selectedStudentId, termName, sessionName]);

  const handleSaveRemark = async () => {
    if (!selectedStudentId) return;
    setSavedNotice(null);
    setErrorMsg(null);
    try {
      await apiRequest('/api/exams/principal-remark', {
        method: 'PUT',
        body: JSON.stringify({
          student_id: selectedStudentId,
          term_name: termName,
          session_name: sessionName,
          principal_remark: principalComment,
        }),
      });
      setSavedNotice('Official Principal remark saved to student transcript.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save principal remark.');
    }
  };

  return (
    <div className="space-y-5">
      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300 no-print">
          {errorMsg}
        </div>
      )}
      {/* Control Toolbar (hidden when printing) */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Select Student
            </label>
            <select
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(Number(e.target.value))}
              className="px-3 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-[#0B1F3A] dark:text-white"
            >
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.admission_no} — {s.full_name} ({s.class_name})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Session
            </label>
            <select
              value={sessionName}
              onChange={(e) => setSessionName(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-[#0B1F3A] dark:text-white"
            >
              <option value="2026/2027">2026/2027</option>
              <option value="2025/2026">2025/2026</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Term
            </label>
            <select
              value={termName}
              onChange={(e) => setTermName(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-[#0B1F3A] dark:text-white"
            >
              <option value="First Term">First Term</option>
              <option value="Second Term">Second Term</option>
              <option value="Third Term">Third Term</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132E54] cursor-pointer whitespace-nowrap shrink-0"
        >
          <Printer className="w-4 h-4 text-[#C59B27]" aria-hidden="true" />
          <span>Print / Export Report Card</span>
        </button>
      </div>

      {/* Printable Report Card */}
      {report && (
        <div className="bg-white rounded-xl border border-slate-200 dark:border-slate-700 p-8 sm:p-10 print-only-full text-slate-900">
          {/* Institutional Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b-2 border-[#0B1F3A]">
            <div className="flex items-center gap-4">
              <img
                src={report.settings?.logo_url || CREST_IMG}
                alt="School Crest"
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-lg object-cover border border-slate-200 shrink-0"
              />
              <div>
                <h2 className="text-xl font-display font-bold text-[#0B1F3A] tracking-wide">
                  {INSTITUTION_NAME}
                </h2>
                <p className="text-xs text-[#8F6D10] font-medium mt-0.5">
                  {report.settings?.motto || 'Excellence, Integrity, and Global Leadership'}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {report.settings?.address} · {report.settings?.phone}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              {report.student.photo_url && (
                <img
                  src={report.student.photo_url}
                  alt={report.student.full_name}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-lg object-cover border border-slate-200 shrink-0"
                />
              )}
              <div className="sm:text-right">
                <div className="text-xs font-mono text-slate-500">OFFICIAL TERMINAL TRANSCRIPT</div>
                <div className="text-sm font-display font-bold text-[#0B1F3A] mt-0.5">
                  {report.sessionName} · {report.termName}
                </div>
              </div>
            </div>
          </div>

          {/* Student Summary Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-5 border-b border-slate-200 text-xs">
            <div>
              <div className="text-slate-500">Student Name</div>
              <div className="font-semibold text-[#0B1F3A] text-sm mt-0.5">
                {report.student.full_name}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Admission Number</div>
              <div className="font-mono font-semibold text-[#0B1F3A] text-sm mt-0.5">
                {report.student.admission_no}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Division &amp; Class</div>
              <div className="font-semibold text-slate-800 text-sm mt-0.5">
                {report.student.class_name} ({report.student.division})
              </div>
            </div>
            <div>
              <div className="text-slate-500">Class Standing</div>
              <div className="font-mono font-semibold text-[#0B1F3A] text-sm mt-0.5 tabular-nums">
                Position {report.classPosition} of {report.classSize}
              </div>
            </div>
          </div>

          {/* Subject Breakdown Table */}
          <div className="my-6 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-300 text-xs text-slate-600 bg-[#F4F6F9]">
                  <th className="py-2.5 px-3 font-semibold">Subject</th>
                  <th className="py-2.5 px-3 font-semibold text-right">CA 1 (20)</th>
                  <th className="py-2.5 px-3 font-semibold text-right">CA 2 (20)</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Exam (60)</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Total (100)</th>
                  <th className="py-2.5 px-3 font-semibold text-center">Grade</th>
                  <th className="py-2.5 px-3 font-semibold text-center">Pos.</th>
                  <th className="py-2.5 px-3 font-semibold">Educator Remark</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {report.subjects.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-xs text-slate-500">
                      No examination scores recorded for {report.termName} ({report.sessionName}) yet.
                    </td>
                  </tr>
                ) : (
                  report.subjects.map((sub) => (
                    <tr key={sub.id}>
                      <td className="py-2.5 px-3 font-medium text-[#0B1F3A]">
                        {sub.subject_title}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {sub.ca1_score}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {sub.ca2_score}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {sub.exam_score}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-[#0B1F3A]">
                        {sub.total_score}%
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-[#8F6D10]">
                        {sub.grade}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-xs text-slate-600 tabular-nums">
                        #{sub.subject_position ?? '—'}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600">{sub.teacher_remark}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Performance & Attendance Totals */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-4 px-5 rounded-lg bg-[#F4F6F9] border border-slate-200 text-xs">
            <div>
              <div className="text-slate-500">Terminal Average</div>
              <div className="text-lg font-mono font-bold text-[#0B1F3A] mt-0.5 tabular-nums">
                {report.averageScore.toFixed(1)}% (Grade {report.overallGrade})
              </div>
            </div>
            <div>
              <div className="text-slate-500">Attendance Record</div>
              <div className="text-sm font-mono font-semibold text-slate-800 mt-1 tabular-nums">
                {report.attendanceSummary.daysPresent ?? 0} Present ·{' '}
                {report.attendanceSummary.daysLate ?? 0} Late ·{' '}
                {report.attendanceSummary.daysAbsent ?? 0} Absent
              </div>
            </div>
            <div>
              <div className="text-slate-500">Guardian on Record</div>
              <div className="text-sm font-semibold text-slate-800 mt-1">
                {report.student.guardian_name || 'Parent Registry'}
              </div>
            </div>
          </div>

          {/* Multi-Term Performance History */}
          {report.performanceHistory && report.performanceHistory.length > 0 && (
            <div className="mt-5 pt-4 border-t border-slate-200">
              <div className="text-xs font-semibold text-[#0B1F3A] mb-2">
                Cumulative Academic Progression Across Terms
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {report.performanceHistory.map((h) => (
                  <div
                    key={`${h.session_name}-${h.term_name}`}
                    className="p-3 rounded-lg border border-slate-200 bg-slate-50 text-xs"
                  >
                    <div className="flex justify-between font-medium text-slate-700 mb-1">
                      <span>
                        {h.session_name} · {h.term_name}
                      </span>
                      <span className="font-mono font-bold text-[#0B1F3A] tabular-nums">
                        {Number(h.avg_score).toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-1.5 bg-slate-200 rounded-sm overflow-hidden">
                      <div
                        className="h-full bg-[#C59B27]"
                        style={{ width: `${Math.min(100, Number(h.avg_score))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Principal's Remark */}
          <div className="mt-6 pt-5 border-t border-slate-200">
            <div className="flex items-center justify-between gap-3 mb-1.5">
              <label className="block text-xs font-semibold text-[#0B1F3A]">
                Principal&apos;s Endorsement &amp; Remarks
              </label>
              {canUpdate && (
                <button
                  type="button"
                  onClick={handleSaveRemark}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-[#0B1F3A] text-white text-[11px] font-semibold hover:bg-[#132E54] cursor-pointer no-print"
                >
                  <Save className="w-3 h-3 text-[#C59B27]" aria-hidden="true" />
                  <span>Save Principal Remark</span>
                </button>
              )}
            </div>
            {savedNotice && (
              <div className="mb-2 text-xs text-emerald-700 font-medium no-print">{savedNotice}</div>
            )}
            <textarea
              rows={2}
              value={principalComment}
              disabled={!canUpdate}
              onChange={(e) => setPrincipalComment(e.target.value)}
              className="w-full px-3 py-2 text-xs text-slate-700 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B1F3A] disabled:bg-slate-50 disabled:text-slate-600"
            />
            <div className="mt-8 grid grid-cols-2 gap-8 text-xs text-slate-600">
              <div className="pt-3 border-t border-slate-300">
                Principal Signature · Dr. Evelyn Okonkwo
              </div>
              <div className="pt-3 border-t border-slate-300 text-right">
                Issued by {INSTITUTION_NAME} Registry
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
