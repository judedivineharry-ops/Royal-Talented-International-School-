import { FormEvent, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Download, Plus, Printer, Receipt, Trash2 } from 'lucide-react';
import { apiRequest, downloadCsv, formatCurrency } from '../../lib/api';
import {
  ExpenseRecord,
  FeeCategoryRecord,
  FeeTransactionRecord,
  INSTITUTION_NAME,
  PermissionAction,
  RecordSource,
  SCHOOL_DIVISIONS,
  SchoolDivision,
  StudentRecord,
} from '../../types/school';
import {
  PaginationBar,
  RecordSourceText,
  SearchAndFilterBar,
  StatusText,
} from '../ui/DataTableControls';
import { ConfirmDialog, Modal } from '../ui/Modal';

export function FinanceModule({ permissions }: { permissions: PermissionAction[] }) {
  const [tab, setTab] = useState<'ledger' | 'categories' | 'expenses'>('ledger');
  const [transactions, setTransactions] = useState<FeeTransactionRecord[]>([]);
  const [categories, setCategories] = useState<FeeCategoryRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Paid' | 'Partial' | 'Outstanding'>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | RecordSource>('all');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [modalOpen, setModalOpen] = useState(false);
  const [studentId, setStudentId] = useState('');
  const [studentName, setStudentName] = useState('');
  const [division, setDivision] = useState<SchoolDivision>('Primary School');
  const [feeCategory, setFeeCategory] = useState('Tuition & Development Levy');
  const [amountDue, setAmountDue] = useState('2200');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [amountPaid, setAmountPaid] = useState('2200');
  const [paymentMethod, setPaymentMethod] = useState('Bank Transfer');
  const [notes, setNotes] = useState('');

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catName, setCatName] = useState('');
  const [catDiv, setCatDiv] = useState('All Divisions');
  const [catAmount, setCatAmount] = useState('500');
  const [catFreq, setCatFreq] = useState<'Per Term' | 'Annual' | 'One-Time'>('Per Term');
  const [catDesc, setCatDesc] = useState('');

  const [expModalOpen, setExpModalOpen] = useState(false);
  const [expCategory, setExpCategory] = useState('Utilities & Power');
  const [expDesc, setExpDesc] = useState('');
  const [expVendor, setExpVendor] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(new Date().toISOString().slice(0, 10));
  const [expMethod, setExpMethod] = useState('Bank Transfer');

  const [receiptTx, setReceiptTx] = useState<FeeTransactionRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'tx' | 'cat' | 'exp';
    id: number;
    label: string;
  } | null>(null);

  const canCreate = permissions.includes('create');
  const canUpdate = permissions.includes('update');
  const canDelete = permissions.includes('delete');

  const loadData = async () => {
    setError(null);
    try {
      const [txRows, stuRows, catRows, expRows] = await Promise.all([
        apiRequest<FeeTransactionRecord[]>('/api/finance'),
        apiRequest<StudentRecord[]>('/api/students').catch(() => [] as StudentRecord[]),
        apiRequest<FeeCategoryRecord[]>('/api/fee-categories').catch(() => [] as FeeCategoryRecord[]),
        apiRequest<ExpenseRecord[]>('/api/expenses').catch(() => [] as ExpenseRecord[]),
      ]);
      setTransactions(txRows);
      setStudents(stuRows);
      setCategories(catRows);
      setExpenses(expRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load financial records.');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const totals = useMemo(() => {
    const feeTotals = transactions.reduce(
      (acc, t) => {
        acc.due += t.amount_due;
        acc.paid += t.amount_paid;
        acc.balance += t.balance;
        return acc;
      },
      { due: 0, paid: 0, balance: 0 }
    );
    const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
    return { ...feeTotals, totalExpenses };
  }, [transactions, expenses]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (statusFilter !== 'all' && t.payment_status !== statusFilter) return false;
      if (sourceFilter !== 'all' && t.record_source !== sourceFilter) return false;
      if (!q) return true;
      return (
        t.student_name.toLowerCase().includes(q) ||
        t.receipt_no.toLowerCase().includes(q) ||
        t.division.toLowerCase().includes(q) ||
        t.fee_category.toLowerCase().includes(q)
      );
    });
  }, [transactions, search, statusFilter, sourceFilter]);

  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/finance', {
        method: 'POST',
        body: JSON.stringify({
          student_id: studentId ? Number(studentId) : null,
          student_name: studentName,
          division,
          fee_category: feeCategory,
          amount_due: Number(amountDue) || 0,
          discount_amount: Number(discountAmount) || 0,
          amount_paid: Number(amountPaid) || 0,
          payment_method: paymentMethod,
          notes,
        }),
      });
      setModalOpen(false);
      setStudentId('');
      setStudentName('');
      setDiscountAmount('0');
      setNotes('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record fee payment.');
    }
  };

  const handleSettleBalance = async (tx: FeeTransactionRecord) => {
    setError(null);
    try {
      const netDue = Math.max(0, tx.amount_due - (tx.discount_amount || 0));
      await apiRequest(`/api/finance/${tx.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          amount_paid: netDue,
          payment_method: tx.payment_method === 'Pending' ? 'Bank Transfer' : tx.payment_method,
        }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to settle outstanding balance.');
    }
  };

  const handleCreateCategory = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/fee-categories', {
        method: 'POST',
        body: JSON.stringify({
          name: catName,
          division: catDiv,
          default_amount: Number(catAmount) || 0,
          frequency: catFreq,
          description: catDesc,
        }),
      });
      setCatModalOpen(false);
      setCatName('');
      setCatDesc('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create fee category.');
    }
  };

  const handleCreateExpense = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/expenses', {
        method: 'POST',
        body: JSON.stringify({
          category: expCategory,
          description: expDesc,
          vendor_name: expVendor,
          amount: Number(expAmount) || 0,
          expense_date: expDate,
          payment_method: expMethod,
        }),
      });
      setExpModalOpen(false);
      setExpDesc('');
      setExpVendor('');
      setExpAmount('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to log school expense.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setError(null);
    try {
      if (confirmDelete.kind === 'tx') {
        await apiRequest(`/api/finance/${confirmDelete.id}`, { method: 'DELETE' });
      } else if (confirmDelete.kind === 'cat') {
        await apiRequest(`/api/fee-categories/${confirmDelete.id}`, { method: 'DELETE' });
      } else {
        await apiRequest(`/api/expenses/${confirmDelete.id}`, { method: 'DELETE' });
      }
      setConfirmDelete(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete record.');
      setConfirmDelete(null);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Fees Billed</div>
          <div className="mt-1.5 text-2xl font-display font-bold text-[#0B1F3A] dark:text-white tabular-nums">
            {formatCurrency(totals.due)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Collected</div>
          <div className="mt-1.5 text-2xl font-display font-bold text-[#15803D] dark:text-emerald-400 tabular-nums">
            {formatCurrency(totals.paid)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Outstanding Receivables</div>
          <div className="mt-1.5 text-2xl font-display font-bold text-[#8F6D10] dark:text-[#E5C158] tabular-nums">
            {formatCurrency(totals.balance)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">School Expenses Logged</div>
          <div className="mt-1.5 text-2xl font-display font-bold text-red-700 dark:text-red-400 tabular-nums">
            {formatCurrency(totals.totalExpenses)}
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-display font-bold text-[#0B1F3A] dark:text-white">
              School Fees, Billing Categories &amp; Expense Bursary
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Bursary receipts, scholarship discounts, fee structures, and institutional expenditure tracking
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setTab('ledger')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  tab === 'ledger'
                    ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Fee Ledger ({transactions.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('categories')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  tab === 'categories'
                    ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Fee Categories ({categories.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('expenses')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  tab === 'expenses'
                    ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Expenses ({expenses.length})
              </button>
            </div>

            {tab === 'ledger' && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      'rtis-finance-ledger.csv',
                      ['Receipt No', 'Student', 'Division', 'Category', 'Due', 'Discount', 'Paid', 'Balance', 'Status', 'Date', 'Origin'],
                      filtered.map((t) => [
                        t.receipt_no,
                        t.student_name,
                        t.division,
                        t.fee_category,
                        t.amount_due,
                        t.discount_amount || 0,
                        t.amount_paid,
                        t.balance,
                        t.payment_status,
                        t.transaction_date,
                        t.record_source,
                      ])
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Export CSV</span>
                </button>
                {canCreate && (
                  <button
                    type="button"
                    onClick={() => setModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132E54] cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
                    <span>Record Fee Payment</span>
                  </button>
                )}
              </>
            )}

            {tab === 'categories' && canCreate && (
              <button
                type="button"
                onClick={() => setCatModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132E54] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
                <span>Add Fee Category</span>
              </button>
            )}

            {tab === 'expenses' && canCreate && (
              <button
                type="button"
                onClick={() => setExpModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132E54] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
                <span>Log Expense Voucher</span>
              </button>
            )}
          </div>
        </div>

        {tab === 'ledger' && (
          <>
            <SearchAndFilterBar
              search={search}
              onSearchChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              searchPlaceholder="Search receipt number, student, category, or division..."
              recordSourceFilter={sourceFilter}
              onRecordSourceChange={(val) => {
                setSourceFilter(val);
                setPage(1);
              }}
              extraControls={
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as 'all' | 'Paid' | 'Partial' | 'Outstanding');
                    setPage(1);
                  }}
                  className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200"
                >
                  <option value="all">All Statuses</option>
                  <option value="Paid">Paid</option>
                  <option value="Partial">Partial</option>
                  <option value="Outstanding">Outstanding</option>
                </select>
              }
            />

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-3 pr-4 font-medium">Receipt No</th>
                    <th className="py-3 px-3 font-medium">Student &amp; Category</th>
                    <th className="py-3 px-3 font-medium">Method &amp; Date</th>
                    <th className="py-3 px-3 font-medium text-right">Due</th>
                    <th className="py-3 px-3 font-medium text-right">Discount</th>
                    <th className="py-3 px-3 font-medium text-right">Paid</th>
                    <th className="py-3 px-3 font-medium text-right">Balance</th>
                    <th className="py-3 px-3 font-medium">Status</th>
                    <th className="py-3 px-3 font-medium">Origin</th>
                    <th className="py-3 pl-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {paginated.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 pr-4 font-mono text-xs font-semibold text-[#0B1F3A] dark:text-[#E5C158] whitespace-nowrap">
                        {tx.receipt_no}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {tx.student_name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {tx.division} · {tx.fee_category}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300">
                        <div>{tx.payment_method}</div>
                        <div className="font-mono text-slate-500 dark:text-slate-400">
                          {tx.transaction_date}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {formatCurrency(tx.amount_due)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {tx.discount_amount ? formatCurrency(tx.discount_amount) : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#15803D] dark:text-emerald-400 font-medium">
                        {formatCurrency(tx.amount_paid)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-white font-semibold">
                        {formatCurrency(tx.balance)}
                      </td>
                      <td className="py-3 px-3">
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
                      </td>
                      <td className="py-3 px-3">
                        <RecordSourceText source={tx.record_source} />
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setReceiptTx(tx)}
                            title="View printable receipt"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-[#0B1F3A] dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Receipt className="w-4 h-4" aria-hidden="true" />
                          </button>
                          {canUpdate && tx.balance > 0 && (
                            <button
                              type="button"
                              onClick={() => handleSettleBalance(tx)}
                              title="Mark fully settled"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#0B1F3A] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                              <span>Settle</span>
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDelete({
                                  kind: 'tx',
                                  id: tx.id,
                                  label: `receipt ${tx.receipt_no} (${tx.student_name})`,
                                })
                              }
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <PaginationBar
              page={page}
              pageSize={pageSize}
              totalItems={filtered.length}
              onPageChange={setPage}
            />
          </>
        )}

        {tab === 'categories' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 pr-4 font-medium">Category Name</th>
                  <th className="py-3 px-3 font-medium">Division Scope</th>
                  <th className="py-3 px-3 font-medium">Billing Frequency</th>
                  <th className="py-3 px-3 font-medium text-right">Standard Fee</th>
                  <th className="py-3 px-3 font-medium">Description</th>
                  {canDelete && <th className="py-3 pl-3 font-medium text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {categories.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 pr-4 font-semibold text-[#0B1F3A] dark:text-white">
                      {c.name}
                    </td>
                    <td className="py-3 px-3 text-slate-700 dark:text-slate-300">{c.division}</td>
                    <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-400">
                      {c.frequency}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-[#0B1F3A] dark:text-[#E5C158]">
                      {formatCurrency(c.default_amount)}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-400">
                      {c.description || '—'}
                    </td>
                    {canDelete && (
                      <td className="py-3 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({ kind: 'cat', id: c.id, label: c.name })
                          }
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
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

        {tab === 'expenses' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 pr-4 font-medium">Voucher</th>
                  <th className="py-3 px-3 font-medium">Category &amp; Description</th>
                  <th className="py-3 px-3 font-medium">Vendor</th>
                  <th className="py-3 px-3 font-medium">Date &amp; Method</th>
                  <th className="py-3 px-3 font-medium text-right">Amount</th>
                  <th className="py-3 px-3 font-medium">Origin</th>
                  {canDelete && <th className="py-3 pl-3 font-medium text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {expenses.map((ex) => (
                  <tr key={ex.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 pr-4 font-mono text-xs font-semibold text-[#0B1F3A] dark:text-[#E5C158] whitespace-nowrap">
                      {ex.voucher_no}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-900 dark:text-white">{ex.category}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {ex.description}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-700 dark:text-slate-300">
                      {ex.vendor_name || 'Internal'}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-400">
                      <div>{ex.payment_method}</div>
                      <div className="font-mono">{ex.expense_date}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-red-700 dark:text-red-400">
                      {formatCurrency(ex.amount)}
                    </td>
                    <td className="py-3 px-3">
                      <RecordSourceText source={ex.record_source} />
                    </td>
                    {canDelete && (
                      <td className="py-3 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              kind: 'exp',
                              id: ex.id,
                              label: `voucher ${ex.voucher_no}`,
                            })
                          }
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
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
      </div>

      {/* Fee Payment Modal */}
      <Modal open={modalOpen} title="Record Fee Invoice or Payment" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Select Enrolled Student (Optional)
              </label>
              <select
                value={studentId}
                onChange={(e) => {
                  setStudentId(e.target.value);
                  const found = students.find((s) => String(s.id) === e.target.value);
                  if (found) {
                    setStudentName(found.full_name);
                    setDivision(found.division);
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              >
                <option value="">Manual entry</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.admission_no} — {s.full_name} ({s.division})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Student Name
              </label>
              <input
                required
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Division
              </label>
              <select
                value={division}
                onChange={(e) => setDivision(e.target.value as SchoolDivision)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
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
                Fee Category
              </label>
              <select
                value={feeCategory}
                onChange={(e) => {
                  setFeeCategory(e.target.value);
                  const found = categories.find((c) => c.name === e.target.value);
                  if (found) {
                    setAmountDue(String(found.default_amount));
                    setAmountPaid(String(found.default_amount));
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              >
                <option value="Tuition & Development Levy">Tuition &amp; Development Levy</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name} ({formatCurrency(c.default_amount)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Payment Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              >
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Card">Card</option>
                <option value="Cash">Cash</option>
                <option value="Cheque">Cheque</option>
                <option value="Pending">Pending</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Gross Amount Due ($)
              </label>
              <input
                type="number"
                required
                min={1}
                value={amountDue}
                onChange={(e) => setAmountDue(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Scholarship / Sibling Discount ($)
              </label>
              <input
                type="number"
                min={0}
                value={discountAmount}
                onChange={(e) => setDiscountAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Amount Paid ($)
              </label>
              <input
                type="number"
                required
                min={0}
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Bursary Notes
              </label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional reference or scholarship code"
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
            >
              Save Transaction
            </button>
          </div>
        </form>
      </Modal>

      {/* Fee Category Modal */}
      <Modal open={catModalOpen} title="Add Fee Category" onClose={() => setCatModalOpen(false)}>
        <form onSubmit={handleCreateCategory} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Category Name
              </label>
              <input
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="e.g. Science & STEM Laboratory Levy"
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Division Scope
              </label>
              <select
                value={catDiv}
                onChange={(e) => setCatDiv(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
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
                Standard Amount ($)
              </label>
              <input
                type="number"
                required
                min={0}
                value={catAmount}
                onChange={(e) => setCatAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Frequency
              </label>
              <select
                value={catFreq}
                onChange={(e) =>
                  setCatFreq(e.target.value as 'Per Term' | 'Annual' | 'One-Time')
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              >
                <option value="Per Term">Per Term</option>
                <option value="Annual">Annual</option>
                <option value="One-Time">One-Time</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Description
              </label>
              <input
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCatModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
            >
              Save Category
            </button>
          </div>
        </form>
      </Modal>

      {/* Expense Voucher Modal */}
      <Modal open={expModalOpen} title="Log Institutional Expense Voucher" onClose={() => setExpModalOpen(false)}>
        <form onSubmit={handleCreateExpense} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Expense Category
              </label>
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              >
                <option value="Utilities & Power">Utilities &amp; Power</option>
                <option value="Laboratory & ICT">Laboratory &amp; ICT</option>
                <option value="Facility Maintenance">Facility Maintenance</option>
                <option value="Fleet & Fuel">Fleet &amp; Fuel</option>
                <option value="Learning Materials">Learning Materials</option>
                <option value="Administration">Administration</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Vendor / Payee
              </label>
              <input
                value={expVendor}
                onChange={(e) => setExpVendor(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Description
              </label>
              <input
                required
                value={expDesc}
                onChange={(e) => setExpDesc(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Amount ($)
              </label>
              <input
                type="number"
                required
                min={1}
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Payment Method
              </label>
              <select
                value={expMethod}
                onChange={(e) => setExpMethod(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              >
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cheque">Cheque</option>
                <option value="Cash">Cash</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Expense Date
              </label>
              <input
                type="date"
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setExpModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
            >
              Save Voucher
            </button>
          </div>
        </form>
      </Modal>

      {/* Official Printable Fee Receipt Modal */}
      <Modal
        open={Boolean(receiptTx)}
        title="Official Bursary Payment Receipt"
        onClose={() => setReceiptTx(null)}
        maxWidth="max-w-lg"
      >
        {receiptTx && (
          <div className="space-y-4">
            <div className="p-6 rounded-xl bg-white text-slate-900 border border-slate-200 space-y-4 print-only-full">
              <div className="flex items-start justify-between border-b-2 border-[#0B1F3A] pb-3">
                <div>
                  <div className="text-sm font-display font-bold text-[#0B1F3A]">
                    {INSTITUTION_NAME}
                  </div>
                  <div className="text-[11px] text-[#8F6D10] font-semibold">
                    OFFICIAL BURSARY RECEIPT
                  </div>
                </div>
                <div className="text-right font-mono text-xs">
                  <div className="font-bold text-[#0B1F3A]">{receiptTx.receipt_no}</div>
                  <div className="text-slate-500">{receiptTx.transaction_date}</div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-slate-500">Student Name</div>
                  <div className="font-semibold">{receiptTx.student_name}</div>
                </div>
                <div>
                  <div className="text-slate-500">Division &amp; Class</div>
                  <div className="font-semibold">
                    {receiptTx.division} ({receiptTx.class_name})
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Fee Category</div>
                  <div className="font-semibold">{receiptTx.fee_category}</div>
                </div>
                <div>
                  <div className="text-slate-500">Payment Method</div>
                  <div className="font-semibold">{receiptTx.payment_method}</div>
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#F4F6F9] border border-slate-200 space-y-1.5 text-xs font-mono tabular-nums">
                <div className="flex justify-between">
                  <span>Gross Fee Billed:</span>
                  <span>{formatCurrency(receiptTx.amount_due)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Discount / Waiver:</span>
                  <span>-{formatCurrency(receiptTx.discount_amount || 0)}</span>
                </div>
                <div className="flex justify-between font-bold text-[#15803D]">
                  <span>Amount Paid:</span>
                  <span>{formatCurrency(receiptTx.amount_paid)}</span>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-slate-300 font-bold text-[#0B1F3A]">
                  <span>Outstanding Balance:</span>
                  <span>{formatCurrency(receiptTx.balance)}</span>
                </div>
              </div>
              {receiptTx.notes && (
                <div className="text-xs text-slate-600">Notes: {receiptTx.notes}</div>
              )}
              <div className="text-[11px] text-slate-500 flex justify-between pt-2">
                <span>Recorded by: {receiptTx.recorded_by}</span>
                <span>Status: {receiptTx.payment_status}</span>
              </div>
            </div>
            <div className="flex justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
                <span>Print Receipt</span>
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={confirmDelete !== null}
        title="Confirm Financial Deletion"
        message={`Are you sure you want to delete ${confirmDelete?.label ?? 'this record'}? This cannot be undone.`}
        confirmLabel="Delete"
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
