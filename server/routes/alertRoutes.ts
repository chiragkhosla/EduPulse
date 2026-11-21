import { Router, type NextFunction, type Response } from 'express';
import mongoose from 'mongoose';
import {
  type AuthenticatedRequest,
  requireAuth,
  requireRoles,
} from '../middleware/authMiddleware.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { PredictionRecordModel } from '../models/PredictionRecord.ts';
import { StudentModel } from '../models/Student.ts';
import { TeacherAlertModel } from '../models/TeacherAlert.ts';

export const alertRoutes = Router();

const VALID_STATUSES = ['open', 'in_progress', 'resolved'] as const;
const VALID_SEVERITIES = ['high', 'medium'] as const;

function ensureDbReady() {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError(
      503,
      'DATABASE_UNAVAILABLE',
      'Database connection is not ready. Please check MongoDB status.',
    );
  }
}

function serializeAlert(doc: {
  _id: mongoose.Types.ObjectId;
  studentId?: mongoose.Types.ObjectId | null;
  predictionId?: mongoose.Types.ObjectId | null;
  idStudent?: string | null;
  studentName: string;
  codeModule?: string | null;
  codePresentation?: string | null;
  probability?: number | null;
  severity: string;
  status: string;
  title: string;
  notes?: Array<{
    _id?: mongoose.Types.ObjectId;
    text: string;
    authorId?: mongoose.Types.ObjectId;
    authorName: string;
    authorRole: string;
    createdAt?: Date;
  }>;
  createdByName: string;
  resolvedAt?: Date | null;
  resolvedByName?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}) {
  return {
    id: doc._id.toString(),
    studentId: doc.studentId ? doc.studentId.toString() : null,
    predictionId: doc.predictionId ? doc.predictionId.toString() : null,
    idStudent: doc.idStudent ?? null,
    studentName: doc.studentName,
    codeModule: doc.codeModule || 'N/A',
    codePresentation: doc.codePresentation || 'N/A',
    probability: typeof doc.probability === 'number' ? doc.probability : 0.4,
    severity: doc.severity,
    status: doc.status,
    title: doc.title,
    notes: (doc.notes || []).map((n) => ({
      id: n._id ? n._id.toString() : '',
      text: n.text,
      authorName: n.authorName,
      authorRole: n.authorRole,
      createdAt: n.createdAt ? new Date(n.createdAt).toISOString() : null,
    })),
    createdByName: doc.createdByName,
    resolvedAt: doc.resolvedAt ? new Date(doc.resolvedAt).toISOString() : null,
    resolvedByName: doc.resolvedByName ?? null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
  };
}

alertRoutes.use(requireAuth);

