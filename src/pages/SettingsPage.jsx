import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  RotateCcw,
  Save,
  ShieldCheck
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { settingsApi } from "../services/apiClient";

const focusRingClass =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1";
const noSpinClass =
  "[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none";

const ALERT_CATEGORY_META = [
  {
    key: "highRisk",
    label: "High-Risk Threshold Alerts",
    description:
      "Automatically flag students whose predicted probability meets or exceeds your High-Risk cutoff."
  },
  {
    key: "mediumRisk",
    label: "Medium-Risk Watch Alerts",
    description:
      "Create follow-up alerts when predicted risk falls within your configured Medium-Risk band."
  },
  {
    key: "lowAttendance",
    label: "Low Attendance Warnings",
    description:
      "Highlight students falling below your attendance percentage or active VLE day benchmark."
  },
  {
    key: "lowAssessment",
    label: "Low Assessment Score Warnings",
    description:
      "Flag students whose measured assessment average drops below your minimum passing score."
  },
  {
    key: "lowEngagement",
    label: "Low VLE Engagement Warnings",
    description:
      "Surface low 60-day total click volume or quiet 14-day recent interaction counts."
  },
  {
    key: "decliningPerformance",
    label: "Declining Performance Trend Warnings",
    description:
      "Trigger alerts when a student's longitudinal risk score increases across consecutive runs."
  }
];

