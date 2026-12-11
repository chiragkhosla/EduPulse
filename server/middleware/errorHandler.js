import { MlGatewayError } from "../mlClient.js";
class AppError extends Error {
  statusCode;
  code;
  details;
  constructor(statusCode, code, message, details) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}
function notFoundHandler(req, _res, next) {
  next(new AppError(404, "NOT_FOUND", `Route ${req.method} ${req.originalUrl} not found.`));
}
function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...err.details !== void 0 ? { details: err.details } : {}
      }
    });
    return;
  }
  if (err instanceof MlGatewayError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code || "ML_SERVICE_ERROR",
        message: err.message,
        ...err.details !== void 0 ? { details: err.details } : {}
      }
    });
    return;
  }
  if (err && typeof err === "object") {
    const anyErr = err;
    if (anyErr instanceof SyntaxError || anyErr.type === "entity.parse.failed") {
      res.status(400).json({
        success: false,
        error: {
          code: "INVALID_JSON",
          message: "Malformed JSON request body."
        }
      });
      return;
    }
    if (anyErr.name === "ValidationError" && anyErr.errors) {
      const details = Object.values(anyErr.errors).map((item) => ({
        field: item.path || "unknown",
        message: item.message || "Invalid value"
      }));
      res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: details[0]?.message || "Input validation failed.",
          details
        }
      });
      return;
    }
    if (anyErr.name === "CastError") {
      res.status(400).json({
        success: false,
        error: {
          code: "INVALID_ID",
          message: "Invalid identifier format."
        }
      });
      return;
    }
    if (anyErr.code === 11e3) {
      const duplicateField = anyErr.keyPattern ? Object.keys(anyErr.keyPattern)[0] : "field";
      res.status(409).json({
        success: false,
        error: {
          code: "DUPLICATE_RESOURCE",
          message: `A record with this ${duplicateField} already exists.`
        }
      });
      return;
    }
    if (anyErr.name === "JsonWebTokenError" || anyErr.name === "TokenExpiredError") {
      res.status(401).json({
        success: false,
        error: {
          code: "UNAUTHORIZED",
          message: anyErr.name === "TokenExpiredError" ? "Authentication token has expired." : "Invalid authentication token."
        }
      });
      return;
    }
  }
  console.error("[EduPulse API Error]", err instanceof Error ? err.message : "Unknown error");
  res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected server error occurred."
    }
  });
}
export {
  AppError,
  errorHandler,
  notFoundHandler
};