// GET /api/alerts - Teachers & Admins view all alerts; Students view only their own linked alerts
alertRoutes.get(
  '/',
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      ensureDbReady();

      const baseFilter: Record<string, unknown> = {};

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
              counts: { total: 0, open: 0, inProgress: 0, resolved: 0, highSeverity: 0 },
            },
          });
          return;
        }
        baseFilter.studentId = { $in: linkedStudents.map((s) => s._id) };
      }

      const queryFilter: Record<string, unknown> = { ...baseFilter };
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
      const severity = typeof req.query.severity === 'string' ? req.query.severity.trim() : '';
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

      if (status && status !== 'all') {
        if (!VALID_STATUSES.includes(status as (typeof VALID_STATUSES)[number])) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid alert status filter.');
        }
        queryFilter.status = status;
      }

      if (severity && severity !== 'all') {
        if (!VALID_SEVERITIES.includes(severity as (typeof VALID_SEVERITIES)[number])) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid alert severity filter.');
        }
        queryFilter.severity = severity;
      }

      if (search) {
        const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        queryFilter.$or = [
          { studentName: regex },
          { idStudent: regex },
          { title: regex },
          { codeModule: regex },
        ];
      }

      const [items, allBase] = await Promise.all([
        TeacherAlertModel.find(queryFilter).sort({ createdAt: -1 }).limit(100).lean(),
        TeacherAlertModel.find(baseFilter).select('status severity').lean(),
      ]);

      const counts = {
        total: allBase.length,
        open: allBase.filter((a) => a.status === 'open').length,
        inProgress: allBase.filter((a) => a.status === 'in_progress').length,
        resolved: allBase.filter((a) => a.status === 'resolved').length,
        highSeverity: allBase.filter((a) => a.severity === 'high' && a.status !== 'resolved').length,
      };

      res.json({
        success: true,
        data: {
          items: items.map(serializeAlert),
          counts,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// POST /api/alerts - Create a Teacher Alert (manually or from a PredictionRecord)
alertRoutes.post(
  '/',
  requireRoles('teacher', 'admin'),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      ensureDbReady();

      const rawPredictionId =
        typeof req.body?.predictionId === 'string' ? req.body.predictionId.trim() : '';
      const rawStudentId =
        typeof req.body?.studentId === 'string' ? req.body.studentId.trim() : '';

      let studentId: mongoose.Types.ObjectId | null = null;
      let predictionId: mongoose.Types.ObjectId | null = null;
      let idStudent =
        typeof req.body?.idStudent === 'string' && req.body.idStudent.trim()
          ? req.body.idStudent.trim()
          : null;
      let studentName =
        typeof req.body?.studentName === 'string' ? req.body.studentName.trim() : '';
      let codeModule =
        typeof req.body?.codeModule === 'string' && req.body.codeModule.trim()
          ? req.body.codeModule.trim()
          : 'N/A';
      let codePresentation =
        typeof req.body?.codePresentation === 'string' && req.body.codePresentation.trim()
          ? req.body.codePresentation.trim()
          : 'N/A';
      let probability =
        req.body?.probability !== undefined ? Number(req.body.probability) : 0.4;

      if (rawPredictionId) {
        if (!mongoose.Types.ObjectId.isValid(rawPredictionId)) {
          throw new AppError(400, 'INVALID_ID', 'Invalid predictionId format.');
        }
        const predDoc = await PredictionRecordModel.findById(rawPredictionId).lean();
        if (!predDoc) {
          throw new AppError(404, 'PREDICTION_NOT_FOUND', 'Prediction record not found.');
        }
        predictionId = predDoc._id;
        studentId = predDoc.studentId ?? null;
        idStudent = idStudent || predDoc.idStudent || null;
        studentName =
          studentName ||
          predDoc.studentName ||
          (predDoc.idStudent ? `OULAD Student #${predDoc.idStudent}` : 'OULAD Student');
        codeModule = predDoc.codeModule || codeModule;
        codePresentation = predDoc.codePresentation || codePresentation;
        probability = predDoc.probability;
      }

      if (rawStudentId) {
        if (!mongoose.Types.ObjectId.isValid(rawStudentId)) {
          throw new AppError(400, 'INVALID_ID', 'Invalid studentId format.');
        }
        const studentDoc = await StudentModel.findById(rawStudentId).lean();
        if (!studentDoc) {
          throw new AppError(404, 'STUDENT_NOT_FOUND', 'Student record not found.');
        }
        studentId = studentDoc._id;
        studentName = studentName || studentDoc.name;
        idStudent = idStudent || studentDoc.rollNo;
      }

      if (!studentName && idStudent) {
        studentName = `Student ${idStudent}`;
      }

      if (!studentName || studentName.length < 2) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          'studentName (at least 2 characters) or a valid predictionId/studentId is required.',
        );
      }

      if (!Number.isFinite(probability) || probability < 0 || probability > 1) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          'probability must be a number between 0 and 1.',
        );
      }

      const rawSeverity =
        typeof req.body?.severity === 'string' ? req.body.severity.trim() : '';
      const severity: 'high' | 'medium' = VALID_SEVERITIES.includes(
        rawSeverity as (typeof VALID_SEVERITIES)[number],
      )
        ? (rawSeverity as 'high' | 'medium')
        : probability >= 0.7
          ? 'high'
          : 'medium';

      const defaultTitle = `At-risk intervention needed (${(probability * 100).toFixed(1)}% risk)`;
      const title =
        typeof req.body?.title === 'string' && req.body.title.trim()
          ? req.body.title.trim()
          : defaultTitle;

      if (title.length < 3 || title.length > 180) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          'Alert title must be between 3 and 180 characters.',
        );
      }

      const initialNote =
        typeof req.body?.initialNote === 'string' ? req.body.initialNote.trim() : '';
      const notes =
        initialNote.length >= 2 && req.user
          ? [
              {
                text: initialNote,
                authorId: new mongoose.Types.ObjectId(req.user.id),
                authorName: req.user.name,
                authorRole: req.user.role,
              },
            ]
          : [];

      const created = await TeacherAlertModel.create({
        studentId,
        predictionId,
        idStudent,
        studentName,
        codeModule,
        codePresentation,
        probability,
        severity,
        status: 'open' as const,
        title,
        notes,
        createdBy: new mongoose.Types.ObjectId(req.user!.id),
        createdByName: req.user!.name,
      });

      res.status(201).json({
        success: true,
        data: serializeAlert(created),
      });
    } catch (err) {
      next(err);
    }
  },
);

