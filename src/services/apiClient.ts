import type {
  AlertStatus,
  AlertsListResponse,
  AnalyticsSummaryResponse,
  AuthUser,
  BackendHealthStatus,
  CsvBatchPredictionResult,
  IndividualPredictionResult,
  MlGatewayHealthStatus,
  ModelEvaluationResponse,
  OuladPredictionInput,
  PredictionHistoryResponse,
  StudentFormPayload,
  StudentRecord,
  TeacherAlertItem,
  UserRole,
} from '../types';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

export class ApiClientError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function requestJson<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    token?: string;
    body?: unknown;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });

  const payload = (await response.json().catch(() => null)) as {
    success?: boolean;
    data?: T;
    error?: { code?: string; message?: string; details?: unknown };
    message?: string;
  } | null;

  if (!response.ok) {
    const code = payload?.error?.code || `HTTP_${response.status}`;
    const message =
      payload?.error?.message ||
      payload?.message ||
      `Request failed with status ${response.status}`;
    throw new ApiClientError(response.status, code, message, payload?.error?.details);
  }

  if (payload && 'data' in payload && payload.data !== undefined) {
    return payload.data;
  }
  return payload as unknown as T;
}

export const healthApi = {
  getHealth(signal?: AbortSignal) {
    return requestJson<BackendHealthStatus>('/health', { signal });
  },
};

export const authApi = {
  register(input: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    department?: string;
  }) {
    return requestJson<{ token: string; user: AuthUser }>('/auth/register', {
      method: 'POST',
      body: input,
    });
  },

  login(input: { email: string; password: string }) {
    return requestJson<{ token: string; user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: input,
    });
  },

  me(token: string, signal?: AbortSignal) {
    return requestJson<{ user: AuthUser }>('/auth/me', {
      method: 'GET',
      token,
      signal,
    });
  },
};

export const studentsApi = {
  list(
    token: string,
    filters?: { search?: string; status?: string; semester?: string },
    signal?: AbortSignal,
  ) {
    const params = new URLSearchParams();
    if (filters?.search?.trim()) params.set('search', filters.search.trim());
    if (filters?.status && filters.status !== 'All') params.set('status', filters.status);
    if (filters?.semester && filters.semester !== 'All') {
      params.set('semester', filters.semester);
    }
    const qs = params.toString();
    return requestJson<StudentRecord[]>(`/students${qs ? `?${qs}` : ''}`, {
      method: 'GET',
      token,
      signal,
    });
  },

  getById(token: string, id: string) {
    return requestJson<StudentRecord>(`/students/${id}`, {
      method: 'GET',
      token,
    });
  },

  create(token: string, payload: StudentFormPayload) {
    return requestJson<StudentRecord>('/students', {
      method: 'POST',
      token,
      body: payload,
    });
  },

  update(token: string, id: string, payload: Partial<StudentFormPayload>) {
    return requestJson<StudentRecord>(`/students/${id}`, {
      method: 'PUT',
      token,
      body: payload,
    });
  },

  remove(token: string, id: string) {
    return requestJson<{ id: string; deleted: boolean }>(`/students/${id}`, {
      method: 'DELETE',
      token,
    });
  },
};

export const predictionsApi = {
  getHealth(signal?: AbortSignal) {
    return requestJson<MlGatewayHealthStatus>('/predictions/health', {
      method: 'GET',
      signal,
    });
  },

  predictIndividual(token: string, payload: OuladPredictionInput) {
    return requestJson<IndividualPredictionResult>('/predictions/individual', {
      method: 'POST',
      token,
      body: payload,
    });
  },

  predictBulk(token: string, rows: Array<Record<string, unknown>>) {
    return requestJson<CsvBatchPredictionResult>('/predictions/bulk', {
      method: 'POST',
      token,
      body: { rows },
    });
  },

  uploadCsv(token: string, csvText: string, fileName: string) {
    return requestJson<CsvBatchPredictionResult>('/predictions/csv', {
      method: 'POST',
      token,
      body: { csvText, fileName },
    });
  },

  getHistory(
    token: string,
    filters?: {
      risk?: string;
      module?: string;
      source?: string;
      search?: string;
      limit?: number;
      page?: number;
    },
    signal?: AbortSignal,
  ) {
    const params = new URLSearchParams();
    if (filters?.risk && filters.risk !== 'all') params.set('risk', filters.risk);
    if (filters?.module && filters.module !== 'All') params.set('module', filters.module);
    if (filters?.source && filters.source !== 'All') params.set('source', filters.source);
    if (filters?.search?.trim()) params.set('search', filters.search.trim());
    if (filters?.limit) params.set('limit', String(filters.limit));
    if (filters?.page) params.set('page', String(filters.page));
    const qs = params.toString();
    return requestJson<PredictionHistoryResponse>(`/predictions/history${qs ? `?${qs}` : ''}`, {
      method: 'GET',
      token,
      signal,
    });
  },

  deleteHistory(token: string, id: string) {
    return requestJson<{ id: string; deleted: boolean }>(`/predictions/history/${id}`, {
      method: 'DELETE',
      token,
    });
  },

  getAnalytics(token: string, signal?: AbortSignal) {
    return requestJson<AnalyticsSummaryResponse>('/predictions/analytics', {
      method: 'GET',
      token,
      signal,
    });
  },

  getModelEvaluation(token: string, signal?: AbortSignal) {
    return requestJson<ModelEvaluationResponse>('/predictions/model-evaluation', {
      method: 'GET',
      token,
      signal,
    });
  },
};

export const alertsApi = {
  list(
    token: string,
    filters?: { status?: string; severity?: string; search?: string },
    signal?: AbortSignal,
  ) {
    const params = new URLSearchParams();
    if (filters?.status && filters.status !== 'all') params.set('status', filters.status);
    if (filters?.severity && filters.severity !== 'all') params.set('severity', filters.severity);
    if (filters?.search?.trim()) params.set('search', filters.search.trim());
    const qs = params.toString();
    return requestJson<AlertsListResponse>(`/alerts${qs ? `?${qs}` : ''}`, {
      method: 'GET',
      token,
      signal,
    });
  },

  create(
    token: string,
    payload: {
      predictionId?: string;
      studentId?: string;
      idStudent?: string;
      studentName?: string;
      codeModule?: string;
      codePresentation?: string;
      probability?: number;
      severity?: 'high' | 'medium';
      title?: string;
      initialNote?: string;
    },
  ) {
    return requestJson<TeacherAlertItem>('/alerts', {
      method: 'POST',
      token,
      body: payload,
    });
  },

  updateStatus(token: string, id: string, status: AlertStatus) {
    return requestJson<TeacherAlertItem>(`/alerts/${id}/status`, {
      method: 'PATCH',
      token,
      body: { status },
    });
  },

  addNote(token: string, id: string, text: string) {
    return requestJson<TeacherAlertItem>(`/alerts/${id}/notes`, {
      method: 'POST',
      token,
      body: { text },
    });
  },

  remove(token: string, id: string) {
    return requestJson<{ id: string; deleted: boolean }>(`/alerts/${id}`, {
      method: 'DELETE',
      token,
    });
  },
};
