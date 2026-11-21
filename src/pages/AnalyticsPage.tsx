import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  BarChart3,
  BrainCircuit,
  CheckCircle2,
  FileSpreadsheet,
  Layers,
  RefreshCw,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { predictionsApi } from '../services/apiClient';
import type { AnalyticsSummaryResponse, ModelEvaluationResponse } from '../types';

const focusRingClass =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2';

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function AnalyticsPage() {
  const { session } = useAuth();
  const token = session?.accessToken || '';
  const role = session?.user.role || 'student';

  const [analytics, setAnalytics] = useState<AnalyticsSummaryResponse | null>(null);
  const [modelEval, setModelEval] = useState<ModelEvaluationResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(
    async (signal?: AbortSignal) => {
      if (!token) return;
      setLoading(true);
      setError(null);
      try {
        const [analyticsRes, evalRes] = await Promise.all([
          predictionsApi.getAnalytics(token, signal),
          predictionsApi.getModelEvaluation(token, signal).catch(() => null),
        ]);
        setAnalytics(analyticsRes);
        if (evalRes) setModelEval(evalRes);
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to load analytics.');
      } finally {
        setLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadAnalytics(controller.signal);
    return () => controller.abort();
  }, [loadAnalytics]);

  const summary = analytics?.summary;
  const maxBucketCount = Math.max(
    1,
    ...(analytics?.probabilityDistribution.map((b) => b.count) || [1]),
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {role === 'student' ? 'My Academic Risk Analytics' : 'Student & Class Analytics'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Live cohort risk distribution, OULAD module breakdown, and probability spread from
            scored assessments (cutoff <span className="font-mono font-semibold">0.40</span>).
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAnalytics()}
          disabled={loading}
          className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 ${focusRingClass}`}
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>Refresh Analytics</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Row */}
      <section
        aria-label="Analytics summary KPIs"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">Total Predictions</p>
            <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center">
              <BrainCircuit className="w-4 h-4 text-blue-700" aria-hidden="true" />
            </div>
          </div>
          {loading ? (
            <div className="mt-3 h-8 w-20 bg-slate-200 rounded animate-pulse" />
          ) : (
            <>
              <p className="mt-3 text-3xl font-bold font-mono tabular-nums text-slate-900">
                {summary?.totalPredictions ?? 0}
              </p>
              <p className="mt-2 text-xs text-slate-500 tabular-nums">
                {summary?.uniqueStudentsPredicted ?? 0} distinct student IDs
              </p>
            </>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">At-Risk Flagged</p>
            <div className="w-9 h-9 rounded-lg bg-red-50 border border-red-100 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4 text-red-600" aria-hidden="true" />
            </div>
          </div>
          {loading ? (
            <div className="mt-3 h-8 w-20 bg-slate-200 rounded animate-pulse" />
          ) : (
            <>
              <p className="mt-3 text-3xl font-bold font-mono tabular-nums text-red-700">
                {summary?.atRiskRate ?? 0}%
              </p>
              <p className="mt-2 text-xs text-slate-500 tabular-nums">
                {summary?.atRiskCount ?? 0} At-risk · {summary?.notAtRiskCount ?? 0} Safe
              </p>
            </>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">Average Risk Score</p>
            <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center">
              <BarChart3 className="w-4 h-4 text-blue-700" aria-hidden="true" />
            </div>
          </div>
          {loading ? (
            <div className="mt-3 h-8 w-20 bg-slate-200 rounded animate-pulse" />
          ) : (
            <>
              <p className="mt-3 text-3xl font-bold font-mono tabular-nums text-slate-900">
                {((summary?.avgProbability ?? 0) * 100).toFixed(1)}%
              </p>
              <p className="mt-2 text-xs text-slate-500 tabular-nums">
                Avg clicks: {summary?.avgClicks ?? 0} · Avg score: {summary?.avgScore ?? 0}
              </p>
            </>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">
              {role === 'student' ? 'My Linked Records' : 'Enrolled Students'}
            </p>
            <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center">
              <Users className="w-4 h-4 text-emerald-600" aria-hidden="true" />
            </div>
          </div>
          {loading ? (
            <div className="mt-3 h-8 w-20 bg-slate-200 rounded animate-pulse" />
          ) : (
            <>
              <p className="mt-3 text-3xl font-bold font-mono tabular-nums text-slate-900">
                {summary?.totalEnrolledStudents ?? 0}
              </p>
              <p className="mt-2 text-xs text-slate-500">Active student directory records</p>
            </>
          )}
        </div>
      </section>

      {/* Empty State if no predictions saved yet */}
      {!loading && (summary?.totalPredictions ?? 0) === 0 ? (
        <section className="bg-white border border-slate-200 rounded-xl p-10 text-center shadow-xs space-y-2">
          <BarChart3 className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900">No prediction analytics yet</h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {role === 'student'
              ? 'No predictions have been linked to your student account yet.'
              : 'Open the Predictions page to run an individual assessment or upload a CSV dataset. Analytics update automatically.'}
          </p>
        </section>
      ) : (
        <>
          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Risk by OULAD Module */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Risk Breakdown by OULAD Module
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Proportion of At-risk vs Not at-risk predictions per course module
                </p>
              </div>

              {loading ? (
                <div className="space-y-3 animate-pulse">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="h-9 bg-slate-100 rounded-lg" />
                  ))}
                </div>
              ) : (
                <div className="space-y-3.5">
                  {analytics?.byModule.map((mod) => {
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
                        <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden flex">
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
                  })}
                </div>
              )}
            </section>

            {/* Probability Distribution vs 0.40 Threshold */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Probability Distribution (0.40 Cutoff)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Predictions at or above 40% are classified as At-risk
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
                    Safe
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-red-500" />
                    At-risk
                  </span>
                </div>
              </div>

              {loading ? (
                <div className="h-44 bg-slate-100 rounded-lg animate-pulse" />
              ) : (
                <div className="space-y-3 pt-2">
                  {analytics?.probabilityDistribution.map((bucket) => {
                    const widthPct = (bucket.count / maxBucketCount) * 100;
                    return (
                      <div key={bucket.label} className="grid grid-cols-12 items-center gap-3 text-xs">
                        <span className="col-span-3 font-mono text-slate-700 tabular-nums">
                          {bucket.label}
                        </span>
                        <div className="col-span-7 h-5 bg-slate-100 rounded-md overflow-hidden">
                          {bucket.count > 0 && (
                            <div
                              className={`h-full rounded-md transition-all duration-300 ${
                                bucket.isAtRiskZone ? 'bg-red-500' : 'bg-emerald-500'
                              }`}
                              style={{ width: `${Math.max(4, widthPct)}%` }}
                            />
                          )}
                        </div>
                        <span className="col-span-2 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {bucket.count}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Tables: High-Risk Queue & Recent CSV/Bulk Batches */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Highest-Risk Student Predictions
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Sorted by predicted at-risk probability
                  </p>
                </div>
              </div>

              {!analytics?.highRiskStudents.length ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto mb-2" />
                  No At-risk predictions recorded yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <tr>
                        <th className="py-3 px-6">Student / ID</th>
                        <th className="py-3 px-4">Module</th>
                        <th className="py-3 px-4 text-right">Clicks</th>
                        <th className="py-3 px-6 text-right">Risk Prob.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {analytics.highRiskStudents.map((st) => (
                        <tr key={st.id} className="hover:bg-slate-50">
                          <td className="py-3 px-6 font-semibold text-slate-900">
                            {st.studentName || st.idStudent || 'Unlinked'}
                          </td>
                          <td className="py-3 px-4 font-mono">
                            {st.codeModule} · {st.codePresentation}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            {st.totalClicks}
                          </td>
                          <td className="py-3 px-6 text-right font-mono font-bold text-red-700 tabular-nums">
                            {(st.probability * 100).toFixed(2)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-base font-semibold text-slate-900">
                  Recent CSV &amp; Bulk Uploads
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Completed batch prediction runs
                </p>
              </div>

              {!analytics?.recentBatches.length ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  <FileSpreadsheet className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                  No CSV or bulk upload batches saved yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <tr>
                        <th className="py-3 px-6">File / Source</th>
                        <th className="py-3 px-4 text-right">Total</th>
                        <th className="py-3 px-4 text-right">At-Risk</th>
                        <th className="py-3 px-6 text-right">Uploaded</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {analytics.recentBatches.map((batch) => (
                        <tr key={batch.batchId} className="hover:bg-slate-50">
                          <td className="py-3 px-6">
                            <p className="font-semibold text-slate-900 truncate max-w-[180px]">
                              {batch.fileName}
                            </p>
                            <p className="text-[11px] font-mono text-slate-500 uppercase">
                              {batch.source}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            {batch.total}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-semibold text-red-700 tabular-nums">
                            {batch.atRiskCount}
                          </td>
                          <td className="py-3 px-6 text-right text-slate-600 whitespace-nowrap">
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

      {/* Verified Model Accuracy & Evaluation */}
      {modelEval && (
        <section
          aria-label="Model Accuracy and Evaluation"
          className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden"
        >
          <div className="px-6 py-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-blue-700" aria-hidden="true" />
                <h2 className="text-base font-semibold text-slate-900">
                  Model Accuracy &amp; Evaluation ({modelEval.modelInfo.algorithm})
                </h2>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Verified test-set metrics from OULAD Colab evaluation · {modelEval.modelInfo.splitStrategy}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-1 bg-blue-50 text-blue-800 border border-blue-200 rounded-md font-mono font-semibold">
                Threshold: {modelEval.selectedEvaluation.threshold.toFixed(2)}
              </span>
              <span className="px-2.5 py-1 bg-slate-50 text-slate-700 border border-slate-200 rounded-md font-mono">
                Cutoff: {modelEval.modelInfo.cutoffDays}d
              </span>
              <span className="px-2.5 py-1 bg-slate-50 text-slate-700 border border-slate-200 rounded-md font-mono">
                Features: {modelEval.modelInfo.featureCount}
              </span>
            </div>
          </div>

          <div className="p-6 space-y-6">
            {/* Key Evaluation Metrics */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-xs font-medium text-slate-500">Test Accuracy</p>
                <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {(modelEval.selectedEvaluation.accuracy * 100).toFixed(0)}%
                </p>
                <p className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                  {modelEval.modelInfo.testRows.toLocaleString()} test rows
                </p>
              </div>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-xs font-medium text-slate-500">Macro F1 Score</p>
                <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-blue-700">
                  {modelEval.selectedEvaluation.macroF1.toFixed(2)}
                </p>
                <p className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                  Weighted F1: {modelEval.selectedEvaluation.weightedF1.toFixed(2)}
                </p>
              </div>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-xs font-medium text-slate-500">At-Risk Recall</p>
                <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700">
                  {((modelEval.selectedEvaluation.classes.find((c) => c.label.startsWith('At-risk'))?.recall ?? 0) * 100).toFixed(0)}%
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Boosted via 0.40 cutoff (vs 63% at 0.50)
                </p>
              </div>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-xs font-medium text-slate-500">Dataset Cohort</p>
                <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {modelEval.modelInfo.totalRows.toLocaleString()}
                </p>
                <p className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                  Train {modelEval.modelInfo.trainRows.toLocaleString()} · {modelEval.modelInfo.rawInputFields} inputs
                </p>
              </div>
            </div>

            {/* Classification Report & Model Comparison */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                    Classification Report (Threshold 0.40)
                  </h3>
                  <span className="text-[11px] font-mono text-slate-500">
                    n = {modelEval.selectedEvaluation.totalSupport.toLocaleString()}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="border-b border-slate-200 text-slate-600 font-semibold bg-white">
                      <tr>
                        <th className="py-2.5 px-4">Class</th>
                        <th className="py-2.5 px-3 text-right">Precision</th>
                        <th className="py-2.5 px-3 text-right">Recall</th>
                        <th className="py-2.5 px-3 text-right">F1-Score</th>
                        <th className="py-2.5 px-4 text-right">Support</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {modelEval.selectedEvaluation.classes.map((cls) => (
                        <tr key={cls.label} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-semibold text-slate-900">
                            {cls.label}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {cls.precision.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {cls.recall.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums">
                            {cls.f1Score.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono text-slate-600 tabular-nums">
                            {cls.support.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                    Candidate Model Comparison
                  </h3>
                  <Layers className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="border-b border-slate-200 text-slate-600 font-semibold bg-white">
                      <tr>
                        <th className="py-2.5 px-4">Model</th>
                        <th className="py-2.5 px-3 text-right">Acc</th>
                        <th className="py-2.5 px-3 text-right">Macro F1</th>
                        <th className="py-2.5 px-3 text-right">Risk Rec</th>
                        <th className="py-2.5 px-4 text-right">Risk F1</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {modelEval.modelComparison.map((row) => (
                        <tr
                          key={row.model}
                          className={row.selected ? 'bg-blue-50/70' : 'hover:bg-slate-50'}
                        >
                          <td className="py-2.5 px-4 font-medium text-slate-900">
                            <span>{row.model}</span>
                            {row.selected && (
                              <span className="ml-2 inline-block px-1.5 py-0.5 text-[10px] font-semibold bg-blue-700 text-white rounded">
                                Active
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {row.accuracy.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {row.macroF1.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {row.atRiskRecall.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                            {row.atRiskF1.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Early Cutoff Window Progression */}
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Early-Warning Window Progression (Day 0 to Day 180)
                </h3>
                <span className="text-[11px] text-slate-500">
                  60-day cutoff balances early intervention time with 0.747 Macro F1
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="border-b border-slate-200 text-slate-600 font-semibold bg-white">
                    <tr>
                      <th className="py-2.5 px-4">Cutoff Window</th>
                      <th className="py-2.5 px-4 text-right">Active Students</th>
                      <th className="py-2.5 px-4 text-right">At-Risk Share</th>
                      <th className="py-2.5 px-4 text-right">Macro F1 (With Scores)</th>
                      <th className="py-2.5 px-4 text-right">Macro F1 (Clicks Only)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {modelEval.cutoffProgression.map((win) => {
                      const isProduction = win.cutoffDays === modelEval.modelInfo.cutoffDays;
                      return (
                        <tr
                          key={win.cutoffDays}
                          className={isProduction ? 'bg-blue-50/70' : 'hover:bg-slate-50'}
                        >
                          <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">
                            Day {win.cutoffDays}
                            {isProduction && (
                              <span className="ml-2 inline-block px-1.5 py-0.5 text-[10px] font-sans font-semibold bg-blue-700 text-white rounded">
                                Selected
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {win.students.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {(win.atRiskShare * 100).toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                            {win.macroF1WithScores.toFixed(3)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono text-slate-600 tabular-nums">
                            {win.macroF1NoScores.toFixed(3)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
