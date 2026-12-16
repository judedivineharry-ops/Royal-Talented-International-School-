import { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { apiRequest, downloadCsv, formatCurrency } from '../../lib/api';
import {
  DashboardSummary,
  INSTITUTION_NAME,
  SCHOOL_DIVISIONS,
  SchoolDivision,
} from '../../types/school';

interface ReportsAnalyticsPayload {
  gradeDist: Array<{ grade: string; count: number }>;
  attendanceByDivision: Array<{
    division: SchoolDivision;
    total: number;
    present: number;
    late: number;
    absent: number;
  }>;
  admissionPipeline: Array<{ status: string; count: number }>;
  libraryStats: { titles: number; totalCopies: number; availableCopies: number };
}

export function ReportsModule() {
  const [analytics, setAnalytics] = useState<ReportsAnalyticsPayload | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [sessionFilter, setSessionFilter] = useState('2026/2027');
  const [termFilter, setTermFilter] = useState('all');
  const [divisionFilter, setDivisionFilter] = useState<'all' | SchoolDivision>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  useEffect(() => {
    const params = new URLSearchParams();
    if (sessionFilter !== 'all') params.set('session', sessionFilter);
    if (termFilter !== 'all') params.set('term', termFilter);
    if (divisionFilter !== 'all') params.set('division', divisionFilter);
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    const qs = params.toString() ? `?${params.toString()}` : '';

    setError(null);
    Promise.all([
      apiRequest<ReportsAnalyticsPayload>(`/api/reports/analytics${qs}`),
      apiRequest<DashboardSummary>(`/api/dashboard/summary${qs}`),
    ])
      .then(([a, s]) => {
        setAnalytics(a);
        setSummary(s);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to generate institutional analytics.');
      });
  }, [sessionFilter, termFilter, divisionFilter, startDate, endDate]);

  if (error) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-red-200 dark:border-red-900/50 p-6 text-sm text-red-700 dark:text-red-300">
        {error}
      </div>
    );
  }

  if (!analytics || !summary) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
        Generating institutional analytics...
      </div>
    );
  }

  const maxGradeCount = Math.max(1, ...analytics.gradeDist.map((g) => g.count));
  const visibleAttendance =
    divisionFilter === 'all'
      ? analytics.attendanceByDivision
      : analytics.attendanceByDivision.filter((d) => d.division === divisionFilter);

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-display font-bold text-[#0B1F3A] dark:text-white">
              Executive Reports &amp; Institutional Analytics
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Academic, attendance, admissions, library, and financial reports for {INSTITUTION_NAME}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#0B1F3A] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
              <span>Print / PDF Report</span>
            </button>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'rtis-executive-division-report.csv',
                  ['Division', 'Classes', 'Active Students', 'Mean Exam Score (%)', 'Fees Collected ($)', 'Outstanding ($)'],
                  summary.divisionBreakdown.map((d) => [
                    d.division,
                    d.classes,
                    d.students,
                    d.avgScore,
                    d.feesCollected,
                    d.outstanding,
                  ])
                )
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132E54] cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
              <span>Download CSV</span>
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800 no-print">
          <select
            aria-label="Filter report by session"
            value={sessionFilter}
            onChange={(e) => setSessionFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200"
          >
            <option value="all">All Sessions</option>
            <option value="2026/2027">2026/2027 Session</option>
            <option value="2025/2026">2025/2026 Session</option>
          </select>
          <select
            aria-label="Filter report by term"
            value={termFilter}
            onChange={(e) => setTermFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200"
          >
            <option value="all">All Terms</option>
            <option value="First Term">First Term</option>
            <option value="Second Term">Second Term</option>
            <option value="Third Term">Third Term</option>
          </select>
          <select
            aria-label="Filter report by division"
            value={divisionFilter}
            onChange={(e) => setDivisionFilter(e.target.value as 'all' | SchoolDivision)}
            className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200"
          >
            <option value="all">All Divisions</option>
            {SCHOOL_DIVISIONS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <input
            type="date"
            aria-label="Start date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200"
          />
          <input
            type="date"
            aria-label="End date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200"
          />
        </div>
      </div>

      <div className="print-only-full space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Grade Distribution */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
            <h3 className="text-base font-display font-semibold text-[#0B1F3A] dark:text-white">
              Assessment Grade Distribution
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
              Frequency of terminal grades across all subjects
            </p>
            <div className="space-y-3">
              {analytics.gradeDist.map((g) => (
                <div key={g.grade}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-mono font-semibold text-[#0B1F3A] dark:text-[#E5C158]">
                      Grade {g.grade}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {g.count} entries
                    </span>
                  </div>
                  <div className="h-2.5 bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden">
                    <div
                      className="h-full bg-[#0B1F3A] dark:bg-[#C59B27]"
                      style={{ width: `${Math.round((g.count / maxGradeCount) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Admissions & Library Summary */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-6">
            <div>
              <h3 className="text-base font-display font-semibold text-[#0B1F3A] dark:text-white">
                Admissions Funnel Breakdown
              </h3>
              <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-3">
                {analytics.admissionPipeline.map((stage) => (
                  <div
                    key={stage.status}
                    className="p-3 rounded-lg bg-[#F4F6F9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    <div className="text-xs text-slate-500 dark:text-slate-400">{stage.status}</div>
                    <div className="text-xl font-mono font-bold text-[#0B1F3A] dark:text-white mt-0.5 tabular-nums">
                      {stage.count}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-display font-semibold text-[#0B1F3A] dark:text-white mb-3">
                Library Collection Utilization
              </h3>
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                  <div className="text-slate-500 dark:text-slate-400">Catalog Titles</div>
                  <div className="text-lg font-mono font-bold text-[#0B1F3A] dark:text-white tabular-nums">
                    {analytics.libraryStats.titles}
                  </div>
                </div>
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                  <div className="text-slate-500 dark:text-slate-400">Total Volumes</div>
                  <div className="text-lg font-mono font-bold text-[#0B1F3A] dark:text-white tabular-nums">
                    {analytics.libraryStats.totalCopies}
                  </div>
                </div>
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                  <div className="text-slate-500 dark:text-slate-400">Available Now</div>
                  <div className="text-lg font-mono font-bold text-[#15803D] dark:text-emerald-400 tabular-nums">
                    {analytics.libraryStats.availableCopies}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Attendance & Financial Comparison Table */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
          <h3 className="text-base font-display font-semibold text-[#0B1F3A] dark:text-white mb-4">
            Division-by-Division Operational Matrix
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Division</th>
                  <th className="py-2.5 px-3 font-medium text-right">Present Marks</th>
                  <th className="py-2.5 px-3 font-medium text-right">Late Marks</th>
                  <th className="py-2.5 px-3 font-medium text-right">Absent Marks</th>
                  <th className="py-2.5 px-3 font-medium text-right">Collected</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Outstanding</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {visibleAttendance.map((att) => {
                  const fin = summary.divisionBreakdown.find((d) => d.division === att.division);
                  return (
                    <tr key={att.division} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 pr-4 font-medium text-[#0B1F3A] dark:text-white">
                        {att.division}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#15803D] dark:text-emerald-400">
                        {att.present}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#8F6D10] dark:text-[#E5C158]">
                        {att.late}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-red-700 dark:text-red-400">
                        {att.absent}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#0B1F3A] dark:text-white">
                        {formatCurrency(fin?.feesCollected ?? 0)}
                      </td>
                      <td className="py-3 pl-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {formatCurrency(fin?.outstanding ?? 0)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
