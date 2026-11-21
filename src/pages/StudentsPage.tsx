import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  Eye,
  Link2,
  Link2Off,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiClientError, studentsApi } from '../services/apiClient';
import type { EnrollmentStatus, StudentFormPayload, StudentRecord } from '../types';

const focusRingClass =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2';

const EMPTY_FORM: StudentFormPayload = {
  rollNo: '',
  name: '',
  email: '',
  department: 'B.E. CSE',
  semester: 6,
  section: 'A',
  advisorName: '',
  enrollmentStatus: 'Active',
  userId: '',
};

type SortKey = 'rollNo' | 'name' | 'semester' | 'enrollmentStatus';
type SortDirection = 'asc' | 'desc';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return (
    parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'ST'
  );
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

interface StudentsPageProps {
  openAddTrigger?: number;
}

export function StudentsPage({ openAddTrigger }: StudentsPageProps) {
  const { session } = useAuth();
  const token = session?.accessToken || '';
  const role = session?.user.role || 'student';
  const canManage = role === 'teacher' || role === 'admin';

  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | EnrollmentStatus>('All');
  const [semesterFilter, setSemesterFilter] = useState('All');

  const [sortKey, setSortKey] = useState<SortKey>('rollNo');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');

  const [selectedStudent, setSelectedStudent] = useState<StudentRecord | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StudentRecord | null>(null);
  const [formState, setFormState] = useState<StudentFormPayload>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<StudentRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadStudents = useCallback(
    async (signal?: AbortSignal) => {
      if (!token) return;
      setLoading(true);
      setError(null);
      try {
        const list = await studentsApi.list(
          token,
          {
            search: query,
            status: statusFilter,
            semester: semesterFilter,
          },
          signal,
        );
        setStudents(list);
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to load students.');
      } finally {
        setLoading(false);
      }
    },
    [token, query, statusFilter, semesterFilter],
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void loadStudents(controller.signal);
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [loadStudents]);

  useEffect(() => {
    if (!selectedStudent && !modalOpen && !deleteTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (deleteTarget) setDeleteTarget(null);
        else if (modalOpen) setModalOpen(false);
        else if (selectedStudent) setSelectedStudent(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedStudent, modalOpen, deleteTarget]);

  const sortedStudents = useMemo(() => {
    const copy = [...students];
    copy.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'semester') {
        cmp = a.semester - b.semester || a.section.localeCompare(b.section);
      } else if (sortKey === 'rollNo') {
        cmp = a.rollNo.localeCompare(b.rollNo);
      } else if (sortKey === 'name') {
        cmp = a.name.localeCompare(b.name);
      } else {
        cmp = a.enrollmentStatus.localeCompare(b.enrollmentStatus);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [students, sortKey, sortDir]);

  const activeCount = students.filter((s) => s.enrollmentStatus === 'Active').length;
  const reviewCount = students.filter((s) => s.enrollmentStatus === 'Probation Review').length;
  const hasActiveFilters = Boolean(query || statusFilter !== 'All' || semesterFilter !== 'All');

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
    );
  };

  const handleResetFilters = () => {
    setQuery('');
    setStatusFilter('All');
    setSemesterFilter('All');
  };

  const openCreateModal = useCallback(() => {
    setEditing(null);
    setFormState({
      ...EMPTY_FORM,
      advisorName: session?.user.name || '',
    });
    setFormError(null);
    setModalOpen(true);
  }, [session?.user.name]);

  useEffect(() => {
    if (openAddTrigger && openAddTrigger > 0 && canManage) {
      openCreateModal();
    }
  }, [openAddTrigger, canManage, openCreateModal]);

  const openEditModal = (student: StudentRecord) => {
    setEditing(student);
    setFormState({
      rollNo: student.rollNo,
      name: student.name,
      email: student.email,
      department: student.department,
      semester: student.semester,
      section: student.section,
      advisorName: student.advisorName,
      enrollmentStatus: student.enrollmentStatus,
      userId: student.userId || '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setFormError(null);
    setSaving(true);

    const payload: StudentFormPayload = {
      ...formState,
      rollNo: formState.rollNo.trim().toUpperCase(),
      name: formState.name.trim(),
      email: formState.email.trim().toLowerCase(),
      department: formState.department.trim(),
      section: formState.section.trim().toUpperCase(),
      advisorName: formState.advisorName.trim(),
      userId: formState.userId?.trim() ? formState.userId.trim() : null,
    };

    try {
      if (editing) {
        const updated = await studentsApi.update(token, editing.id, payload);
        setBanner(`Updated student ${updated.name} (${updated.rollNo}).`);
        if (selectedStudent?.id === updated.id) {
          setSelectedStudent(updated);
        }
      } else {
        const created = await studentsApi.create(token, payload);
        setBanner(`Created student ${created.name} (${created.rollNo}).`);
      }
      setModalOpen(false);
      void loadStudents();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setFormError(err.message);
      } else {
        setFormError(err instanceof Error ? err.message : 'Unable to save student record.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !token) return;
    setDeleting(true);
    try {
      await studentsApi.remove(token, deleteTarget.id);
      setBanner(`Deleted student ${deleteTarget.name} (${deleteTarget.rollNo}).`);
      if (selectedStudent?.id === deleteTarget.id) {
        setSelectedStudent(null);
      }
      setDeleteTarget(null);
      void loadStudents();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete student record.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Students</h1>
          <p className="mt-1 text-sm text-slate-600">
            {canManage
              ? 'Manage enrolled student records, academic standing, and faculty advisor assignments.'
              : 'Viewing student records linked to your institutional account.'}
          </p>
          {!loading && !error && (
            <p className="mt-2 text-xs font-medium text-slate-500 tabular-nums">
              <span className="font-mono font-semibold text-slate-800">{students.length}</span>{' '}
              Total
              <span aria-hidden="true"> · </span>
              <span className="font-mono font-semibold text-emerald-700">{activeCount}</span> Active
              <span aria-hidden="true"> · </span>
              <span className="font-mono font-semibold text-amber-700">{reviewCount}</span> Review
            </p>
          )}
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openCreateModal}
            className={`inline-flex items-center justify-center gap-2 h-10 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-2xs ${focusRingClass}`}
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Student</span>
          </button>
        )}
      </div>

      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {canManage ? (
          <div className="flex flex-col sm:flex-row flex-1 items-stretch sm:items-center gap-3">
            <div className="relative flex-1 max-w-md">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by name, roll number, or email..."
                aria-label="Search students"
                className="w-full h-10 pl-9 pr-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'All' | EnrollmentStatus)
              }
              aria-label="Filter by status"
              className="h-10 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            >
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Probation Review">Review</option>
            </select>

            <select
              value={semesterFilter}
              onChange={(e) => setSemesterFilter(e.target.value)}
              aria-label="Filter by semester"
              className="h-10 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            >
              <option value="All">All Semesters</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                <option key={sem} value={String(sem)}>
                  Semester {sem}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className={`inline-flex items-center justify-center gap-1.5 h-10 px-3 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer ${focusRingClass}`}
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clear</span>
              </button>
            )}
          </div>
        ) : (
          <p className="text-xs font-medium text-slate-600">
            Student view is restricted to records linked to your User ID.
          </p>
        )}
      </div>

      {banner && (
        <div
          role="status"
          className="flex items-center justify-between gap-4 px-4 py-3 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-xl shadow-xs"
        >
          <span>{banner}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className={`font-semibold text-blue-700 hover:underline shrink-0 cursor-pointer rounded ${focusRingClass}`}
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadStudents()}
            className={`px-3 py-1.5 font-semibold text-red-800 bg-white border border-red-200 rounded-md hover:bg-red-100 shrink-0 cursor-pointer ${focusRingClass}`}
          >
            Retry
          </button>
        </div>
      )}

      {/* Responsive Table */}
      <section className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="px-6 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4 bg-white">
          <p className="text-xs font-medium text-slate-500">
            {loading ? (
              'Loading student records...'
            ) : (
              <>
                Showing{' '}
                <span className="font-mono font-semibold text-slate-800 tabular-nums">
                  {sortedStudents.length}
                </span>{' '}
                record{sortedStudents.length === 1 ? '' : 's'}
              </>
            )}
          </p>
          <span className="text-xs font-medium text-slate-400">
            Student Directory
          </span>
        </div>

        {loading ? (
          <div className="p-6 space-y-3 animate-pulse" aria-busy="true">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="h-11 bg-slate-100 rounded-lg" />
            ))}
          </div>
        ) : sortedStudents.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto">
              <Users className="w-5 h-5 text-slate-400" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-800">
                {canManage ? 'No student records found' : 'No linked student record found'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {canManage
                  ? 'Add a student record or reset your active search filters.'
                  : 'Ask your teacher or admin to link a student record to your email or User ID.'}
              </p>
            </div>
            {canManage && hasActiveFilters ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer ${focusRingClass}`}
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset Filters</span>
              </button>
            ) : (
              canManage && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer ${focusRingClass}`}
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add First Student</span>
                </button>
              )
            )}
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[540px]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-slate-50">
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3.5 px-6 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('rollNo')}
                      className={`inline-flex items-center gap-1.5 hover:text-slate-900 cursor-pointer rounded ${focusRingClass}`}
                    >
                      <span>Roll No</span>
                      {renderSortIcon('rollNo')}
                    </button>
                  </th>
                  <th className="py-3.5 px-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('name')}
                      className={`inline-flex items-center gap-1.5 hover:text-slate-900 cursor-pointer rounded ${focusRingClass}`}
                    >
                      <span>Student Name</span>
                      {renderSortIcon('name')}
                    </button>
                  </th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Department</th>
                  <th className="py-3.5 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('semester')}
                      className={`inline-flex items-center justify-end gap-1.5 hover:text-slate-900 cursor-pointer rounded ${focusRingClass}`}
                    >
                      <span>Sem / Sec</span>
                      {renderSortIcon('semester')}
                    </button>
                  </th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Faculty Advisor</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('enrollmentStatus')}
                      className={`inline-flex items-center gap-1.5 hover:text-slate-900 cursor-pointer rounded ${focusRingClass}`}
                    >
                      <span>Status</span>
                      {renderSortIcon('enrollmentStatus')}
                    </button>
                  </th>
                  <th className="py-3.5 px-6 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {sortedStudents.map((student) => {
                  const isActive = student.enrollmentStatus === 'Active';
                  return (
                    <tr
                      key={student.id}
                      className="hover:bg-slate-50/90 transition-colors"
                    >
                      <td className="py-3.5 px-6 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {student.rollNo}
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => setSelectedStudent(student)}
                          className={`flex items-center gap-3 text-left group cursor-pointer rounded-md ${focusRingClass}`}
                        >
                          <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 text-blue-700 flex items-center justify-center text-xs font-bold shrink-0">
                            {getInitials(student.name)}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                              {student.name}
                            </p>
                            <p className="text-xs text-slate-500">{student.email}</p>
                          </div>
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {student.department}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {student.semester}-{student.section}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {student.advisorName}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {isActive ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md">
                            <CheckCircle2
                              className="w-3.5 h-3.5 text-emerald-600"
                              aria-hidden="true"
                            />
                            <span>Active</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-md">
                            <AlertTriangle
                              className="w-3.5 h-3.5 text-amber-600"
                              aria-hidden="true"
                            />
                            <span>Review</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedStudent(student)}
                            title="View details"
                            aria-label={`View details for ${student.name}`}
                            className={`p-2 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer transition-colors ${focusRingClass}`}
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(student)}
                                title="Edit student"
                                aria-label={`Edit ${student.name}`}
                                className={`p-2 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer transition-colors ${focusRingClass}`}
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(student)}
                                title="Delete student"
                                aria-label={`Delete ${student.name}`}
                                className={`p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg cursor-pointer transition-colors ${focusRingClass}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Slide-over Student Details Drawer */}
      {selectedStudent && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-drawer-title"
        >
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setSelectedStudent(null)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-full max-w-md bg-white border-l border-slate-200 h-full shadow-xl flex flex-col">
            <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-blue-700 text-white flex items-center justify-center text-sm font-bold shrink-0">
                  {getInitials(selectedStudent.name)}
                </div>
                <div className="min-w-0">
                  <h2
                    id="student-drawer-title"
                    className="text-base font-bold text-slate-900 truncate"
                  >
                    {selectedStudent.name}
                  </h2>
                  <p className="text-xs font-mono text-slate-500 truncate">
                    {selectedStudent.rollNo}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                aria-label="Close student details"
                className={`p-2 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer ${focusRingClass}`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="flex items-center justify-between gap-3 p-4 bg-slate-50 border border-slate-200 rounded-xl">
                <div>
                  <p className="text-xs text-slate-500">Enrollment Standing</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {selectedStudent.enrollmentStatus}
                  </p>
                </div>
                {selectedStudent.enrollmentStatus === 'Active' ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    <span>Active</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-md">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                    <span>Review</span>
                  </span>
                )}
              </div>

              <dl className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <dt className="text-slate-500">Institutional Email</dt>
                    <dd className="mt-1 font-medium text-slate-900 break-all">
                      {selectedStudent.email}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Department</dt>
                    <dd className="mt-1 font-medium text-slate-900">
                      {selectedStudent.department}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Semester / Section</dt>
                    <dd className="mt-1 font-mono font-semibold text-slate-900 tabular-nums">
                      Semester {selectedStudent.semester} · Section {selectedStudent.section}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Faculty Advisor</dt>
                    <dd className="mt-1 font-medium text-slate-900">
                      {selectedStudent.advisorName}
                    </dd>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <div>
                    <dt className="text-slate-500">User Account Link</dt>
                    <dd className="mt-1.5">
                      {selectedStudent.userId ? (
                        <div className="space-y-1">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md">
                            <Link2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                            <span>Linked to User Account</span>
                          </span>
                          <p className="font-mono text-[11px] text-slate-500 break-all">
                            User ID: {selectedStudent.userId}
                          </p>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-600 bg-slate-100 border border-slate-200 rounded-md">
                          <Link2Off className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                          <span>Unlinked (no User ID assigned)</span>
                        </span>
                      )}
                    </dd>
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-2">
                    <div>
                      <dt className="text-slate-500">Created</dt>
                      <dd className="mt-1 font-mono text-slate-700 tabular-nums">
                        {formatDateTime(selectedStudent.createdAt)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Last Updated</dt>
                      <dd className="mt-1 font-mono text-slate-700 tabular-nums">
                        {formatDateTime(selectedStudent.updatedAt)}
                      </dd>
                    </div>
                  </div>
                </div>
              </dl>
            </div>

            {canManage && (
              <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(selectedStudent)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer ${focusRingClass}`}
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Delete</span>
                </button>
                <button
                  type="button"
                  onClick={() => openEditModal(selectedStudent)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer ${focusRingClass}`}
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Edit Student</span>
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-modal-title"
        >
          <div className="w-full max-w-xl bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 id="student-modal-title" className="text-lg font-bold text-slate-900">
                  {editing ? 'Edit Student Record' : 'Add New Student'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  All fields are validated before saving to the student directory.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className={`p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer ${focusRingClass}`}
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="p-6 overflow-y-auto space-y-6">
              {formError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg"
                >
                  {formError}
                </div>
              )}

              {/* Academic Identity */}
              <div className="space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Academic Identity
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Roll Number
                    </label>
                    <input
                      type="text"
                      required
                      value={formState.rollNo}
                      onChange={(e) => setFormState({ ...formState, rollNo: e.target.value })}
                      placeholder="e.g., 1CS22CS004"
                      className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={formState.name}
                      onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                      placeholder="Student full name"
                      className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Student Email
                    </label>
                    <input
                      type="email"
                      required
                      value={formState.email}
                      onChange={(e) => setFormState({ ...formState, email: e.target.value })}
                      placeholder="student@edupulse.edu"
                      className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Department
                    </label>
                    <input
                      type="text"
                      required
                      value={formState.department}
                      onChange={(e) => setFormState({ ...formState, department: e.target.value })}
                      className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Semester (1–8)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={8}
                      required
                      value={formState.semester}
                      onChange={(e) =>
                        setFormState({ ...formState, semester: Number(e.target.value) })
                      }
                      className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Section
                    </label>
                    <input
                      type="text"
                      maxLength={4}
                      required
                      value={formState.section}
                      onChange={(e) =>
                        setFormState({ ...formState, section: e.target.value.toUpperCase() })
                      }
                      className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>
              </div>

              {/* Advisor & Linking */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Advisor &amp; Account Linking
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Faculty Advisor
                    </label>
                    <input
                      type="text"
                      required
                      value={formState.advisorName}
                      onChange={(e) =>
                        setFormState({ ...formState, advisorName: e.target.value })
                      }
                      className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Enrollment Status
                    </label>
                    <select
                      value={formState.enrollmentStatus}
                      onChange={(e) =>
                        setFormState({
                          ...formState,
                          enrollmentStatus: e.target.value as EnrollmentStatus,
                        })
                      }
                      className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      <option value="Active">Active</option>
                      <option value="Probation Review">Probation Review</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Linked User ID (Optional — auto-links by matching student email if blank)
                    </label>
                    <input
                      type="text"
                      value={formState.userId || ''}
                      onChange={(e) => setFormState({ ...formState, userId: e.target.value })}
                      placeholder="User Account ID (auto-linked by email if blank)"
                      className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className={`px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer ${focusRingClass}`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className={`px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-60 ${focusRingClass}`}
                >
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-dialog-title"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 shadow-xl space-y-4">
            <h2 id="delete-dialog-title" className="text-base font-bold text-slate-900">
              Delete Student Record?
            </h2>
            <p className="text-sm text-slate-600">
              Are you sure you want to delete{' '}
              <span className="font-semibold text-slate-900">{deleteTarget.name}</span> (
              <span className="font-mono">{deleteTarget.rollNo}</span>) from the directory?
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className={`px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer ${focusRingClass}`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className={`px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer disabled:opacity-60 ${focusRingClass}`}
              >
                {deleting ? 'Deleting...' : 'Delete Record'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
