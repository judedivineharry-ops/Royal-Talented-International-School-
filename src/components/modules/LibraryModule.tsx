import { FormEvent, useEffect, useMemo, useState } from 'react';
import { BookPlus, CornerDownLeft, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  LibraryBookRecord,
  LibraryLoanRecord,
  PermissionAction,
} from '../../types/school';
import { RecordSourceText, SearchAndFilterBar, StatusText } from '../ui/DataTableControls';
import { ConfirmDialog, Modal } from '../ui/Modal';

export function LibraryModule({ permissions }: { permissions: PermissionAction[] }) {
  const [tab, setTab] = useState<'catalog' | 'loans'>('catalog');
  const [books, setBooks] = useState<LibraryBookRecord[]>([]);
  const [loans, setLoans] = useState<LibraryLoanRecord[]>([]);
  const [search, setSearch] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);

  const [bookModalOpen, setBookModalOpen] = useState(false);
  const [loanModalOpen, setLoanModalOpen] = useState(false);

  const [isbn, setIsbn] = useState('');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [category, setCategory] = useState('Sciences');
  const [divisionLevel, setDivisionLevel] = useState('Senior Secondary School');
  const [shelf, setShelf] = useState('Rack A-01');
  const [copies, setCopies] = useState('10');

  const [loanBookId, setLoanBookId] = useState('');
  const [borrowerName, setBorrowerName] = useState('');
  const [borrowerType, setBorrowerType] = useState<'Student' | 'Staff'>('Student');
  const [borrowerRef, setBorrowerRef] = useState('');
  const [dueDate, setDueDate] = useState('2026-12-30');

  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canCreate = permissions.includes('create');
  const canUpdate = permissions.includes('update');
  const canDelete = permissions.includes('delete');

  const loadData = async () => {
    setError(null);
    try {
      const [bRows, lRows] = await Promise.all([
        apiRequest<LibraryBookRecord[]>('/api/library/books'),
        apiRequest<LibraryLoanRecord[]>('/api/library/loans'),
      ]);
      setBooks(bRows);
      setLoans(lRows);
      const available = bRows.find((b) => b.available_copies > 0);
      if (available && !loanBookId) setLoanBookId(String(available.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load library catalog.');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const todayStr = new Date().toISOString().slice(0, 10);

  const isOverdueLoan = (l: LibraryLoanRecord) =>
    l.status === 'Overdue' || (l.status === 'Borrowed' && l.due_date < todayStr);

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return books.filter(
      (b) =>
        !q ||
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.isbn.toLowerCase().includes(q)
    );
  }, [books, search]);

  const filteredLoans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return loans.filter((l) => {
      if (overdueOnly && !isOverdueLoan(l)) return false;
      if (!q) return true;
      return (
        l.book_title.toLowerCase().includes(q) ||
        l.borrower_name.toLowerCase().includes(q) ||
        l.borrower_ref.toLowerCase().includes(q)
      );
    });
  }, [loans, search, overdueOnly]);

  const handleAddBook = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/library/books', {
        method: 'POST',
        body: JSON.stringify({
          isbn,
          title,
          author,
          category,
          division_level: divisionLevel,
          shelf_location: shelf,
          total_copies: Number(copies) || 1,
        }),
      });
      setBookModalOpen(false);
      setTitle('');
      setAuthor('');
      setIsbn('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add book to catalog.');
    }
  };

  const handleIssueBook = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/library/loans', {
        method: 'POST',
        body: JSON.stringify({
          book_id: Number(loanBookId),
          borrower_name: borrowerName,
          borrower_type: borrowerType,
          borrower_ref: borrowerRef,
          due_date: dueDate,
        }),
      });
      setLoanModalOpen(false);
      setBorrowerName('');
      setBorrowerRef('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to issue book.');
      setLoanModalOpen(false);
    }
  };

  const handleReturn = async (loanId: number) => {
    setError(null);
    try {
      await apiRequest(`/api/library/loans/${loanId}/return`, { method: 'PUT' });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record book return.');
    }
  };

  const handleConfirmDeleteBook = async () => {
    if (!confirmDeleteId) return;
    setError(null);
    try {
      await apiRequest(`/api/library/books/${confirmDeleteId}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete book.');
      setConfirmDeleteId(null);
    }
  };

  const overdueCount = loans.filter(isOverdueLoan).length;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-5">
      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-display font-bold text-[#0B1F3A] dark:text-white">
            Library Catalog &amp; Circulation
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {books.length} titles cataloged ·{' '}
            {loans.filter((l) => l.status !== 'Returned').length} active checkouts ·{' '}
            <span className={overdueCount > 0 ? 'text-red-700 dark:text-red-400 font-semibold' : ''}>
              {overdueCount} overdue
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setTab('catalog')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                tab === 'catalog'
                  ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Book Catalog ({books.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('loans')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                tab === 'loans'
                  ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Borrowing &amp; Returns ({loans.length})
            </button>
          </div>

          {canCreate && (
            <>
              <button
                type="button"
                onClick={() => setLoanModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#0B1F3A] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <BookPlus className="w-3.5 h-3.5 text-[#8F6D10] dark:text-[#E5C158]" aria-hidden="true" />
                <span>Issue Book</span>
              </button>
              <button
                type="button"
                onClick={() => setBookModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132E54] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
                <span>Add Book Title</span>
              </button>
            </>
          )}
        </div>
      </div>

      <SearchAndFilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={
          tab === 'catalog' ? 'Search ISBN, title, or author...' : 'Search borrower, ref, or book...'
        }
        extraControls={
          tab === 'loans' ? (
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer">
              <input
                type="checkbox"
                checked={overdueOnly}
                onChange={(e) => setOverdueOnly(e.target.checked)}
                className="rounded border-slate-300 accent-[#0B1F3A]"
              />
              <span>Overdue Only ({overdueCount})</span>
            </label>
          ) : undefined
        }
      />

      {tab === 'catalog' ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-3 pr-4 font-medium">ISBN</th>
                <th className="py-3 px-3 font-medium">Book Title &amp; Author</th>
                <th className="py-3 px-3 font-medium">Category &amp; Division</th>
                <th className="py-3 px-3 font-medium">Shelf</th>
                <th className="py-3 px-3 font-medium text-right">Available / Total</th>
                <th className="py-3 px-3 font-medium">Origin</th>
                {canDelete && <th className="py-3 pl-3 font-medium text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {filteredBooks.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-3 pr-4 font-mono text-xs text-slate-600 dark:text-slate-400">
                    {b.isbn}
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-medium text-[#0B1F3A] dark:text-white">{b.title}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">{b.author}</div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="text-slate-800 dark:text-slate-200">{b.category}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {b.division_level}
                    </div>
                  </td>
                  <td className="py-3 px-3 font-mono text-xs text-slate-600 dark:text-slate-400">
                    {b.shelf_location}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#0B1F3A] dark:text-[#E5C158]">
                    {b.available_copies} / {b.total_copies}
                  </td>
                  <td className="py-3 px-3">
                    <RecordSourceText source={b.record_source} />
                  </td>
                  {canDelete && (
                    <td className="py-3 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(b.id)}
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
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-3 pr-4 font-medium">Book Title</th>
                <th className="py-3 px-3 font-medium">Borrower</th>
                <th className="py-3 px-3 font-medium">Issued / Due</th>
                <th className="py-3 px-3 font-medium">Status</th>
                {canUpdate && <th className="py-3 pl-3 font-medium text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {filteredLoans.map((l) => {
                const overdue = isOverdueLoan(l);
                return (
                  <tr
                    key={l.id}
                    className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 ${
                      overdue ? 'bg-red-50/35 dark:bg-red-950/15' : ''
                    }`}
                  >
                    <td className="py-3 pr-4 font-medium text-[#0B1F3A] dark:text-white">
                      {l.book_title}
                    </td>
                    <td className="py-3 px-3">
                      <div className="text-slate-900 dark:text-slate-100">{l.borrower_name}</div>
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        {l.borrower_type} · {l.borrower_ref}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                      {l.issue_date} → {l.due_date}
                    </td>
                    <td className="py-3 px-3">
                      <StatusText
                        status={overdue ? 'Overdue' : l.status}
                        tone={
                          l.status === 'Returned'
                            ? 'positive'
                            : overdue
                            ? 'danger'
                            : 'warning'
                        }
                      />
                    </td>
                    {canUpdate && (
                      <td className="py-3 pl-3 text-right">
                        {l.status !== 'Returned' && (
                          <button
                            type="button"
                            onClick={() => handleReturn(l.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#0B1F3A] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <CornerDownLeft className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                            <span>Mark Returned</span>
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={bookModalOpen} title="Catalog New Book" onClose={() => setBookModalOpen(false)}>
        <form onSubmit={handleAddBook} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Book Title
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Author
              </label>
              <input
                required
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                ISBN (Auto if blank)
              </label>
              <input
                value={isbn}
                onChange={(e) => setIsbn(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Category
              </label>
              <input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Division Level
              </label>
              <input
                value={divisionLevel}
                onChange={(e) => setDivisionLevel(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Shelf Location
              </label>
              <input
                value={shelf}
                onChange={(e) => setShelf(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Copies
              </label>
              <input
                type="number"
                min={1}
                value={copies}
                onChange={(e) => setCopies(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setBookModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
            >
              Add to Catalog
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={loanModalOpen} title="Issue Library Book" onClose={() => setLoanModalOpen(false)}>
        <form onSubmit={handleIssueBook} className="space-y-4">
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Select Book
              </label>
              <select
                value={loanBookId}
                onChange={(e) => setLoanBookId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              >
                {books
                  .filter((b) => b.available_copies > 0)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title} ({b.available_copies} avail.)
                    </option>
                  ))}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Borrower Name
                </label>
                <input
                  required
                  value={borrowerName}
                  onChange={(e) => setBorrowerName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Borrower Type
                </label>
                <select
                  value={borrowerType}
                  onChange={(e) => setBorrowerType(e.target.value as 'Student' | 'Staff')}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
                >
                  <option value="Student">Student</option>
                  <option value="Staff">Staff</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  ID / Admission Ref
                </label>
                <input
                  value={borrowerRef}
                  onChange={(e) => setBorrowerRef(e.target.value)}
                  placeholder="RTIS-..."
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Due Date
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setLoanModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
            >
              Confirm Checkout
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Remove Book from Catalog"
        message="Are you sure you want to delete this book title and its associated loan history from the library catalog?"
        confirmLabel="Remove Book"
        onConfirm={handleConfirmDeleteBook}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}
