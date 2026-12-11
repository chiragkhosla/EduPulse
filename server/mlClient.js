import { getEnv } from "./config/env.js";
import { AppError } from "./middleware/errorHandler.js";
const DEFAULT_ML_TIMEOUT_MS = 65000;
class MlGatewayError extends Error {
  statusCode;
  code;
  details;
  constructor(statusCode, message, details, code = "ML_UPSTREAM_ERROR") {
    super(message);
    this.name = "MlGatewayError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}
function sanitizeTargetUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return null;
  }
}
function getMlConfig() {
  const { mlServiceUrl, mlRequestTimeoutMs } = getEnv();
  if (!mlServiceUrl) {
    const diag = {
      reasonCode: "ML_NOT_CONFIGURED",
      target: null,
      hint: "Set ML_SERVICE_URL to your deployed EduPulse FastAPI service (e.g. https://your-ml-service.onrender.com or http://127.0.0.1:8001 locally)."
    };
    throw new MlGatewayError(
      503,
      "ML_SERVICE_URL is not configured in environment variables.",
      diag,
      "ML_NOT_CONFIGURED"
    );
  }
  const targetLabel = sanitizeTargetUrl(mlServiceUrl);
  if (!targetLabel) {
    const diag = {
      reasonCode: "ML_INVALID_URL",
      target: null,
      hint: "ML_SERVICE_URL must be a valid http:// or https:// URL without trailing errors."
    };
    throw new MlGatewayError(
      503,
      "ML_SERVICE_URL is not a valid HTTP/HTTPS URL.",
      diag,
      "ML_INVALID_URL"
    );
  }
  let timeoutMs = DEFAULT_ML_TIMEOUT_MS;
  if (mlRequestTimeoutMs) {
    const parsed = Number(mlRequestTimeoutMs);
    if (Number.isFinite(parsed) && parsed > 0) {
      timeoutMs = parsed;
    }
  }
  return { baseUrl: mlServiceUrl, targetLabel, timeoutMs };
}
function extractFastApiError(parsed, status) {
  if (!parsed || typeof parsed !== "object") {
    return { message: `Python ML service returned HTTP ${status}.` };
  }
  const errObj = parsed;
  if (typeof errObj.detail === "string") {
    return { message: errObj.detail };
  }
  if (Array.isArray(errObj.detail)) {
    const msgs = errObj.detail.map((item) => item?.msg).filter((m) => typeof m === "string" && m.length > 0);
    return {
      message: msgs[0] || "Invalid prediction request payload.",
      details: errObj.detail
    };
  }
  if (errObj.detail && typeof errObj.detail === "object") {
    const detailObj = errObj.detail;
    const errors = Array.isArray(detailObj.errors) ? detailObj.errors : void 0;
    const msg = errors && errors.length > 0 ? errors[0] : detailObj.message || `Python ML service returned HTTP ${status}.`;
    return {
      message: msg,
      code: detailObj.code,
      details: errors ?? detailObj
    };
  }
  return {
    message: errObj.message || errObj.error || `Python ML service returned HTTP ${status}.`,
    details: parsed
  };
}
function extractNetworkErrorCode(err) {
  if (!err || typeof err !== "object") return void 0;
  const anyErr = err;
  if (typeof anyErr.cause?.code === "string") return anyErr.cause.code;
  if (typeof anyErr.code === "string") return anyErr.code;
  return void 0;
}
function isLocalhostPort8000(targetLabel) {
  return /^https?:\/\/(127\.0\.0\.1|localhost):8000$/i.test(targetLabel);
}
async function forwardToMlService(path, options) {
  const { baseUrl, targetLabel, timeoutMs } = getMlConfig();
  const url = `${baseUrl}${path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: options.method,
      headers: {
        "Content-Type": "application/json"
      },
      body: options.body !== void 0 ? JSON.stringify(options.body) : void 0,
      signal: controller.signal
    });
    const rawText = await response.text();
    let parsed = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = { detail: rawText.slice(0, 300) };
      }
    }
    if (!response.ok) {
      const { message, code, details } = extractFastApiError(parsed, response.status);
      if (response.status === 400 || response.status === 422) {
        throw new AppError(400, "VALIDATION_ERROR", message, details);
      }
      if (response.status === 401 && isLocalhostPort8000(targetLabel)) {
        const diag2 = {
          reasonCode: "ML_WRONG_SERVICE",
          target: targetLabel,
          upstreamStatus: response.status,
          hint: "Port 8000 inside this host container is occupied by a non-EduPulse platform service. Deploy ml-service/ to an external HTTPS URL and update ML_SERVICE_URL, or run uvicorn on port 8001 locally."
        };
        throw new MlGatewayError(
          503,
          `Another service is listening at ${targetLabel}, not the EduPulse FastAPI ML service.`,
          diag2,
          "ML_WRONG_SERVICE"
        );
      }
      if (code === "ML_MODEL_LOAD_ERROR" || parsed && typeof parsed === "object" && parsed.modelLoaded === false) {
        const modelErr = (parsed && typeof parsed === "object" && typeof parsed.error === "string" ? parsed.error : message) || "Gradient Boosting model failed to load.";
        const diag2 = {
          reasonCode: "ML_MODEL_LOAD_ERROR",
          target: targetLabel,
          upstreamStatus: response.status,
          hint: "Ensure edupulse_model.joblib exists in ml-service/ or ml-service/models/ and scikit-learn==1.6.1 is installed."
        };
        throw new MlGatewayError(503, modelErr, diag2, "ML_MODEL_LOAD_ERROR");
      }
      const mappedStatus = response.status >= 500 ? 502 : response.status;
      const diag = {
        reasonCode: "ML_UPSTREAM_ERROR",
        target: targetLabel,
        upstreamStatus: response.status,
        hint: response.status === 404 ? `Verify that ${targetLabel} hosts EduPulse FastAPI routes (/health, /predict, /predict/batch).` : "Check the Python FastAPI ML service logs for details."
      };
      throw new MlGatewayError(mappedStatus, message, diag, "ML_UPSTREAM_ERROR");
    }
    return { data: parsed, targetLabel };
  } catch (err) {
    if (err instanceof AppError || err instanceof MlGatewayError) {
      throw err;
    }
    if (err instanceof Error && err.name === "AbortError") {
      const diag2 = {
        reasonCode: "ML_TIMEOUT",
        target: targetLabel,
        hint: "The ML service did not respond in time. If hosted on a free tier (e.g., Render), wait ~30 seconds for cold start and retry, or increase ML_REQUEST_TIMEOUT_MS."
      };
      throw new MlGatewayError(
        504,
        `ML service at ${targetLabel} timed out after ${Math.round(timeoutMs / 1e3)}s.`,
        diag2,
        "ML_TIMEOUT"
      );
    }
    const netCode = extractNetworkErrorCode(err);
    const reasonText = netCode === "ECONNREFUSED" ? `Connection refused at ${targetLabel} (FastAPI service is not running on that host/port).` : netCode === "ENOTFOUND" ? `Could not resolve hostname for ${targetLabel}. Verify ML_SERVICE_URL.` : `Unable to reach ML service at ${targetLabel}${netCode ? ` (${netCode})` : ""}.`;
    const diag = {
      reasonCode: "ML_UNREACHABLE",
      target: targetLabel,
      networkCode: netCode,
      hint: isLocalhostPort8000(targetLabel) ? "Start FastAPI locally with uvicorn app:app --port 8001 (or deploy ml-service/ to HTTPS for cloud preview) and update ML_SERVICE_URL." : "Start the Python FastAPI service (uvicorn app:app --host 0.0.0.0 --port 8001) or verify your deployed ML_SERVICE_URL is awake and reachable."
    };
    throw new MlGatewayError(503, reasonText, diag, "ML_UNREACHABLE");
  } finally {
    clearTimeout(timer);
  }
}
function validateHealthPayload(payload, targetLabel) {
  if (!payload || typeof payload !== "object") {
    const diag = {
      reasonCode: "ML_WRONG_SERVICE",
      target: targetLabel,
      hint: "Verify ML_SERVICE_URL points to EduPulse FastAPI (ml-service/app.py), which returns modelVersion, threshold, and featureCount on /health."
    };
    throw new MlGatewayError(
      503,
      `Unexpected non-JSON health response from ${targetLabel}.`,
      diag,
      "ML_WRONG_SERVICE"
    );
  }
  const obj = payload;
  if (obj.modelLoaded === false) {
    const diag = {
      reasonCode: "ML_MODEL_LOAD_ERROR",
      target: targetLabel,
      hint: "Place edupulse_model.joblib in ml-service/ or ml-service/models/ with scikit-learn==1.6.1 and restart FastAPI."
    };
    throw new MlGatewayError(
      503,
      typeof obj.error === "string" ? obj.error : "EduPulse ML service is running, but the Gradient Boosting model failed to load.",
      diag,
      "ML_MODEL_LOAD_ERROR"
    );
  }
  const hasEduPulseMetadata = typeof obj.modelVersion === "string" && typeof obj.threshold === "number" && typeof obj.featureCount === "number";
  if (!hasEduPulseMetadata) {
    const diag = {
      reasonCode: "ML_WRONG_SERVICE",
      target: targetLabel,
      hint: isLocalhostPort8000(targetLabel) ? "In this preview container, localhost:8000 is reserved by the host environment (not your FastAPI model). Deploy ml-service/ to a public HTTPS URL (e.g. Render/Railway/Cloud Run) and set ML_SERVICE_URL, or run uvicorn on port 8001 when running locally." : `The service at ${targetLabel}/health did not return EduPulse model metadata (modelVersion, threshold, featureCount). Confirm ML_SERVICE_URL points to ml-service/app.py.`
    };
    throw new MlGatewayError(
      503,
      `A different service responded at ${targetLabel}/health (missing EduPulse model metadata).`,
      diag,
      "ML_WRONG_SERVICE"
    );
  }
  return {
    status: typeof obj.status === "string" ? obj.status : "ok",
    service: typeof obj.service === "string" ? obj.service : "edupulse-ml-service",
    modelLoaded: obj.modelLoaded !== false,
    modelVersion: obj.modelVersion,
    threshold: obj.threshold,
    featureCount: obj.featureCount,
    cutoffDays: typeof obj.cutoffDays === "number" ? obj.cutoffDays : 60
  };
}
const mlClient = {
  async checkHealth() {
    const { data, targetLabel } = await forwardToMlService("/health", { method: "GET" });
    return validateHealthPayload(data, targetLabel);
  },
  async predictIndividual(features) {
    const { data, targetLabel } = await forwardToMlService("/predict", {
      method: "POST",
      body: features
    });
    if (!data || typeof data.probability !== "number" || !Number.isFinite(data.probability) || typeof data.atRisk !== "boolean") {
      const diag = {
        reasonCode: "ML_WRONG_SERVICE",
        target: targetLabel,
        hint: "Expected EduPulse Gradient Boosting response with probability and atRisk fields."
      };
      throw new MlGatewayError(
        502,
        `ML service at ${targetLabel}/predict returned an unexpected payload.`,
        diag,
        "ML_WRONG_SERVICE"
      );
    }
    return data;
  },
  async predictBulk(rows) {
    const { data, targetLabel } = await forwardToMlService(
      "/predict/batch",
      {
        method: "POST",
        body: { rows }
      }
    );
    if (!data || !Array.isArray(data.results)) {
      const diag = {
        reasonCode: "ML_WRONG_SERVICE",
        target: targetLabel,
        hint: "Expected EduPulse batch prediction response with a results array."
      };
      throw new MlGatewayError(
        502,
        `ML service at ${targetLabel}/predict/batch returned an unexpected payload.`,
        diag,
        "ML_WRONG_SERVICE"
      );
    }
    return data;
  }
};
export {
  MlGatewayError,
  mlClient
};
