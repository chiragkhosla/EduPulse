import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  BellRing,
  Check,
  Eye,
  Lock,
  Minus,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Star,
  Trash2,
  TrendingDown,
  TrendingUp,
  X
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { alertsApi, interventionsApi, studentsApi } from "../services/apiClient";

const focusRingClass =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1";

const MONITORING_STATUS_LABELS = {
  auto: "Following Threshold Rules",
  normal: "Normal Standing (Override)",
  watch: "Under Close Watch",
  high_priority: "High Priority Monitoring",
  intervening: "Active Intervention",
  resolved: "Resolved / Stable"
};

const INTERVENTION_CATEGORY_LABELS = {
  assessment: "Assessment",
  attendance: "Attendance",
  engagement: "Engagement",
  study_plan: "Study Plan",
  counseling: "Counseling",
  other: "Other"
};

function formatDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, { dateStyle: "medium" });
}

function formatDateTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function getRiskIndicator(category) {
  if (category === "high") return { dot: "bg-red-600", text: "text-red-700" };
  if (category === "medium") return { dot: "bg-amber-500", text: "text-amber-700" };
  if (category === "low") return { dot: "bg-emerald-600", text: "text-emerald-700" };
  return { dot: "bg-slate-300", text: "text-slate-500" };
}

function getIndicatorColors(status) {
  switch (status) {
    case "strong":
      return { bar: "bg-emerald-600", text: "text-emerald-700", label: "Strong" };
    case "moderate":
      return { bar: "bg-blue-600", text: "text-blue-700", label: "Moderate" };
    case "weak":
      return { bar: "bg-red-600", text: "text-red-700", label: "Needs Support" };
    default:
      return { bar: "bg-slate-300", text: "text-slate-500", label: "Not Recorded" };
  }
}

