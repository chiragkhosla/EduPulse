import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  BellRing,
  BrainCircuit,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  History,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  X
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import {
  ApiClientError,
  alertsApi,
  predictionsApi,
  settingsApi,
  studentsApi
} from "../services/apiClient";

const focusRingClass =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1";

const OULAD_MODULES = ["AAA", "BBB", "CCC", "DDD", "EEE", "FFF", "GGG"];
const OULAD_PRESENTATIONS = ["2013B", "2013J", "2014B", "2014J"];
const OULAD_GENDERS = ["F", "M"];
const OULAD_DISABILITIES = ["N", "Y"];
const OULAD_AGE_BANDS = ["0-35", "35-55", "55<="];
const OULAD_EDUCATIONS = [
  "No Formal quals",
  "Lower Than A Level",
  "A Level or Equivalent",
  "HE Qualification",
  "Post Graduate Qualification"
];
const OULAD_REGIONS = [
  "East Anglian Region",
  "East Midlands Region",
  "Ireland",
  "London Region",
  "North Region",
  "North Western Region",
  "Scotland",
  "South East Region",
  "South Region",
  "South West Region",
  "Wales",
  "West Midlands Region",
  "Yorkshire Region"
];
const OULAD_IMD_BANDS = [
  "",
  "0-10%",
  "10-20",
  "20-30%",
  "30-40%",
  "40-50%",
  "50-60%",
  "60-70%",
  "70-80%",
  "80-90%",
  "90-100%"
];
const REQUIRED_CSV_HEADERS = [
  "code_module",
  "code_presentation",
  "gender",
  "region",
  "highest_education",
  "age_band",
  "num_of_prev_attempts",
  "studied_credits",
  "disability",
  "date_registration"
];

const SAMPLE_AT_RISK_FORM = {
  id_student: "421111",
  studentId: "",
  studentName: "",
  code_module: "CCC",
  code_presentation: "2014J",
  gender: "M",
  region: "East Midlands Region",
  highest_education: "Lower Than A Level",
  imd_band: "40-50%",
  age_band: "0-35",
  num_of_prev_attempts: 0,
  studied_credits: 30,
  disability: "N",
  date_registration: -142,
  total_clicks: 139,
  active_days: 11,
  n_materials: 14,
  recent_clicks: 1,
  n_submitted: 0,
  avg_score: 0,
  weighted_score: 0
};

const SAMPLE_SAFE_FORM = {
  id_student: "1558539",
  studentId: "",
  studentName: "",
  code_module: "FFF",
  code_presentation: "2013B",
  gender: "F",
  region: "Scotland",
  highest_education: "Lower Than A Level",
  imd_band: "60-70%",
  age_band: "35-55",
  num_of_prev_attempts: 0,
  studied_credits: 60,
  disability: "Y",
  date_registration: -16,
  total_clicks: 2681,
  active_days: 53,
  n_materials: 97,
  recent_clicks: 253,
  n_submitted: 2,
  avg_score: 87,
  weighted_score: 21.75
};

const SAMPLE_CSV_CONTENT = [
  "code_module,code_presentation,id_student,gender,region,highest_education,imd_band,age_band,num_of_prev_attempts,studied_credits,disability,date_registration,total_clicks,active_days,n_materials,recent_clicks,n_submitted,avg_score,weighted_score",
  "GGG,2013J,2482885,F,South Region,A Level or Equivalent,40-50%,35-55,0,30,Y,-45.0,136.0,11.0,17.0,9.0,0.0,0.0,0.0",
  "FFF,2013B,1558539,F,Scotland,Lower Than A Level,60-70%,35-55,0,60,Y,-16.0,2681.0,53.0,97.0,253.0,2.0,87.0,21.75",
  "CCC,2014B,574817,F,Ireland,A Level or Equivalent,,0-35,0,90,N,-4.0,117.0,9.0,15.0,6.0,1.0,90.0,1.8",
  "CCC,2014J,421111,M,East Midlands Region,Lower Than A Level,40-50%,0-35,0,30,N,-142.0,139.0,11.0,14.0,1.0,0.0,0.0,0.0",
  "EEE,2014J,653090,M,Scotland,Lower Than A Level,40-50%,35-55,0,60,N,-64.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0"
].join("\n");

const DEFAULT_THRESHOLDS = {
  mediumRiskMin: 40,
  highRiskMin: 70
};

function classifyWithThresholds(probability, mediumRiskMin, highRiskMin) {
  const pct = probability * 100;
  if (pct >= highRiskMin) {
    return { category: "high", label: "High Risk", isFlagged: true };
  }
  if (pct >= mediumRiskMin) {
    return { category: "medium", label: "Medium Risk", isFlagged: true };
  }
  return { category: "low", label: "Low Risk", isFlagged: false };
}

function getRiskIndicator(category) {
  if (category === "high") return { dot: "bg-red-600", text: "text-red-700", bar: "bg-red-600" };
  if (category === "medium")
    return { dot: "bg-amber-500", text: "text-amber-700", bar: "bg-amber-500" };
  return { dot: "bg-emerald-600", text: "text-emerald-700", bar: "bg-emerald-600" };
}

function getMlFailureTitle(code) {
  switch (code) {
    case "ML_NOT_CONFIGURED":
      return "ML_SERVICE_URL Not Configured";
    case "ML_INVALID_URL":
      return "Invalid ML_SERVICE_URL";
    case "ML_WRONG_SERVICE":
      return "Non-EduPulse Service on Port";
    case "ML_MODEL_LOAD_ERROR":
      return "Model Artifact Load Error";
    case "ML_TIMEOUT":
      return "ML Service Timed Out";
    case "ML_UNREACHABLE":
      return "ML Service Unreachable";
    default:
      return "ML Service Unavailable";
  }
}

function extractMlFailure(err) {
  if (err instanceof ApiClientError) {
    const details =
      err.details && typeof err.details === "object" && !Array.isArray(err.details)
        ? err.details
        : null;
    return {
      code: details?.reasonCode || err.code || "ML_SERVICE_ERROR",
      message: err.message,
      target: details?.target ?? null,
      hint: details?.hint ?? null
    };
  }
  return {
    code: "ML_UNREACHABLE",
    message: err instanceof Error ? err.message : "Unable to reach Python ML service.",
    target: null,
    hint: "Check that the EduPulse FastAPI service is running and ML_SERVICE_URL is configured."
  };
}

function parseCsvPreview(raw) {
  const cleaned = raw.replace(/^\uFEFF/, "");
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) {
    return { headers: [], rowCount: 0, missingHeaders: [...REQUIRED_CSV_HEADERS], previewRows: [] };
  }
  const splitLine = (line) => {
    const out = [];
    let cur = "";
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
      } else if (ch === "," && !inQuotes) {
        out.push(cur.trim());
        cur = "";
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
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? "";
    });
    return obj;
  });
  return {
    headers,
    rowCount: Math.max(0, lines.length - 1),
    missingHeaders,
    previewRows
  };
}

function formatDateTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function formatSourceLabel(source) {
  if (source === "csv") return "CSV Batch";
  if (source === "bulk") return "Bulk API";
  return "Individual";
}