function SettingsPage() {
  const { session } = useAuth();
  const token = session?.accessToken || "";
  const role = session?.user.role || "student";
  const canManage = role === "teacher" || role === "admin";

  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState(null);
  const [banner, setBanner] = useState(null);

  const [mediumRiskMin, setMediumRiskMin] = useState(40);
  const [highRiskMin, setHighRiskMin] = useState(70);
  const [minAssessmentScore, setMinAssessmentScore] = useState(50);
  const [attendanceWarningPct, setAttendanceWarningPct] = useState(75);
  const [engagementClicksThreshold, setEngagementClicksThreshold] = useState(200);
  const [activeDaysThreshold, setActiveDaysThreshold] = useState(15);
  const [recentClicksThreshold, setRecentClicksThreshold] = useState(25);
  const [minSubmissionsThreshold, setMinSubmissionsThreshold] = useState(1);
  const [alertCategories, setAlertCategories] = useState({
    highRisk: true,
    mediumRisk: true,
    lowAttendance: true,
    lowAssessment: true,
    lowEngagement: true,
    decliningPerformance: true
  });

  const applySettingsToForm = (cfg) => {
    setSettings(cfg);
    setMediumRiskMin(cfg.mediumRiskMin);
    setHighRiskMin(cfg.highRiskMin);
    setMinAssessmentScore(cfg.minAssessmentScore);
    setAttendanceWarningPct(cfg.attendanceWarningPct);
    setEngagementClicksThreshold(cfg.engagementClicksThreshold);
    setActiveDaysThreshold(cfg.activeDaysThreshold);
    setRecentClicksThreshold(cfg.recentClicksThreshold);
    setMinSubmissionsThreshold(cfg.minSubmissionsThreshold);
    setAlertCategories({ ...cfg.alertCategories });
  };

  const loadSettings = useCallback(
    async (signal) => {
      if (!token) return;
      setLoading(true);
      setError(null);
      try {
        const res = await settingsApi.get(token, signal);
        applySettingsToForm(res);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Unable to load risk settings.");
      } finally {
        setLoading(false);
      }
    },
    [token]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadSettings(controller.signal);
    return () => controller.abort();
  }, [loadSettings]);

  const handleMediumChange = (rawVal) => {
    const n = Number(rawVal);
    if (Number.isNaN(n)) return;
    const clamped = Math.max(5, Math.min(Math.min(90, highRiskMin - 5), Math.round(n)));
    setMediumRiskMin(clamped);
  };

  const handleHighChange = (rawVal) => {
    const n = Number(rawVal);
    if (Number.isNaN(n)) return;
    const clamped = Math.max(Math.max(10, mediumRiskMin + 5), Math.min(99, Math.round(n)));
    setHighRiskMin(clamped);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!token || !canManage) return;
    if (mediumRiskMin >= highRiskMin) {
      setError("Medium-risk threshold must be strictly lower than the High-risk threshold.");
      return;
    }
    setSaving(true);
    setError(null);
    setBanner(null);
    try {
      const updated = await settingsApi.update(token, {
        mediumRiskMin,
        highRiskMin,
        minAssessmentScore,
        attendanceWarningPct,
        engagementClicksThreshold,
        activeDaysThreshold,
        recentClicksThreshold,
        minSubmissionsThreshold,
        alertCategories
      });
      applySettingsToForm(updated);
      setBanner(
        "Risk thresholds and monitoring rules saved. Dashboard statistics, alerts, and student profiles now reflect your updated policy."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save monitoring settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!token || !canManage) return;
    setResetting(true);
    setError(null);
    setBanner(null);
    try {
      const resetCfg = await settingsApi.reset(token);
      applySettingsToForm(resetCfg);
      setBanner(
        "Monitoring policy reset to recommended defaults (Low 0–39%, Medium 40–69%, High 70–100%)."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reset monitoring settings.");
    } finally {
      setResetting(false);
    }
  };

  const lowRiskMax = Math.max(0, mediumRiskMin - 1);
  const mediumRiskMax = Math.max(mediumRiskMin, highRiskMin - 1);
  const lowWidth = Math.max(0, Math.min(100, mediumRiskMin));
  const medWidth = Math.max(0, Math.min(100 - lowWidth, highRiskMin - mediumRiskMin));
  const highWidth = Math.max(0, 100 - lowWidth - medWidth);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-14 bg-white border border-slate-200/90 rounded-lg" />
        <div className="h-64 bg-white border border-slate-200/90 rounded-lg" />
        <div className="h-56 bg-white border border-slate-200/90 rounded-lg" />
      </div>
    );
  }

  return (
    <div className="space-y-6 min-w-0">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-display font-semibold tracking-tight text-slate-900">
            Risk Policy &amp; Settings
          </h1>
          <p className="mt-1 text-[13px] text-slate-500">
            Configure classification boundaries, academic benchmarks, and alert automation. Changes
            reclassify live records dynamically without retraining the ML model.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => void handleReset()}
            disabled={resetting || saving}
            className={`inline-flex items-center justify-center gap-1.5 h-9 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-60 shrink-0 ${focusRingClass}`}
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <span>{resetting ? "Resetting..." : "Reset Defaults"}</span>
          </button>
        )}
      </div>

      {!canManage && (
        <div className="px-4 py-3 bg-slate-50 border border-slate-200/90 rounded-lg text-xs text-slate-700 flex items-center gap-2.5">
          <ShieldCheck className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
          <span>
            Read-only view of institutional monitoring thresholds. Only Teachers and Admins can
            modify policy settings.
          </span>
        </div>
      )}

      {banner && (
        <div
          role="status"
          className="flex items-center justify-between gap-4 px-4 py-3 text-xs font-medium text-emerald-900 bg-emerald-50/70 border border-emerald-200 rounded-lg"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
            {banner}
          </span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-emerald-800 hover:underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 px-4 py-3 text-xs text-red-800 bg-red-50/70 border border-red-200 rounded-lg"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-8">
        {/* Section 1: Risk Classification Thresholds */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-1">
          <div className="lg:col-span-4 space-y-1.5">
            <h2 className="text-sm font-semibold text-slate-900">
              Risk Classification Thresholds
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              Define the probability bands that map raw Gradient Boosting scores to Low, Medium,
              and High risk across the Dashboard, Student Directory, Analytics, and Alerts.
            </p>
            <p className="text-[11px] text-slate-400 leading-relaxed pt-1">
              The underlying OULAD model&apos;s trained <span className="font-mono">0.40</span>{" "}
              reference cutoff remains recorded alongside each prediction for transparency.
            </p>
          </div>

          <div className="lg:col-span-8 bg-white border border-slate-200/90 rounded-lg overflow-hidden">
            {/* Precision Scale Visualization */}
            <div className="p-5 space-y-3 border-b border-slate-200/80">
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                <span>0%</span>
                <span>25%</span>
                <span>50%</span>
                <span>75%</span>
                <span>100%</span>
              </div>

              <div className="h-3 w-full rounded-full overflow-hidden flex bg-slate-100">
                <div
                  className="bg-emerald-600 transition-all duration-200"
                  style={{ width: `${lowWidth}%` }}
                  title={`Low Risk: 0–${lowRiskMax}%`}
                />
                <div
                  className="bg-amber-500 transition-all duration-200"
                  style={{ width: `${medWidth}%` }}
                  title={`Medium Risk: ${mediumRiskMin}–${mediumRiskMax}%`}
                />
                <div
                  className="bg-red-600 transition-all duration-200"
                  style={{ width: `${highWidth}%` }}
                  title={`High Risk: ${highRiskMin}–100%`}
                />
              </div>

              {/* Clean 3-column hairline summary */}
              <div className="grid grid-cols-3 divide-x divide-slate-200/80 pt-2">
                <div className="pr-3">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                    <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
                    <span>Low Risk</span>
                  </div>
                  <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
                    0% – {lowRiskMax}%
                  </p>
                </div>

                <div className="px-3">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                    <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                    <span>Medium Risk</span>
                  </div>
                  <p className="mt-1 font-mono text-xs text-amber-700 font-medium tabular-nums">
                    {mediumRiskMin}% – {mediumRiskMax}%
                  </p>
                </div>

                <div className="pl-3">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                    <span className="w-2 h-2 rounded-full bg-red-600 shrink-0" />
                    <span>High Risk</span>
                  </div>
                  <p className="mt-1 font-mono text-xs text-red-700 font-medium tabular-nums">
                    {highRiskMin}% – 100%
                  </p>
                </div>
              </div>
            </div>

            {/* Synchronized Slider + Numeric Controls */}
            <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="med-risk-slider" className="text-xs font-medium text-slate-800">
                    Medium-Risk Minimum
                  </label>
                  <div className="relative w-20">
                    <input
                      type="number"
                      aria-label="Medium-Risk Minimum percentage"
                      min={5}
                      max={Math.min(90, highRiskMin - 5)}
                      disabled={!canManage}
                      value={mediumRiskMin}
                      onChange={(e) => handleMediumChange(e.target.value)}
                      className={`w-full h-8 pl-2.5 pr-6 text-right text-xs font-mono font-semibold text-amber-700 bg-white border border-slate-200 rounded-md tabular-nums disabled:bg-slate-50 ${noSpinClass} ${focusRingClass}`}
                    />
                    <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-400">
                      %
                    </span>
                  </div>
                </div>
                <input
                  id="med-risk-slider"
                  type="range"
                  min={5}
                  max={Math.min(90, highRiskMin - 5)}
                  disabled={!canManage}
                  value={mediumRiskMin}
                  onChange={(e) => handleMediumChange(e.target.value)}
                  className="ep-slider ep-slider-amber w-full"
                />
                <p className="text-[11px] text-slate-500">
                  Low Risk ends automatically at <span className="font-mono">{lowRiskMax}%</span>.
                </p>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="high-risk-slider" className="text-xs font-medium text-slate-800">
                    High-Risk Minimum
                  </label>
                  <div className="relative w-20">
                    <input
                      type="number"
                      aria-label="High-Risk Minimum percentage"
                      min={Math.max(10, mediumRiskMin + 5)}
                      max={99}
                      disabled={!canManage}
                      value={highRiskMin}
                      onChange={(e) => handleHighChange(e.target.value)}
                      className={`w-full h-8 pl-2.5 pr-6 text-right text-xs font-mono font-semibold text-red-700 bg-white border border-slate-200 rounded-md tabular-nums disabled:bg-slate-50 ${noSpinClass} ${focusRingClass}`}
                    />
                    <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-400">
                      %
                    </span>
                  </div>
                </div>
                <input
                  id="high-risk-slider"
                  type="range"
                  min={Math.max(10, mediumRiskMin + 5)}
                  max={99}
                  disabled={!canManage}
                  value={highRiskMin}
                  onChange={(e) => handleHighChange(e.target.value)}
                  className="ep-slider ep-slider-red w-full"
                />
                <p className="text-[11px] text-slate-500">
                  Scores at or above <span className="font-mono">{highRiskMin}%</span> trigger priority attention.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Academic & Engagement Benchmarks */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-8 border-t border-slate-200/80">
          <div className="lg:col-span-4 space-y-1.5">
            <h2 className="text-sm font-semibold text-slate-900">
              Academic &amp; Engagement Benchmarks
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              Thresholds used by the student profile analyzer to distinguish measured weaknesses
              from strengths across coursework, attendance, and VLE participation.
            </p>
          </div>

          <div className="lg:col-span-8 bg-white border border-slate-200/90 rounded-lg p-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4 text-xs">
              <div>
                <label
                  htmlFor="min-assessment-score"
                  className="block font-medium text-slate-700 mb-1.5"
                >
                  Minimum Assessment Score
                </label>
                <div className="relative">
                  <input
                    id="min-assessment-score"
                    type="number"
                    min={0}
                    max={100}
                    disabled={!canManage}
                    value={minAssessmentScore}
                    onChange={(e) => setMinAssessmentScore(Number(e.target.value))}
                    className={`w-full h-9 pl-3 pr-10 bg-white border border-slate-200 rounded-md font-mono tabular-nums text-slate-900 disabled:bg-slate-50 ${noSpinClass} ${focusRingClass}`}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-400">
                    %
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">Recommended default: 50%</p>
              </div>

              <div>
                <label
                  htmlFor="attendance-warning-pct"
                  className="block font-medium text-slate-700 mb-1.5"
                >
                  Attendance Warning Cutoff
                </label>
                <div className="relative">
                  <input
                    id="attendance-warning-pct"
                    type="number"
                    min={0}
                    max={100}
                    disabled={!canManage}
                    value={attendanceWarningPct}
                    onChange={(e) => setAttendanceWarningPct(Number(e.target.value))}
                    className={`w-full h-9 pl-3 pr-10 bg-white border border-slate-200 rounded-md font-mono tabular-nums text-slate-900 disabled:bg-slate-50 ${noSpinClass} ${focusRingClass}`}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-400">
                    %
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">Recommended default: 75%</p>
              </div>

              <div>
                <label
                  htmlFor="engagement-clicks-threshold"
                  className="block font-medium text-slate-700 mb-1.5"
                >
                  Minimum 60-Day VLE Clicks
                </label>
                <div className="relative">
                  <input
                    id="engagement-clicks-threshold"
                    type="number"
                    min={0}
                    max={10000}
                    disabled={!canManage}
                    value={engagementClicksThreshold}
                    onChange={(e) => setEngagementClicksThreshold(Number(e.target.value))}
                    className={`w-full h-9 pl-3 pr-14 bg-white border border-slate-200 rounded-md font-mono tabular-nums text-slate-900 disabled:bg-slate-50 ${noSpinClass} ${focusRingClass}`}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-400">
                    clicks
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">Recommended default: 200 clicks</p>
              </div>

              <div>
                <label
                  htmlFor="active-days-threshold"
                  className="block font-medium text-slate-700 mb-1.5"
                >
                  Minimum Active VLE Days (of 60)
                </label>
                <div className="relative">
                  <input
                    id="active-days-threshold"
                    type="number"
                    min={0}
                    max={60}
                    disabled={!canManage}
                    value={activeDaysThreshold}
                    onChange={(e) => setActiveDaysThreshold(Number(e.target.value))}
                    className={`w-full h-9 pl-3 pr-12 bg-white border border-slate-200 rounded-md font-mono tabular-nums text-slate-900 disabled:bg-slate-50 ${noSpinClass} ${focusRingClass}`}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-400">
                    days
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">Recommended default: 15 days</p>
              </div>

              <div>
                <label
                  htmlFor="recent-clicks-threshold"
                  className="block font-medium text-slate-700 mb-1.5"
                >
                  Minimum Recent 14-Day Clicks
                </label>
                <div className="relative">
                  <input
                    id="recent-clicks-threshold"
                    type="number"
                    min={0}
                    max={5000}
                    disabled={!canManage}
                    value={recentClicksThreshold}
                    onChange={(e) => setRecentClicksThreshold(Number(e.target.value))}
                    className={`w-full h-9 pl-3 pr-14 bg-white border border-slate-200 rounded-md font-mono tabular-nums text-slate-900 disabled:bg-slate-50 ${noSpinClass} ${focusRingClass}`}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-400">
                    clicks
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">Recommended default: 25 clicks</p>
              </div>

              <div>
                <label
                  htmlFor="min-submissions-threshold"
                  className="block font-medium text-slate-700 mb-1.5"
                >
                  Minimum Coursework Submissions
                </label>
                <div className="relative">
                  <input
                    id="min-submissions-threshold"
                    type="number"
                    min={0}
                    max={20}
                    disabled={!canManage}
                    value={minSubmissionsThreshold}
                    onChange={(e) => setMinSubmissionsThreshold(Number(e.target.value))}
                    className={`w-full h-9 pl-3 pr-14 bg-white border border-slate-200 rounded-md font-mono tabular-nums text-slate-900 disabled:bg-slate-50 ${noSpinClass} ${focusRingClass}`}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-400">
                    items
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">Recommended default: 1 submission</p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: Automatic Alert Rules */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-8 border-t border-slate-200/80">
          <div className="lg:col-span-4 space-y-1.5">
            <h2 className="text-sm font-semibold text-slate-900">
              Automatic Alert Rules
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              Choose which monitoring triggers automatically open advising cases in the Alerts
              &amp; Notes workspace.
            </p>
          </div>

          <div className="lg:col-span-8 bg-white border border-slate-200/90 rounded-lg divide-y divide-slate-100">
            {ALERT_CATEGORY_META.map((cat) => {
              const enabled = Boolean(alertCategories[cat.key]);
              return (
                <div
                  key={cat.key}
                  className="flex items-start justify-between gap-4 px-5 py-3.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-900">{cat.label}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                      {cat.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-label={cat.label}
                    disabled={!canManage}
                    onClick={() =>
                      setAlertCategories((prev) => ({ ...prev, [cat.key]: !prev[cat.key] }))
                    }
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors mt-0.5 ${
                      canManage ? "cursor-pointer" : "opacity-50 cursor-not-allowed"
                    } ${enabled ? "bg-slate-900" : "bg-slate-200"} ${focusRingClass}`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                        enabled ? "translate-x-[18px]" : "translate-x-[3px]"
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Bottom Save Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-5 border-t border-slate-200/80">
          <p className="text-xs text-slate-500">
            {settings?.updatedAt ? (
              <>
                Last updated by{" "}
                <span className="font-medium text-slate-700">{settings.updatedByName}</span> on{" "}
                <span className="font-mono text-[11px]">
                  {new Date(settings.updatedAt).toLocaleString()}
                </span>
              </>
            ) : (
              "Using institutional default monitoring policy"
            )}
          </p>

          {canManage && (
            <button
              type="submit"
              disabled={saving}
              className={`inline-flex items-center justify-center gap-2 h-9 px-4 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors cursor-pointer disabled:opacity-60 ${focusRingClass}`}
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{saving ? "Saving Policy..." : "Save Policy"}</span>
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

export { SettingsPage };
