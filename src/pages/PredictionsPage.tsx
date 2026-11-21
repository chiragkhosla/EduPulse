import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BellRing,
  BrainCircuit,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  History,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  ApiClientError,
  alertsApi,
  predictionsApi,
  studentsApi,
} from '../services/apiClient';
import type {
  CsvBatchPredictionResult,
  IndividualPredictionResult,
  MlGatewayHealthStatus,
  OuladPredictionInput,
  PredictionHistoryItem,
  PredictionWorkflowTab,
  StudentRecord,
} from '../types';

const focusRingClass =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2';

const OULAD_MODULES = ['AAA', 'BBB', 'CCC', 'DDD', 'EEE', 'FFF', 'GGG'] as const;
const OULAD_PRESENTATIONS = ['2013B', '2013J', '2014B', '2014J'] as const;
const OULAD_GENDERS = ['F', 'M'] as const;
const OULAD_DISABILITIES = ['N', 'Y'] as const;
const OULAD_AGE_BANDS = ['0-35', '35-55', '55<='] as const;
const OULAD_EDUCATIONS = [
  'No Formal quals',
  'Lower Than A Level',
  'A Level or Equivalent',
  'HE Qualification',
  'Post Graduate Qualification',
] as const;
const OULAD_REGIONS = [
  'East Anglian Region',
  'East Midlands Region',
  'Ireland',
  'London Region',
  'North Region',
  'North Western Region',
  'Scotland',
  'South East Region',
  'South Region',
  'South West Region',
  'Wales',
  'West Midlands Region',
  'Yorkshire Region',
] as const;
const OULAD_IMD_BANDS = [
  '',
  '0-10%',
  '10-20',
  '20-30%',
  '30-40%',
  '40-50%',
  '50-60%',
  '60-70%',
  '70-80%',
  '80-90%',
  '90-100%',
] as const;

const REQUIRED_CSV_HEADERS = [
  'code_module',
  'code_presentation',
  'gender',
  'region',
  'highest_education',
  'age_band',
  'num_of_prev_attempts',
  'studied_credits',
  'disability',
  'date_registration',
] as const;

const SAMPLE_AT_RISK_FORM: OuladPredictionInput = {
  id_student: '421111',
  studentId: '',
  studentName: '',
  code_module: 'CCC',
  code_presentation: '2014J',
  gender: 'M',
  region: 'East Midlands Region',
  highest_education: 'Lower Than A Level',
  imd_band: '40-50%',
  age_band: '0-35',
  num_of_prev_attempts: 0,
  studied_credits: 30,
  disability: 'N',
  date_registration: -142,
  total_clicks: 139,
  active_days: 11,
  n_materials: 14,
  recent_clicks: 1,
  n_submitted: 0,
  avg_score: 0,
  weighted_score: 0,
};

const SAMPLE_SAFE_FORM: OuladPredictionInput = {
  id_student: '1558539',
  studentId: '',
  studentName: '',
  code_module: 'FFF',
  code_presentation: '2013B',
  gender: 'F',
  region: 'Scotland',
  highest_education: 'Lower Than A Level',
  imd_band: '60-70%',
  age_band: '35-55',
  num_of_prev_attempts: 0,
  studied_credits: 60,
  disability: 'Y',
  date_registration: -16,
  total_clicks: 2681,
  active_days: 53,
  n_materials: 97,
  recent_clicks: 253,
  n_submitted: 2,
  avg_score: 87,
  weighted_score: 21.75,
};

const SAMPLE_CSV_CONTENT = [
  'code_module,code_presentation,id_student,gender,region,highest_education,imd_band,age_band,num_of_prev_attempts,studied_credits,disability,date_registration,total_clicks,active_days,n_materials,recent_clicks,n_submitted,avg_score,weighted_score',
  'GGG,2013J,2482885,F,South Region,A Level or Equivalent,40-50%,35-55,0,30,Y,-45.0,136.0,11.0,17.0,9.0,0.0,0.0,0.0',
  'FFF,2013B,1558539,F,Scotland,Lower Than A Level,60-70%,35-55,0,60,Y,-16.0,2681.0,53.0,97.0,253.0,2.0,87.0,21.75',
  'CCC,2014B,574817,F,Ireland,A Level or Equivalent,,0-35,0,90,N,-4.0,117.0,9.0,15.0,6.0,1.0,90.0,1.8',
  'CCC,2014J,421111,M,East Midlands Region,Lower Than A Level,40-50%,0-35,0,30,N,-142.0,139.0,11.0,14.0,1.0,0.0,0.0,0.0',
  'EEE,2014J,653090,M,Scotland,Lower Than A Level,40-50%,35-55,0,60,N,-64.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0',
].join('\n');

type ActiveTab = 'individual' | 'csv' | 'history';