function PerformanceTrendChart({ points, settings }) {
  const [activeIdx, setActiveIdx] = useState(points.length - 1);

  useEffect(() => {
    setActiveIdx(points.length - 1);
  }, [points.length]);

  const width = 680;
  const height = 220;
  const padLeft = 40;
  const padRight = 20;
  const padTop = 16;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const getX = (idx) => {
    if (points.length <= 1) return padLeft + plotW / 2;
    return padLeft + (idx / (points.length - 1)) * plotW;
  };
  const getY = (pct) => {
    const clamped = Math.max(0, Math.min(100, pct));
    return padTop + plotH - (clamped / 100) * plotH;
  };

  const riskPath = points
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${getX(i).toFixed(1)} ${getY(pt.riskPct).toFixed(1)}`)
    .join(" ");
  const scorePath = points
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${getX(i).toFixed(1)} ${getY(pt.avgScore).toFixed(1)}`)
    .join(" ");

  const highLineY = getY(settings.highRiskMin);
  const medLineY = getY(settings.mediumRiskMin);
  const activePoint = points[Math.max(0, Math.min(activeIdx, points.length - 1))];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
            <span className="w-2.5 h-0.5 bg-red-600 inline-block" aria-hidden="true" />
            Risk Probability (%)
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
            <span className="w-2.5 h-0.5 bg-blue-600 inline-block" aria-hidden="true" />
            Avg Assessment Score (%)
          </span>
        </div>
        <span className="text-[11px] font-mono text-slate-400 tabular-nums">
          High &ge; {settings.highRiskMin}% · Med &ge; {settings.mediumRiskMin}%
        </span>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[460px] h-52"
          role="img"
          aria-label="Student risk and assessment score performance trend over time"
        >
          {[0, 25, 50, 75, 100].map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#f1f5f9"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-mono"
                >
                  {tick}%
                </text>
              </g>
            );
          })}

          <line
            x1={padLeft}
            y1={highLineY}
            x2={width - padRight}
            y2={highLineY}
            stroke="#dc2626"
            strokeWidth="1"
            strokeDasharray="3 3"
            opacity="0.45"
          />
          <line
            x1={padLeft}
            y1={medLineY}
            x2={width - padRight}
            y2={medLineY}
            stroke="#d97706"
            strokeWidth="1"
            strokeDasharray="3 3"
            opacity="0.45"
          />

          <path d={scorePath} fill="none" stroke="#2563eb" strokeWidth="2" />
          <path d={riskPath} fill="none" stroke="#dc2626" strokeWidth="2" />

          {points.map((pt, idx) => {
            const x = getX(idx);
            const isSelected = idx === activeIdx;
            const dateLabel = pt.date
              ? new Date(pt.date).toLocaleDateString(undefined, { month: "short", day: "numeric" })
              : `#${idx + 1}`;

            return (
              <g key={pt.id}>
                {isSelected && (
                  <line
                    x1={x}
                    y1={padTop}
                    x2={x}
                    y2={padTop + plotH}
                    stroke="#cbd5e1"
                    strokeWidth="1"
                    strokeDasharray="2 2"
                  />
                )}
                <circle
                  cx={x}
                  cy={getY(pt.avgScore)}
                  r={isSelected ? 4.5 : 3}
                  fill="#ffffff"
                  stroke="#2563eb"
                  strokeWidth="2"
                  className="cursor-pointer"
                  onClick={() => setActiveIdx(idx)}
                  onMouseEnter={() => setActiveIdx(idx)}
                />
                <circle
                  cx={x}
                  cy={getY(pt.riskPct)}
                  r={isSelected ? 4.5 : 3}
                  fill="#ffffff"
                  stroke="#dc2626"
                  strokeWidth="2"
                  className="cursor-pointer"
                  onClick={() => setActiveIdx(idx)}
                  onMouseEnter={() => setActiveIdx(idx)}
                />
                <text
                  x={x}
                  y={height - 10}
                  textAnchor="middle"
                  className={`text-[10px] font-mono ${isSelected ? "fill-slate-900 font-semibold" : "fill-slate-400"}`}
                >
                  {dateLabel}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {activePoint && (
        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
          <span className="text-slate-600">
            Point {activeIdx + 1} · {formatDate(activePoint.date)} ({activePoint.codeModule}{" "}
            {activePoint.codePresentation})
          </span>
          <div className="flex flex-wrap items-center gap-4 font-mono text-xs">
            <span className="text-red-700 font-medium">
              Risk {activePoint.riskPct.toFixed(1)}%
            </span>
            <span className="text-blue-700 font-medium">
              Score {activePoint.avgScore.toFixed(1)}%
            </span>
            <span className="text-slate-500">Clicks {activePoint.totalClicks}</span>
            <span className="text-slate-500">Days {activePoint.activeDays}</span>
          </div>
        </div>
      )}
    </div>
  );
}

function StudentProfilePage({ studentId, onNavigate }) {
  const { session } = useAuth();
  const token = session?.accessToken || "";
  const role = session?.user.role || "student";
  const canManage = role === "teacher" || role === "admin";

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [banner, setBanner] = useState(null);
  const [editingDecision, setEditingDecision] = useState(false);
  const [decisionStatus, setDecisionStatus] = useState("auto");
  const [decisionReason, setDecisionReason] = useState("");
  const [attendanceInput, setAttendanceInput] = useState("");
  const [ouladInput, setOuladInput] = useState("");
  const [savingDecision, setSavingDecision] = useState(false);

  const [noteFilter, setNoteFilter] = useState("all");
  const [noteText, setNoteText] = useState("");
  const [notePrivate, setNotePrivate] = useState(false);
  const [noteCategory, setNoteCategory] = useState("remark");
  const [savingNote, setSavingNote] = useState(false);

  const [showTargetForm, setShowTargetForm] = useState(false);
  const [targetTitle, setTargetTitle] = useState("");
  const [targetMetric, setTargetMetric] = useState("assessment_score");
  const [targetValue, setTargetValue] = useState("");
  const [targetCurrent, setTargetCurrent] = useState("");
  const [targetDeadline, setTargetDeadline] = useState("");
  const [savingTarget, setSavingTarget] = useState(false);

  const [editingRecKey, setEditingRecKey] = useState(null);
  const [recCustomAction, setRecCustomAction] = useState("");
  const [recReason, setRecReason] = useState("");
  const [savingRec, setSavingRec] = useState(false);

  const [invModalOpen, setInvModalOpen] = useState(false);
  const [invTitle, setInvTitle] = useState("");
  const [invDesc, setInvDesc] = useState("");
  const [invCategory, setInvCategory] = useState("assessment");
  const [invDeadline, setInvDeadline] = useState("");
  const [invFollowUp, setInvFollowUp] = useState("");
  const [savingInv, setSavingInv] = useState(false);

  const [alertModalOpen, setAlertModalOpen] = useState(false);
  const [alertTitle, setAlertTitle] = useState("");
  const [alertCategory, setAlertCategory] = useState("custom");
  const [alertSeverity, setAlertSeverity] = useState("medium");
  const [alertNote, setAlertNote] = useState("");
  const [savingAlert, setSavingAlert] = useState(false);

  const loadProfile = useCallback(
    async (signal) => {
      if (!token || !studentId) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const res = await studentsApi.getProfile(token, studentId, signal);
        setProfile(res);
        setDecisionStatus(res.student.monitoringStatus || "auto");
        setDecisionReason(res.student.monitoringStatusReason || "");
        setAttendanceInput(
          res.student.attendancePercentage !== null && res.student.attendancePercentage !== undefined
            ? String(res.student.attendancePercentage)
            : ""
        );
        setOuladInput(res.student.ouladId || "");
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Unable to load student profile.");
      } finally {
        setLoading(false);
      }
    },
    [token, studentId]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadProfile(controller.signal);
    return () => controller.abort();
  }, [loadProfile]);

  const handleToggleFlag = async (field) => {
    if (!token || !profile || !canManage) return;
    const nextVal = !profile.student[field];
    try {
      await studentsApi.updateMonitoring(token, profile.student.id, { [field]: nextVal });
      setBanner(
        field === "isPriority"
          ? nextVal
            ? "Student marked as Priority for close monitoring."
            : "Priority flag removed."
          : nextVal
            ? "Student added to Watchlist."
            : "Student removed from Watchlist."
      );
      await loadProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update monitoring flag.");
    }
  };

  const handleSaveDecision = async (e) => {
    e.preventDefault();
    if (!token || !profile || !canManage) return;
    setSavingDecision(true);
    setError(null);
    try {
      await studentsApi.updateMonitoring(token, profile.student.id, {
        monitoringStatus: decisionStatus,
        monitoringStatusReason: decisionStatus === "auto" ? "" : decisionReason.trim(),
        attendancePercentage: attendanceInput.trim() === "" ? null : Number(attendanceInput),
        ouladId: ouladInput.trim() === "" ? null : ouladInput.trim()
      });
      setEditingDecision(false);
      setBanner("Teacher monitoring decision and direct student metrics saved.");
      await loadProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update teacher decision.");
    } finally {
      setSavingDecision(false);
    }
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!token || !profile || !noteText.trim()) return;
    setSavingNote(true);
    setError(null);
    try {
      await studentsApi.addNote(token, profile.student.id, {
        text: noteText.trim(),
        isPrivate: notePrivate,
        category: noteCategory
      });
      setNoteText("");
      setBanner(notePrivate ? "Private teacher note saved." : "Teacher remark added.");
      await loadProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save note.");
    } finally {
      setSavingNote(false);
    }
  };

  const handleDeleteNote = async (noteId) => {
    if (!token || !profile) return;
    try {
      await studentsApi.deleteNote(token, profile.student.id, noteId);
      await loadProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete note.");
    }
  };

  const handleAddTarget = async (e) => {
    e.preventDefault();
    if (!token || !profile || !targetTitle.trim()) return;
    setSavingTarget(true);
    setError(null);
    try {
      await studentsApi.addTarget(token, profile.student.id, {
        title: targetTitle.trim(),
        metric: targetMetric,
        targetValue: targetValue.trim() ? Number(targetValue) : null,
        currentValue: targetCurrent.trim() ? Number(targetCurrent) : null,
        deadline: targetDeadline || null
      });
      setTargetTitle("");
      setTargetValue("");
      setTargetCurrent("");
      setTargetDeadline("");
      setShowTargetForm(false);
      setBanner("Individual student improvement goal added.");
      await loadProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to add improvement target.");
    } finally {
      setSavingTarget(false);
    }
  };

  const handleToggleTarget = async (targetId, achieved) => {
    if (!token || !profile || !canManage) return;
    try {
      await studentsApi.updateTarget(token, profile.student.id, targetId, { achieved });
      await loadProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update target.");
    }
  };

  const handleDeleteTarget = async (targetId) => {
    if (!token || !profile || !canManage) return;
    try {
      await studentsApi.deleteTarget(token, profile.student.id, targetId);
      await loadProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete target.");
    }
  };

  const handleRecommendationOverride = async (key, status, customAction, reason) => {
    if (!token || !profile) return;
    setSavingRec(true);
    setError(null);
    try {
      await studentsApi.overrideRecommendation(token, profile.student.id, {
        recommendationKey: key,
        status,
        customAction,
        reason
      });
      setEditingRecKey(null);
      setRecCustomAction("");
      setRecReason("");
      setBanner(`Recommendation marked as ${status}.`);
      await loadProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save recommendation decision.");
    } finally {
      setSavingRec(false);
    }
  };

  const openInterventionFromSuggestion = (sug) => {
    setInvTitle(
      sug.override?.status === "modified" && sug.override.customAction
        ? sug.override.customAction
        : sug.title
    );
    setInvDesc(sug.rationale);
    setInvCategory(sug.category);
    setInvModalOpen(true);
  };

  const handleCreateIntervention = async (e) => {
    e.preventDefault();
    if (!token || !profile || !invTitle.trim()) return;
    setSavingInv(true);
    setError(null);
    try {
      await interventionsApi.create(token, {
        studentId: profile.student.id,
        title: invTitle.trim(),
        description: invDesc.trim(),
        category: invCategory,
        deadline: invDeadline || null,
        followUpDate: invFollowUp || null
      });
      setInvModalOpen(false);
      setInvTitle("");
      setInvDesc("");
      setInvDeadline("");
      setInvFollowUp("");
      setBanner("Intervention assigned with baseline metrics captured automatically.");
      await loadProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to assign intervention.");
    } finally {
      setSavingInv(false);
    }
  };

  const handleQuickInterventionStatus = async (inv, status) => {
    if (!token || !canManage) return;
    try {
      await interventionsApi.update(token, inv.id, { status });
      await loadProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update intervention status.");
    }
  };

  const handleCreateAlert = async (e) => {
    e.preventDefault();
    if (!token || !profile || !alertTitle.trim()) return;
    setSavingAlert(true);
    setError(null);
    try {
      await alertsApi.create(token, {
        studentId: profile.student.id,
        studentName: profile.student.name,
        idStudent: profile.student.ouladId || profile.student.rollNo,
        codeModule: profile.analysis.latestModule || "GENERAL",
        codePresentation: profile.analysis.latestPresentation || "CURRENT",
        probability:
          profile.analysis.currentRiskPct !== null ? profile.analysis.currentRiskPct / 100 : 0.5,
        severity: alertSeverity,
        category: alertCategory,
        source: "manual",
        title: alertTitle.trim(),
        initialNote: alertNote.trim() || undefined
      });
      setAlertModalOpen(false);
      setAlertTitle("");
      setAlertNote("");
      setBanner("Custom teacher alert created.");
      await loadProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create custom alert.");
    } finally {
      setSavingAlert(false);
    }
  };

  if (!studentId) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-3">
        <p className="text-sm font-medium text-slate-900">No student selected</p>
        <p className="text-xs text-slate-500">
          Choose a student from the Dashboard or Students directory to open their full monitoring
          profile.
        </p>
        <button
          type="button"
          onClick={() => onNavigate("students")}
          className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer ${focusRingClass}`}
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Go to Students Directory</span>
        </button>
      </div>
    );
  }

  if (loading && !profile) {
    return (
      <div className="space-y-5 animate-pulse" aria-busy="true">
        <div className="h-20 bg-white border border-slate-200 rounded-lg" />
        <div className="h-44 bg-white border border-slate-200 rounded-lg" />
        <div className="h-64 bg-white border border-slate-200 rounded-lg" />
      </div>
    );
  }

  if (error && !profile) {
    return (
      <div className="bg-white border border-red-200 rounded-lg p-8 text-center space-y-3">
        <AlertCircle className="w-5 h-5 text-red-600 mx-auto" aria-hidden="true" />
        <p className="text-sm font-medium text-slate-900">{error}</p>
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate("students")}
            className={`h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer ${focusRingClass}`}
          >
            Back to Students
          </button>
          <button
            type="button"
            onClick={() => void loadProfile()}
            className={`h-8 px-3 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer ${focusRingClass}`}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!profile) return null;

  const { student, settings, analysis, alerts, interventions, predictions } = profile;
  const allNotes = student.teacherNotes || [];
  const visibleNotes = allNotes.filter((n) => {
    if (noteFilter === "shared") return !n.isPrivate;
    if (noteFilter === "private") return n.isPrivate;
    return true;
  });
  const targets = student.improvementTargets || [];
  const riskStyle = getRiskIndicator(analysis.riskCategory);

  const inputClass =
    "w-full h-9 px-2.5 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900";

  return (
    <div className="space-y-6">
      {/* Top Action & Back Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigate("students")}
          className={`inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer rounded py-1 ${focusRingClass}`}
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to Students</span>
        </button>

        <button
          type="button"
          onClick={() => void loadProfile()}
          disabled={loading}
          className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer disabled:opacity-50 ${focusRingClass}`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {/* Executive Student Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200/90">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">{student.name}</h1>
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums ${riskStyle.text}`}
            >
              <span className={`w-2 h-2 rounded-full ${riskStyle.dot}`} />
              <span>{analysis.riskCategoryLabel}</span>
              {analysis.currentRiskPct !== null && (
                <span className="font-mono text-slate-600">
                  {analysis.currentRiskPct.toFixed(1)}%
                </span>
              )}
            </span>
            {student.isPriority && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" aria-hidden="true" />
                Priority
              </span>
            )}
            {student.isMonitored && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700">
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                Watchlist
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 font-mono">
            <span className="text-slate-700 font-medium">{student.rollNo}</span>
            {student.ouladId ? ` · OULAD #${student.ouladId}` : ""}
            {" · "}
            <span className="font-sans">
              {student.department} · Sem {student.semester}-{student.section} · Advisor{" "}
              {student.advisorName} · {student.enrollmentStatus}
            </span>
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleToggleFlag("isPriority")}
              className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium rounded-md border cursor-pointer transition-colors ${focusRingClass} ${
                student.isPriority
                  ? "text-amber-800 bg-amber-50 border-amber-300"
                  : "text-slate-700 bg-white border-slate-200 hover:bg-slate-50"
              }`}
            >
              <Star
                className={`w-3.5 h-3.5 ${student.isPriority ? "fill-amber-400 text-amber-500" : "text-slate-400"}`}
                aria-hidden="true"
              />
              <span>{student.isPriority ? "Priority" : "Mark Priority"}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleToggleFlag("isMonitored")}
              className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium rounded-md border cursor-pointer transition-colors ${focusRingClass} ${
                student.isMonitored
                  ? "text-blue-800 bg-blue-50 border-blue-200"
                  : "text-slate-700 bg-white border-slate-200 hover:bg-slate-50"
              }`}
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{student.isMonitored ? "Watchlist" : "Watch"}</span>
            </button>

            <button
              type="button"
              onClick={() => setAlertModalOpen(true)}
              className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer ${focusRingClass}`}
            >
              <BellRing className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              <span>New Alert</span>
            </button>

            <button
              type="button"
              onClick={() => setInvModalOpen(true)}
              className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer ${focusRingClass}`}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Assign Intervention</span>
            </button>
          </div>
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

      {/* Unified Split Panel: System Assessment vs Teacher Decision */}
      <section className="bg-white border border-slate-200/90 rounded-lg grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80">
        {/* Left: Automated System Assessment */}
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium text-slate-400">System Assessment</p>
              <h2 className="text-sm font-semibold text-slate-900 mt-0.5">
                Risk Probability &amp; Threshold Tier
              </h2>
            </div>
            {canManage && (
              <button
                type="button"
                onClick={() => onNavigate("settings")}
                className={`inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline cursor-pointer ${focusRingClass}`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Thresholds</span>
              </button>
            )}
          </div>

          {analysis.modelOriginalPrediction ? (
            <div className="space-y-4">
              <div className="flex items-baseline justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <p className="text-xs text-slate-500">Current Risk Probability</p>
                  <p className="mt-1 text-3xl font-semibold font-mono text-slate-900 tabular-nums">
                    {analysis.modelOriginalPrediction.probabilityPct.toFixed(1)}%
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500">Configured Tier</p>
                  <p
                    className={`mt-1 inline-flex items-center gap-1.5 text-sm font-semibold ${riskStyle.text}`}
                  >
                    <span className={`w-2 h-2 rounded-full ${riskStyle.dot}`} />
                    {analysis.riskCategoryLabel}
                  </p>
                </div>
              </div>

              <dl className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <dt className="text-slate-500">Original ML Output</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {analysis.modelOriginalPrediction.label}
                  </dd>
                  <dd className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                    Cutoff {analysis.modelOriginalPrediction.threshold} ·{" "}
                    {analysis.modelOriginalPrediction.modelVersion}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Active Policy Ranges</dt>
                  <dd className="mt-0.5 font-mono text-slate-700 tabular-nums">
                    Low 0–{settings.lowRiskMax}% · Med {settings.mediumRiskMin}–
                    {settings.mediumRiskMax}%
                  </dd>
                  <dd className="mt-0.5 font-mono text-red-700 font-medium tabular-nums">
                    High &ge; {settings.highRiskMin}%
                  </dd>
                </div>
              </dl>

              <p className="text-[11px] text-slate-500 pt-1">
                Latest module:{" "}
                <span className="font-mono font-medium text-slate-700">
                  {analysis.latestModule} ({analysis.latestPresentation})
                </span>{" "}
                · Assessed {formatDateTime(analysis.modelOriginalPrediction.assessedAt)}
              </p>
            </div>
          ) : (
            <div className="py-6 text-center space-y-2.5">
              <p className="text-xs font-medium text-slate-700">
                No ML prediction record linked to this student yet
              </p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Run an assessment or upload a CSV matching this student&apos;s Roll No or OULAD ID.
              </p>
              {canManage && (
                <button
                  type="button"
                  onClick={() => onNavigate("predictions", { predictionTab: "individual" })}
                  className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer ${focusRingClass}`}
                >
                  <span>Run Assessment</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right: Teacher Control & Manual Override */}
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium text-slate-400">Teacher Control</p>
              <h2 className="text-sm font-semibold text-slate-900 mt-0.5">
                Monitoring Status &amp; Direct Records
              </h2>
            </div>
            {canManage && !editingDecision && (
              <button
                type="button"
                onClick={() => setEditingDecision(true)}
                className={`text-xs font-medium text-blue-700 hover:underline cursor-pointer ${focusRingClass}`}
              >
                Update Decision
              </button>
            )}
          </div>

          {!editingDecision ? (
            <div className="space-y-4">
              <div className="pb-4 border-b border-slate-100 space-y-1">
                <p className="text-xs text-slate-500">Current Monitoring Decision</p>
                <p className="text-sm font-semibold text-slate-900">
                  {MONITORING_STATUS_LABELS[student.monitoringStatus || "auto"]}
                </p>
                {student.monitoringStatusReason ? (
                  <p className="text-xs text-slate-600 pt-0.5">
                    <span className="font-medium text-slate-800">Rationale:</span>{" "}
                    {student.monitoringStatusReason}
                  </p>
                ) : (
                  <p className="text-xs text-slate-500">
                    Following active threshold rules with no manual override.
                  </p>
                )}
                {student.monitoringStatusUpdatedBy && (
                  <p className="text-[11px] text-slate-400 font-mono">
                    Updated by {student.monitoringStatusUpdatedBy} ·{" "}
                    {formatDateTime(student.monitoringStatusUpdatedAt || null)}
                  </p>
                )}
              </div>

              <dl className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <dt className="text-slate-500">Recorded Attendance</dt>
                  <dd className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
                    {student.attendancePercentage !== null &&
                    student.attendancePercentage !== undefined
                      ? `${student.attendancePercentage}%`
                      : "Not entered"}
                  </dd>
                  <dd className="mt-0.5 text-[11px] text-slate-400">
                    {student.attendancePercentage !== null &&
                    student.attendancePercentage !== undefined
                      ? "Measured by faculty"
                      : "Using VLE proxy if available"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Linked OULAD ID</dt>
                  <dd className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
                    {student.ouladId || "Not linked"}
                  </dd>
                  <dd className="mt-0.5 text-[11px] text-slate-400">
                    Matches CSV batch uploads
                  </dd>
                </div>
              </dl>
            </div>
          ) : (
            <form onSubmit={handleSaveDecision} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Monitoring Status</label>
                  <select
                    value={decisionStatus}
                    onChange={(e) => setDecisionStatus(e.target.value)}
                    className={inputClass}
                  >
                    {Object.entries(MONITORING_STATUS_LABELS).map(([val, lbl]) => (
                      <option key={val} value={val}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Direct Attendance % (0–100)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.1}
                    value={attendanceInput}
                    onChange={(e) => setAttendanceInput(e.target.value)}
                    placeholder="Leave blank if unrecorded"
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    OULAD Student ID (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={32}
                    value={ouladInput}
                    onChange={(e) => setOuladInput(e.target.value)}
                    placeholder="e.g. 58400"
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Reason for Override {decisionStatus !== "auto" ? "*" : "(Optional)"}
                  </label>
                  <input
                    type="text"
                    required={decisionStatus !== "auto"}
                    minLength={decisionStatus !== "auto" ? 3 : undefined}
                    maxLength={400}
                    value={decisionReason}
                    onChange={(e) => setDecisionReason(e.target.value)}
                    placeholder="Document teacher rationale..."
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingDecision(false)}
                  className={`h-8 px-3 font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer ${focusRingClass}`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingDecision}
                  className={`h-8 px-3.5 font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer disabled:opacity-60 ${focusRingClass}`}
                >
                  {savingDecision ? "Saving..." : "Save Decision"}
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* Weakness & Strength Analysis */}
      <section className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/80">
          <h2 className="text-sm font-semibold text-slate-900">
            Weakness &amp; Strength Analysis
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Evaluated against your configured benchmarks. Measured faculty metrics and inferred VLE
            proxies are explicitly marked.
          </p>
        </div>

        {/* Indicator Progress Matrix */}
        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-100 border-b border-slate-200/80">
          {analysis.indicators.map((ind, idx) => {
            const colors = getIndicatorColors(ind.status);
            return (
              <div
                key={ind.key}
                className={`p-5 space-y-2 ${idx >= 2 ? "border-t border-slate-100" : ""}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <p className="text-[13px] font-medium text-slate-900">{ind.label}</p>
                      <span className="text-[11px] text-slate-400">
                        · {ind.dataOrigin === "measured" ? "Measured" : "Inferred"}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 font-mono">{ind.thresholdLabel}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-semibold font-mono text-slate-900 tabular-nums">
                      {ind.displayValue}
                    </p>
                    <p className={`text-[11px] font-medium ${colors.text}`}>{colors.label}</p>
                  </div>
                </div>

                <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${colors.bar}`}
                    style={{ width: `${ind.progressPct}%` }}
                  />
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">{ind.detail}</p>
              </div>
            );
          })}
        </div>

        {/* Weak vs Strong Split */}
        <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80">
          <div className="p-5 space-y-3">
            <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-red-600" />
              <span>Weak Areas ({analysis.weakAreas.length})</span>
            </h3>
            {analysis.weakAreas.length === 0 ? (
              <p className="text-xs text-slate-500">
                {analysis.hasPredictionData
                  ? "No metrics currently fall below your warning thresholds."
                  : "No assessment records linked yet to evaluate weak areas."}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {analysis.weakAreas.map((w) => (
                  <li key={w.key} className="py-2.5 first:pt-0 last:pb-0 space-y-0.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-900">{w.label}</span>
                      <span className="text-[11px] text-slate-400 capitalize">{w.dataOrigin}</span>
                    </div>
                    <p className="text-slate-600 leading-relaxed">{w.detail}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="p-5 space-y-3">
            <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-600" />
              <span>Strong Areas ({analysis.strongAreas.length})</span>
            </h3>
            {analysis.strongAreas.length === 0 ? (
              <p className="text-xs text-slate-500">
                No indicators have reached the strong benchmark yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {analysis.strongAreas.map((s) => (
                  <li key={s.key} className="py-2.5 first:pt-0 last:pb-0 space-y-0.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-900">{s.label}</span>
                      <span className="text-[11px] text-slate-400 capitalize">{s.dataOrigin}</span>
                    </div>
                    <p className="text-slate-600 leading-relaxed">{s.detail}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Attention Summary Strip */}
        {analysis.areasRequiringAttention.length > 0 && (
          <div className="px-5 py-3.5 bg-amber-50/50 border-t border-amber-200/80 space-y-1.5">
            <h3 className="text-xs font-semibold text-amber-900">
              Areas Requiring Teacher Attention
            </h3>
            <ul className="list-disc pl-4 space-y-0.5 text-xs text-amber-950/90">
              {analysis.areasRequiringAttention.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Performance Trends & Measured Activity Snapshot */}
      <section className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Performance Trends &amp; Activity Overview
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">{analysis.trend.summary}</p>
          </div>

          <div className="inline-flex items-center gap-1.5 text-xs font-medium shrink-0">
            {analysis.trend.direction === "improving" && (
              <>
                <TrendingDown className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                <span className="text-emerald-700">Improving</span>
              </>
            )}
            {analysis.trend.direction === "declining" && (
              <>
                <TrendingUp className="w-3.5 h-3.5 text-red-600" aria-hidden="true" />
                <span className="text-red-700">Risk Increasing</span>
              </>
            )}
            {analysis.trend.direction === "stable" && (
              <>
                <Minus className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                <span className="text-slate-700">Stable</span>
              </>
            )}
            {analysis.trend.direction === "insufficient_data" && (
              <span className="text-slate-500">Insufficient History</span>
            )}
            <span className="text-[11px] text-slate-400">
              · {analysis.trend.dataOrigin === "measured" ? "Measured" : "Inferred"}
            </span>
          </div>
        </div>

        {analysis.hasPredictionData && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 border-b border-slate-200/80 bg-slate-50/40 text-xs tabular-nums">
            <div className="px-4 py-3">
              <p className="text-slate-500">Avg Score</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                {analysis.measuredOverview.avgScore !== null
                  ? `${analysis.measuredOverview.avgScore.toFixed(1)}%`
                  : "—"}
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-slate-500">Weighted Score</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                {analysis.measuredOverview.weightedScore !== null
                  ? analysis.measuredOverview.weightedScore.toFixed(1)
                  : "—"}
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-slate-500">Submissions</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                {analysis.measuredOverview.submissionsCount ?? "—"}
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-slate-500">60-Day Clicks</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                {analysis.measuredOverview.totalClicks !== null
                  ? analysis.measuredOverview.totalClicks.toLocaleString()
                  : "—"}
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-slate-500">Active Days</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                {analysis.measuredOverview.activeDays !== null
                  ? `${analysis.measuredOverview.activeDays} / 60`
                  : "—"}
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-slate-500">14-Day Clicks</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                {analysis.measuredOverview.recentClicks14d !== null
                  ? analysis.measuredOverview.recentClicks14d.toLocaleString()
                  : "—"}
              </p>
            </div>
          </div>
        )}

        <div className="p-5">
          {analysis.trend.points.length >= 2 ? (
            <PerformanceTrendChart points={analysis.trend.points} settings={settings} />
          ) : (
            <p className="py-4 text-xs text-slate-500">
              {predictions.length === 1
                ? "One assessment is currently recorded. Run a follow-up prediction later in the term to plot longitudinal risk and score curves."
                : "No longitudinal prediction points recorded yet for this student."}
            </p>
          )}
        </div>
      </section>

      {/* Rule-Based Suggested Interventions */}
      <section className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/80">
          <h2 className="text-sm font-semibold text-slate-900">Suggested Intervention Actions</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Generated from deterministic threshold rules. Accept, customize, dismiss, or assign as a
            tracked task.
          </p>
        </div>

        {analysis.suggestedInterventions.length === 0 ? (
          <p className="px-5 py-8 text-xs text-slate-500 text-center">
            No rule-based suggestions available until assessment data is linked.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {analysis.suggestedInterventions.map((sug) => {
              const isEditing = editingRecKey === sug.key;
              return (
                <li key={sug.key} className="px-5 py-4 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-[13px] font-medium text-slate-900">{sug.title}</p>
                        <span className="text-xs text-slate-400">
                          · {INTERVENTION_CATEGORY_LABELS[sug.category]} ({sug.dataOrigin})
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">{sug.rationale}</p>
                    </div>

                    {sug.override && (
                      <span
                        className={`shrink-0 text-xs font-medium capitalize ${
                          sug.override.status === "accepted"
                            ? "text-emerald-700"
                            : sug.override.status === "modified"
                              ? "text-blue-700"
                              : "text-slate-500"
                        }`}
                      >
                        Teacher {sug.override.status}
                      </span>
                    )}
                  </div>

                  {sug.override && (
                    <div className="pl-3 border-l-2 border-slate-200 text-xs space-y-0.5 text-slate-600">
                      {sug.override.customAction && (
                        <p className="text-slate-900">
                          <span className="font-medium">Custom Action:</span>{" "}
                          {sug.override.customAction}
                        </p>
                      )}
                      {sug.override.reason && (
                        <p>
                          <span className="font-medium text-slate-700">Reason:</span>{" "}
                          {sug.override.reason}
                        </p>
                      )}
                      <p className="text-[11px] font-mono text-slate-400">
                        {sug.override.updatedByName} · {formatDateTime(sug.override.updatedAt)}
                      </p>
                    </div>
                  )}

                  {canManage && !isEditing && (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        disabled={savingRec}
                        onClick={() => void handleRecommendationOverride(sug.key, "accepted")}
                        className={`h-7 px-2.5 text-xs font-medium text-emerald-700 bg-white border border-slate-200 rounded-md hover:bg-emerald-50 hover:border-emerald-200 cursor-pointer ${focusRingClass}`}
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRecKey(sug.key);
                          setRecCustomAction(sug.override?.customAction || sug.title);
                          setRecReason(sug.override?.reason || "");
                        }}
                        className={`h-7 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer ${focusRingClass}`}
                      >
                        Modify
                      </button>
                      <button
                        type="button"
                        disabled={savingRec}
                        onClick={() =>
                          void handleRecommendationOverride(
                            sug.key,
                            "dismissed",
                            "",
                            "Dismissed by teacher based on direct classroom context."
                          )
                        }
                        className={`h-7 px-2.5 text-xs font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer ${focusRingClass}`}
                      >
                        Dismiss
                      </button>
                      <button
                        type="button"
                        onClick={() => openInterventionFromSuggestion(sug)}
                        className={`ml-auto inline-flex items-center gap-1 h-7 px-2.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer ${focusRingClass}`}
                      >
                        <Plus className="w-3 h-3" aria-hidden="true" />
                        <span>Assign as Task</span>
                      </button>
                    </div>
                  )}

                  {canManage && isEditing && (
                    <div className="pt-2 space-y-2.5 text-xs max-w-2xl">
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">
                          Custom Teacher Action *
                        </label>
                        <input
                          type="text"
                          value={recCustomAction}
                          onChange={(e) => setRecCustomAction(e.target.value)}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">
                          Reason / Context
                        </label>
                        <input
                          type="text"
                          value={recReason}
                          onChange={(e) => setRecReason(e.target.value)}
                          placeholder="Why this action was customized..."
                          className={inputClass}
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingRecKey(null)}
                          className="h-8 px-3 font-medium text-slate-700 bg-white border border-slate-200 rounded-md cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={savingRec || recCustomAction.trim().length < 3}
                          onClick={() =>
                            void handleRecommendationOverride(
                              sug.key,
                              "modified",
                              recCustomAction.trim(),
                              recReason.trim()
                            )
                          }
                          className="h-8 px-3 font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer disabled:opacity-50"
                        >
                          Save Override
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Bottom 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Goals + Interventions */}
        <div className="lg:col-span-6 space-y-6">
          {/* Improvement Goals */}
          <section className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Improvement Goals ({targets.length})
              </h2>
              {canManage && (
                <button
                  type="button"
                  onClick={() => setShowTargetForm((v) => !v)}
                  className={`inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline cursor-pointer ${focusRingClass}`}
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add Goal</span>
                </button>
              )}
            </div>

            {showTargetForm && canManage && (
              <form
                onSubmit={handleAddTarget}
                className="px-5 py-4 bg-slate-50/70 border-b border-slate-200/80 space-y-3 text-xs"
              >
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Goal Title *</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={targetTitle}
                    onChange={(e) => setTargetTitle(e.target.value)}
                    placeholder="e.g., Raise average assessment score to 65%"
                    className={inputClass}
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Metric</label>
                    <select
                      value={targetMetric}
                      onChange={(e) => setTargetMetric(e.target.value)}
                      className={inputClass}
                    >
                      <option value="assessment_score">Assessment %</option>
                      <option value="attendance">Attendance %</option>
                      <option value="engagement_clicks">VLE Clicks</option>
                      <option value="submissions">Submissions</option>
                      <option value="custom">Custom</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Current</label>
                    <input
                      type="number"
                      step="any"
                      value={targetCurrent}
                      onChange={(e) => setTargetCurrent(e.target.value)}
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Target</label>
                    <input
                      type="number"
                      step="any"
                      value={targetValue}
                      onChange={(e) => setTargetValue(e.target.value)}
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="w-44">
                    <label className="block font-medium text-slate-700 mb-1">Target Date</label>
                    <input
                      type="date"
                      value={targetDeadline}
                      onChange={(e) => setTargetDeadline(e.target.value)}
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setShowTargetForm(false)}
                      className="h-8 px-3 font-medium text-slate-700 bg-white border border-slate-200 rounded-md cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingTarget}
                      className="h-8 px-3 font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer disabled:opacity-60"
                    >
                      {savingTarget ? "Saving..." : "Save Goal"}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {targets.length === 0 ? (
              <p className="px-5 py-8 text-xs text-slate-500 text-center">
                No individual improvement goals set yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {targets.map((t) => (
                  <li
                    key={t.id}
                    className="px-5 py-3 flex items-start justify-between gap-3 hover:bg-slate-50/60 transition-colors"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <button
                        type="button"
                        disabled={!canManage}
                        onClick={() => void handleToggleTarget(t.id, !t.achieved)}
                        aria-label={t.achieved ? "Mark goal incomplete" : "Mark goal achieved"}
                        className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 cursor-pointer disabled:cursor-default ${
                          t.achieved
                            ? "bg-emerald-600 border-emerald-600 text-white"
                            : "bg-white border-slate-300"
                        }`}
                      >
                        {t.achieved && <Check className="w-3 h-3" />}
                      </button>
                      <div className="min-w-0">
                        <p
                          className={`text-xs font-medium ${
                            t.achieved ? "line-through text-slate-400" : "text-slate-900"
                          }`}
                        >
                          {t.title}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                          {t.currentValue !== null ? `${t.currentValue}${t.unit}` : ""}
                          {t.targetValue !== null
                            ? `${t.currentValue !== null ? " → " : "Target "}${t.targetValue}${t.unit}`
                            : ""}
                          {t.deadline ? ` · Due ${formatDate(t.deadline)}` : ""}
                        </p>
                      </div>
                    </div>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteTarget(t.id)}
                        aria-label="Delete target"
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Student Interventions */}
          <section className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Interventions ({interventions.length})
              </h2>
              <button
                type="button"
                onClick={() => onNavigate("interventions")}
                className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
              >
                Open tracker
              </button>
            </div>

            {interventions.length === 0 ? (
              <p className="px-5 py-8 text-xs text-slate-500 text-center">
                No interventions assigned to this student yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {interventions.map((inv) => (
                  <li key={inv.id} className="px-5 py-3.5 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-medium text-slate-900">{inv.title}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {INTERVENTION_CATEGORY_LABELS[inv.category]}
                          {inv.deadline ? ` · Due ${formatDate(inv.deadline)}` : ""}
                          {inv.followUpDate ? ` · Follow-up ${formatDate(inv.followUpDate)}` : ""}
                        </p>
                      </div>
                      {canManage ? (
                        <select
                          value={inv.status}
                          onChange={(e) => void handleQuickInterventionStatus(inv, e.target.value)}
                          aria-label={`Status for ${inv.title}`}
                          className="h-7 px-2 text-[11px] font-medium bg-white border border-slate-200 rounded-md"
                        >
                          <option value="pending">Pending</option>
                          <option value="in_progress">In Progress</option>
                          <option value="completed">Completed</option>
                        </select>
                      ) : (
                        <span className="text-[11px] font-medium text-slate-600 capitalize">
                          {inv.status.replace("_", " ")}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] font-mono text-slate-600 tabular-nums pt-0.5">
                      <span>
                        <span className="font-sans text-slate-400">Baseline:</span>{" "}
                        {inv.baselineMetrics.riskProbability !== null
                          ? `${(inv.baselineMetrics.riskProbability * 100).toFixed(1)}%`
                          : "—"}{" "}
                        /{" "}
                        {inv.baselineMetrics.avgScore !== null
                          ? `${inv.baselineMetrics.avgScore.toFixed(1)}%`
                          : "—"}
                      </span>
                      <span>
                        <span className="font-sans text-slate-400">Outcome:</span>{" "}
                        {inv.outcomeMetrics.riskProbability !== null
                          ? `${(inv.outcomeMetrics.riskProbability * 100).toFixed(1)}%`
                          : "Pending"}
                        {inv.outcomeMetrics.avgScore !== null
                          ? ` / ${inv.outcomeMetrics.avgScore.toFixed(1)}%`
                          : ""}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Right Column: Notes & Previous Alerts */}
        <div className="lg:col-span-6 space-y-6">
          {/* Teacher Remarks & Private Notes */}
          <section className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                {canManage ? "Teacher Remarks & Notes" : "Teacher Remarks"} ({visibleNotes.length})
              </h2>

              {canManage && (
                <div className="flex items-center gap-3 text-xs">
                  {["all", "shared", "private"].map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setNoteFilter(tab)}
                      className={`capitalize cursor-pointer transition-colors ${
                        noteFilter === tab
                          ? "font-semibold text-slate-900 underline underline-offset-4"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {canManage && (
              <form
                onSubmit={handleAddNote}
                className="px-5 py-4 bg-slate-50/60 border-b border-slate-200/80 space-y-2.5 text-xs"
              >
                <textarea
                  rows={2}
                  required
                  minLength={2}
                  maxLength={1200}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Write an academic observation, advising remark, or confidential faculty note..."
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <select
                      value={noteCategory}
                      onChange={(e) => setNoteCategory(e.target.value)}
                      className="h-8 px-2 bg-white border border-slate-200 rounded-md text-xs"
                    >
                      <option value="remark">General Remark</option>
                      <option value="academic">Academic</option>
                      <option value="attendance">Attendance</option>
                      <option value="behavior">Participation</option>
                      <option value="counseling">Counseling</option>
                    </select>
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={notePrivate}
                        onChange={(e) => setNotePrivate(e.target.checked)}
                        className="rounded border-slate-300 text-slate-900"
                      />
                      <Lock className="w-3 h-3 text-slate-400" aria-hidden="true" />
                      <span>Private (teacher-only)</span>
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={savingNote || noteText.trim().length < 2}
                    className={`h-8 px-3 font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer disabled:opacity-50 ${focusRingClass}`}
                  >
                    {savingNote ? "Saving..." : "Add Note"}
                  </button>
                </div>
              </form>
            )}

            {visibleNotes.length === 0 ? (
              <p className="px-5 py-8 text-xs text-slate-500 text-center">
                No teacher notes recorded for this filter.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {visibleNotes.map((note) => (
                  <li
                    key={note.id}
                    className={`px-5 py-3.5 space-y-1 ${note.isPrivate ? "bg-amber-50/30" : ""}`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-medium text-slate-900 truncate">
                          {note.authorName}
                        </span>
                        <span className="text-slate-400 capitalize">· {note.category}</span>
                        {note.isPrivate && (
                          <span className="inline-flex items-center gap-0.5 text-amber-700 font-medium">
                            · <Lock className="w-2.5 h-2.5" aria-hidden="true" /> Private
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-slate-400">
                          {formatDateTime(note.createdAt)}
                        </span>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteNote(note.id)}
                            aria-label="Delete note"
                            className="text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                      {note.text}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Previous Alerts */}
          <section className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Previous Alerts ({alerts.length})
              </h2>
              <button
                type="button"
                onClick={() => onNavigate("alerts")}
                className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
              >
                All alerts
              </button>
            </div>

            {alerts.length === 0 ? (
              <p className="px-5 py-8 text-xs text-slate-500 text-center">
                No alerts recorded for this student.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {alerts.map((al) => (
                  <li key={al.id} className="px-5 py-3 space-y-0.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium text-slate-900">{al.title}</p>
                      <span className="shrink-0 text-[11px] capitalize text-slate-500">
                        <span
                          className={
                            al.severity === "high"
                              ? "text-red-700 font-medium"
                              : al.severity === "medium"
                                ? "text-amber-700 font-medium"
                                : "text-slate-600"
                          }
                        >
                          {al.severity}
                        </span>{" "}
                        · {al.status.replace("_", " ")}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-slate-400">
                      {al.source === "model" ? "Model Alert" : "Teacher Manual"} ·{" "}
                      {formatDateTime(al.createdAt)} · {al.notes.length} note(s)
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* Assign Intervention Modal */}
      {invModalOpen && canManage && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="profile-inv-modal"
        >
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 id="profile-inv-modal" className="text-base font-semibold text-slate-900">
                Assign Intervention to {student.name}
              </h2>
              <button
                type="button"
                onClick={() => setInvModalOpen(false)}
                aria-label="Close modal"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateIntervention} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Intervention Task Title *
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={invTitle}
                  onChange={(e) => setInvTitle(e.target.value)}
                  placeholder="e.g., Weekly assessment coaching & missing lab plan"
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Category</label>
                  <select
                    value={invCategory}
                    onChange={(e) => setInvCategory(e.target.value)}
                    className={inputClass}
                  >
                    {Object.entries(INTERVENTION_CATEGORY_LABELS).map(([k, v]) => (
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
                    value={invDeadline}
                    onChange={(e) => setInvDeadline(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Follow-Up Date</label>
                  <input
                    type="date"
                    value={invFollowUp}
                    onChange={(e) => setInvFollowUp(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Action Plan Notes</label>
                <textarea
                  rows={3}
                  value={invDesc}
                  onChange={(e) => setInvDesc(e.target.value)}
                  placeholder="Specific steps, resources, or milestones..."
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                />
              </div>
              <p className="text-[11px] text-slate-500">
                Current baseline risk, assessment average, attendance, and clicks are captured
                automatically for before-and-after comparison.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setInvModalOpen(false)}
                  className="h-8 px-3 font-medium text-slate-700 bg-white border border-slate-200 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingInv}
                  className="h-8 px-3.5 font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer disabled:opacity-60"
                >
                  {savingInv ? "Assigning..." : "Assign Task"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Custom Alert Modal */}
      {alertModalOpen && canManage && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="profile-alert-modal"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 id="profile-alert-modal" className="text-base font-semibold text-slate-900">
                Create Custom Alert for {student.name}
              </h2>
              <button
                type="button"
                onClick={() => setAlertModalOpen(false)}
                aria-label="Close modal"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateAlert} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Alert Title *</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={alertTitle}
                  onChange={(e) => setAlertTitle(e.target.value)}
                  placeholder="e.g., Missed two consecutive lab sessions"
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Category</label>
                  <select
                    value={alertCategory}
                    onChange={(e) => setAlertCategory(e.target.value)}
                    className={inputClass}
                  >
                    <option value="custom">Custom Teacher Alert</option>
                    <option value="low_attendance">Low Attendance</option>
                    <option value="low_assessment">Low Assessment</option>
                    <option value="low_engagement">Low Engagement</option>
                    <option value="declining_performance">Declining Performance</option>
                    <option value="high_risk">High Risk</option>
                    <option value="medium_risk">Medium Risk</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Severity</label>
                  <select
                    value={alertSeverity}
                    onChange={(e) => setAlertSeverity(e.target.value)}
                    className={inputClass}
                  >
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Initial Note</label>
                <textarea
                  rows={2}
                  value={alertNote}
                  onChange={(e) => setAlertNote(e.target.value)}
                  placeholder="Optional outreach or action context..."
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAlertModalOpen(false)}
                  className="h-8 px-3 font-medium text-slate-700 bg-white border border-slate-200 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAlert}
                  className="h-8 px-3.5 font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer disabled:opacity-60"
                >
                  {savingAlert ? "Creating..." : "Create Alert"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export { StudentProfilePage };
