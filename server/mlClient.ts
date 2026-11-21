import { getEnv } from './config/env.ts';
import { AppError } from './middleware/errorHandler.ts';

export type OuladFeatureValue = string | number | boolean | null;
export type OuladFeatureInput = Record<string, OuladFeatureValue>;

export interface MlHealthResponse {
  status: string;
  modelVersion: string;
  threshold: number;
  featureCount: number;
  cutoffDays: number;
}

export interface MlPredictionResponse {
  prediction: string;
  predictionClass?: number;
  atRisk: boolean;
  probability: number;
  threshold: number;
  modelVersion: string;
}

export interface MlBatchItemResult {
  index: number;
  id_student?: string | number | null;
  status: 'ok' | 'error';
  prediction?: string;
  predictionClass?: number;
  atRisk?: boolean;
  probability?: number;
  errors?: string[];
}

export interface MlBatchPredictionResponse {
  modelVersion: string;
  threshold: number;
  total: number;
  succeeded: number;
  failed: number;
  results: MlBatchItemResult[];
}

interface FastApiDetailObject {
  message?: string;
  errors?: string[];
}

interface MlServiceErrorBody {
  detail?: string | FastApiDetailObject | Array<{ msg?: string; loc?: unknown[] }>;
  message?: string;
  error?: string;
}

const DEFAULT_ML_TIMEOUT_MS = 10000;

export class MlGatewayError extends Error {
  statusCode: number;
  details?: unknown;

  constructor(statusCode: number, message: string, details?: unknown) {
    super(message);
    this.name = 'MlGatewayError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

function getMlConfig(): { baseUrl: string; timeoutMs: number } {
  const { mlServiceUrl, mlRequestTimeoutMs } = getEnv();
  if (!mlServiceUrl) {
    throw new MlGatewayError(
      503,
      'ML_SERVICE_URL is not configured in environment variables.',
    );
  }

  let timeoutMs = DEFAULT_ML_TIMEOUT_MS;
  if (mlRequestTimeoutMs) {
    const parsed = Number(mlRequestTimeoutMs);
    if (Number.isFinite(parsed) && parsed > 0) {
      timeoutMs = parsed;
    }
  }

  return { baseUrl: mlServiceUrl, timeoutMs };
}

function extractFastApiError(
  parsed: unknown,
  status: number,
): { message: string; details?: unknown } {
  if (!parsed || typeof parsed !== 'object') {
    return { message: `Python ML service returned HTTP ${status}` };
  }

  const errObj = parsed as MlServiceErrorBody;

  if (typeof errObj.detail === 'string') {
    return { message: errObj.detail };
  }

  if (Array.isArray(errObj.detail)) {
    const msgs = errObj.detail
      .map((item) => item?.msg)
      .filter((m): m is string => typeof m === 'string' && m.length > 0);
    return {
      message: msgs[0] || 'Invalid prediction request payload.',
      details: errObj.detail,
    };
  }

  if (errObj.detail && typeof errObj.detail === 'object') {
    const detailObj = errObj.detail as FastApiDetailObject;
    const errors = Array.isArray(detailObj.errors) ? detailObj.errors : undefined;
    const msg =
      errors && errors.length > 0
        ? errors[0]
        : detailObj.message || `Python ML service returned HTTP ${status}`;
    return {
      message: msg,
      details: errors ?? detailObj,
    };
  }

  return {
    message: errObj.message || errObj.error || `Python ML service returned HTTP ${status}`,
    details: parsed,
  };
}

async function forwardToMlService<TResponse>(
  path: string,
  options: { method: 'GET' | 'POST'; body?: unknown },
): Promise<TResponse> {
  const { baseUrl, timeoutMs } = getMlConfig();
  const url = `${baseUrl}${path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: options.method,
      headers: {
        'Content-Type': 'application/json',
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    const rawText = await response.text();
    let parsed: unknown = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = { detail: rawText };
      }
    }

    if (!response.ok) {
      const { message, details } = extractFastApiError(parsed, response.status);
      if (response.status === 400 || response.status === 422) {
        throw new AppError(400, 'VALIDATION_ERROR', message, details);
      }
      const mappedStatus = response.status >= 500 ? 502 : response.status;
      throw new MlGatewayError(mappedStatus, message, details);
    }

    return parsed as TResponse;
  } catch (err) {
    if (err instanceof AppError || err instanceof MlGatewayError) {
      throw err;
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new MlGatewayError(
        504,
        `Python ML service request timed out after ${timeoutMs}ms.`,
      );
    }
    throw new MlGatewayError(
      503,
      'Unable to reach Python ML service. Ensure the FastAPI service is running.',
    );
  } finally {
    clearTimeout(timer);
  }
}

export const mlClient = {
  checkHealth() {
    return forwardToMlService<MlHealthResponse>('/health', { method: 'GET' });
  },

  predictIndividual(features: OuladFeatureInput) {
    return forwardToMlService<MlPredictionResponse>('/predict', {
      method: 'POST',
      body: features,
    });
  },

  predictBulk(rows: OuladFeatureInput[]) {
    return forwardToMlService<MlBatchPredictionResponse>('/predict/batch', {
      method: 'POST',
      body: { rows },
    });
  },
};