function parseCsvPreview(raw: string): {
  headers: string[];
  rowCount: number;
  missingHeaders: string[];
  previewRows: Array<Record<string, string>>;
} {
  const cleaned = raw.replace(/^\uFEFF/, '');
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) {
    return { headers: [], rowCount: 0, missingHeaders: [...REQUIRED_CSV_HEADERS], previewRows: [] };
  }

  const splitLine = (line: string) => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitLine(lines[0]);
  const headerSet = new Set(headers);
  const missingHeaders = REQUIRED_CSV_HEADERS.filter((req) => !headerSet.has(req));
  const previewRows = lines.slice(1, 6).map((line) => {
    const vals = splitLine(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? '';
    });
    return obj;
  });

  return {
    headers,
    rowCount: Math.max(0, lines.length - 1),
    missingHeaders,
    previewRows,
  };
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

interface PredictionsPageProps {
  initialTab?: PredictionWorkflowTab;
  tabRequestKey?: number;
}

export function PredictionsPage({ initialTab, tabRequestKey }: PredictionsPageProps) {
  const { session } = useAuth();
  const token = session?.accessToken || '';
  const role = session?.user.role || 'student';
  const canPredict = role === 'teacher' || role === 'admin';

  const resolveTab = useCallback(
    (requested?: PredictionWorkflowTab): ActiveTab => {
      if (!canPredict) return 'history';
      return requested || 'individual';
    },
    [canPredict],
  );

  const [activeTab, setActiveTab] = useState<ActiveTab>(() => resolveTab(initialTab));

  useEffect(() => {
    if (initialTab && tabRequestKey) {
      setActiveTab(resolveTab(initialTab));
    }
  }, [initialTab, tabRequestKey, resolveTab]);

  const [mlHealth, setMlHealth] = useState<MlGatewayHealthStatus | null>(null);
  const [mlHealthError, setMlHealthError] = useState<string | null>(null);
  const [loadingMlHealth, setLoadingMlHealth] = useState(true);

  const [students, setStudents] = useState<StudentRecord[]>([]);

  // Individual Prediction State
  const [form, setForm] = useState<OuladPredictionInput>(SAMPLE_AT_RISK_FORM);
  const [predictingSingle, setPredictingSingle] = useState(false);
  const [singleError, setSingleError] = useState<string | null>(null);
  const [singleResult, setSingleResult] = useState<IndividualPredictionResult | null>(null);

  // CSV Upload & Bulk Prediction State
  const [csvFileName, setCsvFileName] = useState<string>('');
  const [csvText, setCsvText] = useState<string>('');
  const [csvResultFilter, setCsvResultFilter] = useState<'all' | 'at_risk' | 'error'>('all');
  const [uploadingCsv, setUploadingCsv] = useState(false);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [csvResult, setCsvResult] = useState<CsvBatchPredictionResult | null>(null);

  // Prediction History State
  const [historyItems, setHistoryItems] = useState<PredictionHistoryItem[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historySearch, setHistorySearch] = useState('');
  const [historyRisk, setHistoryRisk] = useState<'all' | 'at_risk' | 'not_at_risk'>('all');
  const [historyModule, setHistoryModule] = useState('All');
  const [historySource, setHistorySource] = useState('All');
  const [creatingAlertId, setCreatingAlertId] = useState<string | null>(null);
  const [historyAlertNotice, setHistoryAlertNotice] = useState<string | null>(null);

  const checkMlHealth = useCallback(async (signal?: AbortSignal) => {
    setLoadingMlHealth(true);
    setMlHealthError(null);
    try {
      const res = await predictionsApi.getHealth(signal);
      setMlHealth(res);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setMlHealth(null);
      setMlHealthError(err instanceof Error ? err.message : 'Python ML service unreachable.');
    } finally {
      setLoadingMlHealth(false);
    }
  }, []);

  const loadHistory = useCallback(
    async (signal?: AbortSignal) => {
      if (!token) return;
      setLoadingHistory(true);
      setHistoryError(null);
      try {
        const res = await predictionsApi.getHistory(
          token,
          {
            risk: historyRisk,
            module: historyModule,
            source: historySource,
            search: historySearch,
            limit: 100,
          },
          signal,
        );
        setHistoryItems(res.items);
        setHistoryTotal(res.total);
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        setHistoryError(err instanceof Error ? err.message : 'Unable to load prediction history.');
      } finally {
        setLoadingHistory(false);
      }
    },
    [token, historyRisk, historyModule, historySource, historySearch],
  );

  useEffect(() => {
    const controller = new AbortController();
    void checkMlHealth(controller.signal);
    if (canPredict && token) {
      void studentsApi
        .list(token, undefined, controller.signal)
        .then(setStudents)
        .catch(() => {
          // Optional dropdown; ignore silently if student list fails
        });
    }
    return () => controller.abort();
  }, [checkMlHealth, canPredict, token]);

  useEffect(() => {
    if (activeTab !== 'history') return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void loadHistory(controller.signal);
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [activeTab, loadHistory]);

  const csvPreview = useMemo(() => (csvText ? parseCsvPreview(csvText) : null), [csvText]);

  const filteredCsvResults = useMemo(() => {
    if (!csvResult) return [];
    return csvResult.results.filter((row) => {
      if (csvResultFilter === 'at_risk') return row.status === 'ok' && row.atRisk === true;
      if (csvResultFilter === 'error') return row.status === 'error';
      return true;
    });
  }, [csvResult, csvResultFilter]);

  const handleLinkStudent = (studentId: string) => {
    const found = students.find((s) => s.id === studentId);
    setForm((prev) => ({
      ...prev,
      studentId,
      studentName: found ? found.name : '',
      id_student: found ? found.rollNo : prev.id_student,
    }));
  };

  const handleIndividualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setPredictingSingle(true);
    setSingleError(null);

    try {
      const payload: OuladPredictionInput = {
        ...form,
        num_of_prev_attempts: Number(form.num_of_prev_attempts),
        studied_credits: Number(form.studied_credits),
        date_registration: Number(form.date_registration),
        total_clicks: Number(form.total_clicks ?? 0),
        active_days: Number(form.active_days ?? 0),
        n_materials: Number(form.n_materials ?? 0),
        recent_clicks: Number(form.recent_clicks ?? 0),
        n_submitted: Number(form.n_submitted ?? 0),
        avg_score: Number(form.avg_score ?? 0),
        weighted_score: Number(form.weighted_score ?? 0),
      };
      const result = await predictionsApi.predictIndividual(token, payload);
      setSingleResult(result);
    } catch (err) {
      if (err instanceof ApiClientError && Array.isArray(err.details)) {
        const list = err.details
          .map((d) => (typeof d === 'string' ? d : (d as { message?: string })?.message))
          .filter(Boolean);
        setSingleError(list.length > 0 ? list.join(' · ') : err.message);
      } else {
        setSingleError(err instanceof Error ? err.message : 'Prediction request failed.');
      }
    } finally {
      setPredictingSingle(false);
    }
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setCsvError(null);
    setCsvResult(null);
    setCsvFileName(file.name);
    const text = await file.text();
    setCsvText(text);
  };

  const handleDownloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_CSV_CONTENT], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'edupulse_oulad_sample.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleRunCsvUpload = async () => {
    if (!token || !csvText.trim()) return;
    setUploadingCsv(true);
    setCsvError(null);
    try {
      const res = await predictionsApi.uploadCsv(
        token,
        csvText,
        csvFileName || 'uploaded_students.csv',
      );
      setCsvResult(res);
      setCsvResultFilter('all');
    } catch (err) {
      setCsvError(err instanceof Error ? err.message : 'CSV upload prediction failed.');
    } finally {
      setUploadingCsv(false);
    }
  };

  const handleExportCsvResults = () => {
    if (!csvResult) return;
    const header = 'row_index,id_student,code_module,code_presentation,status,prediction,probability,errors';
    const lines = csvResult.results.map((r) => {
      const errs = r.errors ? `"${r.errors.join('; ').replace(/"/g, '""')}"` : '';
      return [
        r.index + 1,
        r.id_student ?? '',
        r.code_module ?? '',
        r.code_presentation ?? '',
        r.status,
        r.prediction ?? '',
        r.probability !== undefined ? r.probability.toFixed(6) : '',
        errs,
      ].join(',');
    });
    const blob = new Blob([[header, ...lines].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `edupulse_predictions_${csvResult.batchId.slice(0, 8)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteHistory = async (id: string) => {
    if (!token) return;
    try {
      await predictionsApi.deleteHistory(token, id);
      setHistoryItems((prev) => prev.filter((item) => item.id !== id));
      setHistoryTotal((prev) => Math.max(0, prev - 1));
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : 'Unable to delete record.');
    }
  };

  const isMlOnline = !mlHealthError && mlHealth?.mlService?.status === 'ok';
  const probabilityPercent = singleResult ? Math.round(singleResult.probability * 1000) / 10 : 0;

  return (
    <div className="space-y-6">
      {/* Header & Live ML Status */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Student Risk Predictions
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Run individual or CSV batch at-risk classification using your OULAD Gradient Boosting
            model (threshold <span className="font-mono font-semibold">0.40</span>) and browse saved
            prediction history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {loadingMlHealth ? (
            <span className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg">
              Checking ML service...
            </span>
          ) : isMlOnline ? (
            <span className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>
                ML Ready · <span className="font-mono">{mlHealth?.mlService.modelVersion}</span> (
                {mlHealth?.mlService.featureCount} features)
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold text-red-800 bg-red-50 border border-red-200 rounded-lg">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
              <span>ML Service Offline</span>
            </span>
          )}
          <button
            type="button"
            onClick={() => void checkMlHealth()}
            disabled={loadingMlHealth}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer disabled:opacity-60 ${focusRingClass}`}
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loadingMlHealth ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh ML</span>
          </button>
        </div>
      </div>

      {/* Offline ML Warning Banner */}
      {!loadingMlHealth && !isMlOnline && canPredict && (
        <div
          role="alert"
          className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3 text-xs text-amber-900"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold">Python ML service is not reachable.</p>
            <p className="mt-0.5 text-amber-800">
              {mlHealthError || 'Prediction engine is currently unavailable.'}{' '}
              Saved prediction history remains accessible below.
            </p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Prediction workflows"
        className="flex flex-wrap gap-2 border-b border-slate-200 pb-3"
      >
        {canPredict && (
          <>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'individual'}
              onClick={() => setActiveTab('individual')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${focusRingClass} ${
                activeTab === 'individual'
                  ? 'bg-blue-700 text-white shadow-2xs'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <BrainCircuit className="w-4 h-4" aria-hidden="true" />
              <span>Individual Prediction</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'csv'}
              onClick={() => setActiveTab('csv')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${focusRingClass} ${
                activeTab === 'csv'
                  ? 'bg-blue-700 text-white shadow-2xs'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
              <span>CSV Upload &amp; Bulk Prediction</span>
            </button>
          </>
        )}

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'history'}
          onClick={() => setActiveTab('history')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${focusRingClass} ${
            activeTab === 'history'
              ? 'bg-blue-700 text-white shadow-2xs'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <History className="w-4 h-4" aria-hidden="true" />
          <span>{canPredict ? 'Prediction History' : 'My Prediction History'}</span>
        </button>
      </div>

      {/* TAB 1: INDIVIDUAL PREDICTION */}
      {activeTab === 'individual' && canPredict && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
          <form
            onSubmit={handleIndividualSubmit}
            className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  OULAD Student Feature Input
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  All 18 OULAD features map to the exact 36-feature Gradient Boosting pipeline.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setForm(SAMPLE_AT_RISK_FORM);
                    setSingleResult(null);
                    setSingleError(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer ${focusRingClass}`}
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sample At-Risk</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setForm(SAMPLE_SAFE_FORM);
                    setSingleResult(null);
                    setSingleError(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer ${focusRingClass}`}
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sample Safe</span>
                </button>
              </div>
            </div>

            {singleError && (
              <div
                role="alert"
                className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{singleError}</span>
              </div>
            )}

            {/* Optional Enrolled Student Link */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Link Enrolled Student (Optional)
                </label>
                <select
                  value={form.studentId || ''}
                  onChange={(e) => handleLinkStudent(e.target.value)}
                  className={`w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                >
                  <option value="">Standalone prediction (no student link)</option>
                  {students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.rollNo} — {st.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Student / OULAD ID (Optional)
                </label>
                <input
                  type="text"
                  value={form.id_student ?? ''}
                  onChange={(e) => setForm({ ...form, id_student: e.target.value })}
                  placeholder="e.g. 421111"
                  className={`w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                />
              </div>
            </div>

            {/* Group 1: Course & Registration */}
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Course &amp; Registration
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Code Module *
                  </label>
                  <select
                    value={form.code_module}
                    onChange={(e) => setForm({ ...form, code_module: e.target.value })}
                    className={`w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                  >
                    {OULAD_MODULES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Presentation *
                  </label>
                  <select
                    value={form.code_presentation}
                    onChange={(e) => setForm({ ...form, code_presentation: e.target.value })}
                    className={`w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                  >
                    {OULAD_PRESENTATIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Date Registration (days) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={form.date_registration}
                    onChange={(e) =>
                      setForm({ ...form, date_registration: Number(e.target.value) })
                    }
                    className={`w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Studied Credits (1–1000) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    required
                    value={form.studied_credits}
                    onChange={(e) =>
                      setForm({ ...form, studied_credits: Number(e.target.value) })
                    }
                    className={`w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Previous Attempts (0–20) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    required
                    value={form.num_of_prev_attempts}
                    onChange={(e) =>
                      setForm({ ...form, num_of_prev_attempts: Number(e.target.value) })
                    }
                    className={`w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                  />
                </div>
              </div>
            </div>

            {/* Group 2: Demographics */}
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Demographics
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Gender *
                  </label>
                  <select
                    value={form.gender}
                    onChange={(e) => setForm({ ...form, gender: e.target.value })}
                    className={`w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                  >
                    {OULAD_GENDERS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Age Band *
                  </label>
                  <select
                    value={form.age_band}
                    onChange={(e) => setForm({ ...form, age_band: e.target.value })}
                    className={`w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                  >
                    {OULAD_AGE_BANDS.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Disability *
                  </label>
                  <select
                    value={form.disability}
                    onChange={(e) => setForm({ ...form, disability: e.target.value })}
                    className={`w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                  >
                    {OULAD_DISABILITIES.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Highest Education *
                  </label>
                  <select
                    value={form.highest_education}
                    onChange={(e) => setForm({ ...form, highest_education: e.target.value })}
                    className={`w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                  >
                    {OULAD_EDUCATIONS.map((edu) => (
                      <option key={edu} value={edu}>
                        {edu}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Region *
                  </label>
                  <select
                    value={form.region}
                    onChange={(e) => setForm({ ...form, region: e.target.value })}
                    className={`w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                  >
                    {OULAD_REGIONS.map((reg) => (
                      <option key={reg} value={reg}>
                        {reg}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    IMD Band (Optional)
                  </label>
                  <select
                    value={form.imd_band}
                    onChange={(e) => setForm({ ...form, imd_band: e.target.value })}
                    className={`w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                  >
                    {OULAD_IMD_BANDS.map((band) => (
                      <option key={band || 'blank'} value={band}>
                        {band || 'Blank (Training mode: 30-40%)'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Group 3: 60-Day Engagement & Scores */}
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                60-Day VLE Engagement &amp; Assessment Scores
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Total Clicks
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={form.total_clicks ?? 0}
                    onChange={(e) => setForm({ ...form, total_clicks: Number(e.target.value) })}
                    className={`w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Active Days
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={form.active_days ?? 0}
                    onChange={(e) => setForm({ ...form, active_days: Number(e.target.value) })}
                    className={`w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Materials Viewed
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={form.n_materials ?? 0}
                    onChange={(e) => setForm({ ...form, n_materials: Number(e.target.value) })}
                    className={`w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Recent Clicks (14d)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={form.recent_clicks ?? 0}
                    onChange={(e) => setForm({ ...form, recent_clicks: Number(e.target.value) })}
                    className={`w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Assessments Submitted
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={form.n_submitted ?? 0}
                    onChange={(e) => setForm({ ...form, n_submitted: Number(e.target.value) })}
                    className={`w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Avg Score (0–100)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    value={form.avg_score ?? 0}
                    onChange={(e) => setForm({ ...form, avg_score: Number(e.target.value) })}
                    className={`w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Weighted Score (0–100)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    value={form.weighted_score ?? 0}
                    onChange={(e) => setForm({ ...form, weighted_score: Number(e.target.value) })}
                    className={`w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                  />
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={predictingSingle}
                className={`inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg shadow-2xs transition-colors cursor-pointer disabled:opacity-60 ${focusRingClass}`}
              >
                <BrainCircuit className="w-4 h-4" aria-hidden="true" />
                <span>{predictingSingle ? 'Running Model...' : 'Predict Student Risk'}</span>
              </button>
            </div>
          </form>

          {/* Individual Result Card */}
          <aside className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-5">
            <h2 className="text-base font-semibold text-slate-900">Prediction Output</h2>

            {!singleResult ? (
              <div className="p-6 bg-slate-50 border border-dashed border-slate-300 rounded-lg text-center space-y-2">
                <BrainCircuit className="w-7 h-7 text-slate-400 mx-auto" aria-hidden="true" />
                <p className="text-xs font-semibold text-slate-700">No prediction run yet</p>
                <p className="text-xs text-slate-500">
                  Use one of the sample buttons or enter OULAD features and click Predict Student
                  Risk.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                <div
                  className={`p-4 rounded-xl border ${
                    singleResult.atRisk
                      ? 'bg-red-50 border-red-200'
                      : 'bg-emerald-50 border-emerald-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                      Classification
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold rounded-md border ${
                        singleResult.atRisk
                          ? 'text-red-800 bg-white border-red-200'
                          : 'text-emerald-800 bg-white border-emerald-200'
                      }`}
                    >
                      {singleResult.atRisk ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-red-600" aria-hidden="true" />
                      ) : (
                        <CheckCircle2
                          className="w-3.5 h-3.5 text-emerald-600"
                          aria-hidden="true"
                        />
                      )}
                      <span>{singleResult.prediction}</span>
                    </span>
                  </div>
                  <p className="mt-3 text-3xl font-bold font-mono tabular-nums text-slate-900">
                    {probabilityPercent.toFixed(2)}%
                  </p>
                  <p className="text-xs text-slate-600 mt-1">
                    Estimated at-risk probability (class{' '}
                    <span className="font-mono font-semibold">{singleResult.predictionClass}</span>)
                  </p>
                </div>

                {/* Risk Gauge with 0.40 Threshold Marker */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>Risk Probability vs Threshold</span>
                    <span className="font-mono font-semibold">
                      Cutoff: {(singleResult.threshold * 100).toFixed(0)}%
                    </span>
                  </div>
                  <div className="relative h-3 bg-slate-100 border border-slate-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        singleResult.atRisk ? 'bg-red-600' : 'bg-emerald-600'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(2, probabilityPercent))}%` }}
                    />
                    <div
                      className="absolute inset-y-0 w-0.5 bg-slate-900"
                      style={{ left: `${singleResult.threshold * 100}%` }}
                      title={`Threshold ${singleResult.threshold}`}
                    />
                  </div>
                </div>

                <dl className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-200">
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <dt className="text-slate-500">Model Version</dt>
                    <dd className="mt-1 font-mono font-semibold text-slate-900 truncate">
                      {singleResult.modelVersion}
                    </dd>
                  </div>
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <dt className="text-slate-500">History Record</dt>
                    <dd className="mt-1 font-semibold text-slate-900">
                      {singleResult.savedToHistory ? 'Saved to History' : 'Not saved'}
                    </dd>
                  </div>
                </dl>

                {singleResult.alertCreated && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-start gap-2">
                    <BellRing className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <p className="font-semibold">Teacher Alert Auto-Created</p>
                      <p className="text-amber-800 mt-0.5">
                        Added to <span className="font-semibold">Alerts &amp; Notes</span> for follow-up tracking.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </aside>
        </div>
      )}

      {/* TAB 2: CSV UPLOAD & BULK PREDICTION */}
      {activeTab === 'csv' && canPredict && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Upload OULAD Student Dataset (.csv)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Validates required OULAD headers, runs bulk classification (up to 10,000 rows),
                  reports invalid rows individually, and records valid predictions to history.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadSampleCsv}
                className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer whitespace-nowrap shrink-0 ${focusRingClass}`}
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download Sample CSV</span>
              </button>
            </div>

            <label
              className={`block p-6 bg-slate-50 border-2 border-dashed border-slate-300 hover:border-blue-400 rounded-xl text-center cursor-pointer transition-colors ${focusRingClass}`}
            >
              <input
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={(e) => void handleFileSelected(e.target.files?.[0])}
              />
              <Upload className="w-7 h-7 text-blue-600 mx-auto mb-2" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-900">
                {csvFileName ? `Selected file: ${csvFileName}` : 'Choose a CSV file to upload'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Required columns: <span className="font-mono">code_module</span>,{' '}
                <span className="font-mono">code_presentation</span>,{' '}
                <span className="font-mono">gender</span>, <span className="font-mono">region</span>
                , <span className="font-mono">highest_education</span>,{' '}
                <span className="font-mono">age_band</span>,{' '}
                <span className="font-mono">num_of_prev_attempts</span>,{' '}
                <span className="font-mono">studied_credits</span>,{' '}
                <span className="font-mono">disability</span>,{' '}
                <span className="font-mono">date_registration</span>
              </p>
            </label>

            {/* CSV Validation Preview */}
            {csvPreview && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                  <div className="flex flex-wrap items-center gap-4">
                    <span>
                      Detected Columns:{' '}
                      <strong className="font-mono text-slate-900">
                        {csvPreview.headers.length}
                      </strong>
                    </span>
                    <span>
                      Data Rows:{' '}
                      <strong className="font-mono text-slate-900">{csvPreview.rowCount}</strong>
                    </span>
                    {csvPreview.missingHeaders.length === 0 ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>All required OULAD columns present</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-red-700 font-semibold">
                        <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Missing: {csvPreview.missingHeaders.join(', ')}</span>
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={
                      uploadingCsv ||
                      csvPreview.missingHeaders.length > 0 ||
                      csvPreview.rowCount === 0
                    }
                    onClick={() => void handleRunCsvUpload()}
                    className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-50 ${focusRingClass}`}
                  >
                    <BrainCircuit className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {uploadingCsv
                        ? 'Predicting Batch...'
                        : `Run Bulk Prediction (${csvPreview.rowCount} rows)`}
                    </span>
                  </button>
                </div>

                {csvPreview.previewRows.length > 0 && !csvResult && (
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                        <tr>
                          <th className="py-2.5 px-4">id_student</th>
                          <th className="py-2.5 px-4">Module</th>
                          <th className="py-2.5 px-4">Presentation</th>
                          <th className="py-2.5 px-4">Region</th>
                          <th className="py-2.5 px-4 text-right">Clicks</th>
                          <th className="py-2.5 px-4 text-right">Avg Score</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {csvPreview.previewRows.map((row, idx) => (
                          <tr key={idx}>
                            <td className="py-2 px-4 font-mono">{row.id_student || '—'}</td>
                            <td className="py-2 px-4 font-mono">{row.code_module}</td>
                            <td className="py-2 px-4 font-mono">{row.code_presentation}</td>
                            <td className="py-2 px-4">{row.region}</td>
                            <td className="py-2 px-4 text-right font-mono">
                              {row.total_clicks || '0'}
                            </td>
                            <td className="py-2 px-4 text-right font-mono">
                              {row.avg_score || '0'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {csvError && (
              <div
                role="alert"
                className="p-4 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{csvError}</span>
              </div>
            )}
          </section>

          {/* Batch Results */}
          {csvResult && (
            <section className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden space-y-0">
              <div className="p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Bulk Prediction Results
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Saved <span className="font-mono font-semibold">{csvResult.savedCount}</span>{' '}
                    valid prediction(s) · Batch{' '}
                    <span className="font-mono">{csvResult.batchId.slice(0, 8)}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={csvResultFilter}
                    onChange={(e) =>
                      setCsvResultFilter(e.target.value as 'all' | 'at_risk' | 'error')
                    }
                    className={`px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                  >
                    <option value="all">All Rows ({csvResult.total})</option>
                    <option value="at_risk">
                      At-Risk Only (
                      {csvResult.results.filter((r) => r.status === 'ok' && r.atRisk).length})
                    </option>
                    <option value="error">Validation Errors ({csvResult.failed})</option>
                  </select>

                  <button
                    type="button"
                    onClick={handleExportCsvResults}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer ${focusRingClass}`}
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Export Results CSV</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-6 bg-slate-50/70 border-b border-slate-200">
                <div className="p-3.5 bg-white border border-slate-200 rounded-lg">
                  <p className="text-xs text-slate-500">Total Rows</p>
                  <p className="mt-1 text-xl font-bold font-mono text-slate-900">
                    {csvResult.total}
                  </p>
                </div>
                <div className="p-3.5 bg-white border border-slate-200 rounded-lg">
                  <p className="text-xs text-slate-500">Predicted OK</p>
                  <p className="mt-1 text-xl font-bold font-mono text-emerald-700">
                    {csvResult.succeeded}
                  </p>
                </div>
                <div className="p-3.5 bg-white border border-slate-200 rounded-lg">
                  <p className="text-xs text-slate-500">Flagged At-Risk</p>
                  <p className="mt-1 text-xl font-bold font-mono text-red-700">
                    {csvResult.results.filter((r) => r.status === 'ok' && r.atRisk).length}
                  </p>
                </div>
                <div className="p-3.5 bg-white border border-slate-200 rounded-lg">
                  <p className="text-xs text-slate-500">Invalid Rows</p>
                  <p className="mt-1 text-xl font-bold font-mono text-amber-700">
                    {csvResult.failed}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto max-h-[460px]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                      <th className="py-3 px-4">#</th>
                      <th className="py-3 px-4">id_student</th>
                      <th className="py-3 px-4">Module</th>
                      <th className="py-3 px-4">Presentation</th>
                      <th className="py-3 px-4">Result / Validation</th>
                      <th className="py-3 px-6 text-right">Probability</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredCsvResults.map((row) => (
                      <tr key={row.index} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono text-slate-500">{row.index + 1}</td>
                        <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                          {row.id_student ?? '—'}
                        </td>
                        <td className="py-3 px-4 font-mono">{row.code_module || '—'}</td>
                        <td className="py-3 px-4 font-mono">{row.code_presentation || '—'}</td>
                        <td className="py-3 px-4">
                          {row.status === 'ok' ? (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 font-semibold rounded-md border ${
                                row.atRisk
                                  ? 'text-red-800 bg-red-50 border-red-200'
                                  : 'text-emerald-800 bg-emerald-50 border-emerald-200'
                              }`}
                            >
                              {row.prediction}
                            </span>
                          ) : (
                            <span className="text-red-700 font-medium">
                              {(row.errors || ['Invalid row']).join('; ')}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-6 text-right font-mono font-semibold tabular-nums">
                          {row.probability !== undefined
                            ? `${(row.probability * 100).toFixed(2)}%`
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 3: PREDICTION HISTORY */}
      {activeTab === 'history' && (
        <section className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="p-6 border-b border-slate-200 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {canPredict ? 'Saved Prediction History' : 'My Linked Prediction History'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Showing <span className="font-mono font-semibold">{historyItems.length}</span> of{' '}
                  <span className="font-mono font-semibold">{historyTotal}</span> prediction
                  record(s).
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadHistory()}
                disabled={loadingHistory}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer disabled:opacity-60 ${focusRingClass}`}
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingHistory ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Refresh</span>
              </button>
            </div>

            {canPredict && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="relative">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Search ID, name, region, file..."
                    className={`w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                  />
                </div>

                <select
                  value={historyRisk}
                  onChange={(e) =>
                    setHistoryRisk(e.target.value as 'all' | 'at_risk' | 'not_at_risk')
                  }
                  className={`px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                >
                  <option value="all">All Risk Classifications</option>
                  <option value="at_risk">At-risk Only</option>
                  <option value="not_at_risk">Not at-risk Only</option>
                </select>

                <select
                  value={historyModule}
                  onChange={(e) => setHistoryModule(e.target.value)}
                  className={`px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                >
                  <option value="All">All Modules</option>
                  {OULAD_MODULES.map((m) => (
                    <option key={m} value={m}>
                      Module {m}
                    </option>
                  ))}
                </select>

                <select
                  value={historySource}
                  onChange={(e) => setHistorySource(e.target.value)}
                  className={`px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                >
                  <option value="All">All Sources</option>
                  <option value="individual">Individual Form</option>
                  <option value="csv">CSV Upload</option>
                  <option value="bulk">Bulk API</option>
                </select>
              </div>
            )}
          </div>

          {historyError && (
            <div className="p-4 m-6 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
              {historyError}
            </div>
          )}

          {historyAlertNotice && (
            <div className="p-3.5 mx-6 mt-4 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BellRing className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                <span>{historyAlertNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setHistoryAlertNotice(null)}
                className="text-emerald-800 font-semibold hover:underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {loadingHistory ? (
            <div className="p-6 space-y-3 animate-pulse" aria-busy="true">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-11 bg-slate-100 rounded-lg" />
              ))}
            </div>
          ) : historyItems.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <History className="w-7 h-7 text-slate-400 mx-auto" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-800">No prediction records found</p>
              <p className="text-xs text-slate-500">
                {canPredict
                  ? 'Run an individual prediction or upload an OULAD CSV to populate history.'
                  : 'No predictions have been linked to your student record yet.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[520px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="py-3 px-6 whitespace-nowrap">Timestamp</th>
                    <th className="py-3 px-4 whitespace-nowrap">Student / ID</th>
                    <th className="py-3 px-4 whitespace-nowrap">Module</th>
                    <th className="py-3 px-4 whitespace-nowrap">Source</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Probability</th>
                    <th className="py-3 px-4 whitespace-nowrap">Classification</th>
                    <th className="py-3 px-4 whitespace-nowrap">Run By</th>
                    {canPredict && <th className="py-3 px-6 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {historyItems.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-6 text-slate-600 whitespace-nowrap">
                        {formatDateTime(item.createdAt)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-semibold text-slate-900">
                          {item.studentName || item.idStudent || 'Unlinked Student'}
                        </p>
                        {item.idStudent && item.studentName && (
                          <p className="font-mono text-[11px] text-slate-500">{item.idStudent}</p>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono whitespace-nowrap">
                        {item.codeModule} · {item.codePresentation}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="uppercase font-mono text-[11px] px-2 py-0.5 bg-slate-100 border border-slate-200 rounded">
                          {item.source}
                        </span>
                        {item.fileName && (
                          <p className="text-[11px] text-slate-500 truncate max-w-[140px]">
                            {item.fileName}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                        {(item.probability * 100).toFixed(2)}%
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 font-semibold rounded-md border ${
                            item.atRisk
                              ? 'text-red-800 bg-red-50 border-red-200'
                              : 'text-emerald-800 bg-emerald-50 border-emerald-200'
                          }`}
                        >
                          {item.prediction}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {item.predictedByName}
                      </td>
                      {canPredict && (
                        <td className="py-3 px-6 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {item.atRisk && (
                              <button
                                type="button"
                                disabled={creatingAlertId === item.id}
                                onClick={async () => {
                                  if (!token) return;
                                  setCreatingAlertId(item.id);
                                  setHistoryError(null);
                                  setHistoryAlertNotice(null);
                                  try {
                                    await alertsApi.create(token, { predictionId: item.id });
                                    setHistoryAlertNotice(
                                      `Alert created for ${item.studentName || item.idStudent || 'student'} in Alerts & Notes.`,
                                    );
                                  } catch (err) {
                                    setHistoryError(
                                      err instanceof Error
                                        ? err.message
                                        : 'Failed to create alert.',
                                    );
                                  } finally {
                                    setCreatingAlertId(null);
                                  }
                                }}
                                className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md cursor-pointer disabled:opacity-60 ${focusRingClass}`}
                                title="Create teacher follow-up alert"
                              >
                                <BellRing className="w-3 h-3" aria-hidden="true" />
                                <span>
                                  {creatingAlertId === item.id ? 'Creating...' : 'Create Alert'}
                                </span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleDeleteHistory(item.id)}
                              className={`p-1.5 text-slate-400 hover:text-red-700 rounded-md cursor-pointer ${focusRingClass}`}
                              aria-label="Delete prediction record"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
