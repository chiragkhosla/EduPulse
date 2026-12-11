import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Link2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  UserCheck,
  X
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { interventionsApi, studentsApi } from "../services/apiClient";

const focusRingClass =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1";

const CATEGORY_LABELS = {
  assessment: "Assessment Support",
  attendance: "Attendance Follow-Up",
  engagement: "VLE Engagement",
  study_plan: "Study Plan",
  counseling: "Advising / Counseling",
  other: "Other"
};

const STATUS_TABS = [
  { id: "all", label: "All Tasks" },
  { id: "pending", label: "Pending" },
  { id: "in_progress", label: "In Progress" },
  { id: "completed", label: "Completed" }
];

function formatDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, { dateStyle: "medium" });
}

function isOverdue(inv) {
  if (inv.status === "completed" || !inv.deadline) return false;
  return new Date(inv.deadline).getTime() < Date.now();
}

function renderOutcomeIndicator(status) {
  if (status === "improved") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
        <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Improved</span>
      </span>
    );
  }
  if (status === "declined") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
        <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Declined</span>
      </span>
    );
  }
  if (status === "no_change") {
    return <span className="text-xs font-medium text-slate-500">No Change</span>;
  }
  return <span className="text-xs text-slate-400">Awaiting Outcome</span>;
}

