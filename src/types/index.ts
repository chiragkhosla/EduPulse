export type UserRole = 'teacher' | 'student' | 'admin';

export type AppRoute = 'dashboard' | 'students' | 'predictions' | 'alerts' | 'analytics';

export type PredictionWorkflowTab = 'individual' | 'csv' | 'history';

export interface NavigateOptions {
  predictionTab?: PredictionWorkflowTab;
  openAddStudent?: boolean;
}

export type EnrollmentStatus = 'Active' | 'Probation Review';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
}

export interface AuthSession {
  user: AuthUser;
  accessToken: string;
}

export interface StudentRecord {
  id: string;
  userId: string | null;
  rollNo: string;
  name: string;
  email: string;
  department: string;
  semester: number;
  section: string;
  advisorName: string;
  enrollmentStatus: EnrollmentStatus;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface StudentFormPayload {
  rollNo: string;
  name: string;
  email: string;
  department: string;
  semester: number;
  section: string;
  advisorName: string;
  enrollmentStatus: EnrollmentStatus;
  userId?: string | null;
}

export interface BackendHealthStatus {
  service: string;
  evaluationStage: string;
  status: string;
  environment: string;
  database: {
    configured: boolean;
    readyState: number;
    state: string;
    databaseName: string | null;
    error: string | null;
  };
  timestamp: string;
}

export interface MlGatewayHealthStatus {
  gateway: string;
  mlService: {
    status: string;
    modelVersion: string;
    threshold: number;
    featureCount: number;
    cutoffDays: number;
  };
}

export interface OuladPredictionInput {
  id_student?: string | number;
  studentId?: string;
  studentName?: string;
  code_module: string;
  code_presentation: string;
  gender: string;
  region: string;
  highest_education: string;
  imd_band: string;
  age_band: string;
  num_of_prev_attempts: number;
  studied_credits: number;
  disability: string;
  date_registration: number;
  total_clicks?: number;
  active_days?: number;
  n_materials?: number;
  recent_clicks?: number;
  n_submitted?: number;
  avg_score?: number;
  weighted_score?: number;
}

export interface IndividualPredictionResult {
  id_student?: string | number;
  prediction: 'At-risk' | 'Not at-risk';
  predictionClass: 0 | 1;
  atRisk: boolean;
  probability: number;
  threshold: number;
  modelVersion: string;
  historyId: string | null;
  savedToHistory: boolean;
  alertId?: string | null;
  alertCreated?: boolean;
}

export interface BatchPredictionRowResult {
  index: number;
  id_student?: string | number | null;
  code_module?: string;
  code_presentation?: string;
  region?: string;
  status: 'ok' | 'error';
  prediction?: 'At-risk' | 'Not at-risk';
  predictionClass?: 0 | 1;
  atRisk?: boolean;
  probability?: number;
  errors?: string[];
}

export interface CsvBatchPredictionResult {
  fileName?: string;
  batchId: string;
  modelVersion: string;
  threshold: number;
  total: number;
  succeeded: number;
  failed: number;
  savedCount: number;
  results: BatchPredictionRowResult[];
}

export interface PredictionHistoryItem {
  id: string;
  studentId: string | null;
  idStudent: string | null;
  studentName: string | null;
  source: 'individual' | 'bulk' | 'csv';
  batchId: string | null;
  fileName: string | null;
  codeModule: string;
  codePresentation: string;
  region: string;
  highestEducation: string;
  ageBand: string;
  gender: string;
  totalClicks: number;
  avgScore: number;
  prediction: 'At-risk' | 'Not at-risk';
  predictionClass: number;
  atRisk: boolean;
  probability: number;
  threshold: number;
  modelVersion: string;
  predictedByName: string;
  createdAt: string | null;
}

export interface PredictionHistoryResponse {
  items: PredictionHistoryItem[];
  total: number;
  page: number;
  limit: number;
}

export interface AnalyticsSummaryResponse {
  summary: {
    totalPredictions: number;
    atRiskCount: number;
    notAtRiskCount: number;
    atRiskRate: number;
    avgProbability: number;
    avgClicks: number;
    avgScore: number;
    uniqueStudentsPredicted: number;
    totalEnrolledStudents: number;
    threshold: number;
  };
  byModule: Array<{
    codeModule: string;
    total: number;
    atRiskCount: number;
    notAtRiskCount: number;
    atRiskRate: number;
    avgProbability: number;
  }>;
  bySource: Array<{
    source: string;
    total: number;
    atRiskCount: number;
  }>;
  probabilityDistribution: Array<{
    label: string;
    count: number;
    isAtRiskZone: boolean;
  }>;
  recentBatches: Array<{
    batchId: string;
    fileName: string;
    source: string;
    total: number;
    atRiskCount: number;
    createdAt: string | null;
  }>;
  highRiskStudents: PredictionHistoryItem[];
}

export type AlertStatus = 'open' | 'in_progress' | 'resolved';
export type AlertSeverity = 'high' | 'medium';

export interface AlertFollowUpNote {
  id: string;
  text: string;
  authorName: string;
  authorRole: string;
  createdAt: string | null;
}

export interface TeacherAlertItem {
  id: string;
  studentId: string | null;
  predictionId: string | null;
  idStudent: string | null;
  studentName: string;
  codeModule: string;
  codePresentation: string;
  probability: number;
  severity: AlertSeverity;
  status: AlertStatus;
  title: string;
  notes: AlertFollowUpNote[];
  createdByName: string;
  resolvedAt: string | null;
  resolvedByName: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface AlertsListResponse {
  items: TeacherAlertItem[];
  counts: {
    total: number;
    open: number;
    inProgress: number;
    resolved: number;
    highSeverity: number;
  };
}

export interface ModelEvaluationResponse {
  modelInfo: {
    dataset: string;
    algorithm: string;
    task: string;
    targetDefinition: string;
    cutoffDays: number;
    threshold: number;
    featureCount: number;
    rawInputFields: number;
    totalRows: number;
    trainRows: number;
    testRows: number;
    splitStrategy: string;
    liveService: MlGatewayHealthStatus['mlService'] | null;
  };
  selectedEvaluation: {
    threshold: number;
    accuracy: number;
    macroF1: number;
    weightedF1: number;
    totalSupport: number;
    classes: Array<{
      label: string;
      precision: number;
      recall: number;
      f1Score: number;
      support: number;
    }>;
  };
  modelComparison: Array<{
    model: string;
    threshold: number;
    accuracy: number;
    macroF1: number;
    atRiskPrecision: number;
    atRiskRecall: number;
    atRiskF1: number;
    selected: boolean;
  }>;
  cutoffProgression: Array<{
    cutoffDays: number;
    students: number;
    atRiskShare: number;
    macroF1WithScores: number;
    macroF1NoScores: number;
  }>;
}
