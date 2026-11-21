import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BellRing,
  BrainCircuit,
  CheckCircle2,
  Clock,
  RefreshCw,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { alertsApi, predictionsApi, studentsApi } from '../services/apiClient';
import type {
  AlertsListResponse,
  AnalyticsSummaryResponse,
  AppRoute,
  NavigateOptions,
  PredictionHistoryItem,
  StudentRecord,
} from '../types';

interface DashboardPageProps {
  onNavigate: (route: AppRoute, options?: NavigateOptions) => void;
}

const focusRingClass =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2';

function formatRelativeTime(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const { session } = useAuth();
  const token = session?.accessToken || '';
  const role = session?.user.role || 'student';
  const canManage = role === 'teacher' || role === 'admin';

  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSummaryResponse | null>(null);
  const [alertsData, setAlertsData] = useState<AlertsListResponse | null>(null);
  const [recentPredictions, setRecentPredictions] = useState<PredictionHistoryItem[]>([]);

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [chartView, setChartView] = useState<'distribution' | 'module'>('distribution');

  const loadDashboard = useCallback(
    async (signal?: AbortSignal) => {
      if (!token) return;
      setLoading(true);
      setError(null);
      try {
        const [studentList, analyticsRes, alertsRes, historyRes] = await Promise.all([
          studentsApi.list(token, undefined, signal),
          predictionsApi.getAnalytics(token, signal),
          alertsApi.list(token, undefined, signal),
          predictionsApi.getHistory(token, { limit: 6 }, signal),
        ]);
        setStudents(studentList);
        setAnalytics(analyticsRes);
        setAlertsData(alertsRes);
        setRecentPredictions(historyRes.items);
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        setError(
          err instanceof Error ? err.message : 'Unable to load dashboard overview data.',
        );
      } finally {
        setLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadDashboard(controller.signal);
    return () => controller.abort();
  }, [loadDashboard]);

  const totalStudents = students.length;
  const activeStudents = students.filter((s) => s.enrollmentStatus === 'Active').length;
  const reviewStudents = students.filter((s) => s.enrollmentStatus === 'Probation Review').length;

  const summary = analytics?.summary;
  const totalPredictions = summary?.totalPredictions ?? 0;
  const atRiskCount = summary?.atRiskCount ?? 0;
  const notAtRiskCount = summary?.notAtRiskCount ?? 0;
  const atRiskRate = summary?.atRiskRate ?? 0;
  const uniqueStudentsPredicted = summary?.uniqueStudentsPredicted ?? 0;

  const alertCounts = alertsData?.counts ?? {
    total: 0,
    open: 0,
    inProgress: 0,
    resolved: 0,
    highSeverity: 0,
  };
  const attentionCount = alertCounts.open + alertCounts.inProgress;

  const attentionQueue = useMemo(() => {
    const items = alertsData?.items ?? [];
    return items
      .filter((a) => a.status !== 'resolved')
      .sort((a, b) => {
        if (a.severity !== b.severity) return a.severity === 'high' ? -1 : 1;
        return b.probability - a.probability;
      })
      .slice(0, 5);
  }, [alertsData]);

  const maxBucketCount = useMemo(() => {
    const counts = analytics?.probabilityDistribution.map((b) => b.count) ?? [1];
    return Math.max(1, ...counts);
  }, [analytics]);

  const roleDisplay = role.charAt(0).toUpperCase() + role.slice(1);

  return (
    <div className="space-y-6">
      {/* Welcome Header & Quick Actions */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-5">
        <div className="space-y-1.5 min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
            {roleDisplay} Workspace · {session?.user.department || 'Academic Advising'}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {getTimeGreeting()}, {session?.user.name}
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            {canManage
              ? 'Monitor student risk predictions, review active faculty intervention alerts, and manage enrolled cohorts.'
              : 'Review your linked academic standing, risk assessment history, and faculty advising notes.'}
          </p>
        </div>

        {/* Quick Actions */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {canManage ? (
            <>
              <button
                type="button"
                onClick={() => onNavigate('students', { openAddStudent: true })}
                className={`inline-flex items-center gap-2 h-10 px-3.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors duration-150 whitespace-nowrap cursor-pointer ${focusRingClass}`}
              >
                <UserPlus className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                <span>Add Student</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('predictions', { predictionTab: 'csv' })}
                className={`inline-flex items-center gap-2 h-10 px-3.5 text-xs font-semibold text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors duration-150 whitespace-nowrap cursor-pointer ${focusRingClass}`}
              >
                <Upload className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                <span>Upload CSV</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('predictions', { predictionTab: 'individual' })}
                className={`inline-flex items-center gap-2 h-10 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors duration-150 whitespace-nowrap cursor-pointer shadow-2xs ${focusRingClass}`}
              >
                <BrainCircuit className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Run Prediction</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onNavigate('alerts')}
                className={`inline-flex items-center gap-2 h-10 px-3.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors duration-150 whitespace-nowrap cursor-pointer ${focusRingClass}`}
              >
                <BellRing className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                <span>View Alerts</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('predictions', { predictionTab: 'history' })}
                className={`inline-flex items-center gap-2 h-10 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors duration-150 whitespace-nowrap cursor-pointer shadow-2xs ${focusRingClass}`}
              >
                <BrainCircuit className="w-3.5 h-3.5" aria-hidden="true" />
                <span>My Predictions</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => void loadDashboard()}
            disabled={loading}
            aria-label="Refresh dashboard data"
            title="Refresh dashboard data"
            className={`inline-flex items-center justify-center w-10 h-10 text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 hover:text-slate-900 rounded-lg transition-colors duration-150 cursor-pointer disabled:opacity-60 ${focusRingClass}`}
          >
            <RefreshCw
              className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </section>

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
            onClick={() => void loadDashboard()}
            className={`px-3 py-1.5 font-semibold text-red-800 bg-white border border-red-200 rounded-md hover:bg-red-100 whitespace-nowrap shrink-0 cursor-pointer ${focusRingClass}`}
          >
            Retry
          </button>
        </div>
      )}

      {/* Top 4 KPI Cards */}
      <section
        aria-label="Key academic metrics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        {/* 1. Total Students */}
        <div className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-6 shadow-xs transition-colors duration-150">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium text-slate-500">
              {canManage ? 'Total Students' : 'Linked Student Records'}
            </p>
            <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4 text-blue-700" aria-hidden="true" />
            </div>
          </div>
          {loading ? (
            <div className="mt-3 space-y-2 animate-pulse" aria-busy="true">
              <div className="h-8 w-16 bg-slate-200 rounded-md" />
              <div className="h-4 w-32 bg-slate-100 rounded-md" />
            </div>
          ) : (
            <>
              <p className="mt-3 text-3xl font-bold text-slate-900 font-mono tabular-nums">
                {totalStudents}
              </p>
              <p className="mt-2 text-xs text-slate-500 tabular-nums">
                {activeStudents} Active · {reviewStudents} Probation Review
              </p>
            </>
          )}
        </div>

        {/* 2. Students Identified as At-Risk */}
        <div className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-6 shadow-xs transition-colors duration-150">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium text-slate-500">At-Risk Students</p>
            <div className="w-9 h-9 rounded-lg bg-red-50 border border-red-100 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4 text-red-600" aria-hidden="true" />
            </div>
          </div>
          {loading ? (
            <div className="mt-3 space-y-2 animate-pulse" aria-busy="true">
              <div className="h-8 w-16 bg-slate-200 rounded-md" />
              <div className="h-4 w-36 bg-slate-100 rounded-md" />
            </div>
          ) : (
            <>
              <p className="mt-3 text-3xl font-bold text-red-700 font-mono tabular-nums">
                {atRiskCount}
              </p>
              <p className="mt-2 text-xs text-slate-500 tabular-nums">
                {totalPredictions > 0
                  ? `${atRiskRate}% of predictions · ${notAtRiskCount} safe`
                  : 'No risk evaluations recorded yet'}
              </p>
            </>
          )}
        </div>

        {/* 3. Total Predictions Performed */}
        <div className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-6 shadow-xs transition-colors duration-150">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium text-slate-500">Total Predictions</p>
            <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
              <BrainCircuit className="w-4 h-4 text-blue-700" aria-hidden="true" />
            </div>
          </div>
          {loading ? (
            <div className="mt-3 space-y-2 animate-pulse" aria-busy="true">
              <div className="h-8 w-16 bg-slate-200 rounded-md" />
              <div className="h-4 w-36 bg-slate-100 rounded-md" />
            </div>
          ) : (
            <>
              <p className="mt-3 text-3xl font-bold text-slate-900 font-mono tabular-nums">
                {totalPredictions}
              </p>
              <p className="mt-2 text-xs text-slate-500 tabular-nums">
                {uniqueStudentsPredicted} distinct student ID{uniqueStudentsPredicted === 1 ? '' : 's'}
              </p>
            </>
          )}
        </div>

        {/* 4. Students Requiring Attention */}
        <div className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-6 shadow-xs transition-colors duration-150">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium text-slate-500">Requiring Attention</p>
            <div
              className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
                attentionCount > 0
                  ? 'bg-amber-50 border-amber-100'
                  : 'bg-emerald-50 border-emerald-100'
              }`}
            >
              <BellRing
                className={`w-4 h-4 ${
                  attentionCount > 0 ? 'text-amber-600' : 'text-emerald-600'
                }`}
                aria-hidden="true"
              />
            </div>
          </div>
          {loading ? (
            <div className="mt-3 space-y-2 animate-pulse" aria-busy="true">
              <div className="h-8 w-16 bg-slate-200 rounded-md" />
              <div className="h-4 w-36 bg-slate-100 rounded-md" />
            </div>
          ) : (
            <>
              <p
                className={`mt-3 text-3xl font-bold font-mono tabular-nums ${
                  attentionCount > 0 ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {attentionCount}
              </p>
              <p className="mt-2 text-xs text-slate-500 tabular-nums">
                {alertCounts.highSeverity} high severity · {alertCounts.resolved} resolved
              </p>
            </>
          )}
        </div>
      </section>

      {/* Main Analytics Chart + Students Requiring Attention Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* At-Risk Student Distribution Chart */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                At-Risk Student Distribution
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {chartView === 'distribution'
                  ? 'Risk probability tiers relative to the 0.40 early-warning cutoff'
                  : 'At-risk vs. safe student share grouped by OULAD course module'}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div
                role="group"
                aria-label="Chart view"
                className="inline-flex p-0.5 bg-slate-100 border border-slate-200 rounded-lg"
              >
                <button
                  type="button"
                  onClick={() => setChartView('distribution')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${focusRingClass} ${
                    chartView === 'distribution'
                      ? 'bg-white text-blue-800 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Risk Tiers
                </button>
                <button
                  type="button"
                  onClick={() => setChartView('module')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${focusRingClass} ${
                    chartView === 'module'
                      ? 'bg-white text-blue-800 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  By Module
                </button>
              </div>
            </div>
          </div>

          <div className="p-6">
            {loading ? (
              <div className="space-y-3 animate-pulse" aria-busy="true">
                {[1, 2, 3, 4, 5].map((n) => (
                  <div key={n} className="h-7 bg-slate-100 rounded-md" />
                ))}
              </div>
            ) : totalPredictions === 0 ? (
              <div className="py-10 text-center space-y-3">
                <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto">
                  <BarChart3 className="w-5 h-5 text-slate-400" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-800">
                    No prediction distribution data yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
                    {canManage
                      ? 'Run an individual assessment or upload a student CSV batch to populate risk distribution metrics.'
                      : 'Your risk distribution chart will appear once course assessments are scored.'}
                  </p>
                </div>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => onNavigate('predictions', { predictionTab: 'individual' })}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer ${focusRingClass}`}
                  >
                    <BrainCircuit className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Run First Prediction</span>
                  </button>
                )}
              </div>
            ) : chartView === 'distribution' ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 pb-1">
                  <div className="flex items-center gap-4">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" aria-hidden="true" />
                      On Track (&lt; 40%)
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <span className="w-2.5 h-2.5 rounded-xs bg-red-500" aria-hidden="true" />
                      At-Risk (&ge; 40%)
                    </span>
                  </div>
                  <span className="font-mono tabular-nums text-slate-500">
                    Avg risk: {((summary?.avgProbability ?? 0) * 100).toFixed(1)}%
                  </span>
                </div>

                <div className="space-y-3">
                  {analytics?.probabilityDistribution.map((bucket) => {
                    const widthPct = (bucket.count / maxBucketCount) * 100;
                    const sharePct =
                      totalPredictions > 0
                        ? Math.round((bucket.count / totalPredictions) * 100)
                        : 0;
                    return (
                      <div
                        key={bucket.label}
                        className="grid grid-cols-12 items-center gap-3 text-xs"
                      >
                        <span className="col-span-3 sm:col-span-2 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                          {bucket.label}
                        </span>
                        <div className="col-span-6 sm:col-span-8 h-6 bg-slate-100 rounded-md overflow-hidden">
                          {bucket.count > 0 && (
                            <div
                              className={`h-full rounded-md transition-all duration-300 ${
                                bucket.isAtRiskZone ? 'bg-red-500' : 'bg-emerald-500'
                              }`}
                              style={{ width: `${Math.max(4, widthPct)}%` }}
                            />
                          )}
                        </div>
                        <span className="col-span-3 sm:col-span-2 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {bucket.count}{' '}
                          <span className="font-normal text-slate-500">({sharePct}%)</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-3.5">
                {analytics?.byModule.length ? (
                  analytics.byModule.map((mod) => {
                    const riskPct = mod.total > 0 ? (mod.atRiskCount / mod.total) * 100 : 0;
                    const safePct = 100 - riskPct;
                    return (
                      <div key={mod.codeModule} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-semibold text-slate-900">
                            Module {mod.codeModule}
                          </span>
                          <span className="text-slate-600 font-mono tabular-nums">
                            {mod.atRiskCount}/{mod.total} At-risk ({mod.atRiskRate}%)
                          </span>
                        </div>
                        <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden flex">
                          {riskPct > 0 && (
                            <div
                              className="bg-red-500 h-full transition-all duration-300"
                              style={{ width: `${riskPct}%` }}
                            />
                          )}
                          {safePct > 0 && (
                            <div
                              className="bg-emerald-500 h-full transition-all duration-300"
                              style={{ width: `${safePct}%` }}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs text-slate-500 py-6 text-center">
                    No module-level breakdown available yet.
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="px-6 py-3.5 bg-slate-50/70 border-t border-slate-200 flex items-center justify-between gap-4 text-xs">
            <span className="text-slate-500">
              Classification cutoff: <span className="font-mono font-semibold text-slate-800">0.40</span>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className={`inline-flex items-center gap-1 font-semibold text-blue-700 hover:text-blue-900 whitespace-nowrap cursor-pointer rounded ${focusRingClass}`}
            >
              <span>Full Analytics</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </section>

        {/* Students Requiring Teacher Attention */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Students Requiring Attention
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Open &amp; in-progress advising alerts prioritized by risk
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 whitespace-nowrap shrink-0 cursor-pointer ${focusRingClass}`}
            >
              <span>Open Alerts</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {loading ? (
            <div className="p-6 space-y-3 animate-pulse" aria-busy="true">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-16 bg-slate-100 rounded-lg" />
              ))}
            </div>
          ) : attentionQueue.length === 0 ? (
            <div className="p-10 text-center space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-slate-800">No unresolved alerts</p>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                {canManage
                  ? 'All active student intervention alerts have been addressed or none have been triggered yet.'
                  : 'You currently have no active intervention alerts requiring action.'}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200">
              {attentionQueue.map((alert) => {
                const isHigh = alert.severity === 'high';
                return (
                  <li key={alert.id}>
                    <button
                      type="button"
                      onClick={() => onNavigate('alerts')}
                      className={`w-full text-left px-6 py-4 hover:bg-slate-50 transition-colors duration-150 flex items-start justify-between gap-3 cursor-pointer ${focusRingClass}`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-sm font-semibold text-slate-900 truncate">
                            {alert.studentName}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-bold uppercase rounded border shrink-0 ${
                              isHigh
                                ? 'text-red-800 bg-red-50 border-red-200'
                                : 'text-amber-800 bg-amber-50 border-amber-200'
                            }`}
                          >
                            {alert.severity}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 truncate">{alert.title}</p>
                        <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                          Module {alert.codeModule} ({alert.codePresentation}) ·{' '}
                          {alert.notes.length} note{alert.notes.length === 1 ? '' : 's'}
                        </p>
                      </div>

                      <div className="text-right shrink-0 space-y-1">
                        <p className="text-sm font-bold font-mono text-red-700 tabular-nums">
                          {(alert.probability * 100).toFixed(1)}%
                        </p>
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 capitalize">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          <span>{alert.status.replace('_', ' ')}</span>
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Recent Prediction Activity */}
      <section className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Recent Prediction Activity</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Latest student risk assessments scored across individual and batch workflows
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('predictions', { predictionTab: 'history' })}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${focusRingClass}`}
          >
            <span>View Full History</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        {loading ? (
          <div className="p-6 space-y-3 animate-pulse" aria-busy="true">
            {[1, 2, 3, 4].map((idx) => (
              <div key={idx} className="h-11 bg-slate-100 rounded-lg" />
            ))}
          </div>
        ) : recentPredictions.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto">
              <BrainCircuit className="w-5 h-5 text-slate-400" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-800">No prediction activity yet</p>
              <p className="mt-1 text-xs text-slate-500">
                {canManage
                  ? 'Score an individual student or upload a CSV dataset to view recent activity here.'
                  : 'Recent risk assessments linked to your account will appear here.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-6 whitespace-nowrap">Timestamp</th>
                  <th className="py-3 px-4 whitespace-nowrap">Student / ID</th>
                  <th className="py-3 px-4 whitespace-nowrap">Module</th>
                  <th className="py-3 px-4 whitespace-nowrap">Source</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Risk Probability</th>
                  <th className="py-3 px-6 text-right whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {recentPredictions.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3.5 px-6 text-slate-600 whitespace-nowrap tabular-nums">
                      {formatRelativeTime(item.createdAt)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <p className="font-semibold text-slate-900">
                        {item.studentName || item.idStudent || 'Unlinked Student'}
                      </p>
                      {item.idStudent && item.studentName && (
                        <p className="font-mono text-[11px] text-slate-500">{item.idStudent}</p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                      {item.codeModule} · {item.codePresentation}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="uppercase font-mono text-[11px] px-2 py-0.5 bg-slate-100 border border-slate-200 rounded text-slate-700">
                        {item.source}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {(item.probability * 100).toFixed(2)}%
                    </td>
                    <td className="py-3.5 px-6 text-right whitespace-nowrap">
                      {item.atRisk ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 font-semibold text-red-800 bg-red-50 border border-red-200 rounded-md">
                          <AlertTriangle className="w-3.5 h-3.5 text-red-600" aria-hidden="true" />
                          <span>At-risk</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md">
                          <CheckCircle2
                            className="w-3.5 h-3.5 text-emerald-600"
                            aria-hidden="true"
                          />
                          <span>Not at-risk</span>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
