const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api";
class ApiClientError extends Error {
  status;
  code;
  details;
  constructor(status, code, message, details) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
async function requestJson(path, options = {}) {
  const headers = {
    "Content-Type": "application/json"
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== void 0 ? JSON.stringify(options.body) : void 0,
    signal: options.signal
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const code = payload?.error?.code || `HTTP_${response.status}`;
    const message = payload?.error?.message || payload?.message || `Request failed with status ${response.status}`;
    throw new ApiClientError(response.status, code, message, payload?.error?.details);
  }
  if (payload && "data" in payload && payload.data !== void 0) {
    return payload.data;
  }
  return payload;
}
const authApi = {
  register(input) {
    return requestJson("/auth/register", {
      method: "POST",
      body: input
    });
  },
  login(input) {
    return requestJson("/auth/login", {
      method: "POST",
      body: input
    });
  },
  me(token, signal) {
    return requestJson("/auth/me", {
      method: "GET",
      token,
      signal
    });
  }
};
const studentsApi = {
  list(token, filters, signal) {
    const params = new URLSearchParams();
    if (filters?.search?.trim()) params.set("search", filters.search.trim());
    if (filters?.status && filters.status !== "All") params.set("status", filters.status);
    if (filters?.semester && filters.semester !== "All") {
      params.set("semester", filters.semester);
    }
    if (filters?.riskCategory && filters.riskCategory !== "all") {
      params.set("riskCategory", filters.riskCategory);
    }
    if (filters?.priority) params.set("priority", "true");
    if (filters?.monitored) params.set("monitored", "true");
    const qs = params.toString();
    return requestJson(`/students${qs ? `?${qs}` : ""}`, {
      method: "GET",
      token,
      signal
    });
  },
  getById(token, id) {
    return requestJson(`/students/${id}`, {
      method: "GET",
      token
    });
  },
  getProfile(token, id, signal) {
    return requestJson(`/students/${id}/profile`, {
      method: "GET",
      token,
      signal
    });
  },
  create(token, payload) {
    return requestJson("/students", {
      method: "POST",
      token,
      body: payload
    });
  },
  update(token, id, payload) {
    return requestJson(`/students/${id}`, {
      method: "PUT",
      token,
      body: payload
    });
  },
  remove(token, id) {
    return requestJson(`/students/${id}`, {
      method: "DELETE",
      token
    });
  },
  updateMonitoring(token, id, payload) {
    return requestJson(`/students/${id}/monitoring`, {
      method: "PATCH",
      token,
      body: payload
    });
  },
  addNote(token, id, payload) {
    return requestJson(`/students/${id}/notes`, {
      method: "POST",
      token,
      body: payload
    });
  },
  deleteNote(token, id, noteId) {
    return requestJson(`/students/${id}/notes/${noteId}`, {
      method: "DELETE",
      token
    });
  },
  addTarget(token, id, payload) {
    return requestJson(`/students/${id}/targets`, {
      method: "POST",
      token,
      body: payload
    });
  },
  updateTarget(token, id, targetId, payload) {
    return requestJson(`/students/${id}/targets/${targetId}`, {
      method: "PATCH",
      token,
      body: payload
    });
  },
  deleteTarget(token, id, targetId) {
    return requestJson(`/students/${id}/targets/${targetId}`, {
      method: "DELETE",
      token
    });
  },
  overrideRecommendation(token, id, payload) {
    return requestJson(`/students/${id}/recommendations`, {
      method: "PUT",
      token,
      body: payload
    });
  }
};
const predictionsApi = {
  getHealth(signal) {
    return requestJson("/predictions/health", {
      method: "GET",
      signal
    });
  },
  predictIndividual(token, payload) {
    return requestJson("/predictions/individual", {
      method: "POST",
      token,
      body: payload
    });
  },
  predictBulk(token, rows) {
    return requestJson("/predictions/bulk", {
      method: "POST",
      token,
      body: { rows }
    });
  },
  uploadCsv(token, csvText, fileName) {
    return requestJson("/predictions/csv", {
      method: "POST",
      token,
      body: { csvText, fileName }
    });
  },
  getHistory(token, filters, signal) {
    const params = new URLSearchParams();
    if (filters?.risk && filters.risk !== "all") params.set("risk", filters.risk);
    if (filters?.module && filters.module !== "All") params.set("module", filters.module);
    if (filters?.source && filters.source !== "All") params.set("source", filters.source);
    if (filters?.scope && filters.scope !== "all") params.set("scope", filters.scope);
    if (filters?.search?.trim()) params.set("search", filters.search.trim());
    if (filters?.limit) params.set("limit", String(filters.limit));
    if (filters?.page) params.set("page", String(filters.page));
    const qs = params.toString();
    return requestJson(`/predictions/history${qs ? `?${qs}` : ""}`, {
      method: "GET",
      token,
      signal
    });
  },
  deleteHistory(token, id) {
    return requestJson(`/predictions/history/${id}`, {
      method: "DELETE",
      token
    });
  },
  getAnalytics(token, signal) {
    return requestJson("/predictions/analytics", {
      method: "GET",
      token,
      signal
    });
  },
  getModelEvaluation(token, signal) {
    return requestJson("/predictions/model-evaluation", {
      method: "GET",
      token,
      signal
    });
  }
};
const alertsApi = {
  list(token, filters, signal) {
    const params = new URLSearchParams();
    if (filters?.status && filters.status !== "all") params.set("status", filters.status);
    if (filters?.severity && filters.severity !== "all") params.set("severity", filters.severity);
    if (filters?.search?.trim()) params.set("search", filters.search.trim());
    const qs = params.toString();
    return requestJson(`/alerts${qs ? `?${qs}` : ""}`, {
      method: "GET",
      token,
      signal
    });
  },
  create(token, payload) {
    return requestJson("/alerts", {
      method: "POST",
      token,
      body: payload
    });
  },
  updateStatus(token, id, status) {
    return requestJson(`/alerts/${id}/status`, {
      method: "PATCH",
      token,
      body: { status }
    });
  },
  addNote(token, id, text) {
    return requestJson(`/alerts/${id}/notes`, {
      method: "POST",
      token,
      body: { text }
    });
  },
  remove(token, id) {
    return requestJson(`/alerts/${id}`, {
      method: "DELETE",
      token
    });
  }
};
const settingsApi = {
  get(token, signal) {
    return requestJson("/settings", {
      method: "GET",
      token,
      signal
    });
  },
  update(token, payload) {
    return requestJson("/settings", {
      method: "PUT",
      token,
      body: payload
    });
  },
  reset(token) {
    return requestJson("/settings/reset", {
      method: "POST",
      token
    });
  }
};
const interventionsApi = {
  list(token, filters, signal) {
    const params = new URLSearchParams();
    if (filters?.status && filters.status !== "all") params.set("status", filters.status);
    if (filters?.category && filters.category !== "all") params.set("category", filters.category);
    if (filters?.studentId) params.set("studentId", filters.studentId);
    if (filters?.alertId) params.set("alertId", filters.alertId);
    if (filters?.search?.trim()) params.set("search", filters.search.trim());
    const qs = params.toString();
    return requestJson(`/interventions${qs ? `?${qs}` : ""}`, {
      method: "GET",
      token,
      signal
    });
  },
  create(token, payload) {
    return requestJson("/interventions", {
      method: "POST",
      token,
      body: payload
    });
  },
  update(token, id, payload) {
    return requestJson(`/interventions/${id}`, {
      method: "PUT",
      token,
      body: payload
    });
  },
  remove(token, id) {
    return requestJson(`/interventions/${id}`, {
      method: "DELETE",
      token
    });
  }
};
const dashboardApi = {
  getOverview(token, filters, signal) {
    const params = new URLSearchParams();
    if (filters?.module && filters.module !== "All") params.set("module", filters.module);
    if (filters?.presentation && filters.presentation !== "All") {
      params.set("presentation", filters.presentation);
    }
    if (filters?.riskCategory && filters.riskCategory !== "all") {
      params.set("riskCategory", filters.riskCategory);
    }
    if (filters?.performance && filters.performance !== "all") {
      params.set("performance", filters.performance);
    }
    const qs = params.toString();
    return requestJson(`/dashboard/overview${qs ? `?${qs}` : ""}`, {
      method: "GET",
      token,
      signal
    });
  }
};
export {
  ApiClientError,
  alertsApi,
  authApi,
  dashboardApi,
  interventionsApi,
  predictionsApi,
  settingsApi,
  studentsApi
};
