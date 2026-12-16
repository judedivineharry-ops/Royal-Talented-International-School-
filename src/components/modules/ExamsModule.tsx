import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Plus, Save, SlidersHorizontal, Trash2 } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  ExamResultRecord,
  GradingRuleRecord,
  PermissionAction,
  RecordSource,
  SCHOOL_DIVISIONS,
  SchoolDivision,
  StudentRecord,
  SubjectRecord,
} from '../../types/school';
import {
  PaginationBar,
  RecordSourceText,
  SearchAndFilterBar,
  StatusText,
} from '../ui/DataTableControls';
import { ConfirmDialog, Modal } from '../ui/Modal';

export function ExamsModule({ permissions }: { permissions: PermissionAction[] }) {
  const [tab, setTab] = useState<'results' | 'grading'>('results');
  const [results, setResults] = useState<ExamResultRecord[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [gradingRules, setGradingRules] = useState<GradingRuleRecord[]>([]);
  const [selectedRuleDivision, setSelectedRuleDivision] =
    useState<SchoolDivision>('Senior Secondary School');
  const [editableRules, setEditableRules] = useState<GradingRuleRecord[]>([]);
  const [ruleBanner, setRuleBanner] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [divisionFilter, setDivisionFilter] = useState<'all' | SchoolDivision>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | RecordSource>('all');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [modalOpen, setModalOpen] = useState(false);
  const [studentId, setStudentId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [termName, setTermName] = useState('First Term');
  const [ca1, setCa1] = useState('16');
  const [ca2, setCa2] = useState('17');
  const [examScore, setExamScore] = useState('48');
  const [remark, setRemark] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const canCreate = permissions.includes('create');
  const canUpdate = permissions.includes('update');
  const canDelete = permissions.includes('delete');

  const loadData = async () => {
    setPageError(null);
    try {
      const [ex, stu, sub, rules] = await Promise.all([
        apiRequest<ExamResultRecord[]>('/api/exams'),
        apiRequest<StudentRecord[]>('/api/students').catch(() => [] as StudentRecord[]),
        apiRequest<SubjectRecord[]>('/api/subjects').catch(() => [] as SubjectRecord[]),
        apiRequest<GradingRuleRecord[]>('/api/grading-rules').catch(() => [] as GradingRuleRecord[]),
      ]);
      setResults(ex);
      setStudents(stu);
      setSubjects(sub);
      setGradingRules(rules);
      if (stu.length > 0 && !studentId) setStudentId(String(stu[0].id));
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Unable to load examination records.');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    setEditableRules(
      gradingRules
        .filter((r) => r.division === selectedRuleDivision)
        .map((r) => ({ ...r }))
    );
  }, [gradingRules, selectedRuleDivision]);

  const selectedStudent = students.find((s) => s.id === Number(studentId));
  const eligibleSubjects = selectedStudent
    ? subjects.filter((sub) => sub.division === selectedStudent.division)
    : subjects;

  useEffect(() => {
    if (eligibleSubjects.length > 0 && !eligibleSubjects.some((s) => String(s.id) === subjectId)) {
      setSubjectId(String(eligibleSubjects[0].id));
    }
  }, [studentId, subjects.length]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return results.filter((r) => {
      if (divisionFilter !== 'all' && r.division !== divisionFilter) return false;
      if (sourceFilter !== 'all' && r.record_source !== sourceFilter) return false;
      if (!q) return true;
      return (
        r.student_name.toLowerCase().includes(q) ||
        r.subject_title.toLowerCase().includes(q) ||
        r.class_name.toLowerCase().includes(q) ||
        r.admission_no.toLowerCase().includes(q)
      );
    });
  }, [results, search, divisionFilter, sourceFilter]);

  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      await apiRequest('/api/exams', {
        method: 'POST',
        body: JSON.stringify({
          student_id: Number(studentId),
          subject_id: Number(subjectId),
          term_name: termName,
          session_name: '2026/2027',
          ca1_score: Number(ca1) || 0,
          ca2_score: Number(ca2) || 0,
          exam_score: Number(examScore) || 0,
          teacher_remark: remark,
        }),
      });
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save exam score.');
    }
  };

  const handleSaveGradingScale = async (e: FormEvent) => {
    e.preventDefault();
    setRuleBanner(null);
    setPageError(null);
    try {
      const updated = await apiRequest<GradingRuleRecord[]>('/api/grading-rules', {
        method: 'PUT',
        body: JSON.stringify({
          division: selectedRuleDivision,
          rules: editableRules.map((r) => ({
            grade_letter: r.grade_letter,
            min_score: Number(r.min_score),
            max_score: Number(r.max_score),
            remark: r.remark,
            gpa_point: Number(r.gpa_point),
          })),
        }),
      });
      setGradingRules((prev) => [
        ...prev.filter((r) => r.division !== selectedRuleDivision),
        ...updated,
      ]);
      setRuleBanner(`Saved grading scale thresholds for ${selectedRuleDivision}.`);
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Unable to update grading scale.');
    }
  };

  const handleDeleteExam = async () => {
    if (!confirmDeleteId) return;
    setPageError(null);
    try {
      await apiRequest(`/api/exams/${confirmDeleteId}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      await loadData();
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Unable to delete exam record.');
      setConfirmDeleteId(null);
    }
  };

  const livePreviewTotal = Math.min(
    100,
    (Number(ca1) || 0) + (Number(ca2) || 0) + (Number(examScore) || 0)
  );

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-5">
      {pageError && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300">
          {pageError}
        </div>
      )}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-display font-bold text-[#0B1F3A] dark:text-white">
            Examination &amp; Result Management
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            CA1 (20%) + CA2 (20%) + Terminal Exam (60%) = 100% Automated Grading across all 4 divisions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setTab('results')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                tab === 'results'
                  ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Assessment Results ({results.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('grading')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                tab === 'grading'
                  ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Grading Scale</span>
            </button>
          </div>

          {canCreate && tab === 'results' && (
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132E54] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
              <span>Record Assessment Score</span>
            </button>
          )}
        </div>
      </div>

      {tab === 'results' ? (
        <>
          <SearchAndFilterBar
            search={search}
            onSearchChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            searchPlaceholder="Search student, admission no, subject, or class..."
            recordSourceFilter={sourceFilter}
            onRecordSourceChange={(val) => {
              setSourceFilter(val);
              setPage(1);
            }}
            extraControls={
              <select
                value={divisionFilter}
                onChange={(e) => {
                  setDivisionFilter(e.target.value as 'all' | SchoolDivision);
                  setPage(1);
                }}
                className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200"
              >
                <option value="all">All Divisions</option>
                {SCHOOL_DIVISIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            }
          />

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 pr-4 font-medium">Student</th>
                  <th className="py-3 px-3 font-medium">Class &amp; Subject</th>
                  <th className="py-3 px-3 font-medium text-right">CA 1 (20)</th>
                  <th className="py-3 px-3 font-medium text-right">CA 2 (20)</th>
                  <th className="py-3 px-3 font-medium text-right">Exam (60)</th>
                  <th className="py-3 px-3 font-medium text-right">Total (100)</th>
                  <th className="py-3 px-3 font-medium">Grade</th>
                  <th className="py-3 px-3 font-medium">Origin</th>
                  {canDelete && <th className="py-3 pl-3 font-medium text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {paginated.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 pr-4">
                      <div className="font-medium text-slate-900 dark:text-white">
                        {row.student_name}
                      </div>
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        {row.admission_no}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="text-slate-800 dark:text-slate-200 font-medium">
                        {row.subject_title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {row.class_name} · {row.term_name}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {row.ca1_score}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {row.ca2_score}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {row.exam_score}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-[#0B1F3A] dark:text-[#E5C158]">
                      {row.total_score}%
                    </td>
                    <td className="py-3 px-3">
                      <StatusText
                        status={`Grade ${row.grade}`}
                        tone={
                          row.total_score >= 70
                            ? 'positive'
                            : row.total_score >= 50
                            ? 'warning'
                            : 'danger'
                        }
                      />
                    </td>
                    <td className="py-3 px-3">
                      <RecordSourceText source={row.record_source} />
                    </td>
                    {canDelete && (
                      <td className="py-3 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(row.id)}
                          aria-label={`Delete exam score for ${row.student_name}`}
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

          <PaginationBar
            page={page}
            pageSize={pageSize}
            totalItems={filtered.length}
            onPageChange={setPage}
          />
        </>
      ) : (
        <form onSubmit={handleSaveGradingScale} className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-[#F4F6F9] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="flex items-center gap-3">
              <label className="text-xs font-semibold text-[#0B1F3A] dark:text-slate-200">
                School Division:
              </label>
              <select
                value={selectedRuleDivision}
                onChange={(e) => setSelectedRuleDivision(e.target.value as SchoolDivision)}
                className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-[#0B1F3A] dark:text-white"
              >
                {SCHOOL_DIVISIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            {canUpdate && (
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132E54] cursor-pointer whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
                <span>Save Grading Rules</span>
              </button>
            )}
          </div>

          {ruleBanner && (
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300">
              {ruleBanner}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">Grade Letter</th>
                  <th className="py-2.5 px-3 font-medium">Minimum Score (%)</th>
                  <th className="py-2.5 px-3 font-medium">Maximum Score (%)</th>
                  <th className="py-2.5 px-3 font-medium">GPA Point</th>
                  <th className="py-2.5 pl-3 font-medium">Transcript Remark</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {editableRules.map((rule, idx) => (
                  <tr key={rule.id || rule.grade_letter}>
                    <td className="py-2.5 pr-3 font-mono font-bold text-[#0B1F3A] dark:text-[#E5C158]">
                      {rule.grade_letter}
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        disabled={!canUpdate}
                        min={0}
                        max={100}
                        value={rule.min_score}
                        onChange={(e) => {
                          const next = [...editableRules];
                          next[idx] = { ...next[idx], min_score: Number(e.target.value) };
                          setEditableRules(next);
                        }}
                        className="w-24 px-2.5 py-1.5 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 dark:text-white"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        disabled={!canUpdate}
                        min={0}
                        max={100}
                        value={rule.max_score}
                        onChange={(e) => {
                          const next = [...editableRules];
                          next[idx] = { ...next[idx], max_score: Number(e.target.value) };
                          setEditableRules(next);
                        }}
                        className="w-24 px-2.5 py-1.5 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 dark:text-white"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        step="0.1"
                        disabled={!canUpdate}
                        min={0}
                        max={5}
                        value={rule.gpa_point}
                        onChange={(e) => {
                          const next = [...editableRules];
                          next[idx] = { ...next[idx], gpa_point: Number(e.target.value) };
                          setEditableRules(next);
                        }}
                        className="w-24 px-2.5 py-1.5 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 dark:text-white"
                      />
                    </td>
                    <td className="py-2.5 pl-3">
                      <input
                        disabled={!canUpdate}
                        value={rule.remark}
                        onChange={(e) => {
                          const next = [...editableRules];
                          next[idx] = { ...next[idx], remark: e.target.value };
                          setEditableRules(next);
                        }}
                        className="w-full min-w-[200px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 dark:text-white"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </form>
      )}

      <Modal open={modalOpen} title="Enter Student Assessment Scores" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Student
              </label>
              <select
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} ({s.class_name})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Subject
              </label>
              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              >
                {eligibleSubjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.code} — {sub.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Term
              </label>
              <select
                value={termName}
                onChange={(e) => setTermName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              >
                <option value="First Term">First Term</option>
                <option value="Second Term">Second Term</option>
                <option value="Third Term">Third Term</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                CA 1 (Max 20)
              </label>
              <input
                type="number"
                min={0}
                max={20}
                value={ca1}
                onChange={(e) => setCa1(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                CA 2 (Max 20)
              </label>
              <input
                type="number"
                min={0}
                max={20}
                value={ca2}
                onChange={(e) => setCa2(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Exam (Max 60)
              </label>
              <input
                type="number"
                min={0}
                max={60}
                value={examScore}
                onChange={(e) => setExamScore(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Teacher Remark
            </label>
            <input
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
              placeholder="e.g. Commendable performance in problem solving"
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="p-3 rounded-lg bg-[#F4F6F9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
            <span className="text-slate-600 dark:text-slate-300">Computed Terminal Total:</span>
            <span className="font-mono font-bold text-[#0B1F3A] dark:text-[#E5C158] text-sm tabular-nums">
              {livePreviewTotal}%
            </span>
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
              Save Result
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Delete Examination Record"
        message="Are you sure you want to permanently remove this assessment entry? This will recalculate class averages and terminal report cards."
        confirmLabel="Delete Score"
        onConfirm={handleDeleteExam}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}
