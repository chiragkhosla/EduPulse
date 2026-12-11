import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  BrainCircuit,
  Eye,
  RefreshCw,
  RotateCcw,
  Star,
  TrendingDown,
  TrendingUp,
  UploadCloud,
  UserPlus,
  Users
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { dashboardApi } from "../services/apiClient";

const focusRingClass =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1";

function formatDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, { dateStyle: "medium" });
}

function getRiskIndicator(category) {
  if (category === "high") return { dot: "bg-red-600", text: "text-red-700" };
  if (category === "medium") return { dot: "bg-amber-500", text: "text-amber-700" };
  if (category === "low") return { dot: "bg-emerald-600", text: "text-emerald-700" };
  return { dot: "bg-slate-300", text: "text-slate-500" };
}

function DashboardPage({ onNavigate }) {
  const { session } = useAuth();
  const token = session?.accessToken || "";
  const user = session?.user;
  const canManage = user?.role === "teacher" || user?.role === "admin";

  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [moduleFilter, setModuleFilter] = useState("All");
  const [presentationFilter, setPresentationFilter] = useState("All");
  const [riskFilter, setRiskFilter] = useState("all");
  const [performanceFilter, setPerformanceFilter] = useState("all");

  const loadDashboard = useCallback(
    async (signal) => {
      if (!token) return;
      setLoading(true);
      setError(null);
      try {
        const res = await dashboardApi.getOverview(
          token,
          {
            module: moduleFilter,
            presentation: presentationFilter,
            riskCategory: riskFilter,
            performance: performanceFilter
          },
          signal
        );
        setOverview(res);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Unable to load dashboard overview.");
      } finally {
        setLoading(false);
      }
    },
    [token, moduleFilter, presentationFilter, riskFilter, performanceFilter]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadDashboard(controller.signal);
    return () => controller.abort();
  }, [loadDashboard]);

  const hasFilters =
    moduleFilter !== "All" ||
    presentationFilter !== "All" ||
    riskFilter !== "all" ||
    performanceFilter !== "all";

  const clearFilters = () => {
    setModuleFilter("All");
    setPresentationFilter("All");
    setRiskFilter("all");
    setPerformanceFilter("all");
  };

  const kpis = overview?.kpis;
  const settings = overview?.settings;
  const summaries = overview?.studentSummaries || [];
  const recentAlerts = overview?.recentAlerts || [];
  const pendingInterventions = overview?.pendingInterventions || [];

  const totalForBar = Math.max(1, kpis?.totalStudents || 0);
  const highPctBar = ((kpis?.highRiskCount || 0) / totalForBar) * 100;
  const medPctBar = ((kpis?.mediumRiskCount || 0) / totalForBar) * 100;
  const lowPctBar = ((kpis?.lowRiskCount || 0) / totalForBar) * 100;
  const unassessedPctBar = Math.max(0, 100 - highPctBar - medPctBar - lowPctBar);

  const selectClass = `h-8 px-2.5 text-xs text-slate-700 bg-white border border-slate-200 rounded-md hover:border-slate-300 transition-colors ${focusRingClass}`;

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Academic Risk Overview
          </h1>
          <p className="mt-0.5 text-[13px] text-slate-500">
            {canManage
              ? `Signed in as ${user?.name} · Monitoring cohorts against your configured risk thresholds.`
              : `Signed in as ${user?.name} · Review your academic standing and advising updates.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadDashboard()}
            disabled={loading}
            title="Refresh data"
            aria-label="Refresh dashboard"
            className={`inline-flex items-center justify-center h-8 px-2.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer disabled:opacity-50 ${focusRingClass}`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          </button>

          {canManage && (
            <>
              <button
                type="button"
                onClick={() => onNavigate("students", { openAddStudent: true })}
                className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer ${focusRingClass}`}
              >
                <UserPlus className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                <span>Add Student</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate("predictions", { predictionTab: "csv" })}
                className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer ${focusRingClass}`}
              >
                <UploadCloud className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                <span>Upload CSV</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate("predictions", { predictionTab: "individual" })}
                className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap cursor-pointer ${focusRingClass}`}
              >
                <BrainCircuit className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Run Prediction</span>
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 px-4 py-3 text-xs text-red-800 bg-red-50/80 border border-red-200 rounded-lg"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="px-2.5 py-1 font-medium bg-white border border-red-200 rounded hover:bg-red-50 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Unified Executive Metrics + Live Distribution Panel */}
      <section className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80">
          <div className="px-5 py-4">
            <p className="text-xs font-medium text-slate-500">Enrolled Students</p>
            <p className="mt-1.5 text-2xl font-semibold font-mono text-slate-900 tabular-nums">
              {loading ? "—" : kpis?.totalStudents ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {hasFilters
                ? `Filtered from ${kpis?.totalAllStudents ?? 0} enrolled`
                : `${kpis?.priorityCount ?? 0} priority · ${kpis?.monitoredCount ?? 0} watchlist`}
            </p>
          </div>

          <div className="px-5 py-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-500">High Risk</p>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                &ge; {settings?.highRiskMin ?? 70}%
              </span>
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <p className="text-2xl font-semibold font-mono text-red-700 tabular-nums">
                {loading ? "—" : kpis?.highRiskCount ?? 0}
              </p>
              {!loading && (kpis?.mediumRiskCount ?? 0) > 0 && (
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  +{kpis?.mediumRiskCount} medium
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {loading ? "—" : `${kpis?.decliningCount ?? 0} declining · ${kpis?.improvingCount ?? 0} improving`}
            </p>
          </div>

          <div className="px-5 py-4">
            <p className="text-xs font-medium text-slate-500">Needs Attention</p>
            <p className="mt-1.5 text-2xl font-semibold font-mono text-slate-900 tabular-nums">
              {loading ? "—" : kpis?.immediateAttentionCount ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              High risk, priority, alerts, or 2+ weak areas
            </p>
          </div>

          <div className="px-5 py-4">
            <p className="text-xs font-medium text-slate-500">Active Advising</p>
            <p className="mt-1.5 text-2xl font-semibold font-mono text-slate-900 tabular-nums">
              {loading ? "—" : kpis?.pendingInterventionsCount ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              Pending interventions · {kpis?.openAlertsCount ?? 0} open alerts
            </p>
          </div>
        </div>

        {/* Integrated Proportional Risk Distribution Bar */}
        {!loading && kpis && kpis.totalStudents > 0 && (
          <div className="border-t border-slate-200/80 px-5 py-3.5 bg-slate-50/50 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-slate-600 tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-red-600" />
                  High <span className="font-mono font-medium text-slate-900">{kpis.highRiskCount}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  Medium <span className="font-mono font-medium text-slate-900">{kpis.mediumRiskCount}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-600" />
                  Low <span className="font-mono font-medium text-slate-900">{kpis.lowRiskCount}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-slate-300" />
                  Unassessed{" "}
                  <span className="font-mono font-medium text-slate-900">{kpis.unassessedCount}</span>
                </span>
              </div>

              <div className="flex items-center gap-3 text-[11px] text-slate-500">
                <span className="font-mono tabular-nums hidden sm:inline">
                  Low 0–{settings?.lowRiskMax}% · Med {settings?.mediumRiskMin}–{settings?.mediumRiskMax}% · High &ge;{settings?.highRiskMin}%
                </span>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => onNavigate("settings")}
                    className={`font-medium text-blue-700 hover:text-blue-900 hover:underline cursor-pointer ${focusRingClass}`}
                  >
                    Edit thresholds
                  </button>
                )}
              </div>
            </div>

            <div className="h-1.5 w-full bg-slate-200/80 rounded-full overflow-hidden flex">
              {highPctBar > 0 && (
                <div
                  className="bg-red-600 h-full transition-all duration-200"
                  style={{ width: `${highPctBar}%` }}
                  title={`High Risk: ${kpis.highRiskCount}`}
                />
              )}
              {medPctBar > 0 && (
                <div
                  className="bg-amber-500 h-full transition-all duration-200"
                  style={{ width: `${medPctBar}%` }}
                  title={`Medium Risk: ${kpis.mediumRiskCount}`}
                />
              )}
              {lowPctBar > 0 && (
                <div
                  className="bg-emerald-600 h-full transition-all duration-200"
                  style={{ width: `${lowPctBar}%` }}
                  title={`Low Risk: ${kpis.lowRiskCount}`}
                />
              )}
              {unassessedPctBar > 0 && (
                <div
                  className="bg-slate-300 h-full transition-all duration-200"
                  style={{ width: `${unassessedPctBar}%` }}
                  title={`Not Assessed: ${kpis.unassessedCount}`}
                />
              )}
            </div>
          </div>
        )}
      </section>

      {/* Monitored Students Table with Integrated Filter Toolbar */}
      <section className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/80 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Student Attention Overview
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Select any student to inspect weakness analysis, teacher overrides, notes, and interventions.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("students")}
              className={`inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900 hover:underline cursor-pointer ${focusRingClass}`}
            >
              <span>All Students</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {canManage && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <select
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value)}
                aria-label="Filter by module"
                className={selectClass}
              >
                <option value="All">All Modules</option>
                {(overview?.filterOptions.modules || []).map((m) => (
                  <option key={m} value={m}>
                    Module {m}
                  </option>
                ))}
              </select>

              <select
                value={presentationFilter}
                onChange={(e) => setPresentationFilter(e.target.value)}
                aria-label="Filter by presentation"
                className={selectClass}
              >
                <option value="All">All Presentations</option>
                {(overview?.filterOptions.presentations || []).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>

              <select
                value={riskFilter}
                onChange={(e) => setRiskFilter(e.target.value)}
                aria-label="Filter by risk category"
                className={selectClass}
              >
                <option value="all">All Risk Tiers</option>
                <option value="high">High Risk (&ge; {settings?.highRiskMin ?? 70}%)</option>
                <option value="medium">
                  Medium Risk ({settings?.mediumRiskMin ?? 40}–{settings?.mediumRiskMax ?? 69}%)
                </option>
                <option value="low">Low Risk (0–{settings?.lowRiskMax ?? 39}%)</option>
                <option value="unassessed">Not Yet Assessed</option>
              </select>

              <select
                value={performanceFilter}
                onChange={(e) => setPerformanceFilter(e.target.value)}
                aria-label="Filter by performance status"
                className={selectClass}
              >
                <option value="all">All Performance States</option>
                <option value="immediate_attention">Immediate Attention Needed</option>
                <option value="priority">Priority Marked</option>
                <option value="monitored">On Watchlist</option>
                <option value="declining">Declining Trend</option>
                <option value="improving">Improving Trend</option>
                <option value="low_assessment">
                  Low Assessment (&lt; {settings?.minAssessmentScore ?? 50}%)
                </option>
                <option value="low_attendance">
                  Low Attendance (&lt; {settings?.attendanceWarningPct ?? 75}%)
                </option>
                <option value="low_engagement">
                  Low Engagement (&lt; {settings?.engagementClicksThreshold ?? 200} clicks)
                </option>
              </select>

              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className={`inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer ${focusRingClass}`}
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          )}
        </div>

        {loading ? (
          <div className="p-5 space-y-2.5 animate-pulse">
            {[1, 2, 3, 4, 5].map((r) => (
              <div key={r} className="h-10 bg-slate-100 rounded" />
            ))}
          </div>
        ) : summaries.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-1.5">
            <Users className="w-6 h-6 text-slate-300 mx-auto" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-800">
              No students match the current filter selection
            </p>
            <p className="text-xs text-slate-500">
              {hasFilters
                ? "Reset your active filters to view all enrolled students."
                : "Add enrolled students or run predictions to populate monitoring data."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[460px]">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead className="sticky top-0 bg-slate-50/95 backdrop-blur-xs border-b border-slate-200/90 text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="py-2.5 px-5">Student</th>
                  <th className="py-2.5 px-3">Module</th>
                  <th className="py-2.5 px-3">Risk Level</th>
                  <th className="py-2.5 px-3 text-right">Avg Score</th>
                  <th className="py-2.5 px-3 text-right">Attendance</th>
                  <th className="py-2.5 px-3">Trend</th>
                  <th className="py-2.5 px-3 text-right">Weak Areas</th>
                  <th className="py-2.5 px-5 text-right">
                    <span className="sr-only">Open Profile</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summaries.slice(0, 15).map((st) => {
                  const riskStyle = getRiskIndicator(st.riskCategory);
                  return (
                    <tr
                      key={st.id}
                      onClick={() => onNavigate("student-profile", { studentId: st.id })}
                      className="group hover:bg-slate-50/80 transition-colors cursor-pointer"
                    >
                      <td className="py-2.5 px-5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium text-slate-900 group-hover:text-blue-700 transition-colors">
                            {st.name}
                          </span>
                          {st.isPriority && (
                            <Star
                              className="w-3.5 h-3.5 fill-amber-400 text-amber-500 shrink-0"
                              aria-label="Priority student"
                            />
                          )}
                          {st.isMonitored && (
                            <Eye
                              className="w-3.5 h-3.5 text-slate-400 shrink-0"
                              aria-label="On watchlist"
                            />
                          )}
                        </div>
                        <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {st.rollNo} · Sem {st.semester}-{st.section}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {st.latestModule ? `${st.latestModule} (${st.latestPresentation})` : "—"}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 text-xs font-medium tabular-nums ${riskStyle.text}`}>
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${riskStyle.dot}`} />
                          <span>{st.riskCategoryLabel}</span>
                          {st.currentRiskPct !== null && (
                            <span className="font-mono text-slate-500">
                              {st.currentRiskPct.toFixed(1)}%
                            </span>
                          )}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-800 tabular-nums whitespace-nowrap">
                        {st.avgScore !== null ? `${st.avgScore.toFixed(1)}%` : "—"}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-800 tabular-nums whitespace-nowrap">
                        {st.attendancePct !== null ? (
                          <span>
                            {st.attendancePct}%
                            {st.attendanceOrigin === "inferred" && (
                              <span className="text-[10px] text-slate-400 font-sans ml-1">VLE</span>
                            )}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-xs">
                        {st.trendDirection === "improving" && (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                            <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
                            Improving
                          </span>
                        )}
                        {st.trendDirection === "declining" && (
                          <span className="inline-flex items-center gap-1 font-medium text-red-700">
                            <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                            Declining
                          </span>
                        )}
                        {st.trendDirection === "stable" && (
                          <span className="text-slate-500">Stable</span>
                        )}
                        {st.trendDirection === "insufficient_data" && (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums">
                        <span
                          className={
                            st.weakAreasCount > 0 ? "font-semibold text-red-700" : "text-slate-400"
                          }
                        >
                          {st.weakAreasCount}
                        </span>
                      </td>
                      <td className="py-2.5 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onNavigate("student-profile", { studentId: st.id });
                          }}
                          className={`inline-flex items-center gap-1 text-xs font-medium text-slate-500 group-hover:text-blue-700 transition-colors cursor-pointer ${focusRingClass}`}
                        >
                          <span>Inspect</span>
                          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Bottom Two-Column Operational Feeds (Hairline Lists, No Nested Cards) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Alerts */}
        <section className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Recent Alerts</h2>
            <button
              type="button"
              onClick={() => onNavigate("alerts")}
              className={`text-xs font-medium text-blue-700 hover:text-blue-900 hover:underline cursor-pointer ${focusRingClass}`}
            >
              View all
            </button>
          </div>

          {recentAlerts.length === 0 ? (
            <p className="px-5 py-10 text-xs text-slate-500 text-center">
              No recent alerts recorded for this filter.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentAlerts.map((al) => {
                const sevDot =
                  al.severity === "high"
                    ? "bg-red-600"
                    : al.severity === "medium"
                      ? "bg-amber-500"
                      : "bg-slate-400";
                const sevText =
                  al.severity === "high"
                    ? "text-red-700"
                    : al.severity === "medium"
                      ? "text-amber-700"
                      : "text-slate-600";

                return (
                  <li
                    key={al.id}
                    className="px-5 py-3 flex items-start justify-between gap-4 hover:bg-slate-50/70 transition-colors text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {al.studentId ? (
                          <button
                            type="button"
                            onClick={() => onNavigate("student-profile", { studentId: al.studentId })}
                            className="font-medium text-slate-900 hover:text-blue-700 hover:underline truncate cursor-pointer"
                          >
                            {al.studentName}
                          </button>
                        ) : (
                          <span className="font-medium text-slate-900 truncate">
                            {al.studentName}
                          </span>
                        )}
                        <span className="text-slate-400 shrink-0">
                          · {al.source === "model" ? "Model" : "Manual"}
                        </span>
                      </div>
                      <p className="text-slate-600 truncate">{al.title}</p>
                      <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {al.codeModule} · {al.notesCount} note(s) · {formatDate(al.createdAt)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 inline-flex items-center gap-1.5 font-medium capitalize pt-0.5 ${sevText}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${sevDot}`} />
                      {al.severity}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Pending Interventions */}
        <section className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Pending Interventions</h2>
            <button
              type="button"
              onClick={() => onNavigate("interventions")}
              className={`text-xs font-medium text-blue-700 hover:text-blue-900 hover:underline cursor-pointer ${focusRingClass}`}
            >
              Open tracker
            </button>
          </div>

          {pendingInterventions.length === 0 ? (
            <p className="px-5 py-10 text-xs text-slate-500 text-center">
              No pending interventions right now.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {pendingInterventions.map((inv) => (
                <li
                  key={inv.id}
                  className="px-5 py-3 flex items-start justify-between gap-4 hover:bg-slate-50/70 transition-colors text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    {inv.studentId ? (
                      <button
                        type="button"
                        onClick={() => onNavigate("student-profile", { studentId: inv.studentId })}
                        className="font-medium text-slate-900 hover:text-blue-700 hover:underline truncate cursor-pointer block"
                      >
                        {inv.studentName}
                      </button>
                    ) : (
                      <p className="font-medium text-slate-900 truncate">{inv.studentName}</p>
                    )}
                    <p className="text-slate-600 truncate">{inv.title}</p>
                    <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                      Due {formatDate(inv.deadline)} · Follow-up {formatDate(inv.followUpDate)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 inline-flex items-center gap-1.5 font-medium capitalize pt-0.5 ${
                      inv.status === "in_progress" ? "text-blue-700" : "text-amber-700"
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        inv.status === "in_progress" ? "bg-blue-600" : "bg-amber-500"
                      }`}
                    />
                    {inv.status.replace("_", " ")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

export { DashboardPage };