function PredictionsPage({ initialTab, tabRequestKey, onNavigate }) {
  const { session } = useAuth();
  const token = session?.accessToken || "";
  const currentUserId = session?.user.id || "";
  const role = session?.user.role || "student";
  const canPredict = role === "teacher" || role === "admin";

  const resolveTab = useCallback(
    (requested) => {
      if (!canPredict) return "history";
      return requested || "individual";
    },
    [canPredict]
  );

  const [activeTab, setActiveTab] = useState(() => resolveTab(initialTab));

  useEffect(() => {
    if (initialTab && tabRequestKey) {
      setActiveTab(resolveTab(initialTab));
    }
  }, [initialTab, tabRequestKey, resolveTab]);

  const [mlHealth, setMlHealth] = useState(null);
  const [mlFailure, setMlFailure] = useState(null);
  const [loadingMlHealth, setLoadingMlHealth] = useState(canPredict);

  const [settings, setSettings] = useState(null);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [editingThresholds, setEditingThresholds] = useState(false);
  const [draftMediumMin, setDraftMediumMin] = useState(DEFAULT_THRESHOLDS.mediumRiskMin);
  const [draftHighMin, setDraftHighMin] = useState(DEFAULT_THRESHOLDS.highRiskMin);
  const [savingThresholds, setSavingThresholds] = useState(false);
  const [thresholdError, setThresholdError] = useState(null);
  const [thresholdNotice, setThresholdNotice] = useState(null);

  const activeMediumMin = settings?.mediumRiskMin ?? DEFAULT_THRESHOLDS.mediumRiskMin;
  const activeHighMin = settings?.highRiskMin ?? DEFAULT_THRESHOLDS.highRiskMin;
  const activeLowMax = Math.max(0, activeMediumMin - 1);
  const activeMediumMax = Math.max(activeMediumMin, activeHighMin - 1);

  const [students, setStudents] = useState([]);
  const [form, setForm] = useState(SAMPLE_AT_RISK_FORM);
  const [regTiming, setRegTiming] = useState("before");
  const [predictingSingle, setPredictingSingle] = useState(false);
  const [singleError, setSingleError] = useState(null);
  const [singleResult, setSingleResult] = useState(null);

  const [csvFileName, setCsvFileName] = useState("");
  const [csvText, setCsvText] = useState("");
  const [csvResultFilter, setCsvResultFilter] = useState("all");
  const [uploadingCsv, setUploadingCsv] = useState(false);
  const [csvError, setCsvError] = useState(null);
  const [csvResult, setCsvResult] = useState(null);

  const [historyItems, setHistoryItems] = useState([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyMyCount, setHistoryMyCount] = useState(0);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState(null);
  const [historyScope, setHistoryScope] = useState("all");
  const [historySearch, setHistorySearch] = useState("");
  const [historyRisk, setHistoryRisk] = useState("all");
  const [historyModule, setHistoryModule] = useState("All");
  const [historySource, setHistorySource] = useState("All");
  const [creatingAlertId, setCreatingAlertId] = useState(null);
  const [deletingHistoryId, setDeletingHistoryId] = useState(null);
  const [deleteHistoryTarget, setDeleteHistoryTarget] = useState(null);
  const [expandedHistoryId, setExpandedHistoryId] = useState(null);
  const [historyAlertNotice, setHistoryAlertNotice] = useState(null);

  const checkMlHealth = useCallback(async (signal) => {
    setLoadingMlHealth(true);
    setMlFailure(null);
    try {
      const res = await predictionsApi.getHealth(signal);
      if (res?.mlService?.status === "ok" && res.mlService.modelLoaded !== false) {
        setMlHealth(res);
      } else {
        setMlHealth(null);
        setMlFailure({
          code: "ML_WRONG_SERVICE",
          message: "ML service health response did not confirm a loaded EduPulse model.",
          target: null,
          hint: "Verify ML_SERVICE_URL points to ml-service/app.py and edupulse_model.joblib is loaded."
        });
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setMlHealth(null);
      setMlFailure(extractMlFailure(err));
    } finally {
      setLoadingMlHealth(false);
    }
  }, []);

  const loadSettings = useCallback(
    async (signal) => {
      if (!token) return;
      setLoadingSettings(true);
      try {
        const cfg = await settingsApi.get(token, signal);
        setSettings(cfg);
        setDraftMediumMin(cfg.mediumRiskMin);
        setDraftHighMin(cfg.highRiskMin);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
      } finally {
        setLoadingSettings(false);
      }
    },
    [token]
  );

  const loadHistory = useCallback(
    async (signal) => {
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
            scope: canPredict ? historyScope : undefined,
            search: historySearch,
            limit: 100
          },
          signal
        );
        setHistoryItems(res.items);
        setHistoryTotal(res.total);
        if (typeof res.myCount === "number") {
          setHistoryMyCount(res.myCount);
        }
        if (res.settings) {
          setSettings(res.settings);
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setHistoryError(err instanceof Error ? err.message : "Unable to load prediction history.");
      } finally {
        setLoadingHistory(false);
      }
    },
    [token, canPredict, historyScope, historyRisk, historyModule, historySource, historySearch]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadSettings(controller.signal);
    if (canPredict) {
      void checkMlHealth(controller.signal);
      if (token) {
        void studentsApi
          .list(token, undefined, controller.signal)
          .then(setStudents)
          .catch(() => {});
      }
    }
    return () => controller.abort();
  }, [checkMlHealth, loadSettings, canPredict, token]);

  useEffect(() => {
    if (activeTab !== "history") return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void loadHistory(controller.signal);
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [activeTab, loadHistory]);

  const handleSaveThresholds = async (e) => {
    e.preventDefault();
    if (!token || !canPredict) return;
    setThresholdError(null);
    setThresholdNotice(null);
    if (draftMediumMin < 5 || draftMediumMin > 90) {
      setThresholdError("Medium-risk cutoff must be between 5% and 90%.");
      return;
    }
    if (draftHighMin < 10 || draftHighMin > 99) {
      setThresholdError("High-risk cutoff must be between 10% and 99%.");
      return;
    }
    if (draftMediumMin >= draftHighMin) {
      setThresholdError("High-risk threshold must be strictly greater than Medium-risk threshold.");
      return;
    }
    setSavingThresholds(true);
    try {
      const updated = await settingsApi.update(token, {
        mediumRiskMin: Math.round(draftMediumMin),
        highRiskMin: Math.round(draftHighMin)
      });
      setSettings(updated);
      setDraftMediumMin(updated.mediumRiskMin);
      setDraftHighMin(updated.highRiskMin);
      setEditingThresholds(false);
      setThresholdNotice(
        `Updated thresholds: Low 0–${updated.lowRiskMax}%, Medium ${updated.mediumRiskMin}–${updated.mediumRiskMax}%, High ${updated.highRiskMin}–100%.`
      );
      if (activeTab === "history") {
        void loadHistory();
      }
    } catch (err) {
      setThresholdError(err instanceof Error ? err.message : "Unable to save risk thresholds.");
    } finally {
      setSavingThresholds(false);
    }
  };

  const csvPreview = useMemo(() => (csvText ? parseCsvPreview(csvText) : null), [csvText]);

  const csvDynamicStats = useMemo(() => {
    if (!csvResult) return { high: 0, medium: 0, low: 0 };
    let high = 0;
    let medium = 0;
    let low = 0;
    for (const row of csvResult.results) {
      if (row.status === "ok" && typeof row.probability === "number") {
        const cls = classifyWithThresholds(row.probability, activeMediumMin, activeHighMin);
        if (cls.category === "high") high += 1;
        else if (cls.category === "medium") medium += 1;
        else low += 1;
      }
    }
    return { high, medium, low };
  }, [csvResult, activeMediumMin, activeHighMin]);

  const filteredCsvResults = useMemo(() => {
    if (!csvResult) return [];
    return csvResult.results.filter((row) => {
      if (csvResultFilter === "error") return row.status === "error";
      if (csvResultFilter === "all") return true;
      if (row.status !== "ok" || typeof row.probability !== "number") return false;
      const cls = classifyWithThresholds(row.probability, activeMediumMin, activeHighMin);
      return cls.category === csvResultFilter;
    });
  }, [csvResult, csvResultFilter, activeMediumMin, activeHighMin]);

  const handleLinkStudent = (studentId) => {
    const found = students.find((s) => s.id === studentId);
    setForm((prev) => ({
      ...prev,
      studentId,
      studentName: found ? found.name : "",
      id_student: found ? found.ouladId || found.rollNo : prev.id_student
    }));
  };

  const handleIndividualSubmit = async (e) => {
    e.preventDefault();
    if (!token) return;
    setPredictingSingle(true);
    setSingleError(null);
    try {
      const payload = {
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
        weighted_score: Number(form.weighted_score ?? 0)
      };
      const result = await predictionsApi.predictIndividual(token, payload);
      setSingleResult(result);
      void loadHistory();
    } catch (err) {
      if (err instanceof ApiClientError && Array.isArray(err.details)) {
        const list = err.details
          .map((d) => (typeof d === "string" ? d : d?.message))
          .filter(Boolean);
        setSingleError({
          code: err.code,
          message: list.length > 0 ? list.join(" · ") : err.message,
          target: null,
          hint: null
        });
      } else {
        setSingleError(extractMlFailure(err));
      }
    } finally {
      setPredictingSingle(false);
    }
  };

  const handleFileSelected = async (file) => {
    if (!file) return;
    setCsvError(null);
    setCsvResult(null);
    setCsvFileName(file.name);
    const text = await file.text();
    setCsvText(text);
  };

  const handleDownloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_CSV_CONTENT], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "edupulse_oulad_sample.csv";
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
        csvFileName || "uploaded_students.csv"
      );
      setCsvResult(res);
      setCsvResultFilter("all");
      void loadHistory();
    } catch (err) {
      setCsvError(extractMlFailure(err));
    } finally {
      setUploadingCsv(false);
    }
  };

  const handleExportCsvResults = () => {
    if (!csvResult) return;
    const header =
      "row_index,id_student,student_name,code_module,code_presentation,status,model_probability,model_label_040,teacher_risk_category,errors";
    const lines = csvResult.results.map((r) => {
      const errs = r.errors ? `"${r.errors.join("; ").replace(/"/g, '""')}"` : "";
      const nameEsc = r.studentName ? `"${r.studentName.replace(/"/g, '""')}"` : "";
      const teacherBand =
        r.status === "ok" && typeof r.probability === "number"
          ? classifyWithThresholds(r.probability, activeMediumMin, activeHighMin).label
          : "";
      return [
        r.index + 1,
        r.id_student ?? "",
        nameEsc,
        r.code_module ?? "",
        r.code_presentation ?? "",
        r.status,
        r.probability !== undefined ? r.probability.toFixed(6) : "",
        r.prediction ?? "",
        teacherBand,
        errs
      ].join(",");
    });
    const blob = new Blob([[header, ...lines].join("\n")], {
      type: "text/csv;charset=utf-8;"
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `edupulse_predictions_${csvResult.batchId.slice(0, 8)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteHistory = async (id) => {
    if (!token) return;
    setDeletingHistoryId(id);
    try {
      await predictionsApi.deleteHistory(token, id);
      setHistoryItems((prev) => prev.filter((item) => item.id !== id));
      setHistoryTotal((prev) => Math.max(0, prev - 1));
      if (expandedHistoryId === id) setExpandedHistoryId(null);
      setDeleteHistoryTarget(null);
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : "Unable to delete record.");
    } finally {
      setDeletingHistoryId(null);
    }
  };

  const resetHistoryFilters = () => {
    setHistorySearch("");
    setHistoryRisk("all");
    setHistoryModule("All");
    setHistorySource("All");
    setHistoryScope("all");
  };

  const hasActiveHistoryFilters =
    historySearch.trim() !== "" ||
    historyRisk !== "all" ||
    historyModule !== "All" ||
    historySource !== "All" ||
    (canPredict && historyScope !== "all");

  const isMlOnline =
    !mlFailure &&
    mlHealth?.mlService?.status === "ok" &&
    mlHealth?.mlService?.modelLoaded !== false;

  const probabilityPercent = singleResult ? Math.round(singleResult.probability * 1000) / 10 : 0;
  const singleDynamicClass = singleResult
    ? classifyWithThresholds(singleResult.probability, activeMediumMin, activeHighMin)
    : null;

  const draftLowWidth = Math.max(0, Math.min(100, draftMediumMin));
  const draftMedWidth = Math.max(0, Math.min(100 - draftLowWidth, draftHighMin - draftMediumMin));
  const draftHighWidth = Math.max(0, 100 - draftLowWidth - draftMedWidth);

  const fieldClass = `w-full h-9 px-2.5 text-xs text-slate-900 bg-white border border-slate-300 rounded-md transition-colors focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900`;

  return (
    <div className="space-y-5 min-w-0 max-w-full">
      {/* Page Header & Quiet ML Service Status */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 min-w-0">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Student Risk Predictions
          </h1>
          <p className="mt-0.5 text-[13px] text-slate-500">
            {canPredict
              ? "Run OULAD Gradient Boosting predictions for individual students or CSV cohorts against your active risk policy."
              : "Review saved academic risk assessments linked to your enrolled student profile."}
          </p>
        </div>

        {canPredict && (
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="inline-flex items-center gap-2 text-xs">
              {loadingMlHealth ? (
                <span className="text-slate-500">Checking ML service...</span>
              ) : isMlOnline ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
                  <span className="font-medium text-slate-800">ML Ready</span>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                    {mlHealth?.mlService.modelVersion} · {mlHealth?.mlService.featureCount}f
                  </span>
                </>
              ) : (
                <>
                  <span className="w-2 h-2 rounded-full bg-red-600 shrink-0" />
                  <span className="font-medium text-red-700">
                    {getMlFailureTitle(mlFailure?.code || "ML_UNREACHABLE")}
                  </span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => void checkMlHealth()}
              disabled={loadingMlHealth}
              className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer disabled:opacity-50 ${focusRingClass}`}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingMlHealth ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>Check ML</span>
            </button>
          </div>
        )}
      </div>

      {/* Diagnostic ML Error Banner */}
      {canPredict && !loadingMlHealth && !isMlOnline && mlFailure && (
        <div
          role="alert"
          className="px-4 py-3.5 bg-red-50/70 border border-red-200 rounded-lg flex flex-col sm:flex-row sm:items-start justify-between gap-4 min-w-0"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 space-y-0.5 text-xs">
              <div className="flex flex-wrap items-center gap-x-2">
                <span className="font-semibold text-red-900">
                  {getMlFailureTitle(mlFailure.code)}
                </span>
                <span className="font-mono text-[11px] text-red-700">
                  {mlFailure.code}
                  {mlFailure.target ? ` · ${mlFailure.target}` : ""}
                </span>
              </div>
              <p className="text-red-900/90 break-words">{mlFailure.message}</p>
              {mlFailure.hint && (
                <p className="text-red-800/80 break-words">
                  <span className="font-medium">Next step:</span> {mlFailure.hint}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void checkMlHealth()}
            className={`inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-medium text-red-800 bg-white hover:bg-red-50 border border-red-200 rounded-md shrink-0 cursor-pointer ${focusRingClass}`}
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Re-check</span>
          </button>
        </div>
      )}

      {/* Compact Active Policy Threshold Strip */}
      <section className="bg-white border border-slate-200/90 rounded-lg px-4 py-3 space-y-3 min-w-0">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 min-w-0">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs min-w-0 tabular-nums">
            <span className="font-medium text-slate-900 inline-flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              Active Thresholds
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
              Low <span className="font-mono text-slate-900">0–{activeLowMax}%</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              Medium{" "}
              <span className="font-mono text-slate-900">
                {activeMediumMin}–{activeMediumMax}%
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-1.5 h-1.5 rounded-full bg-red-600" />
              High <span className="font-mono text-slate-900">{activeHighMin}–100%</span>
            </span>
            {!loadingSettings && settings?.updatedByName && (
              <span className="text-[11px] text-slate-400">
                · {settings.updatedByName}
              </span>
            )}
          </div>

          {canPredict && (
            <div className="flex items-center gap-3 shrink-0 text-xs">
              <button
                type="button"
                onClick={() => {
                  setDraftMediumMin(activeMediumMin);
                  setDraftHighMin(activeHighMin);
                  setThresholdError(null);
                  setEditingThresholds((prev) => !prev);
                }}
                className={`font-medium text-blue-700 hover:underline cursor-pointer ${focusRingClass}`}
              >
                {editingThresholds ? "Close Editor" : "Quick Adjust"}
              </button>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate("settings")}
                  className={`inline-flex items-center gap-0.5 font-medium text-slate-600 hover:text-slate-900 cursor-pointer ${focusRingClass}`}
                >
                  <span>Full Settings</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>

        {thresholdNotice && (
          <div className="px-3 py-2 bg-emerald-50/70 border border-emerald-200 rounded-md text-xs text-emerald-900 flex items-center justify-between gap-2">
            <span>{thresholdNotice}</span>
            <button
              type="button"
              onClick={() => setThresholdNotice(null)}
              className="text-emerald-800 font-medium hover:underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {editingThresholds && canPredict && (
          <form onSubmit={handleSaveThresholds} className="pt-3 border-t border-slate-100 space-y-3">
            {thresholdError && (
              <div
                role="alert"
                className="px-3 py-2 bg-red-50 border border-red-200 rounded-md text-xs text-red-800 flex items-center gap-2"
              >
                <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" aria-hidden="true" />
                <span>{thresholdError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Medium Cutoff (%)
                </label>
                <input
                  type="number"
                  min={5}
                  max={90}
                  value={draftMediumMin}
                  onChange={(e) => setDraftMediumMin(Number(e.target.value))}
                  className={`${fieldClass} font-mono tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  High Cutoff (%)
                </label>
                <input
                  type="number"
                  min={10}
                  max={99}
                  value={draftHighMin}
                  onChange={(e) => setDraftHighMin(Number(e.target.value))}
                  className={`${fieldClass} font-mono tabular-nums`}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={savingThresholds}
                  className={`inline-flex items-center gap-1 h-9 px-3.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer disabled:opacity-60 ${focusRingClass}`}
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{savingThresholds ? "Saving..." : "Save"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDraftMediumMin(40);
                    setDraftHighMin(70);
                  }}
                  className={`inline-flex items-center gap-1 h-9 px-2.5 text-xs font-medium text-slate-600 bg-white hover:bg-slate-50 border border-slate-200 rounded-md cursor-pointer ${focusRingClass}`}
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>40 / 70</span>
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-slate-100">
                <div
                  className="bg-emerald-600 transition-all duration-150"
                  style={{ width: `${draftLowWidth}%` }}
                />
                <div
                  className="bg-amber-500 transition-all duration-150"
                  style={{ width: `${draftMedWidth}%` }}
                />
                <div
                  className="bg-red-600 transition-all duration-150"
                  style={{ width: `${draftHighWidth}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-400">
                <span>0%</span>
                <span>Medium {draftMediumMin}%</span>
                <span>High {draftHighMin}%</span>
                <span>100%</span>
              </div>
            </div>
          </form>
        )}
      </section>

      {/* Clean Underline Workflow Tabs */}
      <div
        role="tablist"
        aria-label="Prediction workflows"
        className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-slate-200 min-w-0"
      >
        {canPredict && (
          <>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "individual"}
              onClick={() => setActiveTab("individual")}
              className={`inline-flex items-center gap-1.5 pb-2.5 text-[13px] font-medium border-b-2 -mb-px transition-colors whitespace-nowrap cursor-pointer ${focusRingClass} ${
                activeTab === "individual"
                  ? "border-slate-900 text-slate-900"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <BrainCircuit className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Individual Prediction</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "csv"}
              onClick={() => setActiveTab("csv")}
              className={`inline-flex items-center gap-1.5 pb-2.5 text-[13px] font-medium border-b-2 -mb-px transition-colors whitespace-nowrap cursor-pointer ${focusRingClass} ${
                activeTab === "csv"
                  ? "border-slate-900 text-slate-900"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>CSV Bulk Upload</span>
            </button>
          </>
        )}

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "history"}
          onClick={() => setActiveTab("history")}
          className={`inline-flex items-center gap-1.5 pb-2.5 text-[13px] font-medium border-b-2 -mb-px transition-colors whitespace-nowrap cursor-pointer ${focusRingClass} ${
            activeTab === "history"
              ? "border-slate-900 text-slate-900"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <History className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{canPredict ? "Prediction History" : "My Prediction History"}</span>
        </button>
      </div>

      {/* TAB 1: INDIVIDUAL PREDICTION WORKBENCH */}
      {activeTab === "individual" && canPredict && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start min-w-0">
          {/* Left 8 Cols: Structured Feature Input Form */}
          <form
            onSubmit={handleIndividualSubmit}
            className="xl:col-span-8 min-w-0 bg-white border border-slate-200/90 rounded-lg divide-y divide-slate-200/80"
          >
            {/* Form Header */}
            <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  OULAD Student Feature Input
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  18 input fields feeding the trained 36-feature Gradient Boosting pipeline.
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs shrink-0">
                <span className="text-slate-400">Load sample:</span>
                <button
                  type="button"
                  onClick={() => {
                    setForm(SAMPLE_AT_RISK_FORM);
                    setRegTiming(SAMPLE_AT_RISK_FORM.date_registration > 0 ? "after" : "before");
                    setSingleResult(null);
                    setSingleError(null);
                  }}
                  className={`font-medium text-red-700 hover:underline cursor-pointer ${focusRingClass}`}
                >
                  At-Risk
                </button>
                <span className="text-slate-300">·</span>
                <button
                  type="button"
                  onClick={() => {
                    setForm(SAMPLE_SAFE_FORM);
                    setRegTiming(SAMPLE_SAFE_FORM.date_registration > 0 ? "after" : "before");
                    setSingleResult(null);
                    setSingleError(null);
                  }}
                  className={`font-medium text-emerald-700 hover:underline cursor-pointer ${focusRingClass}`}
                >
                  Safe
                </button>
              </div>
            </div>

            {singleError && (
              <div role="alert" className="px-5 py-3 bg-red-50/70 text-xs text-red-900 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="min-w-0 space-y-0.5">
                  <p className="font-medium break-words">{singleError.message}</p>
                  {singleError.hint && <p className="text-red-800/80 break-words">{singleError.hint}</p>}
                </div>
              </div>
            )}

            {/* Student Linkage */}
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Link Enrolled Student (Optional)
                </label>
                <select
                  value={form.studentId || ""}
                  onChange={(e) => handleLinkStudent(e.target.value)}
                  className={fieldClass}
                >
                  <option value="">Auto-match by ID or standalone</option>
                  {students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.rollNo} — {st.name}
                      {st.ouladId ? ` (OULAD ${st.ouladId})` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Student / OULAD ID (Optional)
                </label>
                <input
                  type="text"
                  value={form.id_student ?? ""}
                  onChange={(e) => setForm({ ...form, id_student: e.target.value })}
                  placeholder="e.g. 421111 or 22CS001"
                  className={`${fieldClass} font-mono`}
                />
              </div>
            </div>

            {/* Group 1: Course & Registration */}
            <div className="p-5 space-y-3.5">
              <h3 className="text-xs font-semibold text-slate-900">Course &amp; Registration</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Code Module *
                  </label>
                  <select
                    value={form.code_module}
                    onChange={(e) => setForm({ ...form, code_module: e.target.value })}
                    className={fieldClass}
                  >
                    {OULAD_MODULES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Presentation *
                  </label>
                  <select
                    value={form.code_presentation}
                    onChange={(e) => setForm({ ...form, code_presentation: e.target.value })}
                    className={fieldClass}
                  >
                    {OULAD_PRESENTATIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2 lg:col-span-1">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Registration Timing (days) *
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min={0}
                      step="any"
                      required
                      aria-label="Registration days relative to course start"
                      value={Math.abs(Number(form.date_registration) || 0)}
                      onChange={(e) => {
                        const days = Math.max(0, Number(e.target.value) || 0);
                        setForm({
                          ...form,
                          date_registration:
                            days === 0 ? 0 : regTiming === "before" ? -days : days
                        });
                      }}
                      className="w-20 shrink-0 h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                    />
                    <select
                      aria-label="Registered before or after course start"
                      value={regTiming}
                      onChange={(e) => {
                        const nextTiming = e.target.value;
                        setRegTiming(nextTiming);
                        const days = Math.abs(Number(form.date_registration) || 0);
                        setForm({
                          ...form,
                          date_registration:
                            days === 0 ? 0 : nextTiming === "before" ? -days : days
                        });
                      }}
                      className={`flex-1 min-w-0 h-9 px-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900`}
                    >
                      <option value="before">Before Start</option>
                      <option value="after">After Start (Late)</option>
                    </select>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400 font-mono">
                    {form.date_registration < 0
                      ? `${Math.abs(form.date_registration)}d early (OULAD: ${form.date_registration})`
                      : form.date_registration > 0
                        ? `${form.date_registration}d late (OULAD: +${form.date_registration})`
                        : "Course start day (0)"}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Studied Credits (1–1000) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    required
                    value={form.studied_credits}
                    onChange={(e) => setForm({ ...form, studied_credits: Number(e.target.value) })}
                    className={`${fieldClass} font-mono tabular-nums`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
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
                    className={`${fieldClass} font-mono tabular-nums`}
                  />
                </div>
              </div>
            </div>

            {/* Group 2: Demographics */}
            <div className="p-5 space-y-3.5">
              <h3 className="text-xs font-semibold text-slate-900">Demographics</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Gender *</label>
                  <select
                    value={form.gender}
                    onChange={(e) => setForm({ ...form, gender: e.target.value })}
                    className={fieldClass}
                  >
                    {OULAD_GENDERS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Age Band *
                  </label>
                  <select
                    value={form.age_band}
                    onChange={(e) => setForm({ ...form, age_band: e.target.value })}
                    className={fieldClass}
                  >
                    {OULAD_AGE_BANDS.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Disability *
                  </label>
                  <select
                    value={form.disability}
                    onChange={(e) => setForm({ ...form, disability: e.target.value })}
                    className={fieldClass}
                  >
                    {OULAD_DISABILITIES.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Highest Education *
                  </label>
                  <select
                    value={form.highest_education}
                    onChange={(e) => setForm({ ...form, highest_education: e.target.value })}
                    className={fieldClass}
                  >
                    {OULAD_EDUCATIONS.map((edu) => (
                      <option key={edu} value={edu}>
                        {edu}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Region *</label>
                  <select
                    value={form.region}
                    onChange={(e) => setForm({ ...form, region: e.target.value })}
                    className={fieldClass}
                  >
                    {OULAD_REGIONS.map((reg) => (
                      <option key={reg} value={reg}>
                        {reg}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    IMD Band (Optional)
                  </label>
                  <select
                    value={form.imd_band}
                    onChange={(e) => setForm({ ...form, imd_band: e.target.value })}
                    className={fieldClass}
                  >
                    {OULAD_IMD_BANDS.map((band) => (
                      <option key={band || "blank"} value={band}>
                        {band || "Blank (Training mode: 30-40%)"}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Group 3: 60-Day VLE Engagement & Assessment Scores */}
            <div className="p-5 space-y-3.5">
              <h3 className="text-xs font-semibold text-slate-900">
                60-Day VLE Engagement &amp; Assessment Activity
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Total Clicks
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={form.total_clicks ?? 0}
                    onChange={(e) => setForm({ ...form, total_clicks: Number(e.target.value) })}
                    className={`${fieldClass} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Active Days
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={form.active_days ?? 0}
                    onChange={(e) => setForm({ ...form, active_days: Number(e.target.value) })}
                    className={`${fieldClass} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Materials Viewed
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={form.n_materials ?? 0}
                    onChange={(e) => setForm({ ...form, n_materials: Number(e.target.value) })}
                    className={`${fieldClass} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Recent Clicks (14d)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={form.recent_clicks ?? 0}
                    onChange={(e) => setForm({ ...form, recent_clicks: Number(e.target.value) })}
                    className={`${fieldClass} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Submissions
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={form.n_submitted ?? 0}
                    onChange={(e) => setForm({ ...form, n_submitted: Number(e.target.value) })}
                    className={`${fieldClass} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Avg Score (0–100)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    value={form.avg_score ?? 0}
                    onChange={(e) => setForm({ ...form, avg_score: Number(e.target.value) })}
                    className={`${fieldClass} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Weighted Score
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    value={form.weighted_score ?? 0}
                    onChange={(e) => setForm({ ...form, weighted_score: Number(e.target.value) })}
                    className={`${fieldClass} font-mono tabular-nums`}
                  />
                </div>
              </div>
            </div>

            {/* Submit Footer */}
            <div className="px-5 py-3.5 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                Predictions are saved to history and synced with your alert threshold rules.
              </p>
              <button
                type="submit"
                disabled={predictingSingle}
                className={`inline-flex items-center gap-2 h-9 px-4 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors cursor-pointer disabled:opacity-60 ${focusRingClass}`}
              >
                <BrainCircuit className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{predictingSingle ? "Running Model..." : "Predict Student Risk"}</span>
              </button>
            </div>
          </form>

          {/* Right 4 Cols: Clinical Analytical Output Column */}
          <aside className="xl:col-span-4 min-w-0 bg-white border border-slate-200/90 rounded-lg divide-y divide-slate-200/80">
            <div className="px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">Analytical Output</h2>
            </div>

            {!singleResult || !singleDynamicClass ? (
              <div className="px-5 py-14 text-center space-y-2">
                <BrainCircuit className="w-6 h-6 text-slate-300 mx-auto" aria-hidden="true" />
                <p className="text-xs font-medium text-slate-700">Awaiting feature input</p>
                <p className="text-xs text-slate-500 max-w-xs mx-auto">
                  Select an enrolled student or load a sample, then run the model to inspect risk
                  probability and drivers.
                </p>
              </div>
            ) : (
              <>
                {/* Probability & Dynamic Gauge */}
                <div className="p-5 space-y-4">
                  {(() => {
                    const rs = getRiskIndicator(singleDynamicClass.category);
                    return (
                      <>
                        <div className="flex items-baseline justify-between gap-2">
                          <div>
                            <p className="text-xs text-slate-500">Predicted Risk Probability</p>
                            <p className="mt-1 text-3xl font-semibold font-mono tabular-nums text-slate-900">
                              {probabilityPercent.toFixed(2)}%
                            </p>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1.5 text-sm font-semibold ${rs.text}`}
                          >
                            <span className={`w-2 h-2 rounded-full ${rs.dot}`} />
                            {singleDynamicClass.label}
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <div className="relative h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full transition-all duration-200 ${rs.bar}`}
                              style={{
                                width: `${Math.min(100, Math.max(2, probabilityPercent))}%`
                              }}
                            />
                            <div
                              className="absolute inset-y-0 w-0.5 bg-slate-900/50"
                              style={{ left: `${activeMediumMin}%` }}
                              title={`Medium cutoff: ${activeMediumMin}%`}
                            />
                            <div
                              className="absolute inset-y-0 w-0.5 bg-slate-900"
                              style={{ left: `${activeHighMin}%` }}
                              title={`High cutoff: ${activeHighMin}%`}
                            />
                          </div>
                          <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-400">
                            <span>0%</span>
                            <span>Med {activeMediumMin}%</span>
                            <span>High {activeHighMin}%</span>
                            <span>100%</span>
                          </div>
                        </div>
                      </>
                    );
                  })()}
                </div>

                {/* Original ML Model Reference */}
                <dl className="p-5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500">Original ML Reference</dt>
                    <dd className="font-medium text-slate-900">
                      {singleResult.prediction} (class {singleResult.predictionClass})
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500">Trained Cutoff</dt>
                    <dd className="font-mono text-slate-700 tabular-nums">
                      {Math.round(singleResult.threshold * 100)}% ({singleResult.threshold})
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500">Model Version</dt>
                    <dd className="font-mono text-slate-700 truncate">
                      {singleResult.modelVersion}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500">Persistence</dt>
                    <dd className="text-slate-700">
                      {singleResult.savedToHistory ? "Saved to History" : "Not saved"}
                    </dd>
                  </div>
                </dl>

                {/* Measured Risk Drivers & Protective Strengths */}
                {singleResult.explanation && (
                  <div className="p-5 space-y-4 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">Measured Risk Factors</p>
                      <p className="mt-1 text-slate-600 leading-relaxed">
                        {singleResult.explanation.summary}
                      </p>
                    </div>

                    {singleResult.explanation.riskDrivers?.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[11px] font-medium text-red-700">
                          Risk Drivers ({singleResult.explanation.riskDrivers.length})
                        </p>
                        <ul className="divide-y divide-slate-100">
                          {singleResult.explanation.riskDrivers.map((drv) => (
                            <li key={drv.key} className="py-2 first:pt-0 last:pb-0 space-y-0.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-medium text-slate-900 inline-flex items-center gap-1.5">
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                      drv.impact === "high" ? "bg-red-600" : "bg-amber-500"
                                    }`}
                                  />
                                  {drv.label}
                                </span>
                                <span className="font-mono text-[11px] font-medium text-slate-700 shrink-0">
                                  {drv.value}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 pl-3">{drv.reason}</p>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {singleResult.explanation.protectiveFactors?.length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-slate-100">
                        <p className="text-[11px] font-medium text-emerald-700">
                          Protective Strengths ({singleResult.explanation.protectiveFactors.length})
                        </p>
                        <ul className="divide-y divide-slate-100">
                          {singleResult.explanation.protectiveFactors.map((pf) => (
                            <li
                              key={pf.key}
                              className="py-1.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                            >
                              <span className="text-slate-700 inline-flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" />
                                {pf.label}
                              </span>
                              <span className="font-mono text-[11px] text-emerald-800 shrink-0">
                                {pf.value}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {/* Alert Sync & Profile Link */}
                {(singleResult.studentId || singleResult.alertCreated || singleResult.alertUpdated) && (
                  <div className="p-5 space-y-3 text-xs">
                    {(singleResult.alertCreated || singleResult.alertUpdated) && (
                      <div className="flex items-start gap-2 text-amber-800">
                        <BellRing className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                        <p>
                          <span className="font-medium">
                            {singleResult.alertCreated ? "Alert auto-created" : "Alert updated"}
                          </span>{" "}
                          in Alerts &amp; Notes based on your active thresholds.
                        </p>
                      </div>
                    )}

                    {singleResult.studentId && onNavigate && (
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate("student-profile", {
                            studentId: singleResult.studentId || undefined
                          })
                        }
                        className={`w-full inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-md cursor-pointer ${focusRingClass}`}
                      >
                        <span>Open {singleResult.studentName || "Student"} Profile</span>
                        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </aside>
        </div>
      )}

      {/* TAB 2: CSV UPLOAD & BULK PREDICTION */}
      {activeTab === "csv" && canPredict && (
        <div className="space-y-5 min-w-0">
          <section className="min-w-0 bg-white border border-slate-200/90 rounded-lg p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Upload OULAD Student Dataset (.csv)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Validates required headers, scores up to 10,000 rows, auto-matches enrolled
                  students, and saves valid rows to history.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadSampleCsv}
                className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0 ${focusRingClass}`}
              >
                <Download className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                <span>Sample CSV</span>
              </button>
            </div>

            <label
              className={`block py-8 px-6 bg-slate-50/70 border border-dashed border-slate-300 hover:border-slate-500 rounded-lg text-center cursor-pointer transition-colors ${focusRingClass}`}
            >
              <input
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={(e) => void handleFileSelected(e.target.files?.[0])}
              />
              <Upload className="w-5 h-5 text-slate-400 mx-auto mb-2" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-900 break-all">
                {csvFileName ? `Selected: ${csvFileName}` : "Choose a CSV file to upload"}
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-2xl mx-auto">
                Required columns: <span className="font-mono">code_module</span>,{" "}
                <span className="font-mono">code_presentation</span>,{" "}
                <span className="font-mono">gender</span>, <span className="font-mono">region</span>
                , <span className="font-mono">highest_education</span>,{" "}
                <span className="font-mono">age_band</span>,{" "}
                <span className="font-mono">num_of_prev_attempts</span>,{" "}
                <span className="font-mono">studied_credits</span>,{" "}
                <span className="font-mono">disability</span>,{" "}
                <span className="font-mono">date_registration</span>
              </p>
            </label>

            {csvPreview && (
              <div className="space-y-4 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 min-w-0">
                    <span className="tabular-nums text-slate-600">
                      Columns:{" "}
                      <strong className="font-mono text-slate-900">
                        {csvPreview.headers.length}
                      </strong>
                    </span>
                    <span className="tabular-nums text-slate-600">
                      Rows:{" "}
                      <strong className="font-mono text-slate-900">{csvPreview.rowCount}</strong>
                    </span>
                    {csvPreview.missingHeaders.length === 0 ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>All required columns present</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-red-700 font-medium break-words">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Missing: {csvPreview.missingHeaders.join(", ")}</span>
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
                    className={`inline-flex items-center gap-1.5 h-8 px-3.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer disabled:opacity-50 ${focusRingClass}`}
                  >
                    <BrainCircuit className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {uploadingCsv
                        ? "Predicting Batch..."
                        : `Run Bulk Prediction (${csvPreview.rowCount} rows)`}
                    </span>
                  </button>
                </div>

                {csvPreview.previewRows.length > 0 && !csvResult && (
                  <div className="w-full overflow-x-auto border border-slate-200 rounded-md">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                        <tr>
                          <th className="py-2 px-4 whitespace-nowrap">id_student</th>
                          <th className="py-2 px-4 whitespace-nowrap">Module</th>
                          <th className="py-2 px-4 whitespace-nowrap">Presentation</th>
                          <th className="py-2 px-4 whitespace-nowrap">Region</th>
                          <th className="py-2 px-4 text-right whitespace-nowrap">Clicks</th>
                          <th className="py-2 px-4 text-right whitespace-nowrap">Avg Score</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {csvPreview.previewRows.map((row, idx) => (
                          <tr key={idx}>
                            <td className="py-2 px-4 font-mono whitespace-nowrap">
                              {row.id_student || "—"}
                            </td>
                            <td className="py-2 px-4 font-mono whitespace-nowrap">
                              {row.code_module}
                            </td>
                            <td className="py-2 px-4 font-mono whitespace-nowrap">
                              {row.code_presentation}
                            </td>
                            <td className="py-2 px-4 whitespace-nowrap text-slate-600">
                              {row.region}
                            </td>
                            <td className="py-2 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                              {row.total_clicks || "0"}
                            </td>
                            <td className="py-2 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                              {row.avg_score || "0"}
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
                className="px-4 py-3 bg-red-50/80 border border-red-200 rounded-md text-xs text-red-900 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="min-w-0 space-y-0.5">
                  <p className="font-medium break-words">{csvError.message}</p>
                  {csvError.hint && <p className="text-red-800/80 break-words">{csvError.hint}</p>}
                </div>
              </div>
            )}
          </section>

          {/* Batch Results */}
          {csvResult && (
            <section className="min-w-0 bg-white border border-slate-200/90 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900">Bulk Prediction Results</h3>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    Saved <span className="font-mono font-medium">{csvResult.savedCount}</span>{" "}
                    record(s) · Batch{" "}
                    <span className="font-mono">{csvResult.batchId.slice(0, 8)}</span> · Policy{" "}
                    {activeMediumMin}% / {activeHighMin}%
                    {(csvResult.alertsCreated > 0 || csvResult.alertsUpdated > 0) && (
                      <>
                        {" "}
                        ·{" "}
                        <span className="font-medium text-amber-800">
                          {csvResult.alertsCreated || 0} alert(s) created
                          {csvResult.alertsUpdated ? `, ${csvResult.alertsUpdated} updated` : ""}
                        </span>
                      </>
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    value={csvResultFilter}
                    onChange={(e) => setCsvResultFilter(e.target.value)}
                    className={`h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-md ${focusRingClass}`}
                  >
                    <option value="all">All Rows ({csvResult.total})</option>
                    <option value="high">High Risk ({csvDynamicStats.high})</option>
                    <option value="medium">Medium Risk ({csvDynamicStats.medium})</option>
                    <option value="low">Low Risk ({csvDynamicStats.low})</option>
                    <option value="error">Invalid ({csvResult.failed})</option>
                  </select>

                  <button
                    type="button"
                    onClick={handleExportCsvResults}
                    className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer ${focusRingClass}`}
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>

              {/* Unified Horizontal Batch Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 border-b border-slate-200/80 bg-slate-50/40 text-xs">
                <div className="px-4 py-3">
                  <p className="text-slate-500">Total Rows</p>
                  <p className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-slate-900">
                    {csvResult.total}
                  </p>
                </div>
                <div className="px-4 py-3">
                  <p className="text-slate-500">High (&ge;{activeHighMin}%)</p>
                  <p className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-red-700">
                    {csvDynamicStats.high}
                  </p>
                </div>
                <div className="px-4 py-3">
                  <p className="text-slate-500">
                    Medium ({activeMediumMin}–{activeMediumMax}%)
                  </p>
                  <p className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-amber-700">
                    {csvDynamicStats.medium}
                  </p>
                </div>
                <div className="px-4 py-3">
                  <p className="text-slate-500">Low (&lt;{activeMediumMin}%)</p>
                  <p className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-emerald-700">
                    {csvDynamicStats.low}
                  </p>
                </div>
                <div className="px-4 py-3 col-span-2 sm:col-span-1">
                  <p className="text-slate-500">Invalid Rows</p>
                  <p className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-slate-600">
                    {csvResult.failed}
                  </p>
                </div>
              </div>

              <div className="w-full overflow-x-auto max-h-[460px]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-50/95 border-b border-slate-200 text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-4 whitespace-nowrap">#</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">Student / ID</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">Module</th>
                      <th className="py-2.5 px-4 text-right whitespace-nowrap">Probability</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">Risk Band</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">Model Ref (0.40)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredCsvResults.map((row) => {
                      const cls =
                        row.status === "ok" && typeof row.probability === "number"
                          ? classifyWithThresholds(row.probability, activeMediumMin, activeHighMin)
                          : null;
                      const rs = cls ? getRiskIndicator(cls.category) : null;
                      return (
                        <tr key={row.index} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-4 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                            {row.index + 1}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            {row.studentId && onNavigate ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onNavigate("student-profile", {
                                    studentId: row.studentId || undefined
                                  })
                                }
                                className="font-medium text-blue-700 hover:underline cursor-pointer"
                              >
                                {row.studentName || row.id_student}
                              </button>
                            ) : (
                              <span className="font-medium text-slate-900">
                                {row.studentName || row.id_student || "—"}
                              </span>
                            )}
                            {row.studentName && row.id_student && (
                              <p className="font-mono text-[11px] text-slate-400">
                                {row.id_student}
                              </p>
                            )}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                            {row.code_module || "—"} · {row.code_presentation || "—"}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-medium tabular-nums whitespace-nowrap text-slate-900">
                            {row.probability !== undefined
                              ? `${(row.probability * 100).toFixed(2)}%`
                              : "—"}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            {cls && rs ? (
                              <span
                                className={`inline-flex items-center gap-1.5 font-medium ${rs.text}`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${rs.dot}`} />
                                {cls.label}
                              </span>
                            ) : (
                              <span className="text-red-700 whitespace-normal">
                                {(row.errors || ["Invalid row"]).join("; ")}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">
                            {row.status === "ok" ? row.prediction : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 3: PREDICTION HISTORY */}
      {activeTab === "history" && (
        <section className="min-w-0 bg-white border border-slate-200/90 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200/80 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900">
                  {canPredict ? "Saved Prediction History" : "My Linked Prediction History"}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  Showing <span className="font-mono font-medium">{historyItems.length}</span> of{" "}
                  <span className="font-mono font-medium">{historyTotal}</span> record(s) · Policy{" "}
                  {activeMediumMin}% / {activeHighMin}%
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {canPredict && (
                  <div
                    role="group"
                    aria-label="Prediction owner filter"
                    className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => setHistoryScope("all")}
                      className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer transition-colors ${
                        historyScope === "all"
                          ? "bg-white text-slate-900 shadow-2xs"
                          : "text-slate-500 hover:text-slate-900"
                      }`}
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={() => setHistoryScope("mine")}
                      className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer transition-colors tabular-nums ${
                        historyScope === "mine"
                          ? "bg-white text-slate-900 shadow-2xs"
                          : "text-slate-500 hover:text-slate-900"
                      }`}
                    >
                      Mine ({historyMyCount})
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => void loadHistory()}
                  disabled={loadingHistory}
                  className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer disabled:opacity-50 ${focusRingClass}`}
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${loadingHistory ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {/* Integrated Filter Row */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Search student, ID, module, teacher..."
                  className="w-full h-8 pl-8 pr-7 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                />
                {historySearch && (
                  <button
                    type="button"
                    onClick={() => setHistorySearch("")}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <select
                value={historyRisk}
                onChange={(e) => setHistoryRisk(e.target.value)}
                className={`h-8 px-2.5 text-xs text-slate-700 bg-white border border-slate-200 rounded-md ${focusRingClass}`}
              >
                <option value="all">All Risk Tiers</option>
                <option value="high">High Risk (&ge;{activeHighMin}%)</option>
                <option value="medium">
                  Medium Risk ({activeMediumMin}–{activeMediumMax}%)
                </option>
                <option value="low">Low Risk (&lt;{activeMediumMin}%)</option>
              </select>

              <select
                value={historyModule}
                onChange={(e) => setHistoryModule(e.target.value)}
                className={`h-8 px-2.5 text-xs text-slate-700 bg-white border border-slate-200 rounded-md ${focusRingClass}`}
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
                className={`h-8 px-2.5 text-xs text-slate-700 bg-white border border-slate-200 rounded-md ${focusRingClass}`}
              >
                <option value="All">All Sources</option>
                <option value="individual">Individual Form</option>
                <option value="csv">CSV Upload</option>
                <option value="bulk">Bulk API</option>
              </select>

              {hasActiveHistoryFilters && (
                <button
                  type="button"
                  onClick={resetHistoryFilters}
                  className={`h-8 px-2.5 text-xs font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer ${focusRingClass}`}
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {historyError && (
            <div
              role="alert"
              className="m-4 px-4 py-3 bg-red-50/80 border border-red-200 rounded-md text-xs text-red-900 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
                <span>{historyError}</span>
              </div>
              <button
                type="button"
                onClick={() => void loadHistory()}
                className="px-2.5 py-1 font-medium bg-white border border-red-200 rounded hover:bg-red-50 cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {historyAlertNotice && (
            <div className="mx-4 mt-4 px-4 py-2.5 bg-emerald-50/70 border border-emerald-200 rounded-md text-xs text-emerald-900 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <BellRing className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                <span className="break-words">{historyAlertNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setHistoryAlertNotice(null)}
                className="text-emerald-800 font-medium hover:underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {loadingHistory ? (
            <div className="p-5 space-y-2.5 animate-pulse" aria-busy="true">
              {[1, 2, 3, 4, 5].map((n) => (
                <div key={n} className="h-10 bg-slate-100 rounded" />
              ))}
            </div>
          ) : historyItems.length === 0 ? (
            <div className="py-14 px-6 text-center space-y-3 max-w-md mx-auto">
              <History className="w-6 h-6 text-slate-300 mx-auto" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-900">
                {hasActiveHistoryFilters
                  ? "No matching prediction records"
                  : canPredict
                    ? "No predictions saved yet"
                    : "No predictions linked to your profile yet"}
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                {hasActiveHistoryFilters
                  ? "Try broadening your search, risk tier, module, or source filters."
                  : canPredict
                    ? "Run an individual prediction or upload a CSV batch to build your history."
                    : "Predictions appear automatically once a teacher runs an assessment linked to your student record."}
              </p>
              <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
                {hasActiveHistoryFilters ? (
                  <button
                    type="button"
                    onClick={resetHistoryFilters}
                    className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer ${focusRingClass}`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Clear Filters</span>
                  </button>
                ) : (
                  canPredict && (
                    <>
                      <button
                        type="button"
                        onClick={() => setActiveTab("individual")}
                        className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer ${focusRingClass}`}
                      >
                        <span>Run Individual Prediction</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab("csv")}
                        className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-md cursor-pointer ${focusRingClass}`}
                      >
                        <span>Upload CSV</span>
                      </button>
                    </>
                  )
                )}
              </div>
            </div>
          ) : (
            <div className="w-full overflow-x-auto max-h-[560px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50/95 border-b border-slate-200 text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-5 whitespace-nowrap">Student</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">Probability</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Risk Category</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Module &amp; Source</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Run By</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Date</th>
                    {canPredict && (
                      <th className="py-2.5 px-5 text-right whitespace-nowrap">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {historyItems.map((item) => {
                    const dynamicCls = classifyWithThresholds(
                      item.probability,
                      activeMediumMin,
                      activeHighMin
                    );
                    const rs = getRiskIndicator(dynamicCls.category);
                    const isMine = Boolean(item.predictedBy && item.predictedBy === currentUserId);
                    const isExpanded = expandedHistoryId === item.id;
                    const hasExplanation = Boolean(item.explanation);
                    const driverCount = item.explanation?.riskDrivers?.length || 0;

                    return [
                      <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-2.5 px-5 whitespace-nowrap">
                          {item.studentId && onNavigate ? (
                            <button
                              type="button"
                              onClick={() =>
                                onNavigate("student-profile", {
                                  studentId: item.studentId || undefined
                                })
                              }
                              className="font-medium text-blue-700 hover:underline text-left cursor-pointer"
                            >
                              {item.studentName || item.idStudent || "Linked Student"}
                            </button>
                          ) : (
                            <p className="font-medium text-slate-900">
                              {item.studentName || item.idStudent || "Unlinked Record"}
                            </p>
                          )}
                          {item.idStudent && (
                            <p className="font-mono text-[11px] text-slate-400">
                              ID {item.idStudent}
                            </p>
                          )}
                        </td>

                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <p className="font-mono font-medium tabular-nums text-slate-900">
                            {(item.probability * 100).toFixed(2)}%
                          </p>
                          <p className="text-[11px] text-slate-400">0.40: {item.prediction}</p>
                        </td>

                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`inline-flex items-center gap-1.5 font-medium ${rs.text}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${rs.dot}`} />
                              {dynamicCls.label}
                            </span>
                            {hasExplanation && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedHistoryId((prev) =>
                                    prev === item.id ? null : item.id
                                  )
                                }
                                aria-expanded={isExpanded}
                                className={`inline-flex items-center gap-0.5 text-[11px] text-slate-500 hover:text-slate-900 cursor-pointer ${focusRingClass}`}
                                title="Inspect measured risk factors"
                              >
                                <span>
                                  {driverCount > 0
                                    ? `${driverCount} factor${driverCount === 1 ? "" : "s"}`
                                    : "Factors"}
                                </span>
                                {isExpanded ? (
                                  <ChevronUp className="w-3 h-3" aria-hidden="true" />
                                ) : (
                                  <ChevronDown className="w-3 h-3" aria-hidden="true" />
                                )}
                              </button>
                            )}
                          </div>
                        </td>

                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <p className="font-mono text-slate-700">
                            {item.codeModule} · {item.codePresentation}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate max-w-[160px]">
                            {formatSourceLabel(item.source)}
                            {item.fileName ? ` · ${item.fileName}` : ""}
                          </p>
                        </td>

                        <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                          <span>{item.predictedByName}</span>
                          {isMine && (
                            <span className="ml-1 text-[11px] text-slate-400">(You)</span>
                          )}
                        </td>

                        <td className="py-2.5 px-3 text-slate-500 font-mono text-[11px] tabular-nums whitespace-nowrap">
                          {formatDateTime(item.createdAt)}
                        </td>

                        {canPredict && (
                          <td className="py-2.5 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {dynamicCls.isFlagged && (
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
                                        `Alert created for ${item.studentName || item.idStudent || "student"} in Alerts & Notes.`
                                      );
                                    } catch (err) {
                                      setHistoryError(
                                        err instanceof Error
                                          ? err.message
                                          : "Failed to create alert."
                                      );
                                    } finally {
                                      setCreatingAlertId(null);
                                    }
                                  }}
                                  className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-50 rounded cursor-pointer disabled:opacity-60 ${focusRingClass}`}
                                  title="Create teacher follow-up alert"
                                >
                                  <BellRing className="w-3 h-3" aria-hidden="true" />
                                  <span>
                                    {creatingAlertId === item.id ? "Creating..." : "Alert"}
                                  </span>
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={deletingHistoryId === item.id}
                                onClick={() => setDeleteHistoryTarget(item)}
                                className={`p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer disabled:opacity-50 ${focusRingClass}`}
                                aria-label="Delete prediction record"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>,
                      isExpanded && hasExplanation && (
                        <tr key={`${item.id}-factors`} className="bg-slate-50/70">
                          <td colSpan={canPredict ? 7 : 6} className="px-5 py-3.5">
                            <div className="space-y-2 max-w-4xl">
                              <p className="text-xs text-slate-700">{item.explanation.summary}</p>
                              <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-[11px]">
                                {(item.explanation.riskDrivers || []).map((drv) => (
                                  <span
                                    key={drv.key}
                                    className="inline-flex items-center gap-1.5 text-slate-700"
                                    title={drv.reason}
                                  >
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full ${
                                        drv.impact === "high" ? "bg-red-600" : "bg-amber-500"
                                      }`}
                                    />
                                    <span className="font-medium text-slate-900">{drv.label}:</span>
                                    <span className="font-mono">{drv.value}</span>
                                  </span>
                                ))}
                                {(item.explanation.protectiveFactors || []).map((pf) => (
                                  <span
                                    key={pf.key}
                                    className="inline-flex items-center gap-1.5 text-emerald-800"
                                    title={pf.reason}
                                  >
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                                    <span className="font-medium">{pf.label}:</span>
                                    <span className="font-mono">{pf.value}</span>
                                  </span>
                                ))}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )
                    ];
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Delete Prediction Confirmation Modal */}
      {deleteHistoryTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-prediction-title"
          className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[1px] flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="space-y-1.5">
              <h2 id="delete-prediction-title" className="text-base font-semibold text-slate-900">
                Delete Prediction Record
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Remove the saved{" "}
                <span className="font-mono font-semibold text-slate-900">
                  {(deleteHistoryTarget.probability * 100).toFixed(1)}%
                </span>{" "}
                prediction for{" "}
                <span className="font-semibold text-slate-900">
                  {deleteHistoryTarget.studentName ||
                    deleteHistoryTarget.idStudent ||
                    "this student"}
                </span>{" "}
                ({deleteHistoryTarget.codeModule} · {deleteHistoryTarget.codePresentation})?
                This cannot be undone and will immediately update analytics.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingHistoryId === deleteHistoryTarget.id}
                onClick={() => setDeleteHistoryTarget(null)}
                className={`h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer ${focusRingClass}`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingHistoryId === deleteHistoryTarget.id}
                onClick={() => void handleDeleteHistory(deleteHistoryTarget.id)}
                className={`h-8 px-3.5 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-md cursor-pointer disabled:opacity-60 ${focusRingClass}`}
              >
                {deletingHistoryId === deleteHistoryTarget.id ? "Deleting..." : "Delete Record"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export { PredictionsPage };
