import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import type { RecordSource } from '../../types/school';

interface SearchAndFilterBarProps {
  search: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder?: string;
  recordSourceFilter?: 'all' | RecordSource;
  onRecordSourceChange?: (val: 'all' | RecordSource) => void;
  extraControls?: React.ReactNode;
}

export function SearchAndFilterBar({
  search,
  onSearchChange,
  searchPlaceholder = 'Search records...',
  recordSourceFilter,
  onRecordSourceChange,
  extraControls,
}: SearchAndFilterBarProps) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
      <div className="relative flex-1 max-w-md">
        <Search
          className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          className="w-full pl-10 pr-4 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#0B1F3A] dark:focus:border-[#C59B27]"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {extraControls}
        {recordSourceFilter && onRecordSourceChange && (
          <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
            {(['all', 'live', 'demo'] as const).map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => onRecordSourceChange(src)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  recordSourceFilter === src
                    ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-[#E5C158] shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {src === 'all' ? 'All Records' : src === 'live' ? 'Live Only' : 'Demo Only'}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface PaginationBarProps {
  page: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (page: number) => void;
}

export function PaginationBar({ page, pageSize, totalItems, onPageChange }: PaginationBarProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const start = totalItems === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(totalItems, page * pageSize);

  return (
    <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
      <div className="tabular-nums">
        Showing <span className="font-medium text-slate-800 dark:text-slate-200">{start}</span> to{' '}
        <span className="font-medium text-slate-800 dark:text-slate-200">{end}</span> of{' '}
        <span className="font-medium text-slate-800 dark:text-slate-200">{totalItems}</span> entries
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
        >
          <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Previous</span>
        </button>
        <span className="px-2.5 font-mono tabular-nums text-slate-700 dark:text-slate-300">
          {page} / {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
        >
          <span>Next</span>
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/**
 * Unboxed typographic record origin indicator (Zero-Pill Discipline).
 */
export function RecordSourceText({ source }: { source: RecordSource }) {
  return (
    <span
      className={`text-xs font-medium whitespace-nowrap ${
        source === 'live' ? 'text-[#0B1F3A] dark:text-slate-200' : 'text-[#8F6D10] dark:text-[#E5C158]'
      }`}
    >
      {source === 'live' ? 'Live Record' : 'Demo Sample'}
    </span>
  );
}

/**
 * Unboxed semantic status text (no pill enclosures, never color-only).
 */
export function StatusText({
  status,
  tone = 'neutral',
}: {
  status: string;
  tone?: 'positive' | 'warning' | 'danger' | 'neutral';
}) {
  const colorClass =
    tone === 'positive'
      ? 'text-[#15803D] dark:text-emerald-400'
      : tone === 'warning'
      ? 'text-[#B45309] dark:text-amber-400'
      : tone === 'danger'
      ? 'text-[#B91C1C] dark:text-red-400'
      : 'text-slate-700 dark:text-slate-300';
  return <span className={`text-xs font-semibold whitespace-nowrap ${colorClass}`}>{status}</span>;
}
