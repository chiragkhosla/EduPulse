import type { NextFunction, Request, Response } from 'express';
import { MlGatewayError } from '../mlClient.ts';

export class AppError extends Error {
  statusCode: number;
  code: string;
  details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction) {
  next(new AppError(404, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found.`));
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof MlGatewayError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: 'ML_SERVICE_ERROR',
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err && typeof err === 'object') {
    const anyErr = err as {
      name?: string;
      code?: number;
      message?: string;
      errors?: Record<string, { path?: string; message?: string }>;
      keyPattern?: Record<string, unknown>;
      type?: string;
    };

    // Malformed JSON request body
    if (anyErr instanceof SyntaxError || anyErr.type === 'entity.parse.failed') {
      res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_JSON',
          message: 'Malformed JSON request body.',
        },
      });
      return;
    }

    // Mongoose schema validation error -> 400
    if (anyErr.name === 'ValidationError' && anyErr.errors) {
      const details = Object.values(anyErr.errors).map((item) => ({
        field: item.path || 'unknown',
        message: item.message || 'Invalid value',
      }));
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: details[0]?.message || 'Input validation failed.',
          details,
        },
      });
      return;
    }

    // Mongoose invalid ObjectId CastError -> 400
    if (anyErr.name === 'CastError') {
      res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_ID',
          message: 'Invalid identifier format.',
        },
      });
      return;
    }

    // MongoDB duplicate key error -> 409
    if (anyErr.code === 11000) {
      const duplicateField = anyErr.keyPattern
        ? Object.keys(anyErr.keyPattern)[0]
        : 'field';
      res.status(409).json({
        success: false,
        error: {
          code: 'DUPLICATE_RESOURCE',
          message: `A record with this ${duplicateField} already exists.`,
        },
      });
      return;
    }

    // JWT verification errors -> 401
    if (anyErr.name === 'JsonWebTokenError' || anyErr.name === 'TokenExpiredError') {
      res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message:
            anyErr.name === 'TokenExpiredError'
              ? 'Authentication token has expired.'
              : 'Invalid authentication token.',
        },
      });
      return;
    }
  }

  console.error('[EduPulse API Error]', err instanceof Error ? err.message : 'Unknown error');
  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected server error occurred.',
    },
  });
}
