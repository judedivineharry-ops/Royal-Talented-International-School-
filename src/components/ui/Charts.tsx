import { useState } from 'react';
import type { DashboardSummary } from '../../types/school';
import { formatCurrency } from '../../lib/api';

function shortDivisionLabel(div: string): string {
  if (div.startsWith('Nursery')) return 'Nursery';
  if (div.startsWith('Primary')) return 'Primary';
  if (div.startsWith('Junior')) return 'Junior Sec.';
  return 'Senior Sec.';
}

export function StudentEnrollmentChart({
  data,
}: {
  data: DashboardSummary['divisionBreakdown'];
}) {
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const totalStudents = Math.max(
    1,
    data.reduce((sum, d) => sum + d.students, 0)
  );
  const activeItem = data[selectedIdx] || data[0];

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between">
      <div className="flex items-start justify-between gap-4 mb-5">
        <div>
          <h3 className="text-base font-display font-semibold text-[#0B1F3A] dark:text-white">
            Student Enrollment by Division
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Click or hover a division bar to inspect enrollment share
          </p>
        </div>
        <span className="text-xs font-mono font-semibold tabular-nums text-[#8F6D10] dark:text-[#E5C158]">
          {totalStudents} Active
        </span>
      </div>

      {/* Stacked Proportional Enrollment Ribbon */}
      <div className="h-4 w-full rounded-md overflow-hidden flex bg-slate-100 dark:bg-slate-800 mb-5">
        {data.map((item, idx) => {
          const share = Math.max(8, Math.round((item.students / totalStudents) * 100));
          const colors = ['bg-[#0B1F3A] dark:bg-[#3B6CB5]', 'bg-[#1D4378]', 'bg-[#C59B27]', 'bg-[#8F6D10]'];
          return (
            <button
              key={item.division}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              onMouseEnter={() => setSelectedIdx(idx)}
              title={`${item.division}: ${item.students} students`}
              className={`${colors[idx % colors.length]} h-full transition-opacity cursor-pointer ${
                selectedIdx === idx ? 'opacity-100' : 'opacity-80 hover:opacity-100'
              }`}
              style={{ width: `${share}%` }}
            />
          );
        })}
      </div>

      <div className="space-y-3">
        {data.map((item, idx) => {
          const pct = Math.round((item.students / totalStudents) * 100);
          const isSelected = selectedIdx === idx;
          return (
            <button
              key={item.division}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              onMouseEnter={() => setSelectedIdx(idx)}
              className={`w-full text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                isSelected
                  ? 'border-[#0B1F3A] dark:border-[#C59B27] bg-[#F4F6F9] dark:bg-slate-800/80'
                  : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/40'
              }`}
            >
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-medium text-[#0B1F3A] dark:text-white">
                  {item.division}
                </span>
                <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                  {item.students} students ({pct}%)
                </span>
              </div>
              <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    isSelected ? 'bg-[#C59B27]' : 'bg-[#0B1F3A] dark:bg-[#3B6CB5]'
                  }`}
                  style={{ width: `${Math.max(6, pct)}%` }}
                />
              </div>
            </button>
          );
        })}
      </div>

      {activeItem && (
        <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
          <span>
            {shortDivisionLabel(activeItem.division)}: {activeItem.classes} classes
          </span>
          <span className="font-mono font-semibold text-[#0B1F3A] dark:text-[#E5C158]">
            Mean Score {activeItem.avgScore.toFixed(1)}%
          </span>
        </div>
      )}
    </div>
  );
}

export function AttendanceAnalyticsChart({
  data,
}: {
  data: DashboardSummary['attendanceBreakdown'];
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between">
      <div className="flex items-start justify-between gap-4 mb-5">
        <div>
          <h3 className="text-base font-display font-semibold text-[#0B1F3A] dark:text-white">
            Attendance Performance
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Presence, punctuality, and absence tracking across divisions
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          Target ≥ 95%
        </span>
      </div>

      <div className="grid grid-cols-4 gap-3 items-end h-44 pt-4">
        {data.map((item, idx) => {
          const barHeight = Math.max(16, Math.round((item.rate / 100) * 124));
          const isHovered = hoveredIdx === idx;
          return (
            <div
              key={item.division}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="relative flex flex-col items-center justify-end h-full cursor-pointer"
            >
              {isHovered && (
                <div className="absolute -top-2 z-10 bg-[#0B1F3A] text-white text-[11px] px-2.5 py-1.5 rounded-md shadow-lg border border-slate-700 whitespace-nowrap tabular-nums">
                  <div className="font-semibold text-[#E5C158]">{item.division}</div>
                  <div>
                    Present: {item.present} · Late: {item.late}
                  </div>
                  <div>
                    Absent: {item.absent} · Excused: {item.excused}
                  </div>
                </div>
              )}

              <div className="text-xs font-mono font-semibold tabular-nums text-[#0B1F3A] dark:text-white mb-1.5">
                {item.rate.toFixed(1)}%
              </div>
              <div className="w-full max-w-[44px] h-[124px] bg-slate-100 dark:bg-slate-800 rounded-t-sm flex items-end overflow-hidden">
                <div
                  className={`w-full transition-all duration-300 ${
                    isHovered ? 'bg-[#C59B27]' : 'bg-[#0B1F3A] dark:bg-[#3B6CB5]'
                  }`}
                  style={{ height: `${barHeight}px` }}
                />
              </div>
              <div className="mt-2 text-xs font-medium text-slate-600 dark:text-slate-400 text-center">
                {shortDivisionLabel(item.division)}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
        <span>Hover columns for Present / Late / Absent counts</span>
        <span className="font-mono text-[#0B1F3A] dark:text-[#E5C158]">Roll Call Verified</span>
      </div>
    </div>
  );
}

export function AcademicPerformanceChart({
  data,
}: {
  data: DashboardSummary['divisionBreakdown'];
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between">
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <h3 className="text-base font-display font-semibold text-[#0B1F3A] dark:text-white">
            Academic Performance by Division
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Mean terminal assessment score (%) and active enrollment
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          Pass ≥ 50%
        </span>
      </div>

      <div className="space-y-4">
        {data.map((item, idx) => {
          const isHovered = hoveredIdx === idx;
          const pct = Math.min(100, Math.max(0, item.avgScore));
          return (
            <div
              key={item.division}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              <div className="flex items-center justify-between text-xs mb-1.5">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {shortDivisionLabel(item.division)}
                  </span>
                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                    {item.students} students
                  </span>
                </div>
                <span className="font-mono font-semibold tabular-nums text-[#0B1F3A] dark:text-[#E5C158]">
                  {item.avgScore.toFixed(1)}%
                </span>
              </div>
              <div className="h-3 w-full bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    isHovered ? 'bg-[#C59B27]' : 'bg-[#0B1F3A] dark:bg-[#3B6CB5]'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>Benchmark Pass Mark: 50.0%</span>
        <span className="text-[#8F6D10] dark:text-[#E5C158] font-medium">
          All 4 Academic Divisions
        </span>
      </div>
    </div>
  );
}

export function FinancialAnalyticsChart({
  data,
  currencySymbol = '$',
}: {
  data: DashboardSummary['monthlyFinancials'];
  currencySymbol?: string;
}) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const maxVal = Math.max(
    1000,
    ...data.map((d) => Math.max(d.collected, d.outstanding, d.collected + d.outstanding))
  );

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between">
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <h3 className="text-base font-display font-semibold text-[#0B1F3A] dark:text-white">
            Financial Performance
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Monthly school fees collected vs. outstanding receivables
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
            <span className="w-2.5 h-2.5 bg-[#0B1F3A] dark:bg-[#3B6CB5] inline-block rounded-xs" />
            Collected
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
            <span className="w-2.5 h-2.5 bg-[#C59B27] inline-block rounded-xs" />
            Outstanding
          </span>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
          No financial transactions recorded yet.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 items-end h-44 pt-4">
          {data.map((item, idx) => {
            const collectedH = Math.max(8, Math.round((item.collected / maxVal) * 124));
            const outstandingH =
              item.outstanding > 0 ? Math.max(6, Math.round((item.outstanding / maxVal) * 124)) : 0;
            const isHovered = activeIdx === idx;
            return (
              <div
                key={item.month}
                onMouseEnter={() => setActiveIdx(idx)}
                onMouseLeave={() => setActiveIdx(null)}
                className="relative flex flex-col items-center justify-end h-full group cursor-pointer"
              >
                {isHovered && (
                  <div className="absolute -top-2 z-10 bg-[#0B1F3A] text-white text-[11px] px-2.5 py-1.5 rounded-md shadow-lg border border-slate-700 whitespace-nowrap tabular-nums">
                    <div>Collected: {formatCurrency(item.collected, currencySymbol)}</div>
                    <div>Balance: {formatCurrency(item.outstanding, currencySymbol)}</div>
                  </div>
                )}

                <div className="flex items-end gap-1.5 w-full justify-center">
                  <div
                    className="w-6 bg-[#0B1F3A] dark:bg-[#3B6CB5] group-hover:bg-[#132E54] dark:group-hover:bg-[#5282CD] transition-all duration-200 rounded-t-xs"
                    style={{ height: `${collectedH}px` }}
                  />
                  <div
                    className="w-4 bg-[#C59B27] transition-all duration-200 rounded-t-xs"
                    style={{ height: `${outstandingH}px` }}
                  />
                </div>
                <div className="mt-2 text-xs font-mono text-slate-600 dark:text-slate-400">
                  {item.month}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
        <span>Hover bars for monthly fee totals</span>
        <span className="font-mono text-[#0B1F3A] dark:text-[#E5C158]">2026/2027 Session</span>
      </div>
    </div>
  );
}