// PATCH /api/alerts/:id/status - Update alert workflow status (open / in_progress / resolved)
alertRoutes.patch(
  '/:id/status',
  requireRoles('teacher', 'admin'),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      ensureDbReady();
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(400, 'INVALID_ID', 'Invalid alert ID format.');
      }

      const status = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
      if (!VALID_STATUSES.includes(status as (typeof VALID_STATUSES)[number])) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          'Status must be open, in_progress, or resolved.',
        );
      }

      const updateFields: Record<string, unknown> = { status };
      if (status === 'resolved') {
        updateFields.resolvedAt = new Date();
        updateFields.resolvedByName = req.user?.name || 'Faculty';
      } else {
        updateFields.resolvedAt = null;
        updateFields.resolvedByName = null;
      }

      const updated = await TeacherAlertModel.findByIdAndUpdate(
        id,
        { $set: updateFields },
        { new: true, runValidators: true },
      ).lean();

      if (!updated) {
        throw new AppError(404, 'ALERT_NOT_FOUND', 'Teacher alert not found.');
      }

      res.json({
        success: true,
        data: serializeAlert(updated),
      });
    } catch (err) {
      next(err);
    }
  },
);

// POST /api/alerts/:id/notes - Append follow-up note to an alert
alertRoutes.post(
  '/:id/notes',
  requireRoles('teacher', 'admin'),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      ensureDbReady();
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(400, 'INVALID_ID', 'Invalid alert ID format.');
      }

      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      if (text.length < 2 || text.length > 1000) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          'Follow-up note must be between 2 and 1000 characters.',
        );
      }

      const updated = await TeacherAlertModel.findByIdAndUpdate(
        id,
        {
          $push: {
            notes: {
              text,
              authorId: new mongoose.Types.ObjectId(req.user!.id),
              authorName: req.user!.name,
              authorRole: req.user!.role,
              createdAt: new Date(),
            },
          },
        },
        { new: true, runValidators: true },
      ).lean();

      if (!updated) {
        throw new AppError(404, 'ALERT_NOT_FOUND', 'Teacher alert not found.');
      }

      res.status(201).json({
        success: true,
        data: serializeAlert(updated),
      });
    } catch (err) {
      next(err);
    }
  },
);

// DELETE /api/alerts/:id - Delete an alert
alertRoutes.delete(
  '/:id',
  requireRoles('teacher', 'admin'),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      ensureDbReady();
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(400, 'INVALID_ID', 'Invalid alert ID format.');
      }

      const deleted = await TeacherAlertModel.findByIdAndDelete(id).lean();
      if (!deleted) {
        throw new AppError(404, 'ALERT_NOT_FOUND', 'Teacher alert not found.');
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
