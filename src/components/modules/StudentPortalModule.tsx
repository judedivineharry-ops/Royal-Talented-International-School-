import { FormEvent, useEffect, useState } from 'react';
import { BookOpen, Calendar, ClipboardCheck, GraduationCap, MonitorPlay, Printer, Send } from 'lucide-react';
import { apiRequest, formatCurrency } from '../../lib/api';
import { INSTITUTION_NAME, StudentPortalData } from '../../types/school';
import { StatusText } from '../ui/DataTableControls';
import { Modal } from '../ui/Modal';

export function StudentPortalModule() {
  const [data, setData] = useState<StudentPortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'timetable' | 'results' | 'elearning' | 'records'>('timetable');

  const [submitModalResId, setSubmitModalResId] = useState<number | null>(null);
  const [submissionText, setSubmissionText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const loadPortal = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<StudentPortalData>('/api/portal/student');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load student portal.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPortal();
  }, []);

  const handleSubmitAssignment = async (e: FormEvent) => {
    e.preventDefault();
    if (!submitModalResId || !submissionText.trim()) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await apiRequest(`/api/elearning/${submitModalResId}/submit`, {
        method: 'POST',
        body: JSON.stringify({
          student_id: data?.student?.id,
          submission_text: submissionText.trim(),
        }),
      });
      setSubmitModalResId(null);
      setSubmissionText('');
      await loadPortal();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-8 text-sm text-slate-500 dark:text-slate-400">
        Loading Student Portal for {INSTITUTION_NAME}...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-red-200 dark:border-red-900/50 p-6 text-sm text-red-700 dark:text-red-400">
        {error || 'Student portal unavailable.'}
      </div>
    );
  }

  if (!data.student) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
        No student profile is linked to this account yet. Please contact the Academic Registry to link your admission ID.
      </div>
    );
  }

  const stu = data.student;
  const currency = data.settings?.currency_symbol || '$';
  const avgScore =
    data.results.length > 0
      ? Math.round((data.results.reduce((s, r) => s + r.total_score, 0) / data.results.length) * 10) / 10
      : 0;
  const outstandingFees = data.fees.reduce((s, f) => s + (f.balance || 0), 0);

  return (
    <div className="space-y-6">
      {/* Student Profile Hero */}
      <div className="bg-[#0B1F3A] text-white rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {stu.photo_url ? (
            <img
              src={stu.photo_url}
              alt={stu.full_name}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-xl object-cover border-2 border-[#C59B27]"
            />
          ) : (
            <div className="w-16 h-16 rounded-xl bg-[#132E54] border border-[#C59B27]/60 flex items-center justify-center shrink-0">
              <GraduationCap className="w-8 h-8 text-[#E5C158]" aria-hidden="true" />
            </div>
          )}
          <div>
            <div className="text-xs text-[#E5C158] font-medium">
              {INSTITUTION_NAME} · Student Workspace
            </div>
            <h2 className="text-xl font-display font-bold mt-0.5">{stu.full_name}</h2>
            <div className="text-xs text-slate-300 mt-1 font-mono tabular-nums">
              {stu.admission_no} · {stu.class_name} · {stu.division}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C59B27] text-[#0B1F3A] text-xs font-bold hover:bg-[#d8ad35] whitespace-nowrap shrink-0 cursor-pointer no-print"
        >
          <Printer className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Print Student Summary</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Attendance Rate</div>
          <div className="mt-1.5 text-2xl font-display font-bold text-[#0B1F3A] dark:text-slate-100 tabular-nums">
            {data.attendanceSummary.attendanceRate}%
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {data.attendanceSummary.daysPresent} present of {data.attendanceSummary.totalDays} days
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Academic Term Average</div>
          <div className="mt-1.5 text-2xl font-display font-bold text-[#0B1F3A] dark:text-slate-100 tabular-nums">
            {data.results.length > 0 ? `${avgScore}%` : 'Pending'}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {data.results.length} subjects graded
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">E-Learning Materials</div>
          <div className="mt-1.5 text-2xl font-display font-bold text-[#0B1F3A] dark:text-slate-100 tabular-nums">
            {data.elearning.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {data.submissions.length} assignment submission(s)
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Fee Balance / Library Loans</div>
          <div className="mt-1.5 text-2xl font-display font-bold text-[#0B1F3A] dark:text-slate-100 tabular-nums">
            {formatCurrency(outstandingFees, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {data.libraryLoans.filter((l) => l.status !== 'Returned').length} active book loan(s)
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit">
        {(
          [
            { id: 'timetable', label: 'Class Timetable', icon: Calendar },
            { id: 'results', label: 'My Exam Results', icon: ClipboardCheck },
            { id: 'elearning', label: 'E-Learning & Assignments', icon: MonitorPlay },
            { id: 'records', label: 'Attendance, Fees & Library', icon: BookOpen },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id
                  ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-[#E5C158] shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'timetable' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5">
          <h3 className="text-sm font-display font-bold text-[#0B1F3A] dark:text-slate-100 mb-4">
            Weekly Timetable — {stu.class_name}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            {(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] as const).map((day) => {
              const slots = data.timetable.filter((t) => t.day_of_week === day);
              return (
                <div key={day} className="border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 space-y-2.5">
                  <div className="text-xs font-bold text-[#0B1F3A] dark:text-[#E5C158] pb-2 border-b border-slate-100 dark:border-slate-800">
                    {day}
                  </div>
                  {slots.length === 0 ? (
                    <div className="text-xs text-slate-400">No periods scheduled</div>
                  ) : (
                    slots.map((s) => (
                      <div key={s.id} className="text-xs space-y-0.5">
                        <div className="font-mono text-[11px] text-[#8F6D10] dark:text-[#E5C158]">{s.period_time}</div>
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{s.subject_title}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">{s.teacher_name}</div>
                      </div>
                    ))
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'results' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5">
          <h3 className="text-sm font-display font-bold text-[#0B1F3A] dark:text-slate-100 mb-4">
            Published Academic Grades
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-semibold">Subject</th>
                  <th className="py-2.5 pr-4 font-semibold">Session / Term</th>
                  <th className="py-2.5 pr-4 font-semibold text-right">CA 1</th>
                  <th className="py-2.5 pr-4 font-semibold text-right">CA 2</th>
                  <th className="py-2.5 pr-4 font-semibold text-right">Exam</th>
                  <th className="py-2.5 pr-4 font-semibold text-right">Total</th>
                  <th className="py-2.5 pr-4 font-semibold">Grade</th>
                  <th className="py-2.5 font-semibold">Remark</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.results.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 pr-4 font-semibold text-[#0B1F3A] dark:text-slate-100">{r.subject_title}</td>
                    <td className="py-3 pr-4 text-slate-500 dark:text-slate-400">
                      {r.session_name} · {r.term_name}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">{r.ca1_score}</td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">{r.ca2_score}</td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">{r.exam_score}</td>
                    <td className="py-3 pr-4 text-right font-mono font-bold tabular-nums">{r.total_score}%</td>
                    <td className="py-3 pr-4 font-bold text-[#8F6D10] dark:text-[#E5C158]">{r.grade}</td>
                    <td className="py-3 text-slate-600 dark:text-slate-400">{r.teacher_remark}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'elearning' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <h3 className="text-sm font-display font-bold text-[#0B1F3A] dark:text-slate-100">
              Course Modules &amp; Assignments ({stu.division})
            </h3>
            {data.elearning.map((res) => (
              <div key={res.id} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#8F6D10] dark:text-[#E5C158]">
                  <span className="font-mono">{res.course_code} · {res.resource_type}</span>
                  <span>Due {res.due_date || 'Open'}</span>
                </div>
                <div className="text-sm font-bold text-[#0B1F3A] dark:text-slate-100">{res.title}</div>
                <p className="text-xs text-slate-600 dark:text-slate-400">{res.summary}</p>
                <div className="pt-1 flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">{res.subject_title} · {res.instructor_name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitModalResId(res.id);
                      setSubmitError(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B1F3A] text-white font-semibold hover:bg-[#132E54] cursor-pointer whitespace-nowrap"
                  >
                    <Send className="w-3 h-3" aria-hidden="true" />
                    <span>Submit Work</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <h3 className="text-sm font-display font-bold text-[#0B1F3A] dark:text-slate-100">
              My Assignment Submissions &amp; Teacher Feedback
            </h3>
            {data.submissions.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                You have not submitted any assignment responses yet.
              </p>
            ) : (
              data.submissions.map((sub) => (
                <div key={sub.id} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0B1F3A] dark:text-slate-100">
                      {sub.resource_title}
                    </span>
                    <StatusText
                      status={sub.status === 'Graded' && sub.score !== null ? `Graded (${sub.score}%)` : sub.status}
                      tone={sub.status === 'Graded' ? 'positive' : 'warning'}
                    />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{sub.submission_text}</p>
                  {sub.teacher_feedback && (
                    <div className="text-xs text-[#8F6D10] dark:text-[#E5C158] pt-1 border-t border-slate-100 dark:border-slate-800">
                      Teacher Feedback: {sub.teacher_feedback}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'records' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5">
            <h3 className="text-sm font-display font-bold text-[#0B1F3A] dark:text-slate-100 mb-3">
              Attendance &amp; Library Loans
            </h3>
            <div className="space-y-2 text-xs">
              {data.attendanceLog.slice(0, 6).map((a) => (
                <div key={a.id} className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                  <span className="font-mono tabular-nums">{a.attendance_date}</span>
                  <StatusText
                    status={a.status}
                    tone={a.status === 'Present' ? 'positive' : a.status === 'Absent' ? 'danger' : 'warning'}
                  />
                </div>
              ))}
            </div>
            {data.libraryLoans.length > 0 && (
              <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800">
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">Library Loans</div>
                {data.libraryLoans.map((l) => (
                  <div key={l.id} className="flex items-center justify-between py-1.5 text-xs">
                    <span className="font-medium">{l.book_title}</span>
                    <StatusText
                      status={`${l.status} (Due ${l.due_date})`}
                      tone={l.status === 'Returned' ? 'positive' : l.status === 'Overdue' ? 'danger' : 'warning'}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5">
            <h3 className="text-sm font-display font-bold text-[#0B1F3A] dark:text-slate-100 mb-3">
              School Announcements &amp; Fee Status
            </h3>
            <div className="space-y-2.5">
              {data.announcements.slice(0, 4).map((a) => (
                <div key={a.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                  <div className="text-xs font-bold text-[#0B1F3A] dark:text-slate-100">{a.title}</div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{a.message}</p>
                </div>
              ))}
            </div>
            <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                Fee Ledger &amp; Receipts
              </div>
              {data.fees.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">No fee invoices recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {data.fees.map((f) => (
                    <div
                      key={f.id}
                      className="flex items-center justify-between gap-2 py-2 border-b border-slate-100 dark:border-slate-800 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-[#0B1F3A] dark:text-slate-100">{f.fee_category}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          {f.receipt_no} · Paid {formatCurrency(f.amount_paid, currency)} / Bal{' '}
                          {formatCurrency(f.balance, currency)}
                        </div>
                      </div>
                      <StatusText
                        status={f.payment_status}
                        tone={
                          f.payment_status === 'Paid'
                            ? 'positive'
                            : f.payment_status === 'Partial'
                            ? 'warning'
                            : 'danger'
                        }
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <Modal
        open={submitModalResId !== null}
        title="Submit Assignment Work"
        subtitle="Your response will be routed to the subject educator for grading and feedback."
        onClose={() => setSubmitModalResId(null)}
      >
        <form onSubmit={handleSubmitAssignment} className="space-y-4">
          {submitError && (
            <div className="p-3 rounded-lg bg-red-50 text-red-700 text-xs border border-red-200">{submitError}</div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Assignment Answer / Work Summary
            </label>
            <textarea
              required
              rows={4}
              value={submissionText}
              onChange={(e) => setSubmissionText(e.target.value)}
              placeholder="Write your completed assignment notes, worked solutions, or study summary..."
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSubmitModalResId(null)}
              className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0B1F3A] text-white hover:bg-[#132E54] cursor-pointer"
            >
              {submitting ? 'Submitting...' : 'Submit Assignment'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
