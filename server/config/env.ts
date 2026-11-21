export function getEnv() {
  return {
    port: Number(process.env.PORT || 3000),
    nodeEnv: process.env.NODE_ENV || 'development',
    isProduction: process.env.NODE_ENV === 'production',
    corsOrigin: process.env.CORS_ORIGIN || '*',
    mongodbUri: process.env.MONGODB_URI?.trim() || '',
    jwtSecret: process.env.JWT_SECRET?.trim() || '',
    mlServiceUrl: process.env.ML_SERVICE_URL?.trim().replace(/\/+$/, '') || '',
    mlRequestTimeoutMs: process.env.ML_REQUEST_TIMEOUT_MS?.trim() || '',
  };
}

export const env = getEnv();
