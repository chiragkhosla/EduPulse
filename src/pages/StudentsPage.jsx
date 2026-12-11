import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  Eye,
  Link2,
  Link2Off,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Users,
  X
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { ApiClientError, studentsApi } from "../services/apiClient";

const focusRingClass =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1";

const EMPTY_FORM = {
  rollNo: "",
  name: "",
  email: "",
  department: "B.E. CSE",
  semester: 6,
  section: "A",
  advisorName: "",
  enrollmentStatus: "Active",
  ouladId: "",
  attendancePercentage: null,
  userId: ""
};

function getInitials(name) {
  const parts = name.trim().split(/\s+/);
  return parts.slice(0, 2).map((p) => p[0]?.toUpperCase() || "").join("") || "ST";
}

function formatDateTime(iso) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

function getRiskIndicator(category) {
  if (category === "high") return { dot: "bg-red-600", text: "text-red-700" };
  if (category === "medium") return { dot: "bg-amber-500", text: "text-amber-700" };
  if (category === "low") return { dot: "bg-emerald-600", text: "text-emerald-700" };
  return { dot: "bg-slate-300", text: "text-slate-500" };
}

function StudentsPage({ openAddTrigger, onOpenProfile }) {
  const { session } = useAuth();
  const token = session?.accessToken || "";
  const role = session?.user.role || "student";
  const canManage = role === "teacher" || role === "admin";

  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [banner, setBanner] = useState(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [semesterFilter, setSemesterFilter] = useState("All");
  const [riskFilter, setRiskFilter] = useState("all");
  const [priorityOnly, setPriorityOnly] = useState(false);
  const [monitoredOnly, setMonitoredOnly] = useState(false);
  const [sortKey, setSortKey] = useState("rollNo");
  const [sortDir, setSortDir] = useState("asc");
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [formState, setFormState] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadStudents = useCallback(
    async (signal) => {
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
            riskCategory: riskFilter !== "all" ? riskFilter : undefined,
            priority: priorityOnly || undefined,
            monitored: monitoredOnly || undefined
          },
          signal
        );
        setStudents(list);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Unable to load students.");
      } finally {
        setLoading(false);
      }
    },
    [token, query, statusFilter, semesterFilter, riskFilter, priorityOnly, monitoredOnly]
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
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        if (deleteTarget) setDeleteTarget(null);
        else if (modalOpen) setModalOpen(false);
        else if (selectedStudent) setSelectedStudent(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedStudent, modalOpen, deleteTarget]);

  const sortedStudents = useMemo(() => {
    const copy = [...students];
    copy.sort((a, b) => {
      let cmp = 0;
      if (sortKey === "semester") {
        cmp = a.semester - b.semester || a.section.localeCompare(b.section);
      } else if (sortKey === "rollNo") {
        cmp = a.rollNo.localeCompare(b.rollNo);
      } else if (sortKey === "name") {
        cmp = a.name.localeCompare(b.name);
      } else if (sortKey === "risk") {
        const ra = a.riskSummary?.currentRiskPct ?? -1;
        const rb = b.riskSummary?.currentRiskPct ?? -1;
        cmp = ra - rb;
      } else {
        cmp = a.enrollmentStatus.localeCompare(b.enrollmentStatus);
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
    return copy;
  }, [students, sortKey, sortDir]);

  const activeCount = students.filter((s) => s.enrollmentStatus === "Active").length;
  const reviewCount = students.filter((s) => s.enrollmentStatus === "Probation Review").length;
  const highRiskCount = students.filter((s) => s.riskSummary?.riskCategory === "high").length;

  const hasActiveFilters = Boolean(
    query ||
      statusFilter !== "All" ||
      semesterFilter !== "All" ||
      riskFilter !== "all" ||
      priorityOnly ||
      monitoredOnly
  );

  const handleSort = (key) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "risk" ? "desc" : "asc");
    }
  };

  const renderSortIcon = (key) => {
    if (sortKey !== key) {
      return <ArrowUpDown className="w-3 h-3 text-slate-300" aria-hidden="true" />;
    }
    return sortDir === "asc" ? (
      <ArrowUp className="w-3 h-3 text-slate-900" aria-hidden="true" />
    ) : (
      <ArrowDown className="w-3 h-3 text-slate-900" aria-hidden="true" />
    );
  };

  const handleResetFilters = () => {
    setQuery("");
    setStatusFilter("All");
    setSemesterFilter("All");
    setRiskFilter("all");
    setPriorityOnly(false);
    setMonitoredOnly(false);
  };

  const openCreateModal = useCallback(() => {
    setEditing(null);
    setFormState({
      ...EMPTY_FORM,
      advisorName: session?.user.name || ""
    });
    setFormError(null);
    setModalOpen(true);
  }, [session?.user.name]);

  useEffect(() => {
    if (openAddTrigger && openAddTrigger > 0 && canManage) {
      openCreateModal();
    }
  }, [openAddTrigger, canManage, openCreateModal]);

  const openEditModal = (student) => {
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
      ouladId: student.ouladId || "",
      attendancePercentage:
        student.attendancePercentage !== undefined ? student.attendancePercentage : null,
      userId: student.userId || ""
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    if (!token) return;
    setFormError(null);
    setSaving(true);
    const payload = {
      ...formState,
      rollNo: formState.rollNo.trim().toUpperCase(),
      name: formState.name.trim(),
      email: formState.email.trim().toLowerCase(),
      department: formState.department.trim(),
      section: formState.section.trim().toUpperCase(),
      advisorName: formState.advisorName.trim(),
      ouladId: formState.ouladId?.trim() ? formState.ouladId.trim() : null,
      attendancePercentage:
        formState.attendancePercentage !== null && formState.attendancePercentage !== undefined
          ? Number(formState.attendancePercentage)
          : null,
      userId: formState.userId?.trim() ? formState.userId.trim() : null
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
        setFormError(err instanceof Error ? err.message : "Unable to save student record.");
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
      setError(err instanceof Error ? err.message : "Unable to delete student record.");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const filterSelectClass = `h-8 px-2.5 text-xs text-slate-700 bg-white border border-slate-200 rounded-md hover:border-slate-300 transition-colors ${focusRingClass}`;
  const inputClass =
    "w-full h-9 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-md transition-colors focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900";

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Student Directory
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-slate-500">
            <span>
              {canManage
                ? "Enrolled student records, risk tiers, and advisor assignments"
                : "Records linked to your institutional account"}
            </span>
            {!loading && !error && (
              <span className="text-xs text-slate-400 tabular-nums">
                · <strong className="font-mono font-medium text-slate-700">{students.length}</strong> total
                {" · "}
                <strong className="font-mono font-medium text-slate-700">{activeCount}</strong> active
                {" · "}
                <strong className="font-mono font-medium text-amber-700">{reviewCount}</strong> review
                {" · "}
                <strong className="font-mono font-medium text-red-700">{highRiskCount}</strong> high risk
              </span>
            )}
          </div>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openCreateModal}
            className={`inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${focusRingClass}`}
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Student</span>
          </button>
        )}
      </div>

      {banner && (
        <div
          role="status"
          className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg"
        >
          <span>{banner}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className={`text-slate-500 hover:text-slate-900 shrink-0 cursor-pointer ${focusRingClass}`}
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-red-50/80 border border-red-200 rounded-lg text-xs text-red-800"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadStudents()}
            className={`px-2.5 py-1 font-medium text-red-800 bg-white border border-red-200 rounded hover:bg-red-50 shrink-0 cursor-pointer ${focusRingClass}`}
          >
            Retry
          </button>
        </div>
      )}

      {/* Unified Directory Panel (Search + Filters + Data Grid) */}
      <section className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
        {/* Integrated Toolbar */}
        <div className="px-4 py-3 border-b border-slate-200/80 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {canManage ? (
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search name, roll no, or email..."
                  aria-label="Search students"
                  className="w-full h-8 pl-8 pr-3 text-xs text-slate-900 bg-white border border-slate-200 rounded-md placeholder:text-slate-400 transition-colors focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by status"
                className={filterSelectClass}
              >
                <option value="All">All Standings</option>
                <option value="Active">Active</option>
                <option value="Probation Review">Probation Review</option>
              </select>

              <select
                value={riskFilter}
                onChange={(e) => setRiskFilter(e.target.value)}
                aria-label="Filter by risk level"
                className={filterSelectClass}
              >
                <option value="all">All Risk Tiers</option>
                <option value="high">High Risk</option>
                <option value="medium">Medium Risk</option>
                <option value="low">Low Risk</option>
                <option value="unassessed">Not Assessed</option>
              </select>

              <select
                value={semesterFilter}
                onChange={(e) => setSemesterFilter(e.target.value)}
                aria-label="Filter by semester"
                className={filterSelectClass}
              >
                <option value="All">All Semesters</option>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                  <option key={sem} value={String(sem)}>
                    Semester {sem}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setPriorityOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium border rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${focusRingClass} ${
                  priorityOnly
                    ? "text-amber-800 bg-amber-50 border-amber-300"
                    : "text-slate-600 bg-white border-slate-200 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <Star
                  className={`w-3.5 h-3.5 ${priorityOnly ? "fill-amber-400 text-amber-500" : "text-slate-400"}`}
                  aria-hidden="true"
                />
                <span>Priority</span>
              </button>

              <button
                type="button"
                onClick={() => setMonitoredOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium border rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${focusRingClass} ${
                  monitoredOnly
                    ? "text-blue-800 bg-blue-50 border-blue-200"
                    : "text-slate-600 bg-white border-slate-200 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Watchlist</span>
              </button>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className={`inline-flex items-center gap-1 h-8 px-2 text-xs font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md whitespace-nowrap shrink-0 cursor-pointer ${focusRingClass}`}
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              Student view is restricted to records linked to your User ID.
            </p>
          )}

          <p className="text-xs text-slate-400 font-mono tabular-nums shrink-0">
            {loading ? "Loading..." : `${sortedStudents.length} record${sortedStudents.length === 1 ? "" : "s"}`}
          </p>
        </div>

        {/* Table Content */}
        {loading ? (
          <div className="p-5 space-y-2.5 animate-pulse" aria-busy="true">
            {[1, 2, 3, 4, 5].map((row) => (
              <div key={row} className="h-10 bg-slate-100 rounded" />
            ))}
          </div>
        ) : sortedStudents.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-3">
            <Users className="w-6 h-6 text-slate-300 mx-auto" aria-hidden="true" />
            <div>
              <p className="text-sm font-medium text-slate-800">
                {canManage ? "No student records found" : "No linked student record found"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {canManage
                  ? "Add a student record or adjust your active search filters."
                  : "Ask your teacher or admin to link a student record to your email or User ID."}
              </p>
            </div>
            {canManage && hasActiveFilters ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer ${focusRingClass}`}
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset Filters</span>
              </button>
            ) : (
              canManage && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer ${focusRingClass}`}
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add First Student</span>
                </button>
              )
            )}
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[580px]">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-xs border-b border-slate-200/90 text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="py-2.5 px-5 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort("rollNo")}
                      className={`inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer rounded ${focusRingClass}`}
                    >
                      <span>Roll No</span>
                      {renderSortIcon("rollNo")}
                    </button>
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort("name")}
                      className={`inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer rounded ${focusRingClass}`}
                    >
                      <span>Student</span>
                      {renderSortIcon("name")}
                    </button>
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Department</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort("semester")}
                      className={`inline-flex items-center justify-end gap-1 hover:text-slate-900 cursor-pointer rounded ${focusRingClass}`}
                    >
                      <span>Sem / Sec</span>
                      {renderSortIcon("semester")}
                    </button>
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Advisor</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort("risk")}
                      className={`inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer rounded ${focusRingClass}`}
                    >
                      <span>Risk Level</span>
                      {renderSortIcon("risk")}
                    </button>
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort("enrollmentStatus")}
                      className={`inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer rounded ${focusRingClass}`}
                    >
                      <span>Standing</span>
                      {renderSortIcon("enrollmentStatus")}
                    </button>
                  </th>
                  <th className="py-2.5 px-5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedStudents.map((student) => {
                  const isActive = student.enrollmentStatus === "Active";
                  const riskStyle = getRiskIndicator(student.riskSummary?.riskCategory);

                  return (
                    <tr
                      key={student.id}
                      className="group hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-2.5 px-5 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        <div>{student.rollNo}</div>
                        {student.ouladId && (
                          <div className="text-[10px] text-slate-400">#{student.ouladId}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenProfile ? onOpenProfile(student.id) : setSelectedStudent(student)
                          }
                          className={`text-left group/name cursor-pointer rounded ${focusRingClass}`}
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="font-medium text-slate-900 group-hover/name:text-blue-700 transition-colors">
                              {student.name}
                            </span>
                            {student.isPriority && (
                              <Star
                                className="w-3.5 h-3.5 fill-amber-400 text-amber-500 shrink-0"
                                aria-label="Priority student"
                              />
                            )}
                            {student.isMonitored && (
                              <Eye
                                className="w-3.5 h-3.5 text-slate-400 shrink-0"
                                aria-label="On watchlist"
                              />
                            )}
                          </div>
                          <p className="text-xs text-slate-500">
                            {student.email}
                            {student.attendancePercentage !== null &&
                            student.attendancePercentage !== undefined
                              ? ` · Att ${student.attendancePercentage}%`
                              : ""}
                          </p>
                        </button>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600 whitespace-nowrap">
                        {student.department}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {student.semester}-{student.section}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600 whitespace-nowrap">
                        {student.advisorName}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium tabular-nums ${riskStyle.text}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${riskStyle.dot}`} />
                          <span>{student.riskSummary?.riskCategoryLabel || "Not Assessed"}</span>
                          {student.riskSummary?.currentRiskPct !== null &&
                            student.riskSummary?.currentRiskPct !== undefined && (
                              <span className="font-mono text-slate-500">
                                {student.riskSummary.currentRiskPct.toFixed(1)}%
                              </span>
                            )}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-xs">
                        {isActive ? (
                          <span className="text-slate-700 font-medium">Active</span>
                        ) : (
                          <span className="text-amber-700 font-medium">Probation Review</span>
                        )}
                      </td>
                      <td className="py-2.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-0.5">
                          {onOpenProfile && (
                            <button
                              type="button"
                              onClick={() => onOpenProfile(student.id)}
                              className={`inline-flex items-center gap-0.5 px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-md cursor-pointer transition-colors mr-1 ${focusRingClass}`}
                            >
                              <span>Profile</span>
                              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedStudent(student)}
                            title="Quick summary"
                            aria-label={`Quick summary for ${student.name}`}
                            className={`p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer transition-colors ${focusRingClass}`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(student)}
                                title="Edit student"
                                aria-label={`Edit ${student.name}`}
                                className={`p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer transition-colors ${focusRingClass}`}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(student)}
                                title="Delete student"
                                aria-label={`Delete ${student.name}`}
                                className={`p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer transition-colors ${focusRingClass}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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

      {/* Slide-over Student Quick Summary Drawer */}
      {selectedStudent && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-drawer-title"
        >
          <div
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px]"
            onClick={() => setSelectedStudent(null)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-full max-w-md bg-white border-l border-slate-200 h-full shadow-xl flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-full bg-slate-900 text-white flex items-center justify-center text-xs font-semibold shrink-0">
                  {getInitials(selectedStudent.name)}
                </div>
                <div className="min-w-0">
                  <h2
                    id="student-drawer-title"
                    className="text-base font-semibold text-slate-900 truncate"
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
                className={`p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md cursor-pointer ${focusRingClass}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 divide-y divide-slate-100">
              {/* Risk & Standing Strip */}
              <div className="pb-5 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[11px] font-medium text-slate-500">Latest Risk Tier</p>
                  <div className="mt-1">
                    {(() => {
                      const rs = getRiskIndicator(selectedStudent.riskSummary?.riskCategory);
                      return (
                        <span
                          className={`inline-flex items-center gap-1.5 text-sm font-semibold tabular-nums ${rs.text}`}
                        >
                          <span className={`w-2 h-2 rounded-full ${rs.dot}`} />
                          <span>
                            {selectedStudent.riskSummary?.riskCategoryLabel || "Not Assessed"}
                          </span>
                          {selectedStudent.riskSummary?.currentRiskPct !== null &&
                            selectedStudent.riskSummary?.currentRiskPct !== undefined && (
                              <span className="font-mono text-xs text-slate-500">
                                {selectedStudent.riskSummary.currentRiskPct.toFixed(1)}%
                              </span>
                            )}
                        </span>
                      );
                    })()}
                  </div>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-slate-500">Enrollment Standing</p>
                  <p
                    className={`mt-1 text-sm font-semibold ${
                      selectedStudent.enrollmentStatus === "Active"
                        ? "text-emerald-700"
                        : "text-amber-700"
                    }`}
                  >
                    {selectedStudent.enrollmentStatus}
                  </p>
                </div>
              </div>

              <dl className="py-5 grid grid-cols-2 gap-x-4 gap-y-4 text-xs">
                <div className="col-span-2">
                  <dt className="text-slate-500">Institutional Email</dt>
                  <dd className="mt-0.5 font-medium text-slate-900 break-all">
                    {selectedStudent.email}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Department</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {selectedStudent.department}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Semester / Section</dt>
                  <dd className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums">
                    Sem {selectedStudent.semester} · Sec {selectedStudent.section}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Faculty Advisor</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {selectedStudent.advisorName}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">OULAD ID</dt>
                  <dd className="mt-0.5 font-mono text-slate-900">
                    {selectedStudent.ouladId || "—"}
                  </dd>
                </div>
              </dl>

              <dl className="py-5 space-y-4 text-xs">
                <div>
                  <dt className="text-slate-500">User Account Link</dt>
                  <dd className="mt-1">
                    {selectedStudent.userId ? (
                      <div className="space-y-0.5">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                          <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Linked to user account
                        </span>
                        <p className="font-mono text-[11px] text-slate-500 break-all">
                          {selectedStudent.userId}
                        </p>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                        <Link2Off className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                        Unlinked (no User ID assigned)
                      </span>
                    )}
                  </dd>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <dt className="text-slate-500">Created</dt>
                    <dd className="mt-0.5 font-mono text-slate-700 tabular-nums">
                      {formatDateTime(selectedStudent.createdAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Last Updated</dt>
                    <dd className="mt-0.5 font-mono text-slate-700 tabular-nums">
                      {formatDateTime(selectedStudent.updatedAt)}
                    </dd>
                  </div>
                </div>
              </dl>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
              {onOpenProfile ? (
                <button
                  type="button"
                  onClick={() => {
                    const id = selectedStudent.id;
                    setSelectedStudent(null);
                    onOpenProfile(id);
                  }}
                  className={`inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline cursor-pointer ${focusRingClass}`}
                >
                  <span>Full Profile</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              ) : (
                <span />
              )}

              {canManage && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(selectedStudent)}
                    className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-red-700 bg-white border border-slate-200 rounded-md hover:bg-red-50 hover:border-red-200 cursor-pointer ${focusRingClass}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(selectedStudent)}
                    className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer ${focusRingClass}`}
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-modal-title"
        >
          <div className="w-full max-w-xl bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 id="student-modal-title" className="text-base font-semibold text-slate-900">
                  {editing ? "Edit Student Record" : "Add New Student"}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  All fields are validated before saving to the student directory.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className={`p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md cursor-pointer ${focusRingClass}`}
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="p-6 overflow-y-auto space-y-5">
              {formError && (
                <div
                  role="alert"
                  className="px-3 py-2.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md"
                >
                  {formError}
                </div>
              )}

              <div className="space-y-3">
                <p className="text-xs font-medium text-slate-500">Academic Identity</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                      className={`${inputClass} font-mono`}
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
                      className={inputClass}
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
                      className={inputClass}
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
                      className={inputClass}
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
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Section</label>
                    <input
                      type="text"
                      maxLength={4}
                      required
                      value={formState.section}
                      onChange={(e) =>
                        setFormState({ ...formState, section: e.target.value.toUpperCase() })
                      }
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 space-y-3">
                <p className="text-xs font-medium text-slate-500">Advisor &amp; Account Linking</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Faculty Advisor
                    </label>
                    <input
                      type="text"
                      required
                      value={formState.advisorName}
                      onChange={(e) => setFormState({ ...formState, advisorName: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Enrollment Status
                    </label>
                    <select
                      value={formState.enrollmentStatus}
                      onChange={(e) =>
                        setFormState({ ...formState, enrollmentStatus: e.target.value })
                      }
                      className={inputClass}
                    >
                      <option value="Active">Active</option>
                      <option value="Probation Review">Probation Review</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      OULAD Student ID (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={32}
                      value={formState.ouladId || ""}
                      onChange={(e) => setFormState({ ...formState, ouladId: e.target.value })}
                      placeholder="e.g. 58400"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Direct Attendance % (0–100)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.1}
                      value={
                        formState.attendancePercentage !== null &&
                        formState.attendancePercentage !== undefined
                          ? formState.attendancePercentage
                          : ""
                      }
                      onChange={(e) =>
                        setFormState({
                          ...formState,
                          attendancePercentage: e.target.value === "" ? null : Number(e.target.value)
                        })
                      }
                      placeholder="e.g. 82.5"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Linked User ID (Optional — auto-links by email if blank)
                    </label>
                    <input
                      type="text"
                      value={formState.userId || ""}
                      onChange={(e) => setFormState({ ...formState, userId: e.target.value })}
                      placeholder="User Account ID"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className={`h-9 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer ${focusRingClass}`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className={`h-9 px-4 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer disabled:opacity-60 ${focusRingClass}`}
                >
                  {saving ? "Saving..." : editing ? "Save Changes" : "Create Student"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-dialog-title"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-xl p-6 space-y-4">
            <div>
              <h2 id="delete-dialog-title" className="text-base font-semibold text-slate-900">
                Delete Student Record
              </h2>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                Are you sure you want to permanently remove{" "}
                <span className="font-semibold text-slate-900">{deleteTarget.name}</span> (
                <span className="font-mono">{deleteTarget.rollNo}</span>)? This action cannot be
                undone.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className={`h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer ${focusRingClass}`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={deleting}
                className={`h-8 px-3.5 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-md cursor-pointer disabled:opacity-60 ${focusRingClass}`}
              >
                {deleting ? "Deleting..." : "Delete Student"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export { StudentsPage };