function InterventionsPage({ onNavigate }) {
  const { session } = useAuth();
  const token = session?.accessToken || "";
  const role = session?.user.role || "student";
  const canManage = role === "teacher" || role === "admin";

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [banner, setBanner] = useState(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const [createOpen, setCreateOpen] = useState(false);
  const [students, setStudents] = useState([]);
  const [createForm, setCreateForm] = useState({
    studentId: "",
    studentName: "",
    title: "",
    description: "",
    category: "assessment",
    deadline: "",
    followUpDate: ""
  });
  const [creating, setCreating] = useState(false);

  const [outcomeTarget, setOutcomeTarget] = useState(null);
  const [outcomeForm, setOutcomeForm] = useState({
    status: "completed",
    riskPct: "",
    avgScore: "",
    attendancePct: "",
    totalClicks: "",
    improvementStatus: "auto",
    outcomeNotes: ""
  });
  const [savingOutcome, setSavingOutcome] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingInv, setDeletingInv] = useState(false);

  const loadInterventions = useCallback(
    async (signal) => {
      if (!token) return;
      setLoading(true);
      setError(null);
      try {
        const res = await interventionsApi.list(
          token,
          { status: statusFilter, category: categoryFilter, search },
          signal
        );
        setData(res);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Unable to load interventions.");
      } finally {
        setLoading(false);
      }
    },
    [token, statusFilter, categoryFilter, search]
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void loadInterventions(controller.signal);
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [loadInterventions]);

  const openCreateModal = async () => {
    setCreateOpen(true);
    if (!token || students.length > 0) return;
    try {
      const list = await studentsApi.list(token);
      setStudents(list);
    } catch {
      // keep empty list on fallback
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!token) return;
    setCreating(true);
    setError(null);
    try {
      await interventionsApi.create(token, {
        studentId: createForm.studentId || undefined,
        studentName: createForm.studentName || undefined,
        title: createForm.title.trim(),
        description: createForm.description.trim(),
        category: createForm.category,
        deadline: createForm.deadline || null,
        followUpDate: createForm.followUpDate || null
      });
      setCreateOpen(false);
      setCreateForm({
        studentId: "",
        studentName: "",
        title: "",
        description: "",
        category: "assessment",
        deadline: "",
        followUpDate: ""
      });
      setBanner("Intervention assigned and baseline student metrics captured.");
      await loadInterventions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create intervention.");
    } finally {
      setCreating(false);
    }
  };

  const openOutcomeModal = (inv) => {
    setOutcomeTarget(inv);
    setOutcomeForm({
      status: inv.status === "pending" ? "completed" : inv.status,
      riskPct:
        inv.outcomeMetrics.riskProbability !== null
          ? String(Math.round(inv.outcomeMetrics.riskProbability * 1000) / 10)
          : "",
      avgScore: inv.outcomeMetrics.avgScore !== null ? String(inv.outcomeMetrics.avgScore) : "",
      attendancePct:
        inv.outcomeMetrics.attendancePct !== null ? String(inv.outcomeMetrics.attendancePct) : "",
      totalClicks:
        inv.outcomeMetrics.totalClicks !== null ? String(inv.outcomeMetrics.totalClicks) : "",
      improvementStatus: inv.improvementStatus === "pending" ? "auto" : inv.improvementStatus,
      outcomeNotes: inv.outcomeNotes || ""
    });
  };

  const handleSaveOutcome = async (e) => {
    e.preventDefault();
    if (!token || !outcomeTarget) return;
    setSavingOutcome(true);
    setError(null);
    try {
      const payload = {
        status: outcomeForm.status,
        outcomeNotes: outcomeForm.outcomeNotes.trim()
      };
      if (outcomeForm.improvementStatus !== "auto") {
        payload.improvementStatus = outcomeForm.improvementStatus;
      }
      const hasAnyMetric =
        outcomeForm.riskPct.trim() !== "" ||
        outcomeForm.avgScore.trim() !== "" ||
        outcomeForm.attendancePct.trim() !== "" ||
        outcomeForm.totalClicks.trim() !== "";
      if (hasAnyMetric) {
        payload.outcomeMetrics = {
          riskProbability:
            outcomeForm.riskPct.trim() !== ""
              ? Math.max(0, Math.min(1, Number(outcomeForm.riskPct) / 100))
              : null,
          avgScore: outcomeForm.avgScore.trim() !== "" ? Number(outcomeForm.avgScore) : null,
          attendancePct:
            outcomeForm.attendancePct.trim() !== "" ? Number(outcomeForm.attendancePct) : null,
          totalClicks:
            outcomeForm.totalClicks.trim() !== "" ? Number(outcomeForm.totalClicks) : null
        };
      }
      await interventionsApi.update(token, outcomeTarget.id, payload);
      setOutcomeTarget(null);
      setBanner("Follow-up outcome metrics and intervention progress saved.");
      await loadInterventions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save intervention outcome.");
    } finally {
      setSavingOutcome(false);
    }
  };

  const handleQuickStatus = async (id, status) => {
    if (!token) return;
    try {
      await interventionsApi.update(token, id, { status });
      await loadInterventions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update status.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!token || !deleteTarget) return;
    setDeletingInv(true);
    try {
      await interventionsApi.remove(token, deleteTarget.id);
      setBanner(`Deleted intervention "${deleteTarget.title}".`);
      setDeleteTarget(null);
      await loadInterventions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete intervention.");
      setDeleteTarget(null);
    } finally {
      setDeletingInv(false);
    }
  };

  const items = data?.items || [];
  const counts = data?.counts || {
    total: 0,
    pending: 0,
    inProgress: 0,
    completed: 0,
    improved: 0,
    overdue: 0
  };

  const inputClass =
    "w-full h-9 px-3 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900";

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Interventions</h1>
          <p className="mt-0.5 text-[13px] text-slate-500">
            Assign support tasks, track follow-up deadlines, and measure before-and-after progress.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadInterventions()}
            disabled={loading}
            aria-label="Refresh interventions"
            className={`inline-flex items-center justify-center h-8 px-2.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer disabled:opacity-50 ${focusRingClass}`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          </button>

          {canManage && (
            <button
              type="button"
              onClick={() => void openCreateModal()}
              className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap cursor-pointer ${focusRingClass}`}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Assign Intervention</span>
            </button>
          )}
        </div>
      </div>

      {/* Unified Horizontal Summary Strip */}
      <section className="bg-white border border-slate-200/90 rounded-lg grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80">
        <div className="px-5 py-3.5">
          <p className="text-xs text-slate-500">Pending</p>
          <p className="mt-1 text-xl font-semibold font-mono text-amber-700 tabular-nums">
            {counts.pending}
          </p>
        </div>
        <div className="px-5 py-3.5">
          <p className="text-xs text-slate-500">In Progress</p>
          <p className="mt-1 text-xl font-semibold font-mono text-blue-700 tabular-nums">
            {counts.inProgress}
          </p>
        </div>
        <div className="px-5 py-3.5">
          <p className="text-xs text-slate-500">Completed</p>
          <p className="mt-1 text-xl font-semibold font-mono text-slate-900 tabular-nums">
            {counts.completed}
          </p>
        </div>
        <div className="px-5 py-3.5">
          <p className="text-xs text-slate-500">Measured Improvement</p>
          <p className="mt-1 text-xl font-semibold font-mono text-emerald-700 tabular-nums">
            {counts.improved}
          </p>
        </div>
        <div className="px-5 py-3.5">
          <p className="text-xs text-slate-500">Overdue</p>
          <p className="mt-1 text-xl font-semibold font-mono text-red-700 tabular-nums">
            {counts.overdue}
          </p>
        </div>
      </section>

      {banner && (
        <div
          role="status"
          className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg"
        >
          <span>{banner}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 px-4 py-3 text-xs text-red-800 bg-red-50/80 border border-red-200 rounded-lg"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Structured Task-Management Container */}
      <section className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
        {/* Status Tabs + Inline Search & Category Toolbar */}
        <div className="px-5 pt-3 border-b border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            {STATUS_TABS.map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`pb-3 text-xs font-medium border-b-2 -mb-px transition-colors whitespace-nowrap cursor-pointer ${focusRingClass} ${
                    active
                      ? "border-slate-900 text-slate-900"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 pb-3">
            <div className="relative flex-1 sm:w-60">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student or task..."
                aria-label="Search interventions"
                className="w-full h-8 pl-8 pr-3 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className={`h-8 px-2.5 text-xs text-slate-700 bg-white border border-slate-200 rounded-md ${focusRingClass}`}
            >
              <option value="all">All Categories</option>
              {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Task List */}
        {loading ? (
          <div className="p-5 space-y-3 animate-pulse">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-24 bg-slate-100 rounded" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-2">
            <ClipboardList className="w-6 h-6 text-slate-300 mx-auto" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-800">No interventions found</p>
            <p className="text-xs text-slate-500">
              {canManage
                ? "Assign a support task to track deadlines and before-vs-after student progress."
                : "No interventions are currently assigned to your student record."}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200/80">
            {items.map((inv) => {
              const overdue = isOverdue(inv);
              const baseRiskPct =
                inv.baselineMetrics.riskProbability !== null
                  ? Math.round(inv.baselineMetrics.riskProbability * 1000) / 10
                  : null;
              const outRiskPct =
                inv.outcomeMetrics.riskProbability !== null
                  ? Math.round(inv.outcomeMetrics.riskProbability * 1000) / 10
                  : null;
              const riskDelta =
                baseRiskPct !== null && outRiskPct !== null
                  ? Math.round((outRiskPct - baseRiskPct) * 10) / 10
                  : null;
              const scoreDelta =
                inv.baselineMetrics.avgScore !== null && inv.outcomeMetrics.avgScore !== null
                  ? Math.round((inv.outcomeMetrics.avgScore - inv.baselineMetrics.avgScore) * 10) / 10
                  : null;

              return (
                <li
                  key={inv.id}
                  className="px-5 py-4 hover:bg-slate-50/40 transition-colors space-y-3"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        {inv.studentId ? (
                          <button
                            type="button"
                            onClick={() =>
                              onNavigate("student-profile", { studentId: inv.studentId })
                            }
                            className="text-[13px] font-semibold text-blue-700 hover:underline cursor-pointer"
                          >
                            {inv.studentName}
                          </button>
                        ) : (
                          <span className="text-[13px] font-semibold text-slate-900">
                            {inv.studentName}
                          </span>
                        )}
                        <span className="text-slate-300">/</span>
                        <span className="text-[13px] font-medium text-slate-900">{inv.title}</span>
                      </div>

                      {inv.description && (
                        <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
                          {inv.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 pt-0.5">
                        <span className="font-medium text-slate-600">
                          {CATEGORY_LABELS[inv.category]}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span
                          className={`inline-flex items-center gap-1 font-mono tabular-nums ${
                            overdue ? "text-red-700 font-semibold" : "text-slate-500"
                          }`}
                        >
                          {overdue ? (
                            <Clock className="w-3 h-3" aria-hidden="true" />
                          ) : (
                            <Calendar className="w-3 h-3 text-slate-400" aria-hidden="true" />
                          )}
                          Due {formatDate(inv.deadline)}
                          {overdue ? " (Overdue)" : ""}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono tabular-nums">
                          Follow-up {formatDate(inv.followUpDate)}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span>By {inv.assignedByName}</span>
                        {inv.alertId && (
                          <>
                            <span className="text-slate-300">·</span>
                            <span className="inline-flex items-center gap-1 text-blue-700 font-medium">
                              <Link2 className="w-3 h-3" aria-hidden="true" />
                              Linked to Alert
                            </span>
                          </>
                        )}
                        <span className="text-slate-300">·</span>
                        {renderOutcomeIndicator(inv.improvementStatus)}
                      </div>
                    </div>

                    {canManage && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          value={inv.status}
                          onChange={(e) => void handleQuickStatus(inv.id, e.target.value)}
                          aria-label={`Change status for ${inv.title}`}
                          className={`h-8 px-2.5 text-xs font-medium bg-white border border-slate-200 rounded-md hover:border-slate-300 ${focusRingClass}`}
                        >
                          <option value="pending">Pending</option>
                          <option value="in_progress">In Progress</option>
                          <option value="completed">Completed</option>
                        </select>

                        <button
                          type="button"
                          onClick={() => openOutcomeModal(inv)}
                          className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap ${focusRingClass}`}
                        >
                          <UserCheck className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                          <span>Record Outcome</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeleteTarget(inv)}
                          aria-label={`Delete intervention ${inv.title}`}
                          className={`p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer transition-colors ${focusRingClass}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Clean Hairline-Divided Baseline -> Outcome Comparison */}
                  <div className="pt-2.5 border-t border-slate-100 grid grid-cols-1 md:grid-cols-11 gap-2 items-center text-xs tabular-nums">
                    <div className="md:col-span-5 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                      <span className="text-[11px] font-medium text-slate-400 shrink-0">
                        Baseline
                      </span>
                      <span className="font-mono text-slate-600">
                        Risk {baseRiskPct !== null ? `${baseRiskPct}%` : "—"}
                      </span>
                      <span className="font-mono text-slate-600">
                        Score{" "}
                        {inv.baselineMetrics.avgScore !== null
                          ? `${inv.baselineMetrics.avgScore.toFixed(1)}%`
                          : "—"}
                      </span>
                      <span className="font-mono text-slate-600">
                        Att{" "}
                        {inv.baselineMetrics.attendancePct !== null
                          ? `${inv.baselineMetrics.attendancePct}%`
                          : "—"}
                      </span>
                      <span className="font-mono text-slate-600">
                        Clicks{" "}
                        {inv.baselineMetrics.totalClicks !== null
                          ? inv.baselineMetrics.totalClicks
                          : "—"}
                      </span>
                    </div>

                    <div className="hidden md:flex md:col-span-1 justify-center">
                      <ArrowRight className="w-3.5 h-3.5 text-slate-300" aria-hidden="true" />
                    </div>

                    <div className="md:col-span-5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                        <span className="text-[11px] font-medium text-blue-700 shrink-0">
                          Outcome
                        </span>
                        <span className="font-mono text-slate-800">
                          Risk {outRiskPct !== null ? `${outRiskPct}%` : "Pending"}
                        </span>
                        <span className="font-mono text-slate-800">
                          Score{" "}
                          {inv.outcomeMetrics.avgScore !== null
                            ? `${inv.outcomeMetrics.avgScore.toFixed(1)}%`
                            : "—"}
                        </span>
                        <span className="font-mono text-slate-800">
                          Att{" "}
                          {inv.outcomeMetrics.attendancePct !== null
                            ? `${inv.outcomeMetrics.attendancePct}%`
                            : "—"}
                        </span>
                        <span className="font-mono text-slate-800">
                          Clicks{" "}
                          {inv.outcomeMetrics.totalClicks !== null
                            ? inv.outcomeMetrics.totalClicks
                            : "—"}
                        </span>
                      </div>

                      {(riskDelta !== null || scoreDelta !== null) && (
                        <span className="font-mono text-[11px] font-medium text-slate-700">
                          {riskDelta !== null ? `Risk ${riskDelta > 0 ? "+" : ""}${riskDelta}pp` : ""}
                          {riskDelta !== null && scoreDelta !== null ? " · " : ""}
                          {scoreDelta !== null
                            ? `Score ${scoreDelta > 0 ? "+" : ""}${scoreDelta}`
                            : ""}
                        </span>
                      )}
                    </div>
                  </div>

                  {inv.outcomeNotes && (
                    <p className="text-xs text-slate-600">
                      <span className="font-medium text-slate-800">Outcome Note:</span>{" "}
                      {inv.outcomeNotes}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Assign Intervention Modal */}
      {createOpen && canManage && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-inv-title"
        >
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 id="create-inv-title" className="text-base font-semibold text-slate-900">
                Assign Student Intervention
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Select Enrolled Student *
                </label>
                <select
                  required
                  value={createForm.studentId}
                  onChange={(e) => {
                    const st = students.find((s) => s.id === e.target.value);
                    setCreateForm({
                      ...createForm,
                      studentId: e.target.value,
                      studentName: st ? st.name : ""
                    });
                  }}
                  className={inputClass}
                >
                  <option value="">Choose a student...</option>
                  {students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.rollNo} — {st.name} ({st.department})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Task Title *</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={createForm.title}
                  onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                  placeholder="e.g., Remedial assessment review & structured study schedule"
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Category</label>
                  <select
                    value={createForm.category}
                    onChange={(e) => setCreateForm({ ...createForm, category: e.target.value })}
                    className={inputClass}
                  >
                    {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Deadline</label>
                  <input
                    type="date"
                    value={createForm.deadline}
                    onChange={(e) => setCreateForm({ ...createForm, deadline: e.target.value })}
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Follow-Up Date</label>
                  <input
                    type="date"
                    value={createForm.followUpDate}
                    onChange={(e) => setCreateForm({ ...createForm, followUpDate: e.target.value })}
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Details / Plan</label>
                <textarea
                  rows={3}
                  value={createForm.description}
                  onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                  placeholder="Action items, expected milestones, or assigned study resources..."
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="h-8 px-3 font-medium text-slate-700 bg-white border border-slate-200 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="h-8 px-3.5 font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer disabled:opacity-60"
                >
                  {creating ? "Assigning..." : "Assign Intervention"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Outcome Modal */}
      {outcomeTarget && canManage && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="outcome-modal-title"
        >
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 id="outcome-modal-title" className="text-base font-semibold text-slate-900">
                  Record After-Intervention Outcome
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {outcomeTarget.studentName} · {outcomeTarget.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOutcomeTarget(null)}
                aria-label="Close modal"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveOutcome} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Task Status</label>
                  <select
                    value={outcomeForm.status}
                    onChange={(e) => setOutcomeForm({ ...outcomeForm, status: e.target.value })}
                    className={inputClass}
                  >
                    <option value="pending">Pending</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Progress Evaluation
                  </label>
                  <select
                    value={outcomeForm.improvementStatus}
                    onChange={(e) =>
                      setOutcomeForm({ ...outcomeForm, improvementStatus: e.target.value })
                    }
                    className={inputClass}
                  >
                    <option value="auto">Auto-evaluate from metrics</option>
                    <option value="improved">Improved</option>
                    <option value="no_change">No Change</option>
                    <option value="declined">Declined</option>
                    <option value="pending">Pending</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    After Risk % (0–100)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.1}
                    value={outcomeForm.riskPct}
                    onChange={(e) => setOutcomeForm({ ...outcomeForm, riskPct: e.target.value })}
                    placeholder="e.g. 32.5"
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    After Avg Score (0–100)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.1}
                    value={outcomeForm.avgScore}
                    onChange={(e) => setOutcomeForm({ ...outcomeForm, avgScore: e.target.value })}
                    placeholder="e.g. 68"
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    After Attendance % (0–100)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.1}
                    value={outcomeForm.attendancePct}
                    onChange={(e) =>
                      setOutcomeForm({ ...outcomeForm, attendancePct: e.target.value })
                    }
                    placeholder="e.g. 84"
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    After Total Clicks
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={outcomeForm.totalClicks}
                    onChange={(e) =>
                      setOutcomeForm({ ...outcomeForm, totalClicks: e.target.value })
                    }
                    placeholder="e.g. 420"
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Teacher Outcome Notes
                </label>
                <textarea
                  rows={3}
                  value={outcomeForm.outcomeNotes}
                  onChange={(e) =>
                    setOutcomeForm({ ...outcomeForm, outcomeNotes: e.target.value })
                  }
                  placeholder="Summarize follow-up observations and next steps..."
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setOutcomeTarget(null)}
                  className="h-8 px-3 font-medium text-slate-700 bg-white border border-slate-200 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingOutcome}
                  className="inline-flex items-center gap-1.5 h-8 px-3.5 font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{savingOutcome ? "Saving..." : "Save Outcome"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Intervention Confirmation Modal */}
      {deleteTarget && canManage && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-inv-title"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-xl p-6 space-y-4">
            <div>
              <h2 id="delete-inv-title" className="text-base font-semibold text-slate-900">
                Delete Intervention
              </h2>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                Are you sure you want to delete{" "}
                <span className="font-semibold text-slate-900">{deleteTarget.title}</span> for{" "}
                <span className="font-semibold text-slate-900">{deleteTarget.studentName}</span>?
                Baseline and outcome records for this task will be removed.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deletingInv}
                className={`h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer ${focusRingClass}`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={deletingInv}
                className={`h-8 px-3.5 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-md cursor-pointer disabled:opacity-60 ${focusRingClass}`}
              >
                {deletingInv ? "Deleting..." : "Delete Intervention"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export { InterventionsPage };
