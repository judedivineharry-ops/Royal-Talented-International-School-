import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarCheck,
  CreditCard,
  Filter,
  GraduationCap,
  Layers,
  Plus,
  RefreshCw,
  UserCheck,
  Users,
} from 'lucide-react';
import { apiRequest, formatCurrency } from '../../lib/api';
import {
  DashboardSummary,
  INSTITUTION_NAME,
  ModuleKey,
  SCHOOL_DIVISIONS,
} from '../../types/school';
import {
  AcademicPerformanceChart,
  AttendanceAnalyticsChart,
  FinancialAnalyticsChart,
  StudentEnrollmentChart,
} from '../ui/Charts';
import { RecordSourceText, StatusText } from '../ui/DataTableControls';

interface DashboardModuleProps {
  onNavigate: (module: ModuleKey) => void;
  canAccess: (module: ModuleKey) => boolean;
}

export function DashboardModule({ onNavigate, canAccess }: DashboardModuleProps) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [sessionFilter, setSessionFilter] = useState('');
  const [termFilter, setTermFilter] = useState('');
  const [divisionFilter, setDivisionFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const loadDashboard = () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (sessionFilter) params.set('session', sessionFilter);
    if (termFilter) params.set('term', termFilter);
    if (divisionFilter) params.set('division', divisionFilter);
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);

    const qs = params.toString();
    apiRequest<DashboardSummary>(`/api/dashboard/summary${qs ? `?${qs}` : ''}`)
      .then(setSummary)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load dashboard.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDashboard();
  }, [sessionFilter, termFilter, divisionFilter, startDate, endDate]);

  if (loading && !summary) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
            <div
              key={n}
              className="h-28 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-8 text-center">
        <p className="text-sm text-red-700 dark:text-red-400">{error || 'Unable to load dashboard.'}</p>
        <button
          type="button"
          onClick={loadDashboard}
          className="mt-4 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const { stats } = summary;

  const kpiCards = [
    {
      label: 'Total Students',
      value: stats.totalStudents.toLocaleString(),
      sub: divisionFilter || 'Across 4 Academic Divisions',
      target: 'students' as ModuleKey,
      icon: GraduationCap,
    },
    {
      label: 'Total Teachers',
      value: stats.totalTeachers.toLocaleString(),
      sub: 'Active Teaching Faculty',
      target: 'staff' as ModuleKey,
      icon: Users,
    },
    {
      label: 'Total Staff',
      value: stats.totalStaff.toLocaleString(),
      sub: `${stats.totalNonTeachingStaff} Non-Teaching Personnel`,
      target: 'staff' as ModuleKey,
      icon: Users,
    },
    {
      label: 'Total Parents',
      value: (stats.totalParents ?? 0).toLocaleString(),
      sub: 'Registered Guardians',
      target: 'parents' as ModuleKey,
      icon: Users,
    },
    {
      label: 'Total Classes',
      value: stats.totalClasses.toLocaleString(),
      sub: 'Nursery to Senior Secondary',
      target: 'classes' as ModuleKey,
      icon: Layers,
    },
    {
      label: 'Student Attendance',
      value: `${stats.attendanceRate.toFixed(1)}%`,
      sub: 'Presence & Punctuality Rate',
      target: 'attendance' as ModuleKey,
      icon: CalendarCheck,
    },
    {
      label: 'School Fees Collected',
      value: formatCurrency(stats.feesCollected),
      sub: 'Verified Tuition Receipts',
      target: 'finance' as ModuleKey,
      icon: CreditCard,
    },
    {
      label: 'Outstanding Payments',
      value: formatCurrency(stats.outstandingPayments),
      sub: 'Pending Student Balances',
      target: 'finance' as ModuleKey,
      icon: CreditCard,
    },
    {
      label: 'New Admissions',
      value: stats.recentAdmissionsCount.toLocaleString(),
      sub: 'Applications in Queue',
      target: 'admissions' as ModuleKey,
      icon: UserCheck,
    },
  ];

  const quickActions: Array<{ label: string; module: ModuleKey }> = [
    { label: 'Register Student', module: 'students' },
    { label: 'Mark Attendance', module: 'attendance' },
    { label: 'Record Payment', module: 'finance' },
    { label: 'Enter Exam Scores', module: 'exams' },
    { label: 'Review Admissions', module: 'admissions' },
  ];

  return (
    <div className="space-y-6">
      {/* Executive Header & Filters */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 px-6 py-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-display font-bold text-[#0B1F3A] dark:text-white">
              {INSTITUTION_NAME} — Executive Overview
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              {sessionFilter || '2026/2027'} {termFilter || 'All Terms'} · Dataset Integrity:{' '}
              {summary.liveCount} Live Records · {summary.demoCount} Demo Sample Records
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={loadDashboard}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Refresh Metrics</span>
            </button>
            {canAccess('students') && (
              <button
                type="button"
                onClick={() => onNavigate('students')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] dark:bg-[#C59B27] text-white dark:text-[#0B1F3A] text-xs font-semibold hover:bg-[#132E54] cursor-pointer whitespace-nowrap"
              >
                <span>Manage Students</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#C59B27] dark:text-[#0B1F3A]" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Session, Term, Division & Date Filters */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Filter className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Analytics Filters:</span>
          </span>
          <select
            value={sessionFilter}
            onChange={(e) => setSessionFilter(e.target.value)}
            aria-label="Filter by academic session"
            className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <option value="">All Sessions</option>
            <option value="2026/2027">2026/2027</option>
            <option value="2025/2026">2025/2026</option>
          </select>
          <select
            value={termFilter}
            onChange={(e) => setTermFilter(e.target.value)}
            aria-label="Filter by academic term"
            className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <option value="">All Terms</option>
            <option value="First Term">First Term</option>
            <option value="Second Term">Second Term</option>
            <option value="Third Term">Third Term</option>
          </select>
          <select
            value={divisionFilter}
            onChange={(e) => setDivisionFilter(e.target.value)}
            aria-label="Filter by school section"
            className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <option value="">All School Sections</option>
            {SCHOOL_DIVISIONS.map((div) => (
              <option key={div} value={div}>
                {div}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            aria-label="Filter start date"
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            aria-label="Filter end date"
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
          />
          {(sessionFilter || termFilter || divisionFilter || startDate || endDate) && (
            <button
              type="button"
              onClick={() => {
                setSessionFilter('');
                setTermFilter('');
                setDivisionFilter('');
                setStartDate('');
                setEndDate('');
              }}
              className="text-xs font-medium text-[#8F6D10] dark:text-[#E5C158] hover:underline cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Quick Actions Strip */}
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
          Quick Actions:
        </span>
        {quickActions
          .filter((qa) => canAccess(qa.module))
          .map((qa) => (
            <button
              key={qa.label}
              type="button"
              onClick={() => onNavigate(qa.module)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-medium text-[#0B1F3A] dark:text-slate-200 hover:border-[#C59B27] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-[#8F6D10] dark:text-[#E5C158]" aria-hidden="true" />
              <span>{qa.label}</span>
            </button>
          ))}
      </div>

      {/* 9 KPI Statistic Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpiCards.map((card) => {
          const allowed = canAccess(card.target);
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              disabled={!allowed}
              onClick={() => allowed && onNavigate(card.target)}
              className={`text-left bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 transition-colors flex flex-col justify-between ${
                allowed
                  ? 'hover:border-[#0B1F3A] dark:hover:border-[#C59B27] cursor-pointer'
                  : 'opacity-90 cursor-default'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {card.label}
                </span>
                <span className="p-1.5 rounded-lg bg-[#F4F6F9] dark:bg-slate-800 text-[#0B1F3A] dark:text-white">
                  <Icon className="w-3.5 h-3.5 text-[#8F6D10] dark:text-[#E5C158]" aria-hidden="true" />
                </span>
              </div>
              <div className="mt-2.5 text-2xl sm:text-3xl font-display font-bold text-[#0B1F3A] dark:text-white tabular-nums">
                {card.value}
              </div>
              <div className="mt-2 text-xs text-slate-500 dark:text-slate-400">{card.sub}</div>
            </button>
          );
        })}
      </div>

      {/* Interactive Charts Row 1: Enrollment & Attendance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <StudentEnrollmentChart data={summary.divisionBreakdown} />
        <AttendanceAnalyticsChart data={summary.attendanceBreakdown} />
      </div>

      {/* Interactive Charts Row 2: Financial Performance & Academic Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <FinancialAnalyticsChart data={summary.monthlyFinancials} />
        <AcademicPerformanceChart data={summary.divisionBreakdown} />
      </div>

      {/* Recent Student Registrations & Recent Financial Transactions */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-display font-semibold text-[#0B1F3A] dark:text-white">
                Recent Student Registrations
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Latest learners enrolled across all four divisions
              </p>
            </div>
            {canAccess('students') && (
              <button
                type="button"
                onClick={() => onNavigate('students')}
                className="text-xs font-semibold text-[#0B1F3A] dark:text-[#E5C158] hover:underline cursor-pointer whitespace-nowrap"
              >
                View Registry →
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">ID</th>
                  <th className="py-2.5 px-3 font-medium">Student</th>
                  <th className="py-2.5 px-3 font-medium">Class</th>
                  <th className="py-2.5 px-3 font-medium">Origin</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {summary.recentStudents.map((stu) => (
                  <tr key={stu.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 pr-3 font-mono text-xs text-[#0B1F3A] dark:text-[#E5C158] whitespace-nowrap">
                      {stu.admission_no}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-900 dark:text-white">{stu.full_name}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{stu.guardian_name}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-800 dark:text-slate-200">{stu.class_name}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{stu.division}</div>
                    </td>
                    <td className="py-3 px-3">
                      <RecordSourceText source={stu.record_source} />
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <StatusText
                        status={stu.status}
                        tone={stu.status === 'Active' ? 'positive' : 'warning'}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-display font-semibold text-[#0B1F3A] dark:text-white">
                Recent Fee Transactions
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Latest bursary receipts and balances</p>
            </div>
            {canAccess('finance') && (
              <button
                type="button"
                onClick={() => onNavigate('finance')}
                className="text-xs font-semibold text-[#0B1F3A] dark:text-[#E5C158] hover:underline cursor-pointer whitespace-nowrap"
              >
                Open Finance →
              </button>
            )}
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(summary.recentTransactions || []).map((tx) => (
              <div key={tx.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#0B1F3A] dark:text-white truncate">
                    {tx.student_name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    <span className="font-mono">{tx.receipt_no}</span> · {tx.fee_category} · {tx.transaction_date}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-mono font-semibold text-[#0B1F3A] dark:text-white tabular-nums">
                    {formatCurrency(tx.amount_paid)}
                  </div>
                  <StatusText
                    status={tx.payment_status}
                    tone={
                      tx.payment_status === 'Paid'
                        ? 'positive'
                        : tx.payment_status === 'Partial'
                        ? 'warning'
                        : 'danger'
                    }
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Division Summary & Recent Admissions */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-display font-semibold text-[#0B1F3A] dark:text-white">
                Academic Structure Summary
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Enrollment, classes, and fee performance across all four school divisions
              </p>
            </div>
            {canAccess('academics') && (
              <button
                type="button"
                onClick={() => onNavigate('academics')}
                className="text-xs font-semibold text-[#0B1F3A] dark:text-[#E5C158] hover:underline cursor-pointer whitespace-nowrap"
              >
                Open Divisions →
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">School Division</th>
                  <th className="py-2.5 px-3 font-medium text-right">Classes</th>
                  <th className="py-2.5 px-3 font-medium text-right">Students</th>
                  <th className="py-2.5 px-3 font-medium text-right">Mean Score</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Fees Collected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {summary.divisionBreakdown.map((row) => (
                  <tr key={row.division} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 pr-4 font-medium text-[#0B1F3A] dark:text-white">{row.division}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {row.classes}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {row.students}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {row.avgScore.toFixed(1)}%
                    </td>
                    <td className="py-3 pl-3 text-right font-mono tabular-nums font-semibold text-[#0B1F3A] dark:text-white">
                      {formatCurrency(row.feesCollected)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-display font-semibold text-[#0B1F3A] dark:text-white">
                Recent Admissions
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Latest prospective student applications
              </p>
            </div>
            {canAccess('admissions') && (
              <button
                type="button"
                onClick={() => onNavigate('admissions')}
                className="text-xs font-semibold text-[#0B1F3A] dark:text-[#E5C158] hover:underline cursor-pointer whitespace-nowrap"
              >
                All Applications →
              </button>
            )}
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {summary.recentAdmissions.map((adm) => (
              <div key={adm.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#0B1F3A] dark:text-white truncate">
                    {adm.applicant_name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {adm.applying_division} · {adm.application_no} ·{' '}
                    <RecordSourceText source={adm.record_source} />
                  </div>
                </div>
                <StatusText
                  status={adm.status}
                  tone={
                    adm.status === 'Accepted' || adm.status === 'Enrolled'
                      ? 'positive'
                      : adm.status === 'Entrance Exam'
                      ? 'warning'
                      : 'neutral'
                  }
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Activities Audit Log */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-display font-semibold text-[#0B1F3A] dark:text-white">
              Recent Institutional Activities
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Audit trail of verified staff and administrative actions
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">Server Logged</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-4 font-medium">Actor</th>
                <th className="py-2 px-3 font-medium">Role</th>
                <th className="py-2 px-3 font-medium">Action</th>
                <th className="py-2 px-3 font-medium">Summary</th>
                <th className="py-2 pl-3 font-medium text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {summary.recentActivities.map((act) => (
                <tr key={act.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                    {act.actor_name}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {act.actor_role}
                  </td>
                  <td className="py-2.5 px-3 font-medium text-[#0B1F3A] dark:text-[#E5C158] whitespace-nowrap">
                    {act.action}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{act.summary}</td>
                  <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {act.created_at}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
