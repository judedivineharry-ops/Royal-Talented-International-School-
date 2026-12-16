import { useEffect, useState } from 'react';
import { BookOpen, CalendarCheck, CreditCard, Megaphone, Printer, User } from 'lucide-react';
import { apiRequest, formatCurrency } from '../../lib/api';
import { INSTITUTION_NAME, ParentPortalData } from '../../types/school';
import { StatusText } from '../ui/DataTableControls';

export function ParentPortalModule() {
  const [data, setData] = useState<ParentPortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedChildIdx, setSelectedChildIdx] = useState(0);
  const [tab, setTab] = useState<'academics' | 'attendance' | 'fees' | 'notices'>('academics');

  useEffect(() => {
    setLoading(true);
    apiRequest<ParentPortalData>('/api/portal/parent')
      .then((res) => {
        setData(res);
        setSelectedChildIdx(0);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load parent portal.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-8 text-sm text-slate-500 dark:text-slate-400">
        Loading Parent &amp; Guardian Portal for {INSTITUTION_NAME}...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-red-200 dark:border-red-900/50 p-6 text-sm text-red-700 dark:text-red-400">
        {error || 'Parent portal unavailable.'}
      </div>
    );
  }

  const activeChild = data.children[selectedChildIdx] || null;
  const currency = data.settings?.currency_symbol || '$';

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-[#0B1F3A] text-white rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-[#E5C158]">{INSTITUTION_NAME} · Family Portal</div>
          <h2 className="text-xl font-display font-bold mt-1">
            {data.parent ? `Welcome, ${data.parent.full_name}` : 'Parent & Guardian Portal'}
          </h2>
          {data.parent && (
            <p className="text-xs text-slate-300 mt-1">
              {data.parent.relationship} · {data.parent.email} · {data.parent.phone}
            </p>
          )}
        </div>
        {data.children.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {data.children.map((c, idx) => (
              <button
                key={c.student.id}
                type="button"
                onClick={() => setSelectedChildIdx(idx)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedChildIdx === idx
                    ? 'bg-[#C59B27] text-[#0B1F3A]'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                {c.student.full_name} ({c.student.class_name})
              </button>
            ))}
          </div>
        )}
      </div>

      {!activeChild ? (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          No student wards are currently linked to this parent account. Contact the Admissions Registry to link your child&apos;s profile.
        </div>
      ) : (
        <>
          {/* Selected Ward KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Student Profile</div>
              <div className="mt-1.5 font-display font-bold text-base text-[#0B1F3A] dark:text-slate-100 truncate">
                {activeChild.student.full_name}
              </div>
              <div className="mt-1 text-xs font-mono text-[#8F6D10] dark:text-[#E5C158] tabular-nums">
                {activeChild.student.admission_no} · {activeChild.student.class_name}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Attendance Rate</div>
              <div className="mt-1.5 font-display font-bold text-2xl text-[#0B1F3A] dark:text-slate-100 tabular-nums">
                {activeChild.attendanceSummary.attendanceRate}%
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {activeChild.attendanceSummary.daysPresent} present · {activeChild.attendanceSummary.daysAbsent} absent
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Term Average Score</div>
              <div className="mt-1.5 font-display font-bold text-2xl text-[#0B1F3A] dark:text-slate-100 tabular-nums">
                {activeChild.results.length > 0
                  ? `${Math.round(
                      (activeChild.results.reduce((s, r) => s + r.total_score, 0) / activeChild.results.length) * 10
                    ) / 10}%`
                  : 'Pending'}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {activeChild.results.length} graded subjects
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Outstanding Fees</div>
              <div className="mt-1.5 font-display font-bold text-2xl text-[#0B1F3A] dark:text-slate-100 tabular-nums">
                {formatCurrency(
                  activeChild.fees.reduce((s, f) => s + (f.balance || 0), 0),
                  currency
                )}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {data.settings?.current_session} · {data.settings?.current_term}
              </div>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(
                [
                  { id: 'academics', label: 'Results & Timetable', icon: BookOpen },
                  { id: 'attendance', label: 'Attendance Record', icon: CalendarCheck },
                  { id: 'fees', label: 'Fee Statements', icon: CreditCard },
                  { id: 'notices', label: 'Notices & Messages', icon: Megaphone },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-[#0B1F3A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer no-print"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Print Ward Summary</span>
            </button>
          </div>

          {tab === 'academics' && (
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
              <div className="xl:col-span-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5">
                <h3 className="text-sm font-display font-bold text-[#0B1F3A] dark:text-slate-100 mb-4">
                  Subject Assessment &amp; Examination Grades
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 pr-4 font-semibold">Subject</th>
                        <th className="py-2.5 pr-4 font-semibold text-right">CA 1</th>
                        <th className="py-2.5 pr-4 font-semibold text-right">CA 2</th>
                        <th className="py-2.5 pr-4 font-semibold text-right">Exam</th>
                        <th className="py-2.5 pr-4 font-semibold text-right">Total</th>
                        <th className="py-2.5 pr-4 font-semibold">Grade</th>
                        <th className="py-2.5 font-semibold">Educator Remark</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {activeChild.results.map((r) => (
                        <tr key={r.id}>
                          <td className="py-3 pr-4 font-medium text-[#0B1F3A] dark:text-slate-100">{r.subject_title}</td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums">{r.ca1_score}</td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums">{r.ca2_score}</td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums">{r.exam_score}</td>
                          <td className="py-3 pr-4 text-right font-mono font-bold tabular-nums">{r.total_score}%</td>
                          <td className="py-3 pr-4 font-semibold text-[#8F6D10] dark:text-[#E5C158]">{r.grade}</td>
                          <td className="py-3 text-slate-600 dark:text-slate-400">{r.teacher_remark}</td>
                        </tr>
                      ))}
                      {activeChild.results.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-6 text-center text-slate-500 dark:text-slate-400">
                            No examination results recorded yet for this term.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5">
                <h3 className="text-sm font-display font-bold text-[#0B1F3A] dark:text-slate-100 mb-4">
                  Weekly Class Timetable
                </h3>
                <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                  {activeChild.timetable.slice(0, 12).map((t) => (
                    <div
                      key={t.id}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F4F6F9]/50 dark:bg-slate-950/60"
                    >
                      <div className="flex items-center justify-between text-[11px] text-[#8F6D10] dark:text-[#E5C158] font-medium">
                        <span>{t.day_of_week}</span>
                        <span className="font-mono tabular-nums">{t.period_time}</span>
                      </div>
                      <div className="text-xs font-semibold text-[#0B1F3A] dark:text-slate-100 mt-1">
                        {t.subject_title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {t.teacher_name} · Room {t.room || 'TBA'}
                      </div>
                    </div>
                  ))}
                  {activeChild.timetable.length === 0 && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">No timetable slots assigned yet.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'attendance' && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5">
              <h3 className="text-sm font-display font-bold text-[#0B1F3A] dark:text-slate-100 mb-4">
                Recent Daily Attendance Roll Call
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 pr-4 font-semibold">Date</th>
                      <th className="py-2.5 pr-4 font-semibold">Class</th>
                      <th className="py-2.5 pr-4 font-semibold">Status</th>
                      <th className="py-2.5 pr-4 font-semibold">Remarks</th>
                      <th className="py-2.5 font-semibold">Recorded By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {activeChild.recentAttendance.map((a) => (
                      <tr key={a.id}>
                        <td className="py-3 pr-4 font-mono tabular-nums">{a.attendance_date}</td>
                        <td className="py-3 pr-4">{a.class_name || activeChild.student.class_name}</td>
                        <td className="py-3 pr-4">
                          <StatusText
                            status={a.status}
                            tone={a.status === 'Present' ? 'positive' : a.status === 'Absent' ? 'danger' : 'warning'}
                          />
                        </td>
                        <td className="py-3 pr-4 text-slate-600 dark:text-slate-400">{a.remarks || '—'}</td>
                        <td className="py-3 text-slate-500 dark:text-slate-400">{a.recorded_by}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'fees' && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <h3 className="text-sm font-display font-bold text-[#0B1F3A] dark:text-slate-100">
                      Tuition &amp; Fee Invoices
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Remittance Instructions: {data.settings?.bank_account_details}
                    </p>
                  </div>
                </div>
                <div className="overflow-x-auto mt-3">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 pr-4 font-semibold">Receipt #</th>
                        <th className="py-2.5 pr-4 font-semibold">Category</th>
                        <th className="py-2.5 pr-4 font-semibold">Term / Session</th>
                        <th className="py-2.5 pr-4 font-semibold text-right">Billed</th>
                        <th className="py-2.5 pr-4 font-semibold text-right">Paid</th>
                        <th className="py-2.5 pr-4 font-semibold text-right">Balance</th>
                        <th className="py-2.5 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {activeChild.fees.map((f) => (
                        <tr key={f.id}>
                          <td className="py-3 pr-4 font-mono">{f.receipt_no}</td>
                          <td className="py-3 pr-4 font-medium">{f.fee_category}</td>
                          <td className="py-3 pr-4 text-slate-500 dark:text-slate-400">
                            {f.term_name} · {f.session_name}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums">
                            {formatCurrency(f.amount_due - (f.discount_amount || 0), currency)}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums">
                            {formatCurrency(f.amount_paid, currency)}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono font-bold tabular-nums">
                            {formatCurrency(f.balance, currency)}
                          </td>
                          <td className="py-3">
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
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'notices' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                <h3 className="text-sm font-display font-bold text-[#0B1F3A] dark:text-slate-100">
                  Official School Announcements
                </h3>
                {data.announcements.map((a) => (
                  <div key={a.id} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#8F6D10] dark:text-[#E5C158]">
                      <span>{a.audience} · {a.priority}</span>
                      <span className="font-mono">{a.published_at.slice(0, 10)}</span>
                    </div>
                    <div className="text-xs font-bold text-[#0B1F3A] dark:text-slate-100 mt-1">{a.title}</div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">{a.message}</p>
                  </div>
                ))}
              </div>
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                <h3 className="text-sm font-display font-bold text-[#0B1F3A] dark:text-slate-100 flex items-center gap-2">
                  <User className="w-4 h-4 text-[#C59B27]" aria-hidden="true" />
                  <span>Direct School Dispatches</span>
                </h3>
                {data.messages.map((m) => (
                  <div key={m.id} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
                    <div className="text-xs font-bold text-[#0B1F3A] dark:text-slate-100">{m.subject}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      From {m.sender_name} ({m.sender_role}) · {m.sent_at.slice(0, 10)}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">{m.body}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
