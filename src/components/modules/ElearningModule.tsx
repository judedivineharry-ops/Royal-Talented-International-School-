import { FormEvent, useEffect, useMemo, useState } from 'react';
import { BookOpenCheck, CheckCircle2, Edit3, MonitorPlay, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  ElearningResourceRecord,
  ElearningSubmissionRecord,
  PermissionAction,
  RecordSource,
  SCHOOL_DIVISIONS,
  SchoolDivision,
} from '../../types/school';
import {
  PaginationBar,
  RecordSourceText,
  SearchAndFilterBar,
  StatusText,
} from '../ui/DataTableControls';
import { ConfirmDialog, Modal } from '../ui/Modal';

const RESOURCE_TYPES: ElearningResourceRecord['resource_type'][] = [
  'Lesson Module',
  'Video Lecture',
  'Assignment',
  'Quiz Bank',
];

const PAGE_SIZE = 8;

export function ElearningModule({ permissions }: { permissions: PermissionAction[] }) {
  const [tab, setTab] = useState<'modules' | 'submissions'>('modules');
  const [resources, setResources] = useState<ElearningResourceRecord[]>([]);
  const [submissions, setSubmissions] = useState<ElearningSubmissionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [divisionFilter, setDivisionFilter] = useState<'all' | SchoolDivision>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | ElearningResourceRecord['resource_type']>('all');
  const [recordSourceFilter, setRecordSourceFilter] = useState<'all' | RecordSource>('all');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ElearningResourceRecord | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [courseCode, setCourseCode] = useState('');
  const [title, setTitle] = useState('');
  const [division, setDivision] = useState<SchoolDivision>('Senior Secondary School');
  const [subjectTitle, setSubjectTitle] = useState('Mathematics');
  const [resourceType, setResourceType] =
    useState<ElearningResourceRecord['resource_type']>('Lesson Module');
  const [instructorName, setInstructorName] = useState('');
  const [dueDate, setDueDate] = useState('2026-12-28');
  const [summary, setSummary] = useState('');
  const [status, setStatus] = useState<'Published' | 'Draft'>('Published');
  const [enrolledCount, setEnrolledCount] = useState('32');

  const [gradingItem, setGradingItem] = useState<ElearningSubmissionRecord | null>(null);
  const [gradeScore, setGradeScore] = useState('85');
  const [gradeFeedback, setGradeFeedback] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const canCreate = permissions.includes('create');
  const canUpdate = permissions.includes('update');
  const canDelete = permissions.includes('delete');

  const loadData = async () => {
    setLoading(true);
    try {
      const [rows, subs] = await Promise.all([
        apiRequest<ElearningResourceRecord[]>('/api/elearning'),
        apiRequest<ElearningSubmissionRecord[]>('/api/elearning/submissions').catch(
          () => [] as ElearningSubmissionRecord[]
        ),
      ]);
      setResources(rows);
      setSubmissions(subs);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return resources.filter((r) => {
      if (divisionFilter !== 'all' && r.division !== divisionFilter) return false;
      if (typeFilter !== 'all' && r.resource_type !== typeFilter) return false;
      if (recordSourceFilter !== 'all' && r.record_source !== recordSourceFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.course_code.toLowerCase().includes(q) ||
        r.subject_title.toLowerCase().includes(q) ||
        r.instructor_name.toLowerCase().includes(q)
      );
    });
  }, [resources, search, divisionFilter, typeFilter, recordSourceFilter]);

  useEffect(() => {
    setPage(1);
  }, [search, divisionFilter, typeFilter, recordSourceFilter]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const stats = useMemo(() => {
    const published = resources.filter((r) => r.status === 'Published').length;
    const drafts = resources.length - published;
    const totalEnrollments = resources.reduce((sum, r) => sum + (r.enrolled_count || 0), 0);
    return { total: resources.length, published, drafts, totalEnrollments };
  }, [resources]);

  const openCreateModal = () => {
    setEditing(null);
    setFormError(null);
    setCourseCode('');
    setTitle('');
    setDivision('Senior Secondary School');
    setSubjectTitle('Mathematics');
    setResourceType('Lesson Module');
    setInstructorName('');
    setDueDate('2026-12-28');
    setSummary('');
    setStatus('Published');
    setEnrolledCount('32');
    setModalOpen(true);
  };

  const openEditModal = (item: ElearningResourceRecord) => {
    setEditing(item);
    setFormError(null);
    setCourseCode(item.course_code);
    setTitle(item.title);
    setDivision(item.division);
    setSubjectTitle(item.subject_title);
    setResourceType(item.resource_type);
    setInstructorName(item.instructor_name);
    setDueDate(item.due_date);
    setSummary(item.summary);
    setStatus(item.status);
    setEnrolledCount(String(item.enrolled_count));
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      if (editing) {
        await apiRequest(`/api/elearning/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            title,
            division,
            subject_title: subjectTitle,
            resource_type: resourceType,
            due_date: dueDate,
            summary,
            status,
          }),
        });
      } else {
        await apiRequest('/api/elearning', {
          method: 'POST',
          body: JSON.stringify({
            course_code: courseCode,
            title,
            division,
            subject_title: subjectTitle,
            resource_type: resourceType,
            instructor_name: instructorName,
            due_date: dueDate,
            summary,
            status,
            enrolled_count: Number(enrolledCount) || 24,
          }),
        });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save e-learning module.');
    }
  };

  const handleTogglePublish = async (item: ElearningResourceRecord) => {
    const nextStatus = item.status === 'Published' ? 'Draft' : 'Published';
    await apiRequest(`/api/elearning/${item.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        title: item.title,
        division: item.division,
        subject_title: item.subject_title,
        resource_type: item.resource_type,
        due_date: item.due_date,
        summary: item.summary,
        status: nextStatus,
      }),
    });
    await loadData();
  };

  const handleGradeSubmission = async (e: FormEvent) => {
    e.preventDefault();
    if (!gradingItem) return;
    await apiRequest(`/api/elearning/submissions/${gradingItem.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        score: Number(gradeScore),
        teacher_feedback: gradeFeedback,
      }),
    });
    setGradingItem(null);
    await loadData();
  };

  const handleDelete = async () => {
    if (!confirmDeleteId) return;
    await apiRequest(`/api/elearning/${confirmDeleteId}`, { method: 'DELETE' });
    setConfirmDeleteId(null);
    await loadData();
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Digital Modules
            </span>
            <MonitorPlay className="w-4 h-4 text-[#0B1F3A] dark:text-[#E5C158]" aria-hidden="true" />
          </div>
          <div className="mt-2 text-2xl font-display font-bold text-[#0B1F3A] dark:text-white tabular-nums">
            {stats.total}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Across all 4 school divisions
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Published Resources
            </span>
            <BookOpenCheck className="w-4 h-4 text-[#15803D] dark:text-emerald-400" aria-hidden="true" />
          </div>
          <div className="mt-2 text-2xl font-display font-bold text-[#0B1F3A] dark:text-white tabular-nums">
            {stats.published}
          </div>
          <div className="text-xs text-[#15803D] dark:text-emerald-400 mt-1 font-medium">
            Available to students
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Student Submissions
          </div>
          <div className="mt-2 text-2xl font-display font-bold text-[#0B1F3A] dark:text-white tabular-nums">
            {submissions.length}
          </div>
          <div className="text-xs text-[#8F6D10] dark:text-[#E5C158] mt-1">
            {submissions.filter((s) => s.status === 'Submitted').length} awaiting grading
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Seat Enrollments
          </div>
          <div className="mt-2 text-2xl font-display font-bold text-[#0B1F3A] dark:text-white tabular-nums">
            {stats.totalEnrollments.toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Active digital learners
          </div>
        </div>
      </div>

      {/* Main Module Table Card */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-display font-bold text-[#0B1F3A] dark:text-white">
              E-learning &amp; Digital Classroom Modules
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Manage lesson packs, recorded lectures, assignments, and grade student coursework submissions
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setTab('modules')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  tab === 'modules'
                    ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Course Modules ({resources.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('submissions')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  tab === 'submissions'
                    ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Submissions &amp; Grading ({submissions.length})
              </button>
            </div>

            {canCreate && tab === 'modules' && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132E54] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
                <span>Publish Learning Resource</span>
              </button>
            )}
          </div>
        </div>

        {tab === 'modules' ? (
          <>
            <SearchAndFilterBar
              search={search}
              onSearchChange={setSearch}
              searchPlaceholder="Search course code, title, subject, or instructor..."
              recordSourceFilter={recordSourceFilter}
              onRecordSourceChange={setRecordSourceFilter}
              extraControls={
                <>
                  <select
                    aria-label="Filter by division"
                    value={divisionFilter}
                    onChange={(e) => setDivisionFilter(e.target.value as 'all' | SchoolDivision)}
                    className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200"
                  >
                    <option value="all">All Divisions</option>
                    {SCHOOL_DIVISIONS.map((div) => (
                      <option key={div} value={div}>
                        {div}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter by resource type"
                    value={typeFilter}
                    onChange={(e) =>
                      setTypeFilter(
                        e.target.value as 'all' | ElearningResourceRecord['resource_type']
                      )
                    }
                    className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200"
                  >
                    <option value="all">All Formats</option>
                    {RESOURCE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </>
              }
            />

            {loading ? (
              <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                Loading digital classroom resources...
              </div>
            ) : paginated.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                No e-learning modules match the active filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                      <th className="py-3 pr-3 font-medium">Code</th>
                      <th className="py-3 px-3 font-medium">Module Title &amp; Overview</th>
                      <th className="py-3 px-3 font-medium">Division &amp; Subject</th>
                      <th className="py-3 px-3 font-medium">Format</th>
                      <th className="py-3 px-3 font-medium">Instructor &amp; Due</th>
                      <th className="py-3 px-3 font-medium text-right">Learners</th>
                      <th className="py-3 px-3 font-medium">Status</th>
                      <th className="py-3 px-3 font-medium">Origin</th>
                      {(canUpdate || canDelete) && (
                        <th className="py-3 pl-3 font-medium text-right">Actions</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                    {paginated.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 pr-3 font-mono text-xs font-semibold text-[#0B1F3A] dark:text-[#E5C158] whitespace-nowrap">
                          {item.course_code}
                        </td>
                        <td className="py-3 px-3 min-w-[220px]">
                          <div className="font-medium text-[#0B1F3A] dark:text-white">
                            {item.title}
                          </div>
                          {item.summary && (
                            <div className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                              {item.summary}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <div className="text-slate-800 dark:text-slate-200">
                            {item.subject_title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {item.division}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {item.resource_type}
                        </td>
                        <td className="py-3 px-3">
                          <div className="text-slate-800 dark:text-slate-200 text-xs font-medium">
                            {item.instructor_name}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                            {item.due_date ? `Due ${item.due_date}` : 'Self-paced'}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#0B1F3A] dark:text-white">
                          {item.enrolled_count}
                        </td>
                        <td className="py-3 px-3">
                          <StatusText
                            status={item.status}
                            tone={item.status === 'Published' ? 'positive' : 'warning'}
                          />
                        </td>
                        <td className="py-3 px-3">
                          <RecordSourceText source={item.record_source} />
                        </td>
                        {(canUpdate || canDelete) && (
                          <td className="py-3 pl-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {canUpdate && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleTogglePublish(item)}
                                    className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#0B1F3A] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    {item.status === 'Published' ? 'Set Draft' : 'Publish'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(item)}
                                    aria-label={`Edit ${item.title}`}
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-[#0B1F3A] dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    <Edit3 className="w-4 h-4" aria-hidden="true" />
                                  </button>
                                </>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(item.id)}
                                  aria-label={`Delete ${item.title}`}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <PaginationBar
              page={page}
              pageSize={PAGE_SIZE}
              totalItems={filtered.length}
              onPageChange={setPage}
            />
          </>
        ) : (
          <div className="overflow-x-auto">
            {submissions.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                No student assignment submissions logged yet.
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-3 pr-4 font-medium">Student</th>
                    <th className="py-3 px-3 font-medium">Assignment</th>
                    <th className="py-3 px-3 font-medium">Submitted Answer</th>
                    <th className="py-3 px-3 font-medium text-right">Score</th>
                    <th className="py-3 px-3 font-medium">Status</th>
                    {canUpdate && <th className="py-3 pl-3 font-medium text-right">Grading</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {submissions.map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 pr-4">
                        <div className="font-medium text-[#0B1F3A] dark:text-white">
                          {sub.student_name}
                        </div>
                        <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {sub.admission_no}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-800 dark:text-slate-200">
                        <div>{sub.resource_title || `Resource #${sub.resource_id}`}</div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {sub.submitted_at?.slice(0, 16)}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300 max-w-xs">
                        <div className="line-clamp-2">{sub.submission_text || '—'}</div>
                        {sub.teacher_feedback && (
                          <div className="mt-1 text-[#8F6D10] dark:text-[#E5C158] font-medium">
                            Feedback: {sub.teacher_feedback}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-[#0B1F3A] dark:text-[#E5C158]">
                        {sub.score !== null ? `${sub.score}/100` : '—'}
                      </td>
                      <td className="py-3 px-3">
                        <StatusText
                          status={sub.status}
                          tone={sub.status === 'Graded' ? 'positive' : 'warning'}
                        />
                      </td>
                      {canUpdate && (
                        <td className="py-3 pl-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setGradingItem(sub);
                              setGradeScore(sub.score !== null ? String(sub.score) : '85');
                              setGradeFeedback(sub.teacher_feedback || '');
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-[#0B1F3A] text-white text-xs font-medium hover:bg-[#132E54] cursor-pointer whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#C59B27]" aria-hidden="true" />
                            <span>{sub.status === 'Graded' ? 'Edit Grade' : 'Grade'}</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {/* Create / Edit E-learning Resource Modal */}
      <Modal
        open={modalOpen}
        title={editing ? 'Edit Digital Learning Resource' : 'Publish Digital Learning Resource'}
        subtitle="Create structured coursework, video lessons, or assessments for ROYAL TALENTED INTERNATIONAL SCHOOL learners."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Course Code {editing ? '' : '(Auto if blank)'}
              </label>
              <input
                disabled={Boolean(editing)}
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
                placeholder="e.g. EL-MTH-204"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white disabled:bg-slate-50 dark:disabled:bg-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Resource Format
              </label>
              <select
                value={resourceType}
                onChange={(e) =>
                  setResourceType(e.target.value as ElearningResourceRecord['resource_type'])
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              >
                {RESOURCE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Module Title
              </label>
              <input
                required
                minLength={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Quadratic Equations & Graphing Lab"
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                School Division
              </label>
              <select
                value={division}
                onChange={(e) => setDivision(e.target.value as SchoolDivision)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              >
                {SCHOOL_DIVISIONS.map((div) => (
                  <option key={div} value={div}>
                    {div}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Subject
              </label>
              <input
                required
                value={subjectTitle}
                onChange={(e) => setSubjectTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>

            {!editing && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Instructor Name
                  </label>
                  <input
                    value={instructorName}
                    onChange={(e) => setInstructorName(e.target.value)}
                    placeholder="Auto-filled from your profile if blank"
                    className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Target Cohort Size
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={enrolledCount}
                    onChange={(e) => setEnrolledCount(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Due / Target Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Publication Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'Published' | 'Draft')}
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              >
                <option value="Published">Published</option>
                <option value="Draft">Draft</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Learning Objectives &amp; Instructions
              </label>
              <textarea
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Outline key concepts, reading chapters, or submission instructions..."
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
              className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132E54] cursor-pointer"
            >
              {editing ? 'Save Changes' : 'Publish Module'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Grade Student Submission Modal */}
      <Modal
        open={Boolean(gradingItem)}
        title="Grade Student Assignment Submission"
        subtitle={
          gradingItem
            ? `${gradingItem.student_name} (${gradingItem.admission_no}) — ${gradingItem.resource_title}`
            : undefined
        }
        onClose={() => setGradingItem(null)}
      >
        {gradingItem && (
          <form onSubmit={handleGradeSubmission} className="space-y-4">
            <div className="p-3 rounded-lg bg-[#F4F6F9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200">
              <div className="font-semibold mb-1">Student Response:</div>
              <div>{gradingItem.submission_text || 'No written response provided.'}</div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Score (0–100)
              </label>
              <input
                type="number"
                required
                min={0}
                max={100}
                value={gradeScore}
                onChange={(e) => setGradeScore(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Educator Feedback
              </label>
              <textarea
                rows={3}
                value={gradeFeedback}
                onChange={(e) => setGradeFeedback(e.target.value)}
                placeholder="Provide constructive feedback for the student..."
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setGradingItem(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
              >
                Save Grade &amp; Feedback
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Delete Learning Resource"
        message="Are you sure you want to remove this digital learning module and its associated coursework record?"
        confirmLabel="Delete Module"
        onConfirm={handleDelete}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}
