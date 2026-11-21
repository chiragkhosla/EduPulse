import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import {
  type AuthenticatedRequest,
  requireAuth,
  requireRoles,
} from '../middleware/authMiddleware.ts';
import { AppError } from '../middleware/errorHandler.ts';
import {
  mlClient,
  type MlBatchItemResult,
  type OuladFeatureInput,
} from '../mlClient.ts';
import { PredictionRecordModel } from '../models/PredictionRecord.ts';
import { StudentModel } from '../models/Student.ts';
import { TeacherAlertModel } from '../models/TeacherAlert.ts';
import { parseCsvText } from '../utils/csvParser.ts';

export const predictionRoutes = Router();

const REQUIRED_OULAD_FIELDS = [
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

const METADATA_ONLY_KEYS = new Set(['studentId', 'studentName', 'saveHistory', 'createAlert']);

const MAX_BULK_ROWS = 10000;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isDbConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

function ensureDbReady() {
  if (!isDbConnected()) {
    throw new AppError(
      503,
      'DATABASE_UNAVAILABLE',
      'Database connection is not ready. Please check MongoDB status.',
    );
  }
}

function toSafeNumber(val: unknown, fallback = 0): number {
  if (val === null || val === undefined || val === '') return fallback;
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
}

function validateOuladRow(
  raw: unknown,
  requireAllRequiredFields: boolean,
): { row?: OuladFeatureInput; errors: Array<{ field: string; message: string }> } {
  if (!isPlainObject(raw)) {
    return {
      errors: [{ field: 'body', message: 'Student feature payload must be a JSON object.' }],
    };
  }

  const entries = Object.entries(raw).filter(([key]) => !METADATA_ONLY_KEYS.has(key));
  if (entries.length === 0) {
    return {
      errors: [{ field: 'body', message: 'Student feature payload cannot be empty.' }],
    };
  }

  const errors: Array<{ field: string; message: string }> = [];
  const cleaned: OuladFeatureInput = {};

  for (const [key, val] of entries) {
    if (!key.trim()) {
      errors.push({ field: 'unknown', message: 'Feature keys must be non-empty strings.' });
      continue;
    }

    if (val === null) {
      cleaned[key] = null;
      continue;
    }

    const validType =
      typeof val === 'number' || typeof val === 'string' || typeof val === 'boolean';
    if (!validType) {
      errors.push({
        field: key,
        message: `Feature "${key}" must be a string, number, boolean, or null.`,
      });
      continue;
    }

    if (typeof val === 'number' && !Number.isFinite(val)) {
      errors.push({
        field: key,
        message: `Feature "${key}" must be a finite numeric value.`,
      });
      continue;
    }

    cleaned[key] = typeof val === 'string' ? val.trim() : val;
  }

  if (requireAllRequiredFields) {
    for (const field of REQUIRED_OULAD_FIELDS) {
      const value = cleaned[field];
      if (value === undefined || value === null || value === '') {
        errors.push({
          field,
          message: `${field} is required.`,
        });
      }
    }
  }

  if (errors.length > 0) {
    return { errors };
  }

  return { row: cleaned, errors: [] };
}

function serializePredictionRecord(doc: {
  _id: mongoose.Types.ObjectId;
  studentId?: mongoose.Types.ObjectId | null;
  idStudent?: string | null;
  studentName?: string | null;
  source: string;
  batchId?: string | null;
  fileName?: string | null;
  codeModule: string;
  codePresentation: string;
  region: string;
  highestEducation: string;
  ageBand: string;
  gender: string;
  totalClicks?: number;
  avgScore?: number;
  prediction: string;
  predictionClass: number;
  atRisk: boolean;
  probability: number;
  threshold: number;
  modelVersion: string;
  predictedByName: string;
  createdAt?: Date;
}) {
  return {
    id: doc._id.toString(),
    studentId: doc.studentId ? doc.studentId.toString() : null,
    idStudent: doc.idStudent ?? null,
    studentName: doc.studentName ?? null,
    source: doc.source,
    batchId: doc.batchId ?? null,
    fileName: doc.fileName ?? null,
    codeModule: doc.codeModule,
    codePresentation: doc.codePresentation,
    region: doc.region,
    highestEducation: doc.highestEducation,
    ageBand: doc.ageBand,
    gender: doc.gender,
    totalClicks: doc.totalClicks ?? 0,
    avgScore: doc.avgScore ?? 0,
    prediction: doc.prediction,
    predictionClass: doc.predictionClass,
    atRisk: doc.atRisk,
    probability: doc.probability,
    threshold: doc.threshold,
    modelVersion: doc.modelVersion,
    predictedByName: doc.predictedByName,
    createdAt: doc.createdAt?.toISOString() ?? null,
  };
}

async function persistBatchPredictions(params: {
  rows: OuladFeatureInput[];
  results: MlBatchItemResult[];
  source: 'bulk' | 'csv';
  batchId: string;
  fileName?: string | null;
  modelVersion: string;
  threshold: number;
  userId: string;
  userName: string;
}): Promise<number> {
  if (!isDbConnected()) return 0;

  const docsToInsert = [];
  for (const item of params.results) {
    if (item.status !== 'ok' || item.atRisk === undefined || item.probability === undefined) {
      continue;
    }
    const row = params.rows[item.index] || {};
    const predictionClass =
      typeof item.predictionClass === 'number' ? item.predictionClass : item.atRisk ? 1 : 0;

    docsToInsert.push({
      studentId: null,
      idStudent:
        row.id_student !== undefined && row.id_student !== null && String(row.id_student).trim() !== ''
          ? String(row.id_student).trim()
          : item.id_student !== undefined && item.id_student !== null
            ? String(item.id_student)
            : null,
      studentName: null,
      source: params.source,
      batchId: params.batchId,
      fileName: params.fileName ?? null,
      codeModule: String(row.code_module ?? 'UNKNOWN'),
      codePresentation: String(row.code_presentation ?? 'UNKNOWN'),
      region: String(row.region ?? 'UNKNOWN'),
      highestEducation: String(row.highest_education ?? 'UNKNOWN'),
      ageBand: String(row.age_band ?? 'UNKNOWN'),
      gender: String(row.gender ?? 'UNKNOWN'),
      totalClicks: toSafeNumber(row.total_clicks, 0),
      avgScore: toSafeNumber(row.avg_score, 0),
      inputFeatures: row,
      prediction: item.prediction || (item.atRisk ? 'At-risk' : 'Not at-risk'),
      predictionClass,
      atRisk: item.atRisk,
      probability: item.probability,
      threshold: params.threshold,
      modelVersion: params.modelVersion,
      predictedBy: new mongoose.Types.ObjectId(params.userId),
      predictedByName: params.userName,
    });
  }

  if (docsToInsert.length === 0) return 0;

  const inserted = await PredictionRecordModel.insertMany(docsToInsert, { ordered: false });
  return inserted.length;
}

// GET /api/predictions/health - checks Express -> Python FastAPI ML connectivity
predictionRoutes.get('/health', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const health = await mlClient.checkHealth();
    res.json({
      success: true,
      data: {
        gateway: 'ok',
        mlService: health,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/predictions/individual - Teacher & Admin only
// Accepts flat OULAD JSON directly (matching FastAPI /predict), or { features: { ... } }
predictionRoutes.post(
  '/individual',
  requireAuth,
  requireRoles('teacher', 'admin'),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const candidate =
        isPlainObject(req.body) && isPlainObject(req.body.features)
          ? req.body.features
          : req.body;

      const { row, errors } = validateOuladRow(candidate, true);
      if (errors.length > 0 || !row) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          errors[0]?.message || 'Invalid student prediction input.',
          errors,
        );
      }

      const rawStudentId =
        typeof req.body?.studentId === 'string' ? req.body.studentId.trim() : '';
      let linkedStudentId: mongoose.Types.ObjectId | null = null;
      let resolvedStudentName =
        typeof req.body?.studentName === 'string' && req.body.studentName.trim()
          ? req.body.studentName.trim()
          : null;

      if (rawStudentId) {
        if (!mongoose.Types.ObjectId.isValid(rawStudentId)) {
          throw new AppError(400, 'INVALID_ID', 'studentId must be a valid Student ObjectId.');
        }
        if (isDbConnected()) {
          const studentDoc = await StudentModel.findById(rawStudentId).lean();
          if (!studentDoc) {
            throw new AppError(404, 'STUDENT_NOT_FOUND', 'Referenced student record not found.');
          }
          linkedStudentId = studentDoc._id;
          resolvedStudentName = resolvedStudentName || studentDoc.name;
        }
      }

      const result = await mlClient.predictIndividual(row);
      const predictionClass =
        typeof result.predictionClass === 'number'
          ? result.predictionClass
          : result.atRisk
            ? 1
            : 0;

      const shouldSave = req.body?.saveHistory !== false && isDbConnected() && Boolean(req.user?.id);
      let historyId: string | null = null;

      if (shouldSave && req.user) {
        const predictionLabel: 'At-risk' | 'Not at-risk' = result.atRisk
          ? 'At-risk'
          : 'Not at-risk';
        const normalizedClass: 0 | 1 = predictionClass === 1 ? 1 : 0;

        const created = await PredictionRecordModel.create({
          studentId: linkedStudentId,
          idStudent:
            row.id_student !== undefined && row.id_student !== null && String(row.id_student).trim() !== ''
              ? String(row.id_student).trim()
              : null,
          studentName: resolvedStudentName,
          source: 'individual' as const,
          batchId: null,
          fileName: null,
          codeModule: String(row.code_module),
          codePresentation: String(row.code_presentation),
          region: String(row.region),
          highestEducation: String(row.highest_education),
          ageBand: String(row.age_band),
          gender: String(row.gender),
          totalClicks: toSafeNumber(row.total_clicks, 0),
          avgScore: toSafeNumber(row.avg_score, 0),
          inputFeatures: row,
          prediction: predictionLabel,
          predictionClass: normalizedClass,
          atRisk: result.atRisk,
          probability: result.probability,
          threshold: result.threshold,
          modelVersion: result.modelVersion,
          predictedBy: new mongoose.Types.ObjectId(req.user.id),
          predictedByName: req.user.name,
        });
        historyId = created._id.toString();
      }

      let alertId: string | null = null;
      const shouldCreateAlert =
        result.atRisk &&
        req.body?.createAlert !== false &&
        isDbConnected() &&
        Boolean(req.user);

      if (shouldCreateAlert && req.user) {
        const displayName =
          resolvedStudentName ||
          (row.id_student ? `OULAD Student #${String(row.id_student)}` : 'OULAD Student');
        const severity: 'high' | 'medium' = result.probability >= 0.7 ? 'high' : 'medium';

        const createdAlert = await TeacherAlertModel.create({
          studentId: linkedStudentId,
          predictionId: historyId ? new mongoose.Types.ObjectId(historyId) : null,
          idStudent:
            row.id_student !== undefined && row.id_student !== null && String(row.id_student).trim() !== ''
              ? String(row.id_student).trim()
              : null,
          studentName: displayName,
          codeModule: String(row.code_module),
          codePresentation: String(row.code_presentation),
          probability: result.probability,
          severity,
          status: 'open' as const,
          title: `At-risk prediction flagged (${(result.probability * 100).toFixed(1)}% probability)`,
          notes: [],
          createdBy: new mongoose.Types.ObjectId(req.user.id),
          createdByName: req.user.name,
        });
        alertId = createdAlert._id.toString();
      }

      res.json({
        success: true,
        data: {
          ...(row.id_student !== undefined && row.id_student !== null && row.id_student !== ''
            ? { id_student: row.id_student }
            : {}),
          prediction: result.prediction,
          predictionClass,
          atRisk: result.atRisk,
          probability: result.probability,
          threshold: result.threshold,
          modelVersion: result.modelVersion,
          historyId,
          savedToHistory: historyId !== null,
          alertId,
          alertCreated: alertId !== null,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// POST /api/predictions/bulk - Teacher & Admin only
// Accepts { rows: [ {...}, ... ] } (matching FastAPI /predict/batch) or { records: [...] }
predictionRoutes.post(
  '/bulk',
  requireAuth,
  requireRoles('teacher', 'admin'),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const rawRows = Array.isArray(req.body?.rows)
        ? req.body.rows
        : Array.isArray(req.body?.records)
          ? req.body.records.map((item: unknown) =>
              isPlainObject(item) && isPlainObject(item.features) ? item.features : item,
            )
          : null;

      if (!rawRows || rawRows.length === 0) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          'Request body must include a non-empty "rows" array.',
        );
      }

      if (rawRows.length > MAX_BULK_ROWS) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          `At most ${MAX_BULK_ROWS} rows are allowed per bulk request.`,
        );
      }

      const cleanedRows: OuladFeatureInput[] = [];
      for (let i = 0; i < rawRows.length; i += 1) {
        const { row, errors } = validateOuladRow(rawRows[i], false);
        if (errors.length > 0 || !row) {
          throw new AppError(
            400,
            'VALIDATION_ERROR',
            `Invalid item at rows[${i}]: ${errors[0]?.message || 'Invalid JSON object.'}`,
            errors,
          );
        }
        cleanedRows.push(row);
      }

      const result = await mlClient.predictBulk(cleanedRows);
      const batchId = crypto.randomUUID();
      const shouldSave = req.body?.saveHistory !== false && Boolean(req.user?.id);
      const savedCount =
        shouldSave && req.user
          ? await persistBatchPredictions({
              rows: cleanedRows,
              results: result.results,
              source: 'bulk',
              batchId,
              fileName: null,
              modelVersion: result.modelVersion,
              threshold: result.threshold,
              userId: req.user.id,
              userName: req.user.name,
            })
          : 0;

      res.json({
        success: true,
        data: {
          ...result,
          batchId,
          savedCount,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// POST /api/predictions/csv - Teacher & Admin only
// Validates CSV headers, parses OULAD rows, predicts via Python FastAPI, saves history to MongoDB
predictionRoutes.post(
  '/csv',
  requireAuth,
  requireRoles('teacher', 'admin'),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const csvText = typeof req.body?.csvText === 'string' ? req.body.csvText : '';
      const fileName =
        typeof req.body?.fileName === 'string' && req.body.fileName.trim()
          ? req.body.fileName.trim().slice(0, 140)
          : 'uploaded_students.csv';

      if (!csvText.trim()) {
        throw new AppError(400, 'VALIDATION_ERROR', 'CSV content cannot be empty.');
      }

      const { headers, rows } = parseCsvText(csvText);
      if (headers.length === 0) {
        throw new AppError(400, 'VALIDATION_ERROR', 'CSV file is missing a header row.');
      }

      const headerSet = new Set(headers.map((h) => h.trim()));
      const missingHeaders = REQUIRED_OULAD_FIELDS.filter((col) => !headerSet.has(col));
      if (missingHeaders.length > 0) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          `CSV is missing required OULAD column(s): ${missingHeaders.join(', ')}`,
          missingHeaders.map((field) => ({
            field,
            message: `Required CSV column "${field}" is missing.`,
          })),
        );
      }

      if (rows.length === 0) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          'CSV file has headers but contains no student data rows.',
        );
      }

      if (rows.length > MAX_BULK_ROWS) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          `CSV contains ${rows.length} rows, exceeding the maximum of ${MAX_BULK_ROWS} rows.`,
        );
      }

      const result = await mlClient.predictBulk(rows);
      const batchId = crypto.randomUUID();
      const savedCount = req.user
        ? await persistBatchPredictions({
            rows,
            results: result.results,
            source: 'csv',
            batchId,
            fileName,
            modelVersion: result.modelVersion,
            threshold: result.threshold,
            userId: req.user.id,
            userName: req.user.name,
          })
        : 0;

      const enrichedResults = result.results.map((item) => {
        const srcRow = rows[item.index] || {};
        return {
          ...item,
          code_module: srcRow.code_module || '',
          code_presentation: srcRow.code_presentation || '',
          region: srcRow.region || '',
        };
      });

      res.json({
        success: true,
        data: {
          fileName,
          batchId,
          modelVersion: result.modelVersion,
          threshold: result.threshold,
          total: result.total,
          succeeded: result.succeeded,
          failed: result.failed,
          savedCount,
          results: enrichedResults,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// GET /api/predictions/history - Authenticated (RBAC scoped)
predictionRoutes.get(
  '/history',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      ensureDbReady();

      const filter: Record<string, unknown> = {};

      if (req.user?.role === 'student') {
        const linkedStudents = await StudentModel.find({
          userId: new mongoose.Types.ObjectId(req.user.id),
        })
          .select('_id')
          .lean();

        if (linkedStudents.length === 0) {
          res.json({
            success: true,
            data: {
              items: [],
              total: 0,
              page: 1,
              limit: 50,
            },
          });
          return;
        }
        filter.studentId = { $in: linkedStudents.map((s) => s._id) };
      } else {
        const risk = typeof req.query.risk === 'string' ? req.query.risk.trim() : '';
        const moduleCode = typeof req.query.module === 'string' ? req.query.module.trim() : '';
        const source = typeof req.query.source === 'string' ? req.query.source.trim() : '';
        const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
        const studentId = typeof req.query.studentId === 'string' ? req.query.studentId.trim() : '';

        if (risk === 'at_risk') {
          filter.atRisk = true;
        } else if (risk === 'not_at_risk') {
          filter.atRisk = false;
        }

        if (moduleCode && moduleCode !== 'All') {
          filter.codeModule = moduleCode;
        }

        if (source && source !== 'All') {
          if (!['individual', 'bulk', 'csv'].includes(source)) {
            throw new AppError(400, 'VALIDATION_ERROR', 'Invalid source filter.');
          }
          filter.source = source;
        }

        if (studentId) {
          if (!mongoose.Types.ObjectId.isValid(studentId)) {
            throw new AppError(400, 'INVALID_ID', 'Invalid studentId filter.');
          }
          filter.studentId = new mongoose.Types.ObjectId(studentId);
        }

        if (search) {
          const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
          filter.$or = [
            { idStudent: regex },
            { studentName: regex },
            { codeModule: regex },
            { region: regex },
            { fileName: regex },
            { predictedByName: regex },
          ];
        }
      }

      const rawLimit = Number(req.query.limit || 50);
      const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 200) : 50;
      const rawPage = Number(req.query.page || 1);
      const page = Number.isFinite(rawPage) ? Math.max(Math.trunc(rawPage), 1) : 1;
      const skip = (page - 1) * limit;

      const [items, total] = await Promise.all([
        PredictionRecordModel.find(filter)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        PredictionRecordModel.countDocuments(filter),
      ]);

      res.json({
        success: true,
        data: {
          items: items.map(serializePredictionRecord),
          total,
          page,
          limit,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// DELETE /api/predictions/history/:id - Teacher & Admin only
predictionRoutes.delete(
  '/history/:id',
  requireAuth,
  requireRoles('teacher', 'admin'),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      ensureDbReady();
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(400, 'INVALID_ID', 'Invalid prediction history ID format.');
      }

      const deleted = await PredictionRecordModel.findByIdAndDelete(id).lean();
      if (!deleted) {
        throw new AppError(404, 'PREDICTION_NOT_FOUND', 'Prediction history record not found.');
      }

      res.json({
        success: true,
        data: {
          id: deleted._id.toString(),
          deleted: true,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// GET /api/predictions/analytics - Student & Class Analytics from MongoDB
predictionRoutes.get(
  '/analytics',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      ensureDbReady();

      const matchStage: Record<string, unknown> = {};
      let studentCountFilter: Record<string, unknown> = {};

      if (req.user?.role === 'student') {
        const userObjectId = new mongoose.Types.ObjectId(req.user.id);
        const linkedStudents = await StudentModel.find({ userId: userObjectId })
          .select('_id')
          .lean();
        studentCountFilter = { userId: userObjectId };
        matchStage.studentId =
          linkedStudents.length > 0
            ? { $in: linkedStudents.map((s) => s._id) }
            : { $in: [] };
      }

      const [
        summaryAgg,
        moduleAgg,
        sourceAgg,
        probBucketsAgg,
        batchesAgg,
        highRiskDocs,
        totalEnrolledStudents,
      ] = await Promise.all([
        PredictionRecordModel.aggregate([
          { $match: matchStage },
          {
            $group: {
              _id: null,
              totalPredictions: { $sum: 1 },
              atRiskCount: { $sum: { $cond: ['$atRisk', 1, 0] } },
              avgProbability: { $avg: '$probability' },
              avgClicks: { $avg: '$totalClicks' },
              avgScore: { $avg: '$avgScore' },
              uniqueIds: { $addToSet: '$idStudent' },
            },
          },
        ]),
        PredictionRecordModel.aggregate([
          { $match: matchStage },
          {
            $group: {
              _id: '$codeModule',
              total: { $sum: 1 },
              atRiskCount: { $sum: { $cond: ['$atRisk', 1, 0] } },
              avgProbability: { $avg: '$probability' },
            },
          },
          { $sort: { total: -1, _id: 1 } },
        ]),
        PredictionRecordModel.aggregate([
          { $match: matchStage },
          {
            $group: {
              _id: '$source',
              total: { $sum: 1 },
              atRiskCount: { $sum: { $cond: ['$atRisk', 1, 0] } },
            },
          },
        ]),
        PredictionRecordModel.aggregate([
          { $match: matchStage },
          {
            $bucket: {
              groupBy: '$probability',
              boundaries: [0, 0.2, 0.4, 0.6, 0.8, 1.0001],
              default: 'other',
              output: { count: { $sum: 1 } },
            },
          },
        ]),
        PredictionRecordModel.aggregate([
          { $match: { ...matchStage, batchId: { $ne: null } } },
          {
            $group: {
              _id: '$batchId',
              fileName: { $first: '$fileName' },
              source: { $first: '$source' },
              total: { $sum: 1 },
              atRiskCount: { $sum: { $cond: ['$atRisk', 1, 0] } },
              createdAt: { $max: '$createdAt' },
            },
          },
          { $sort: { createdAt: -1 } },
          { $limit: 6 },
        ]),
        PredictionRecordModel.find({ ...matchStage, atRisk: true })
          .sort({ probability: -1, createdAt: -1 })
          .limit(8)
          .lean(),
        StudentModel.countDocuments(studentCountFilter),
      ]);

      const rawSummary = summaryAgg[0] || {
        totalPredictions: 0,
        atRiskCount: 0,
        avgProbability: 0,
        avgClicks: 0,
        avgScore: 0,
        uniqueIds: [],
      };
      const totalPredictions = Number(rawSummary.totalPredictions || 0);
      const atRiskCount = Number(rawSummary.atRiskCount || 0);
      const notAtRiskCount = totalPredictions - atRiskCount;
      const atRiskRate =
        totalPredictions > 0 ? Math.round((atRiskCount / totalPredictions) * 1000) / 10 : 0;
      const uniqueStudentsPredicted = Array.isArray(rawSummary.uniqueIds)
        ? rawSummary.uniqueIds.filter((v: unknown) => v !== null && v !== '').length
        : 0;

      const bucketLabels: Array<{ lower: number; label: string; isAtRiskZone: boolean }> = [
        { lower: 0, label: '0–20%', isAtRiskZone: false },
        { lower: 0.2, label: '20–40%', isAtRiskZone: false },
        { lower: 0.4, label: '40–60%', isAtRiskZone: true },
        { lower: 0.6, label: '60–80%', isAtRiskZone: true },
        { lower: 0.8, label: '80–100%', isAtRiskZone: true },
      ];
      const bucketMap = new Map<number, number>();
      for (const b of probBucketsAgg) {
        if (typeof b._id === 'number') {
          bucketMap.set(b._id, Number(b.count || 0));
        }
      }

      res.json({
        success: true,
        data: {
          summary: {
            totalPredictions,
            atRiskCount,
            notAtRiskCount,
            atRiskRate,
            avgProbability:
              totalPredictions > 0
                ? Math.round(Number(rawSummary.avgProbability || 0) * 1000) / 1000
                : 0,
            avgClicks: Math.round(Number(rawSummary.avgClicks || 0)),
            avgScore: Math.round(Number(rawSummary.avgScore || 0) * 10) / 10,
            uniqueStudentsPredicted,
            totalEnrolledStudents,
            threshold: 0.4,
          },
          byModule: moduleAgg.map((m) => {
            const total = Number(m.total || 0);
            const risk = Number(m.atRiskCount || 0);
            return {
              codeModule: String(m._id || 'UNKNOWN'),
              total,
              atRiskCount: risk,
              notAtRiskCount: total - risk,
              atRiskRate: total > 0 ? Math.round((risk / total) * 1000) / 10 : 0,
              avgProbability: Math.round(Number(m.avgProbability || 0) * 1000) / 1000,
            };
          }),
          bySource: sourceAgg.map((s) => ({
            source: String(s._id || 'individual'),
            total: Number(s.total || 0),
            atRiskCount: Number(s.atRiskCount || 0),
          })),
          probabilityDistribution: bucketLabels.map((b) => ({
            label: b.label,
            count: bucketMap.get(b.lower) || 0,
            isAtRiskZone: b.isAtRiskZone,
          })),
          recentBatches: batchesAgg.map((batch) => ({
            batchId: String(batch._id),
            fileName: batch.fileName || 'Bulk JSON Batch',
            source: batch.source,
            total: Number(batch.total || 0),
            atRiskCount: Number(batch.atRiskCount || 0),
            createdAt: batch.createdAt ? new Date(batch.createdAt).toISOString() : null,
          })),
          highRiskStudents: highRiskDocs.map(serializePredictionRecord),
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// GET /api/predictions/model-evaluation - Verified Colab notebook metrics + live ML service metadata
predictionRoutes.get(
  '/model-evaluation',
  requireAuth,
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      let liveMl: Awaited<ReturnType<typeof mlClient.checkHealth>> | null = null;
      try {
        liveMl = await mlClient.checkHealth();
      } catch {
        liveMl = null;
      }

      res.json({
        success: true,
        data: {
          modelInfo: {
            dataset: 'Open University Learning Analytics Dataset (OULAD)',
            algorithm: 'HistGradientBoostingClassifier (scikit-learn 1.6.1)',
            task: 'Supervised Binary Classification (at_risk)',
            targetDefinition: '1 if final_result in [Fail, Withdrawn], else 0',
            cutoffDays: 60,
            threshold: 0.4,
            featureCount: 36,
            rawInputFields: 18,
            totalRows: 26346,
            trainRows: 21035,
            testRows: 5311,
            splitStrategy: 'GroupShuffleSplit (80/20 grouped by id_student, random_state=42)',
            liveService: liveMl,
          },
          selectedEvaluation: {
            threshold: 0.4,
            accuracy: 0.75,
            macroF1: 0.75,
            weightedF1: 0.75,
            totalSupport: 5311,
            classes: [
              {
                label: 'Pass/Distinction (0)',
                precision: 0.79,
                recall: 0.78,
                f1Score: 0.79,
                support: 3120,
              },
              {
                label: 'At-risk (1)',
                precision: 0.7,
                recall: 0.71,
                f1Score: 0.7,
                support: 2191,
              },
            ],
          },
          modelComparison: [
            {
              model: 'Logistic Regression',
              threshold: 0.5,
              accuracy: 0.75,
              macroF1: 0.74,
              atRiskPrecision: 0.69,
              atRiskRecall: 0.7,
              atRiskF1: 0.7,
              selected: false,
            },
            {
              model: 'Random Forest (300 trees)',
              threshold: 0.5,
              accuracy: 0.76,
              macroF1: 0.75,
              atRiskPrecision: 0.76,
              atRiskRecall: 0.62,
              atRiskF1: 0.69,
              selected: false,
            },
            {
              model: 'Gradient Boosting (Default)',
              threshold: 0.5,
              accuracy: 0.77,
              macroF1: 0.75,
              atRiskPrecision: 0.77,
              atRiskRecall: 0.63,
              atRiskF1: 0.69,
              selected: false,
            },
            {
              model: 'Gradient Boosting (Early-Warning Cutoff)',
              threshold: 0.4,
              accuracy: 0.75,
              macroF1: 0.75,
              atRiskPrecision: 0.7,
              atRiskRecall: 0.71,
              atRiskF1: 0.7,
              selected: true,
            },
          ],
          cutoffProgression: [
            { cutoffDays: 0, students: 29252, atRiskShare: 0.478, macroF1WithScores: 0.609, macroF1NoScores: 0.608 },
            { cutoffDays: 30, students: 27443, atRiskShare: 0.44, macroF1WithScores: 0.704, macroF1NoScores: 0.678 },
            { cutoffDays: 60, students: 26346, atRiskShare: 0.416, macroF1WithScores: 0.747, macroF1NoScores: 0.702 },
            { cutoffDays: 90, students: 25551, atRiskShare: 0.398, macroF1WithScores: 0.777, macroF1NoScores: 0.721 },
            { cutoffDays: 120, students: 24768, atRiskShare: 0.379, macroF1WithScores: 0.805, macroF1NoScores: 0.748 },
            { cutoffDays: 180, students: 23269, atRiskShare: 0.339, macroF1WithScores: 0.86, macroF1NoScores: 0.801 },
          ],
        },
      });
    } catch (err) {
      next(err);
    }
  },
);
