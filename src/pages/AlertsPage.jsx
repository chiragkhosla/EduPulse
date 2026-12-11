import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  BellRing,
  ClipboardList,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { alertsApi, interventionsApi, predictionsApi, studentsApi } from "../services/apiClient";

const focusRingClass =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1";

function formatDateTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function getStatusIndicator(status) {
  if (status === "resolved") {
    return { dot: "bg-emerald-600", text: "text-emerald-700", label: "Resolved" };
  }
  if (status === "in_progress") {
    return { dot: "bg-blue-600", text: "text-blue-700", label: "In Progress" };
  }
  return { dot: "bg-amber-500", text: "text-amber-700", label: "Open" };
}

function getSeverityIndicator(severity) {
  if (severity === "high") return { dot: "bg-red-600", text: "text-red-700" };
  if (severity === "medium") return { dot: "bg-amber-500", text: "text-amber-700" };
  return { dot: "bg-slate-400", text: "text-slate-600" };
}

function AlertsPage({ onNavigate }) {
  const { session } = useAuth();
  const token = session?.accessToken || "";
  const role = session?.user.role || "student";
  const canManage = role === "teacher" || role === "admin";

  const [alertsData, setAlertsData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [noteInput, setNoteInput] = useState("");
  const [submittingNote, setSubmittingNote] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [banner, setBanner] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [atRiskHistory, setAtRiskHistory] = useState([]);
  const [students, setStudents] = useState([]);
  const [createForm, setCreateForm] = useState({
    predictionId: "",
    studentId: "",
    studentName: "",
    codeModule: "CCC",
    codePresentation: "2014J",
    probability: 0.75,
    severity: "high",
    category: "custom",
    title: "",
    initialNote: ""
  });
  const [creating, setCreating] = useState(false);

  const [invModalAlert, setInvModalAlert] = useState(null);
  const [invForm, setInvForm] = useState({
    title: "",
    description: "",
    category: "assessment",
    deadline: "",
    followUpDate: ""
  });
  const [savingInv, setSavingInv] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingAlert, setDeletingAlert] = useState(false);

  const loadAlerts = useCallback(
    async (signal) => {
      if (!token) return;
      setLoading(true);
      setError(null);
      try {
        const res = await alertsApi.list(
          token,
          { status: statusFilter, severity: severityFilter, search },
          signal
        );
        setAlertsData(res);
        setSelectedId((prev) => {
          if (prev && res.items.some((a) => a.id === prev)) return prev;
          return res.items[0]?.id || null;
        });
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Unable to load teacher alerts.");
      } finally {
        setLoading(false);
      }
    },
    [token, statusFilter, severityFilter, search]
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void loadAlerts(controller.signal);
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [loadAlerts]);

  const openCreateModal = async () => {
    setActionError(null);
    setModalOpen(true);
    if (!token) return;
    try {
      const [histRes, studentList] = await Promise.all([
        predictionsApi.getHistory(token, { risk: "at_risk", limit: 30 }),
        studentsApi.list(token)
      ]);
      setAtRiskHistory(histRes.items);
      setStudents(studentList);
    } catch {
      // fallback empty
    }
  };

  const highRiskMin = alertsData?.settings?.highRiskMin ?? 70;

  const handleSelectPredictionPreset = (predictionId) => {
    const found = atRiskHistory.find((p) => p.id === predictionId);
    if (!found) {
      setCreateForm((prev) => ({ ...prev, predictionId: "" }));
      return;
    }
    setCreateForm((prev) => ({
      ...prev,
      predictionId,
      studentId: found.studentId || prev.studentId,
      studentName:
        found.studentName || (found.idStudent ? `OULAD Student #${found.idStudent}` : "OULAD Student"),
      codeModule: found.codeModule,
      codePresentation: found.codePresentation,
      probability: found.probability,
      severity: found.probability * 100 >= highRiskMin ? "high" : "medium",
      title: `At-risk follow-up (${(found.probability * 100).toFixed(1)}% risk)`
    }));
  };

  const handleCreateAlert = async (e) => {
    e.preventDefault();
    if (!token) return;
    setCreating(true);
    setActionError(null);
    try {
      const created = await alertsApi.create(token, {
        predictionId: createForm.predictionId || undefined,
        studentId: createForm.studentId || undefined,
        studentName: createForm.studentName,
        codeModule: createForm.codeModule,
        codePresentation: createForm.codePresentation,
        probability: Number(createForm.probability),
        severity: createForm.severity,
        category: createForm.category,
        source: createForm.predictionId ? "model" : "manual",
        title: createForm.title || undefined,
        initialNote: createForm.initialNote || undefined
      });
      setModalOpen(false);
      setCreateForm({
        predictionId: "",
        studentId: "",
        studentName: "",
        codeModule: "CCC",
        codePresentation: "2014J",
        probability: 0.75,
        severity: "high",
        category: "custom",
        title: "",
        initialNote: ""
      });
      await loadAlerts();
      setSelectedId(created.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Unable to create alert.");
    } finally {
      setCreating(false);
    }
  };

  const handleStatusChange = async (alertId, nextStatus) => {
    if (!token) return;
    setUpdatingStatus(true);
    setActionError(null);
    try {
      const updated = await alertsApi.updateStatus(token, alertId, nextStatus);
      setAlertsData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((item) => (item.id === updated.id ? updated : item))
        };
      });
      await loadAlerts();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Unable to update status.");
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!token || !selectedAlert || !noteInput.trim()) return;
    setSubmittingNote(true);
    setActionError(null);
    try {
      const updated = await alertsApi.addNote(token, selectedAlert.id, noteInput.trim());
      setNoteInput("");
      setAlertsData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((item) => (item.id === updated.id ? updated : item))
        };
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Unable to add follow-up note.");
    } finally {
      setSubmittingNote(false);
    }
  };

  const openAssignInterventionModal = (alert) => {
    setActionError(null);
    const defaultCategory =
      alert.category === "low_attendance"
        ? "attendance"
        : alert.category === "low_engagement"
          ? "engagement"
          : alert.category === "low_assessment"
            ? "assessment"
            : "study_plan";
    setInvForm({
      title: `Follow-up support: ${alert.title}`.slice(0, 160),
      description: `Assigned from ${alert.severity}-severity alert in module ${alert.codeModule} (${alert.codePresentation}).`,
      category: defaultCategory,
      deadline: "",
      followUpDate: ""
    });
    setInvModalAlert(alert);
  };

  const handleAssignIntervention = async (e) => {
    e.preventDefault();
    if (!token || !invModalAlert || !invForm.title.trim()) return;
    setSavingInv(true);
    setActionError(null);
    try {
      await interventionsApi.create(token, {
        alertId: invModalAlert.id,
        studentId: invModalAlert.studentId || undefined,
        studentName: invModalAlert.studentName,
        idStudent: invModalAlert.idStudent || undefined,
        title: invForm.title.trim(),
        description: invForm.description.trim(),
        category: invForm.category,
        deadline: invForm.deadline || null,
        followUpDate: invForm.followUpDate || null
      });
      const targetName = invModalAlert.studentName;
      setInvModalAlert(null);
      setBanner(`Intervention assigned for ${targetName} and linked to this alert.`);
      await loadAlerts();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Unable to assign intervention.");
    } finally {
      setSavingInv(false);
    }
  };

  const handleConfirmDeleteAlert = async () => {
    if (!token || !deleteTarget) return;
    setDeletingAlert(true);
    setActionError(null);
    try {
      await alertsApi.remove(token, deleteTarget.id);
      setBanner(`Deleted alert for ${deleteTarget.studentName}.`);
      setDeleteTarget(null);
      await loadAlerts();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Unable to delete alert.");
      setDeleteTarget(null);
    } finally {
      setDeletingAlert(false);
    }
  };

  const items = alertsData?.items || [];
  const counts = alertsData?.counts || {
    total: 0,
    open: 0,
    inProgress: 0,
    resolved: 0,
    highSeverity: 0
  };
  const selectedAlert = items.find((item) => item.id === selectedId) || null;

  const inputClass =
    "w-full h-9 px-3 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900";

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            {canManage ? "Alerts & Advising Cases" : "My Intervention Alerts"}
          </h1>
          <p className="mt-0.5 text-[13px] text-slate-500">
            Review academic alerts, coordinate linked interventions, and log advising follow-up
            notes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAlerts()}
            disabled={loading}
            aria-label="Refresh alerts"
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
              <span>New Alert</span>
            </button>
          )}
        </div>
      </div>

      {/* Unified Horizontal Case Summary Strip */}
      <section className="bg-white border border-slate-200/90 rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80">
        <div className="px-5 py-3.5">
          <p className="text-xs text-slate-500">Open Cases</p>
          <p className="mt-1 text-xl font-semibold font-mono text-amber-700 tabular-nums">
            {counts.open}
          </p>
        </div>
        <div className="px-5 py-3.5">
          <p className="text-xs text-slate-500">In Progress</p>
          <p className="mt-1 text-xl font-semibold font-mono text-blue-700 tabular-nums">
            {counts.inProgress}
          </p>
        </div>
        <div className="px-5 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-500">Active High Severity</p>
            <span className="font-mono text-[11px] text-slate-400">&ge;{highRiskMin}%</span>
          </div>
          <p className="mt-1 text-xl font-semibold font-mono text-red-700 tabular-nums">
            {counts.highSeverity}
          </p>
        </div>
        <div className="px-5 py-3.5">
          <p className="text-xs text-slate-500">Resolved</p>
          <p className="mt-1 text-xl font-semibold font-mono text-emerald-700 tabular-nums">
            {counts.resolved}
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
            className="text-slate-500 hover:text-slate-900 cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {(error || actionError) && (
        <div
          role="alert"
          className="px-4 py-3 bg-red-50/80 border border-red-200 rounded-lg text-xs text-red-800 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
          <span>{error || actionError}</span>
        </div>
      )}

      {/* Unified Split-Pane Case Workspace */}
      <section className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
        {/* Integrated Filter Toolbar */}
        {canManage && (
          <div className="px-4 py-3 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2.5 bg-slate-50/40">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search student, module, or title..."
                  aria-label="Search alerts"
                  className="w-full h-8 pl-8 pr-3 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter alerts by status"
                className={`h-8 px-2.5 text-xs text-slate-700 bg-white border border-slate-200 rounded-md ${focusRingClass}`}
              >
                <option value="all">All Statuses</option>
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
              </select>

              <select
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                aria-label="Filter alerts by severity"
                className={`h-8 px-2.5 text-xs text-slate-700 bg-white border border-slate-200 rounded-md ${focusRingClass}`}
              >
                <option value="all">All Severities</option>
                <option value="high">High Severity</option>
                <option value="medium">Medium Severity</option>
                <option value="low">Low Severity</option>
              </select>
            </div>

            <span className="text-xs font-mono text-slate-400 tabular-nums">
              {items.length} case{items.length === 1 ? "" : "s"}
            </span>
          </div>
        )}

        {/* Master-Detail Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 min-h-[540px]">
          {/* Left Case Queue */}
          <div className="lg:col-span-5 flex flex-col">
            {loading ? (
              <div className="p-4 space-y-2.5 animate-pulse">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-16 bg-slate-100 rounded" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-10 text-center space-y-2">
                <BellRing className="w-6 h-6 text-slate-300" aria-hidden="true" />
                <p className="text-sm font-medium text-slate-800">No alerts found</p>
                <p className="text-xs text-slate-500 max-w-xs">
                  {canManage
                    ? "At-risk predictions automatically generate alerts, or click New Alert above."
                    : "You currently have no intervention alerts linked to your record."}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[620px] overflow-y-auto">
                {items.map((alert) => {
                  const isSelected = alert.id === selectedAlert?.id;
                  const st = getStatusIndicator(alert.status);
                  const sev = getSeverityIndicator(alert.severity);

                  return (
                    <button
                      key={alert.id}
                      type="button"
                      onClick={() => setSelectedId(alert.id)}
                      className={`relative w-full text-left px-4 py-3.5 transition-colors cursor-pointer space-y-1.5 ${focusRingClass} ${
                        isSelected ? "bg-slate-50" : "hover:bg-slate-50/60"
                      }`}
                    >
                      {isSelected && (
                        <span
                          className="absolute left-0 top-0 bottom-0 w-[2.5px] bg-slate-900"
                          aria-hidden="true"
                        />
                      )}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold text-slate-900 truncate">
                            {alert.studentName}
                          </p>
                          <p className="text-xs text-slate-600 truncate mt-0.5">{alert.title}</p>
                        </div>
                        <span
                          className={`shrink-0 inline-flex items-center gap-1 text-[11px] font-medium capitalize pt-0.5 ${sev.text}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${sev.dot}`} />
                          {alert.severity}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-2">
                          <span className={`font-medium ${st.text}`}>{st.label}</span>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono text-slate-400">
                            {alert.source === "model" ? "Model" : "Manual"} · {alert.codeModule}
                          </span>
                        </div>
                        <span className="text-slate-400 font-mono tabular-nums">
                          {alert.notes.length} note{alert.notes.length === 1 ? "" : "s"}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Case Inspector */}
          <div className="lg:col-span-7 flex flex-col">
            {!selectedAlert ? (
              <div className="flex-1 flex flex-col items-center justify-center p-12 text-center space-y-2">
                <AlertTriangle className="w-6 h-6 text-slate-300" aria-hidden="true" />
                <p className="text-sm font-medium text-slate-800">Select an alert case</p>
                <p className="text-xs text-slate-500 max-w-xs">
                  Choose a case from the queue to inspect status, assign interventions, or record
                  advising notes.
                </p>
              </div>
            ) : (
              <div className="flex-1 flex flex-col divide-y divide-slate-200/80">
                {/* Case Header & Actions */}
                <div className="p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="text-base font-semibold text-slate-900">
                          {selectedAlert.studentName}
                        </h2>
                        {(() => {
                          const st = getStatusIndicator(selectedAlert.status);
                          return (
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-medium ${st.text}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                              {st.label}
                            </span>
                          );
                        })()}
                        {selectedAlert.studentId && onNavigate && (
                          <button
                            type="button"
                            onClick={() =>
                              onNavigate("student-profile", { studentId: selectedAlert.studentId })
                            }
                            className={`inline-flex items-center gap-0.5 text-xs font-medium text-blue-700 hover:underline cursor-pointer ${focusRingClass}`}
                          >
                            <span>Profile</span>
                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                      <p className="text-[13px] text-slate-700">{selectedAlert.title}</p>
                      <p className="text-[11px] font-mono text-slate-400">
                        {selectedAlert.source === "model" ? "Model Alert" : "Manual Alert"} ·{" "}
                        {(selectedAlert.category || "custom").replace(/_/g, " ")} ·{" "}
                        {selectedAlert.codeModule} ({selectedAlert.codePresentation}) ·{" "}
                        {formatDateTime(selectedAlert.createdAt)}
                      </p>
                    </div>

                    {canManage && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(selectedAlert)}
                        className={`p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer self-start shrink-0 ${focusRingClass}`}
                        aria-label="Delete alert"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {canManage && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => openAssignInterventionModal(selectedAlert)}
                        className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer ${focusRingClass}`}
                      >
                        <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Assign Intervention</span>
                      </button>

                      {selectedAlert.status !== "in_progress" && (
                        <button
                          type="button"
                          disabled={updatingStatus}
                          onClick={() => void handleStatusChange(selectedAlert.id, "in_progress")}
                          className={`h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer ${focusRingClass}`}
                        >
                          Start Follow-Up
                        </button>
                      )}

                      {selectedAlert.status !== "resolved" ? (
                        <button
                          type="button"
                          disabled={updatingStatus}
                          onClick={() => void handleStatusChange(selectedAlert.id, "resolved")}
                          className={`h-8 px-3 text-xs font-medium text-emerald-700 bg-white border border-slate-200 rounded-md hover:bg-emerald-50 hover:border-emerald-200 cursor-pointer ${focusRingClass}`}
                        >
                          Mark Resolved
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={updatingStatus}
                          onClick={() => void handleStatusChange(selectedAlert.id, "open")}
                          className={`h-8 px-3 text-xs font-medium text-amber-700 bg-white border border-slate-200 rounded-md hover:bg-amber-50 hover:border-amber-200 cursor-pointer ${focusRingClass}`}
                        >
                          Reopen Case
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Linked Interventions Hairline Section */}
                {Array.isArray(selectedAlert.linkedInterventions) &&
                  selectedAlert.linkedInterventions.length > 0 && (
                    <div className="px-5 py-4 bg-slate-50/50 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold text-slate-900">
                          Linked Interventions ({selectedAlert.linkedInterventions.length})
                        </h3>
                        {onNavigate && (
                          <button
                            type="button"
                            onClick={() => onNavigate("interventions")}
                            className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                          >
                            Open tracker
                          </button>
                        )}
                      </div>
                      <ul className="divide-y divide-slate-200/70">
                        {selectedAlert.linkedInterventions.map((inv) => (
                          <li
                            key={inv.id}
                            className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-slate-900 truncate">{inv.title}</p>
                              <p className="text-[11px] font-mono text-slate-500 capitalize">
                                {inv.category.replace("_", " ")} · Outcome:{" "}
                                {inv.improvementStatus.replace("_", " ")}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 text-xs font-medium capitalize ${
                                inv.status === "completed"
                                  ? "text-emerald-700"
                                  : inv.status === "in_progress"
                                    ? "text-blue-700"
                                    : "text-amber-700"
                              }`}
                            >
                              {inv.status.replace("_", " ")}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                {/* Follow-Up Notes Thread */}
                <div className="p-5 flex-1 flex flex-col justify-between gap-5">
                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold text-slate-900">
                      Follow-Up Notes ({selectedAlert.notes.length})
                    </h3>

                    {selectedAlert.notes.length === 0 ? (
                      <p className="py-6 text-xs text-slate-500 text-center">
                        No follow-up notes logged on this case yet.
                      </p>
                    ) : (
                      <ul className="divide-y divide-slate-100 max-h-[260px] overflow-y-auto">
                        {selectedAlert.notes.map((note, idx) => (
                          <li key={note.id || idx} className="py-3 first:pt-0 space-y-1">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-medium text-slate-900">
                                {note.authorName}{" "}
                                <span className="font-normal text-slate-400 capitalize">
                                  · {note.authorRole}
                                </span>
                              </span>
                              <span className="font-mono text-slate-400">
                                {formatDateTime(note.createdAt)}
                              </span>
                            </div>
                            <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                              {note.text}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {canManage && (
                    <form
                      onSubmit={handleAddNote}
                      className="space-y-2.5 pt-4 border-t border-slate-200/80"
                    >
                      <label className="block text-xs font-medium text-slate-700">
                        Add Follow-Up Note
                      </label>
                      <textarea
                        rows={3}
                        required
                        minLength={2}
                        maxLength={1000}
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        placeholder="Document mentoring outreach, attendance discussion, or assessment support plan..."
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                      />
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={submittingNote || noteInput.trim().length < 2}
                          className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer disabled:opacity-50 ${focusRingClass}`}
                        >
                          <MessageSquarePlus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{submittingNote ? "Saving..." : "Save Note"}</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* New Alert Modal */}
      {modalOpen && canManage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/35 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-alert-title"
        >
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 id="create-alert-title" className="text-base font-semibold text-slate-900">
                Create Teacher Alert
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className={`p-1 text-slate-400 hover:text-slate-700 rounded-md ${focusRingClass}`}
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateAlert} className="p-6 space-y-4 text-xs">
              {atRiskHistory.length > 0 && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Prefill from Recent At-Risk Prediction (Optional)
                  </label>
                  <select
                    value={createForm.predictionId}
                    onChange={(e) => handleSelectPredictionPreset(e.target.value)}
                    className={inputClass}
                  >
                    <option value="">Create standalone alert</option>
                    {atRiskHistory.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.studentName || p.idStudent || "OULAD"} · {p.codeModule} (
                        {(p.probability * 100).toFixed(1)}%)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {students.length > 0 && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Link Enrolled Student (Optional)
                  </label>
                  <select
                    value={createForm.studentId}
                    onChange={(e) => {
                      const st = students.find((s) => s.id === e.target.value);
                      setCreateForm((prev) => ({
                        ...prev,
                        studentId: e.target.value,
                        studentName: st ? st.name : prev.studentName
                      }));
                    }}
                    className={inputClass}
                  >
                    <option value="">No linked enrolled student</option>
                    {students.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.rollNo} — {st.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Student Name *</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={createForm.studentName}
                    onChange={(e) => setCreateForm({ ...createForm, studentName: e.target.value })}
                    placeholder="e.g. Aarav Kulkarni"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Category *</label>
                  <select
                    value={createForm.category}
                    onChange={(e) => setCreateForm({ ...createForm, category: e.target.value })}
                    className={inputClass}
                  >
                    <option value="custom">Custom Alert</option>
                    <option value="high_risk">High Risk</option>
                    <option value="medium_risk">Medium Risk</option>
                    <option value="low_attendance">Low Attendance</option>
                    <option value="low_assessment">Low Assessment</option>
                    <option value="low_engagement">Low Engagement</option>
                    <option value="declining_performance">Declining Performance</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Severity *</label>
                  <select
                    value={createForm.severity}
                    onChange={(e) => setCreateForm({ ...createForm, severity: e.target.value })}
                    className={inputClass}
                  >
                    <option value="high">High Severity</option>
                    <option value="medium">Medium Severity</option>
                    <option value="low">Low Severity</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Alert Title *</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={createForm.title}
                  onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                  placeholder="e.g. Low VLE engagement after Week 4"
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Initial Follow-Up Note (Optional)
                </label>
                <textarea
                  rows={2}
                  value={createForm.initialNote}
                  onChange={(e) => setCreateForm({ ...createForm, initialNote: e.target.value })}
                  placeholder="Initial action plan or outreach note..."
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className={`h-8 px-3 font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer ${focusRingClass}`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className={`h-8 px-3.5 font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer disabled:opacity-50 ${focusRingClass}`}
                >
                  {creating ? "Creating..." : "Create Alert"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Intervention from Alert Modal */}
      {invModalAlert && canManage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/35 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="assign-inv-from-alert-title"
        >
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2
                  id="assign-inv-from-alert-title"
                  className="text-base font-semibold text-slate-900"
                >
                  Assign Intervention from Alert
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {invModalAlert.studentName} · Module {invModalAlert.codeModule}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInvModalAlert(null)}
                className={`p-1 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer ${focusRingClass}`}
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAssignIntervention} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Intervention Title *
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={180}
                  value={invForm.title}
                  onChange={(e) => setInvForm({ ...invForm, title: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Category</label>
                  <select
                    value={invForm.category}
                    onChange={(e) => setInvForm({ ...invForm, category: e.target.value })}
                    className={inputClass}
                  >
                    <option value="assessment">Assessment Support</option>
                    <option value="attendance">Attendance Follow-Up</option>
                    <option value="engagement">VLE Engagement</option>
                    <option value="study_plan">Study Plan</option>
                    <option value="counseling">Advising / Counseling</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Deadline</label>
                  <input
                    type="date"
                    value={invForm.deadline}
                    onChange={(e) => setInvForm({ ...invForm, deadline: e.target.value })}
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Follow-Up Date</label>
                  <input
                    type="date"
                    value={invForm.followUpDate}
                    onChange={(e) => setInvForm({ ...invForm, followUpDate: e.target.value })}
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Action Plan / Details</label>
                <textarea
                  rows={3}
                  value={invForm.description}
                  onChange={(e) => setInvForm({ ...invForm, description: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                />
              </div>

              <p className="text-[11px] text-slate-500">
                Baseline risk and assessment metrics are captured automatically, and open alerts
                will move to In Progress.
              </p>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setInvModalAlert(null)}
                  className={`h-8 px-3 font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer ${focusRingClass}`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingInv}
                  className={`h-8 px-3.5 font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer disabled:opacity-50 ${focusRingClass}`}
                >
                  {savingInv ? "Assigning..." : "Assign & Link"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Alert Confirmation Modal */}
      {deleteTarget && canManage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/35 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-alert-title"
        >
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-md p-6 space-y-4">
            <div>
              <h2 id="delete-alert-title" className="text-base font-semibold text-slate-900">
                Delete Alert Case
              </h2>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                Are you sure you want to delete the alert for{" "}
                <span className="font-semibold text-slate-900">{deleteTarget.studentName}</span> and
                its {deleteTarget.notes.length} follow-up note(s)? This cannot be undone.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deletingAlert}
                className={`h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer ${focusRingClass}`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteAlert()}
                disabled={deletingAlert}
                className={`h-8 px-3.5 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-md cursor-pointer disabled:opacity-60 ${focusRingClass}`}
              >
                {deletingAlert ? "Deleting..." : "Delete Alert"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export { AlertsPage };
