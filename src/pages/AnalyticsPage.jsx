import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  FileSpreadsheet,
  Info,
  RefreshCw,
  SlidersHorizontal
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { predictionsApi } from "../services/apiClient";

const focusRingClass =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1";

function formatDateTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(void 0, { dateStyle: "medium", timeStyle: "short" });
}

function formatShortDate(ymd) {
  if (!ymd) return "";
  const parts = String(ymd).split("-");
  if (parts.length !== 3) return ymd;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(d.getTime())) return ymd;
  return d.toLocaleDateString(void 0, { month: "short", day: "numeric" });
}

function getTierMeta(category) {
  if (category === "high") {
    return { dot: "bg-red-600", text: "text-red-700", label: "High Risk" };
  }
  if (category === "medium") {
    return { dot: "bg-amber-500", text: "text-amber-700", label: "Medium Risk" };
  }
  return { dot: "bg-emerald-600", text: "text-emerald-700", label: "Low Risk" };
}

function AnalyticsPage({ onNavigate }) {
  const { session } = useAuth();
  const token = session?.accessToken || "";
  const role = session?.user.role || "student";
  const canConfigure = role === "teacher" || role === "admin";

  const [analytics, setAnalytics] = useState(null);
  const [modelEval, setModelEval] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [hoveredTrendIdx, setHoveredTrendIdx] = useState(null);

  const loadAnalytics = useCallback(
    async (signal) => {
      if (!token) return;
      setLoading(true);
      setError(null);
      try {
        const [analyticsRes, evalRes] = await Promise.all([
          predictionsApi.getAnalytics(token, signal),
          predictionsApi.getModelEvaluation(token, signal).catch(() => null)
        ]);
        setAnalytics(analyticsRes);
        if (evalRes) setModelEval(evalRes);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Unable to load analytics.");
      } finally {
        setLoading(false);
      }
    },
    [token]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadAnalytics(controller.signal);
    return () => controller.abort();
  }, [loadAnalytics]);

  const summary = analytics?.summary;
  const liveSettings = analytics?.settings;
  const mediumRiskMin = liveSettings?.mediumRiskMin ?? Math.round((summary?.threshold ?? 0.4) * 100);
  const highRiskMin = liveSettings?.highRiskMin ?? Math.round((summary?.highThreshold ?? 0.7) * 100);
  const lowRiskMax = liveSettings?.lowRiskMax ?? Math.max(0, mediumRiskMin - 1);
  const mediumRiskMax = liveSettings?.mediumRiskMax ?? Math.max(mediumRiskMin, highRiskMin - 1);
  const riskTiers = analytics?.riskTiers || [];
  const riskTrend = analytics?.riskTrend || [];

  const maxBucketCount = Math.max(
    1,
    ...(analytics?.probabilityDistribution || []).map((b) => b.count)
  );

  const trendChartWidth = 600;
  const trendChartHeight = 200;
  const trendPadLeft = 40;
  const trendPadRight = 16;
  const trendPadTop = 18;
  const trendPadBottom = 30;
  const trendPlotW = trendChartWidth - trendPadLeft - trendPadRight;
  const trendPlotH = trendChartHeight - trendPadTop - trendPadBottom;

  const trendPoints = riskTrend.map((pt, idx) => {
    const x =
      riskTrend.length <= 1
        ? trendPadLeft + trendPlotW / 2
        : trendPadLeft + (idx / (riskTrend.length - 1)) * trendPlotW;
    const yAvg =
      trendPadTop + trendPlotH - (Math.max(0, Math.min(100, pt.avgProbabilityPct)) / 100) * trendPlotH;
    const yRate =
      trendPadTop + trendPlotH - (Math.max(0, Math.min(100, pt.atRiskRate)) / 100) * trendPlotH;
    return { ...pt, x, yAvg, yRate };
  });

  const avgLinePath = trendPoints
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.yAvg.toFixed(1)}`)
    .join(" ");
  const avgAreaPath =
    trendPoints.length > 1
      ? `${avgLinePath} L${trendPoints[trendPoints.length - 1].x.toFixed(1)},${(trendPadTop + trendPlotH).toFixed(1)} L${trendPoints[0].x.toFixed(1)},${(trendPadTop + trendPlotH).toFixed(1)} Z`
      : "";
  const rateLinePath = trendPoints
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.yRate.toFixed(1)}`)
    .join(" ");
  const medCutoffY =
    trendPadTop + trendPlotH - (Math.max(0, Math.min(100, mediumRiskMin)) / 100) * trendPlotH;

  const activeTrendIdx =
    hoveredTrendIdx !== null && trendPoints[hoveredTrendIdx]
      ? hoveredTrendIdx
      : trendPoints.length > 0
        ? trendPoints.length - 1
        : null;
  const activeTrendPoint = activeTrendIdx !== null ? trendPoints[activeTrendIdx] : null;

  const atRiskRecall =
    modelEval?.selectedEvaluation?.classes?.find((c) => c.label.startsWith("At-risk"))?.recall ?? 0;

  return (
    <div className="space-y-6 min-w-0">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-display font-semibold tracking-tight text-slate-900">
            {role === "student" ? "My Academic Analytics" : "Cohort & Model Analytics"}
          </h1>
          <p className="mt-1 text-[13px] text-slate-500">
            Live cohort risk distribution, OULAD module performance, and model evaluation using
            active policy thresholds (Medium{" "}
            <span className="font-mono font-medium text-slate-700">{mediumRiskMin}%</span> · High{" "}
            <span className="font-mono font-medium text-slate-700">{highRiskMin}%</span>).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canConfigure && onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate("settings")}
              className={`inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap ${focusRingClass}`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              <span>Risk Policy</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadAnalytics()}
            disabled={loading}
            className={`inline-flex items-center justify-center gap-1.5 h-9 px-3.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 ${focusRingClass}`}
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="px-4 py-3 bg-red-50/70 border border-red-200 rounded-lg text-xs text-red-800 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Unified Executive KPI Strip */}
      <section
        aria-label="Analytics summary metrics"
        className="bg-white border border-slate-200/90 rounded-lg overflow-hidden"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80">
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Total Predictions</p>
            {loading ? (
              <div className="mt-2.5 h-7 w-20 bg-slate-100 rounded animate-pulse" />
            ) : (
              <>
                <p className="mt-2 text-2xl font-mono font-semibold tabular-nums tracking-tight text-slate-900">
                  {(summary?.totalPredictions ?? 0).toLocaleString()}
                </p>
                <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                  {summary?.uniqueStudentsPredicted ?? 0} distinct student IDs scored
                </p>
              </>
            )}
          </div>

          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">
              Flagged At-Risk (&ge;{mediumRiskMin}%)
            </p>
            {loading ? (
              <div className="mt-2.5 h-7 w-20 bg-slate-100 rounded animate-pulse" />
            ) : (
              <>
                <p className="mt-2 text-2xl font-mono font-semibold tabular-nums tracking-tight text-red-700">
                  {summary?.atRiskRate ?? 0}%
                </p>
                <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                  {summary?.highRiskCount ?? 0} High · {summary?.mediumRiskCount ?? 0} Med ·{" "}
                  {summary?.lowRiskCount ?? summary?.notAtRiskCount ?? 0} Low
                </p>
              </>
            )}
          </div>

          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Mean Risk Probability</p>
            {loading ? (
              <div className="mt-2.5 h-7 w-20 bg-slate-100 rounded animate-pulse" />
            ) : (
              <>
                <p className="mt-2 text-2xl font-mono font-semibold tabular-nums tracking-tight text-slate-900">
                  {((summary?.avgProbability ?? 0) * 100).toFixed(1)}%
                </p>
                <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                  Avg clicks {summary?.avgClicks ?? 0} · Avg score {summary?.avgScore ?? 0}
                </p>
              </>
            )}
          </div>

          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">
              {role === "student" ? "My Linked Records" : "Enrolled Directory"}
            </p>
            {loading ? (
              <div className="mt-2.5 h-7 w-20 bg-slate-100 rounded animate-pulse" />
            ) : (
              <>
                <p className="mt-2 text-2xl font-mono font-semibold tabular-nums tracking-tight text-slate-900">
                  {(summary?.totalEnrolledStudents ?? 0).toLocaleString()}
                </p>
                <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                  {summary?.enrolledStudentsAssessed ?? 0} of {summary?.totalEnrolledStudents ?? 0}{" "}
                  assessed in directory
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Empty State or Live Analytics Charts */}
      {!loading && (summary?.totalPredictions ?? 0) === 0 ? (
        <section className="bg-white border border-slate-200/90 rounded-lg p-12 text-center space-y-2">
          <BarChart3 className="w-7 h-7 text-slate-300 mx-auto" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-900">No prediction analytics yet</h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            {role === "student"
              ? "No predictions have been linked to your student account yet."
              : "Run an individual prediction or upload a CSV cohort from the Predictions module. Analytics populate automatically."}
          </p>
        </section>
      ) : (
        <>
          {/* Row 1: Risk Tier Breakdown + Cohort Risk Trend */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <section className="lg:col-span-5 bg-white border border-slate-200/90 rounded-lg p-5 flex flex-col justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Risk Tier Breakdown
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Low (0–{lowRiskMax}%) · Medium ({mediumRiskMin}–{mediumRiskMax}%) · High ({highRiskMin}–100%)
                </p>

                {loading ? (
                  <div className="mt-5 space-y-3 animate-pulse">
                    <div className="h-2.5 bg-slate-100 rounded-full" />
                    <div className="h-28 bg-slate-50 rounded-md" />
                  </div>
                ) : (
                  <div className="mt-5 space-y-5">
                    <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden flex">
                      {riskTiers.map((tier) => {
                        const color =
                          tier.key === "high"
                            ? "bg-red-600"
                            : tier.key === "medium"
                              ? "bg-amber-500"
                              : "bg-emerald-600";
                        return tier.pct > 0 ? (
                          <div
                            key={tier.key}
                            className={`${color} h-full transition-all duration-300`}
                            style={{ width: `${tier.pct}%` }}
                            title={`${tier.label}: ${tier.count} (${tier.pct}%)`}
                          />
                        ) : null;
                      })}
                    </div>

                    <div className="divide-y divide-slate-100 border-t border-slate-100">
                      {riskTiers.map((tier) => {
                        const dot =
                          tier.key === "high"
                            ? "bg-red-600"
                            : tier.key === "medium"
                              ? "bg-amber-500"
                              : "bg-emerald-600";
                        const textCls =
                          tier.key === "high"
                            ? "text-red-700"
                            : tier.key === "medium"
                              ? "text-amber-700"
                              : "text-emerald-700";
                        return (
                          <div
                            key={tier.key}
                            className="flex items-center justify-between gap-3 py-3 text-xs"
                          >
                            <span className="inline-flex items-center gap-2 font-medium text-slate-800">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${dot}`}
                                aria-hidden="true"
                              />
                              <span>{tier.label}</span>
                            </span>
                            <div className="flex items-baseline gap-2.5 font-mono tabular-nums">
                              <span className="text-slate-900 font-semibold">{tier.count}</span>
                              <span className={`w-11 text-right text-[11px] font-medium ${textCls}`}>
                                {tier.pct}%
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {!loading && canConfigure && onNavigate && (
                <div className="pt-3 mt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Dynamic classification on raw ML scores</span>
                  <button
                    type="button"
                    onClick={() => onNavigate("settings")}
                    className={`font-medium text-blue-700 hover:underline cursor-pointer ${focusRingClass}`}
                  >
                    Edit thresholds
                  </button>
                </div>
              )}
            </section>

            <section className="lg:col-span-7 bg-white border border-slate-200/90 rounded-lg p-5 space-y-4 min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Cohort Risk Trend
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Daily mean risk probability and flagged rate across the last 14 active scoring days
                  </p>
                </div>

                <div className="flex items-center gap-4 text-[11px] font-medium text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-blue-700 inline-block rounded-full" />
                    Mean Prob.
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-red-600 inline-block rounded-full" />
                    Flagged %
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 border-t border-dashed border-amber-600 inline-block" />
                    {mediumRiskMin}% Cutoff
                  </span>
                </div>
              </div>

              {loading ? (
                <div className="h-48 bg-slate-50 rounded-md animate-pulse" />
              ) : trendPoints.length === 0 ? (
                <div className="h-48 flex items-center justify-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-md">
                  No dated predictions available to plot yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {/* Compact inline readout for selected/hovered day */}
                  {activeTrendPoint && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pb-1 border-b border-slate-100">
                      <span className="font-mono font-medium text-slate-700">
                        {formatShortDate(activeTrendPoint.date)} ({activeTrendPoint.total} run
                        {activeTrendPoint.total === 1 ? "" : "s"})
                      </span>
                      <div className="flex items-center gap-4 font-mono tabular-nums">
                        <span>
                          Mean Prob:{" "}
                          <strong className="text-blue-700 font-semibold">
                            {activeTrendPoint.avgProbabilityPct}%
                          </strong>
                        </span>
                        <span>
                          Flagged:{" "}
                          <strong className="text-red-700 font-semibold">
                            {activeTrendPoint.atRiskRate}%
                          </strong>{" "}
                          ({activeTrendPoint.atRiskCount}/{activeTrendPoint.total})
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="w-full overflow-x-auto">
                    <svg
                      viewBox={`0 0 ${trendChartWidth} ${trendChartHeight}`}
                      className="w-full h-48 min-w-[360px]"
                      role="img"
                      aria-label="Cohort risk probability trend chart"
                      onMouseLeave={() => setHoveredTrendIdx(null)}
                    >
                      {[0, 25, 50, 75, 100].map((tick) => {
                        const y = trendPadTop + trendPlotH - (tick / 100) * trendPlotH;
                        return (
                          <g key={tick}>
                            <line
                              x1={trendPadLeft}
                              y1={y}
                              x2={trendChartWidth - trendPadRight}
                              y2={y}
                              stroke={tick === 0 ? "#cbd5e1" : "#f1f5f9"}
                              strokeWidth="1"
                            />
                            <text
                              x={trendPadLeft - 8}
                              y={y + 3.5}
                              textAnchor="end"
                              className="fill-slate-400 text-[10px] font-mono"
                            >
                              {tick}%
                            </text>
                          </g>
                        );
                      })}

                      {/* Teacher medium cutoff reference line */}
                      <line
                        x1={trendPadLeft}
                        y1={medCutoffY}
                        x2={trendChartWidth - trendPadRight}
                        y2={medCutoffY}
                        stroke="#d97706"
                        strokeWidth="1"
                        strokeDasharray="4 3"
                      />

                      {trendPoints.length > 1 && (
                        <>
                          <path d={avgAreaPath} fill="rgba(29, 78, 216, 0.06)" />
                          <path
                            d={rateLinePath}
                            fill="none"
                            stroke="#dc2626"
                            strokeWidth="1.75"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <path
                            d={avgLinePath}
                            fill="none"
                            stroke="#1d4ed8"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </>
                      )}

                      {trendPoints.map((pt, idx) => {
                        const showLabel =
                          trendPoints.length <= 7 ||
                          idx === 0 ||
                          idx === trendPoints.length - 1 ||
                          idx % Math.ceil(trendPoints.length / 5) === 0;
                        const isActive = idx === activeTrendIdx;
                        return (
                          <g
                            key={pt.date}
                            onMouseEnter={() => setHoveredTrendIdx(idx)}
                            className="cursor-pointer"
                          >
                            {isActive && (
                              <line
                                x1={pt.x}
                                y1={trendPadTop}
                                x2={pt.x}
                                y2={trendPadTop + trendPlotH}
                                stroke="#cbd5e1"
                                strokeWidth="1"
                                strokeDasharray="2 2"
                              />
                            )}
                            <circle
                              cx={pt.x}
                              cy={pt.yRate}
                              r={isActive ? 4.5 : 3}
                              fill="#dc2626"
                              stroke="#ffffff"
                              strokeWidth="1.5"
                            >
                              <title>{`${pt.date}: ${pt.atRiskRate}% Flagged (${pt.atRiskCount}/${pt.total})`}</title>
                            </circle>
                            <circle
                              cx={pt.x}
                              cy={pt.yAvg}
                              r={isActive ? 5 : 3.5}
                              fill="#1d4ed8"
                              stroke="#ffffff"
                              strokeWidth="1.5"
                            >
                              <title>{`${pt.date}: Mean risk ${pt.avgProbabilityPct}% (${pt.total} runs)`}</title>
                            </circle>
                            {/* Wide invisible hit column for smooth hover */}
                            <rect
                              x={pt.x - 14}
                              y={trendPadTop}
                              width="28"
                              height={trendPlotH}
                              fill="transparent"
                            />
                            {showLabel && (
                              <text
                                x={pt.x}
                                y={trendChartHeight - 8}
                                textAnchor="middle"
                                className="fill-slate-400 text-[10px] font-mono"
                              >
                                {formatShortDate(pt.date)}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Row 2: OULAD Module Breakdown + Probability Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="bg-white border border-slate-200/90 rounded-lg p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Risk by OULAD Module
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Share of flagged (&ge;{mediumRiskMin}%) vs low-risk predictions per course module
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500 shrink-0">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-red-600" />
                    Flagged
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-600" />
                    Low
                  </span>
                </div>
              </div>

              {loading ? (
                <div className="space-y-3 animate-pulse">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="h-8 bg-slate-50 rounded" />
                  ))}
                </div>
              ) : (
                <div className="space-y-3.5 pt-1">
                  {analytics?.byModule.map((mod) => {
                    const riskPct = mod.total > 0 ? (mod.atRiskCount / mod.total) * 100 : 0;
                    const safePct = 100 - riskPct;
                    return (
                      <div key={mod.codeModule} className="space-y-1.5">
                        <div className="flex items-baseline justify-between text-xs">
                          <span className="font-mono font-semibold text-slate-900">
                            Module {mod.codeModule}
                          </span>
                          <span className="text-slate-600 font-mono tabular-nums text-[11px]">
                            {mod.atRiskCount}/{mod.total} flagged ({mod.atRiskRate}%)
                          </span>
                        </div>
                        <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden flex">
                          {riskPct > 0 && (
                            <div
                              className="bg-red-600 h-full transition-all duration-300"
                              style={{ width: `${riskPct}%` }}
                            />
                          )}
                          {safePct > 0 && (
                            <div
                              className="bg-emerald-600/80 h-full transition-all duration-300"
                              style={{ width: `${safePct}%` }}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="bg-white border border-slate-200/90 rounded-lg p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Probability Distribution
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Score spread against your active {mediumRiskMin}% at-risk cutoff
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500 shrink-0">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-xs bg-emerald-600" />
                    Low
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-xs bg-red-600" />
                    Flagged
                  </span>
                </div>
              </div>

              {loading ? (
                <div className="h-44 bg-slate-50 rounded animate-pulse" />
              ) : (
                <div className="space-y-2.5 pt-1">
                  {analytics?.probabilityDistribution.map((bucket) => {
                    const widthPct = (bucket.count / maxBucketCount) * 100;
                    return (
                      <div key={bucket.label} className="grid grid-cols-12 items-center gap-3 text-xs">
                        <span className="col-span-3 font-mono text-[11px] text-slate-600 tabular-nums">
                          {bucket.label}
                        </span>
                        <div className="col-span-7 h-3.5 bg-slate-100 rounded-sm overflow-hidden">
                          {bucket.count > 0 && (
                            <div
                              className={`h-full rounded-sm transition-all duration-300 ${
                                bucket.isAtRiskZone ? "bg-red-600" : "bg-emerald-600/80"
                              }`}
                              style={{ width: `${Math.max(3, widthPct)}%` }}
                            />
                          )}
                        </div>
                        <span className="col-span-2 text-right font-mono font-medium text-slate-800 tabular-nums text-[11px]">
                          {bucket.count}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Row 3: Highest-Risk Queue & Recent Batches */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200/80">
                <h2 className="text-sm font-semibold text-slate-900">
                  Highest-Risk Predictions
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Students ranked by predicted at-risk probability
                </p>
              </div>

              {!analytics?.highRiskStudents.length ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 mx-auto mb-2" />
                  No at-risk predictions recorded yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wider text-slate-500">
                        <th className="py-2.5 px-5">Student</th>
                        <th className="py-2.5 px-3">Module</th>
                        <th className="py-2.5 px-3">Tier</th>
                        <th className="py-2.5 px-5 text-right">Risk Prob.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {analytics.highRiskStudents.map((st) => {
                        const tierMeta = getTierMeta(
                          st.riskCategory || (st.probability * 100 >= highRiskMin ? "high" : "medium")
                        );
                        return (
                          <tr key={st.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3 px-5">
                              {st.studentId && onNavigate ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onNavigate("student-profile", { studentId: st.studentId })
                                  }
                                  className={`inline-flex items-center gap-1 font-medium text-blue-700 hover:underline cursor-pointer text-left ${focusRingClass}`}
                                >
                                  <span>{st.studentName || st.idStudent || "Linked Student"}</span>
                                  <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                                </button>
                              ) : (
                                <span className="font-medium text-slate-900">
                                  {st.studentName || st.idStudent || "Unlinked"}
                                </span>
                              )}
                              <p className="text-[11px] font-mono text-slate-400 mt-0.5 tabular-nums">
                                {st.totalClicks} clicks · avg {st.avgScore}
                              </p>
                            </td>
                            <td className="py-3 px-3 font-mono text-slate-600 whitespace-nowrap">
                              {st.codeModule} · {st.codePresentation}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1.5 font-medium ${tierMeta.text}`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${tierMeta.dot}`}
                                  aria-hidden="true"
                                />
                                <span>{st.riskCategoryLabel || tierMeta.label}</span>
                              </span>
                            </td>
                            <td className="py-3 px-5 text-right font-mono font-semibold text-red-700 tabular-nums whitespace-nowrap">
                              {(st.probability * 100).toFixed(2)}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200/80">
                <h2 className="text-sm font-semibold text-slate-900">
                  Recent CSV &amp; Bulk Batches
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Completed cohort prediction imports
                </p>
              </div>

              {!analytics?.recentBatches.length ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  <FileSpreadsheet className="w-5 h-5 text-slate-300 mx-auto mb-2" />
                  No CSV or bulk upload batches saved yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wider text-slate-500">
                        <th className="py-2.5 px-5">File / Source</th>
                        <th className="py-2.5 px-3 text-right">Rows</th>
                        <th className="py-2.5 px-3 text-right">Flagged</th>
                        <th className="py-2.5 px-5 text-right">Uploaded</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {analytics.recentBatches.map((batch) => (
                        <tr key={batch.batchId} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-5">
                            <p className="font-medium text-slate-900 truncate max-w-[200px]">
                              {batch.fileName}
                            </p>
                            <p className="text-[11px] font-mono text-slate-400 uppercase mt-0.5">
                              {batch.source}
                            </p>
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-slate-700 tabular-nums">
                            {batch.total}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-semibold text-red-700 tabular-nums">
                            {batch.atRiskCount}
                          </td>
                          <td className="py-3 px-5 text-right text-slate-500 whitespace-nowrap font-mono text-[11px]">
                            {formatDateTime(batch.createdAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </>
      )}

      {/* Verified Model Evaluation Section */}
      {modelEval && (
        <section
          aria-label="Model Accuracy and Evaluation"
          className="bg-white border border-slate-200/90 rounded-lg overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-200/80 flex flex-col md:flex-row md:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Model Evaluation · {modelEval.modelInfo.algorithm}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Held-out OULAD benchmark · {modelEval.modelInfo.splitStrategy}
              </p>
            </div>
            <p className="text-xs font-mono text-slate-500 tabular-nums">
              Ref cutoff <span className="text-slate-800 font-medium">{modelEval.selectedEvaluation.threshold.toFixed(2)}</span>
              {" · "}Window <span className="text-slate-800 font-medium">{modelEval.modelInfo.cutoffDays}d</span>
              {" · "}Features <span className="text-slate-800 font-medium">{modelEval.modelInfo.featureCount}</span>
            </p>
          </div>

          {/* Unified 4-column benchmark metric strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-slate-200/80 border-b border-slate-200/80">
            <div className="p-5">
              <p className="text-xs font-medium text-slate-500">Test Accuracy</p>
              <p className="mt-1.5 text-2xl font-mono font-semibold tabular-nums text-slate-900">
                {(modelEval.selectedEvaluation.accuracy * 100).toFixed(0)}%
              </p>
              <p className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                {modelEval.modelInfo.testRows.toLocaleString()} test rows
              </p>
            </div>

            <div className="p-5">
              <p className="text-xs font-medium text-slate-500">Macro F1 Score</p>
              <p className="mt-1.5 text-2xl font-mono font-semibold tabular-nums text-blue-700">
                {modelEval.selectedEvaluation.macroF1.toFixed(2)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                Weighted F1 {modelEval.selectedEvaluation.weightedF1.toFixed(2)}
              </p>
            </div>

            <div className="p-5">
              <p className="text-xs font-medium text-slate-500">At-Risk Recall</p>
              <p className="mt-1.5 text-2xl font-mono font-semibold tabular-nums text-emerald-700">
                {(atRiskRecall * 100).toFixed(0)}%
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                0.40 cutoff vs 63% at 0.50
              </p>
            </div>

            <div className="p-5">
              <p className="text-xs font-medium text-slate-500">Dataset Cohort</p>
              <p className="mt-1.5 text-2xl font-mono font-semibold tabular-nums text-slate-900">
                {modelEval.modelInfo.totalRows.toLocaleString()}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                Train {modelEval.modelInfo.trainRows.toLocaleString()} · {modelEval.modelInfo.rawInputFields} inputs
              </p>
            </div>
          </div>

          {/* Quiet calibration note */}
          <div className="px-5 py-3.5 bg-slate-50/70 border-b border-slate-200/80 text-xs text-slate-600 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">
              <span className="font-medium text-slate-800">Cutoff alignment:</span>{" "}
              The HistGradientBoostingClassifier was evaluated on{" "}
              <span className="font-mono text-slate-800">
                {modelEval.modelInfo.testRows.toLocaleString()}
              </span>{" "}
              held-out OULAD students with a <span className="font-mono text-slate-800">0.40</span>{" "}
              early-warning cutoff (raising At-Risk recall from 63% to 71%). Live monitoring preserves
              each student&apos;s raw model probability and maps it onto your active Low (0–{lowRiskMax}%),
              Medium ({mediumRiskMin}–{mediumRiskMax}%), and High ({highRiskMin}–100%) policy bands.
            </p>
          </div>

          {/* Classification Report & Model Comparison side-by-side */}
          <div className="grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-slate-200/80 border-b border-slate-200/80">
            <div className="min-w-0">
              <div className="px-5 py-3 border-b border-slate-200/80 flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-800">
                  Classification Report (Threshold 0.40)
                </h3>
                <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                  n = {modelEval.selectedEvaluation.totalSupport.toLocaleString()}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-medium uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-5">Class</th>
                      <th className="py-2.5 px-3 text-right">Precision</th>
                      <th className="py-2.5 px-3 text-right">Recall</th>
                      <th className="py-2.5 px-3 text-right">F1</th>
                      <th className="py-2.5 px-5 text-right">Support</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {modelEval.selectedEvaluation.classes.map((cls) => (
                      <tr key={cls.label} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-5 font-medium text-slate-900">{cls.label}</td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-700 tabular-nums">
                          {cls.precision.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-700 tabular-nums">
                          {cls.recall.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {cls.f1Score.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-5 text-right font-mono text-slate-500 tabular-nums">
                          {cls.support.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="min-w-0">
              <div className="px-5 py-3 border-b border-slate-200/80 flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-800">
                  Candidate Model Comparison
                </h3>
                <span className="text-[11px] text-slate-400">OULAD held-out test set</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-medium uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-5">Model</th>
                      <th className="py-2.5 px-3 text-right">Acc</th>
                      <th className="py-2.5 px-3 text-right">Macro F1</th>
                      <th className="py-2.5 px-3 text-right">Risk Rec</th>
                      <th className="py-2.5 px-5 text-right">Risk F1</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {modelEval.modelComparison.map((row) => (
                      <tr
                        key={row.model}
                        className={row.selected ? "bg-blue-50/40" : "hover:bg-slate-50/70"}
                      >
                        <td className="py-2.5 px-5 font-medium text-slate-900">
                          <span>{row.model}</span>
                          {row.selected && (
                            <span className="ml-2 text-[11px] font-medium text-blue-700">
                              · Active
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-700 tabular-nums">
                          {row.accuracy.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-700 tabular-nums">
                          {row.macroF1.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-700 tabular-nums">
                          {row.atRiskRecall.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {row.atRiskF1.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Early-Warning Cutoff Window Progression */}
          <div>
            <div className="px-5 py-3 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <h3 className="text-xs font-semibold text-slate-800">
                Early-Warning Window Progression (Day 0 to Day 180)
              </h3>
              <span className="text-[11px] text-slate-500">
                60-day cutoff balances intervention lead time with 0.747 Macro F1
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-5">Cutoff Window</th>
                    <th className="py-2.5 px-4 text-right">Active Students</th>
                    <th className="py-2.5 px-4 text-right">At-Risk Share</th>
                    <th className="py-2.5 px-4 text-right">Macro F1 (With Scores)</th>
                    <th className="py-2.5 px-5 text-right">Macro F1 (Clicks Only)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {modelEval.cutoffProgression.map((win) => {
                    const isProduction = win.cutoffDays === modelEval.modelInfo.cutoffDays;
                    return (
                      <tr
                        key={win.cutoffDays}
                        className={isProduction ? "bg-blue-50/40" : "hover:bg-slate-50/70"}
                      >
                        <td className="py-2.5 px-5 font-mono font-medium text-slate-900">
                          Day {win.cutoffDays}
                          {isProduction && (
                            <span className="ml-2 font-sans text-[11px] font-medium text-blue-700">
                              · Production
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-slate-700 tabular-nums">
                          {win.students.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-slate-700 tabular-nums">
                          {(win.atRiskShare * 100).toFixed(1)}%
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {win.macroF1WithScores.toFixed(3)}
                        </td>
                        <td className="py-2.5 px-5 text-right font-mono text-slate-500 tabular-nums">
                          {win.macroF1NoScores.toFixed(3)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

export { AnalyticsPage };
