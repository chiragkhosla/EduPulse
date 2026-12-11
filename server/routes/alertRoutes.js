import { Router } from "express";
import mongoose from "mongoose";
import {
  requireAuth,
  requireRoles
} from "../middleware/authMiddleware.js";
import { AppError } from "../middleware/errorHandler.js";
import { InterventionModel } from "../models/Intervention.js";
import { getOrCreateMonitoringSettings } from "../models/MonitoringSettings.js";
import { PredictionRecordModel } from "../models/PredictionRecord.js";
import { StudentModel } from "../models/Student.js";
import { TeacherAlertModel } from "../models/TeacherAlert.js";
import {
  buildStudentLinkedRecordsFilter,
  findLinkedStudentsForUser
} from "../utils/studentOwnership.js";
const alertRoutes = Router();
const VALID_STATUSES = ["open", "in_progress", "resolved"];
const VALID_SEVERITIES = ["high", "medium", "low"];
const VALID_CATEGORIES = [
  "high_risk",
  "medium_risk",
  "low_attendance",
  "low_assessment",
  "low_engagement",
  "declining_performance",
  "custom"
];
const VALID_SOURCES = ["model", "rule", "manual"];
function ensureDbReady() {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError(
      503,
      "DATABASE_UNAVAILABLE",
      "Database connection is not ready. Please check MongoDB status."
    );
  }
}
function serializeAlert(doc, linkedInterventions = []) {
  return {
    id: doc._id.toString(),
    studentId: doc.studentId ? doc.studentId.toString() : null,
    predictionId: doc.predictionId ? doc.predictionId.toString() : null,
    idStudent: doc.idStudent ?? null,
    studentName: doc.studentName,
    codeModule: doc.codeModule || "N/A",
    codePresentation: doc.codePresentation || "N/A",
    probability: typeof doc.probability === "number" ? doc.probability : 0.4,
    severity: doc.severity,
    category: doc.category || "custom",
    source: doc.source || "manual",
    status: doc.status,
    title: doc.title,
    notes: (doc.notes || []).map((n) => ({
      id: n._id ? n._id.toString() : "",
      text: n.text,
      authorName: n.authorName,
      authorRole: n.authorRole,
      createdAt: n.createdAt ? new Date(n.createdAt).toISOString() : null
    })),
    linkedInterventions: linkedInterventions.map((inv) => ({
      id: inv._id.toString(),
      title: inv.title,
      category: inv.category,
      status: inv.status,
      deadline: inv.deadline ? new Date(inv.deadline).toISOString() : null,
      improvementStatus: inv.improvementStatus || "pending"
    })),
    createdByName: doc.createdByName,
    resolvedAt: doc.resolvedAt ? new Date(doc.resolvedAt).toISOString() : null,
    resolvedByName: doc.resolvedByName ?? null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null
  };
}
alertRoutes.use(requireAuth);
alertRoutes.get(
  "/",
  async (req, res, next) => {
    try {
      ensureDbReady();
      const settings = await getOrCreateMonitoringSettings();
      let baseFilter = {};
      if (req.user?.role === "student") {
        const linked = await findLinkedStudentsForUser(req.user);
        const ownedFilter = buildStudentLinkedRecordsFilter(linked);
        if (!ownedFilter) {
          res.json({
            success: true,
            data: {
              items: [],
              counts: { total: 0, open: 0, inProgress: 0, resolved: 0, highSeverity: 0 },
              settings
            }
          });
          return;
        }
        baseFilter = ownedFilter;
      }
      const clauses = [baseFilter];
      const status = typeof req.query.status === "string" ? req.query.status.trim() : "";
      const severity = typeof req.query.severity === "string" ? req.query.severity.trim() : "";
      const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
      if (status && status !== "all") {
        if (!VALID_STATUSES.includes(status)) {
          throw new AppError(400, "VALIDATION_ERROR", "Invalid alert status filter.");
        }
        clauses.push({ status });
      }
      if (severity && severity !== "all") {
        if (!VALID_SEVERITIES.includes(severity)) {
          throw new AppError(400, "VALIDATION_ERROR", "Invalid alert severity filter.");
        }
        clauses.push({ severity });
      }
      if (search) {
        const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
        clauses.push({
          $or: [
            { studentName: regex },
            { idStudent: regex },
            { title: regex },
            { codeModule: regex }
          ]
        });
      }
      const queryFilter = clauses.length === 1 ? clauses[0] : { $and: clauses };
      const [items, allBase] = await Promise.all([
        TeacherAlertModel.find(queryFilter).sort({ createdAt: -1 }).limit(100).lean(),
        TeacherAlertModel.find(baseFilter).select("status severity").lean()
      ]);
      const alertIds = items.map((a) => a._id);
      const linkedInvDocs = alertIds.length > 0
        ? await InterventionModel.find({ alertId: { $in: alertIds } })
            .select("_id alertId title category status deadline improvementStatus")
            .sort({ createdAt: -1 })
            .lean()
        : [];
      const invsByAlertId = new Map();
      for (const inv of linkedInvDocs) {
        if (inv.alertId) {
          const aid = inv.alertId.toString();
          const list = invsByAlertId.get(aid) || [];
          list.push(inv);
          invsByAlertId.set(aid, list);
        }
      }
      const counts = {
        total: allBase.length,
        open: allBase.filter((a) => a.status === "open").length,
        inProgress: allBase.filter((a) => a.status === "in_progress").length,
        resolved: allBase.filter((a) => a.status === "resolved").length,
        highSeverity: allBase.filter((a) => a.severity === "high" && a.status !== "resolved").length
      };
      res.json({
        success: true,
        data: {
          items: items.map((doc) => serializeAlert(doc, invsByAlertId.get(doc._id.toString()) || [])),
          counts,
          settings
        }
      });
    } catch (err) {
      next(err);
    }
  }
);
alertRoutes.post(
  "/",
  requireRoles("teacher", "admin"),
  async (req, res, next) => {
    try {
      ensureDbReady();
      const rawPredictionId = typeof req.body?.predictionId === "string" ? req.body.predictionId.trim() : "";
      const rawStudentId = typeof req.body?.studentId === "string" ? req.body.studentId.trim() : "";
      let studentId = null;
      let predictionId = null;
      let idStudent = typeof req.body?.idStudent === "string" && req.body.idStudent.trim() ? req.body.idStudent.trim() : null;
      let studentName = typeof req.body?.studentName === "string" ? req.body.studentName.trim() : "";
      let codeModule = typeof req.body?.codeModule === "string" && req.body.codeModule.trim() ? req.body.codeModule.trim() : "N/A";
      let codePresentation = typeof req.body?.codePresentation === "string" && req.body.codePresentation.trim() ? req.body.codePresentation.trim() : "N/A";
      let probability = req.body?.probability !== void 0 ? Number(req.body.probability) : 0.4;
      if (rawPredictionId) {
        if (!mongoose.Types.ObjectId.isValid(rawPredictionId)) {
          throw new AppError(400, "INVALID_ID", "Invalid predictionId format.");
        }
        const predDoc = await PredictionRecordModel.findById(rawPredictionId).lean();
        if (!predDoc) {
          throw new AppError(404, "PREDICTION_NOT_FOUND", "Prediction record not found.");
        }
        predictionId = predDoc._id;
        studentId = predDoc.studentId ?? null;
        idStudent = idStudent || predDoc.idStudent || null;
        studentName = studentName || predDoc.studentName || (predDoc.idStudent ? `OULAD Student #${predDoc.idStudent}` : "OULAD Student");
        codeModule = predDoc.codeModule || codeModule;
        codePresentation = predDoc.codePresentation || codePresentation;
        probability = predDoc.probability;
      }
      if (rawStudentId) {
        if (!mongoose.Types.ObjectId.isValid(rawStudentId)) {
          throw new AppError(400, "INVALID_ID", "Invalid studentId format.");
        }
        const studentDoc = await StudentModel.findById(rawStudentId).lean();
        if (!studentDoc) {
          throw new AppError(404, "STUDENT_NOT_FOUND", "Student record not found.");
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
          "VALIDATION_ERROR",
          "studentName (at least 2 characters) or a valid predictionId/studentId is required."
        );
      }
      if (!Number.isFinite(probability) || probability < 0 || probability > 1) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          "probability must be a number between 0 and 1."
        );
      }
      const settings = await getOrCreateMonitoringSettings();
      const highCutoff = (settings?.highRiskMin ?? 70) / 100;
      const rawSeverity = typeof req.body?.severity === "string" ? req.body.severity.trim() : "";
      const severity = VALID_SEVERITIES.includes(
        rawSeverity
      ) ? rawSeverity : probability >= highCutoff ? "high" : "medium";
      const rawCategory = typeof req.body?.category === "string" ? req.body.category.trim() : "";
      const category = VALID_CATEGORIES.includes(
        rawCategory
      ) ? rawCategory : predictionId ? probability >= highCutoff ? "high_risk" : "medium_risk" : "custom";
      const rawSource = typeof req.body?.source === "string" ? req.body.source.trim() : "";
      const source = VALID_SOURCES.includes(rawSource) ? rawSource : predictionId ? "model" : "manual";
      const defaultTitle = `At-risk intervention needed (${(probability * 100).toFixed(1)}% risk)`;
      const title = typeof req.body?.title === "string" && req.body.title.trim() ? req.body.title.trim() : defaultTitle;
      if (title.length < 3 || title.length > 180) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          "Alert title must be between 3 and 180 characters."
        );
      }
      const initialNote = typeof req.body?.initialNote === "string" ? req.body.initialNote.trim() : "";
      const notes = initialNote.length >= 2 && req.user ? [
        {
          text: initialNote,
          authorId: new mongoose.Types.ObjectId(req.user.id),
          authorName: req.user.name,
          authorRole: req.user.role
        }
      ] : [];
      const created = await TeacherAlertModel.create({
        studentId,
        predictionId,
        idStudent,
        studentName,
        codeModule,
        codePresentation,
        probability,
        severity,
        category,
        source,
        status: "open",
        title,
        notes,
        createdBy: new mongoose.Types.ObjectId(req.user.id),
        createdByName: req.user.name
      });
      res.status(201).json({
        success: true,
        data: serializeAlert(created)
      });
    } catch (err) {
      next(err);
    }
  }
);
alertRoutes.patch(
  "/:id/status",
  requireRoles("teacher", "admin"),
  async (req, res, next) => {
    try {
      ensureDbReady();
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(400, "INVALID_ID", "Invalid alert ID format.");
      }
      const status = typeof req.body?.status === "string" ? req.body.status.trim() : "";
      if (!VALID_STATUSES.includes(status)) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          "Status must be open, in_progress, or resolved."
        );
      }
      const updateFields = { status };
      if (status === "resolved") {
        updateFields.resolvedAt = new Date();
        updateFields.resolvedByName = req.user?.name || "Faculty";
      } else {
        updateFields.resolvedAt = null;
        updateFields.resolvedByName = null;
      }
      const updated = await TeacherAlertModel.findByIdAndUpdate(
        id,
        { $set: updateFields },
        { new: true, runValidators: true }
      ).lean();
      if (!updated) {
        throw new AppError(404, "ALERT_NOT_FOUND", "Teacher alert not found.");
      }
      res.json({
        success: true,
        data: serializeAlert(updated)
      });
    } catch (err) {
      next(err);
    }
  }
);
alertRoutes.post(
  "/:id/notes",
  requireRoles("teacher", "admin"),
  async (req, res, next) => {
    try {
      ensureDbReady();
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(400, "INVALID_ID", "Invalid alert ID format.");
      }
      const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
      if (text.length < 2 || text.length > 1e3) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          "Follow-up note must be between 2 and 1000 characters."
        );
      }
      const updated = await TeacherAlertModel.findByIdAndUpdate(
        id,
        {
          $push: {
            notes: {
              text,
              authorId: new mongoose.Types.ObjectId(req.user.id),
              authorName: req.user.name,
              authorRole: req.user.role,
              createdAt: new Date()
            }
          }
        },
        { new: true, runValidators: true }
      ).lean();
      if (!updated) {
        throw new AppError(404, "ALERT_NOT_FOUND", "Teacher alert not found.");
      }
      res.status(201).json({
        success: true,
        data: serializeAlert(updated)
      });
    } catch (err) {
      next(err);
    }
  }
);
alertRoutes.delete(
  "/:id",
  requireRoles("teacher", "admin"),
  async (req, res, next) => {
    try {
      ensureDbReady();
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(400, "INVALID_ID", "Invalid alert ID format.");
      }
      const deleted = await TeacherAlertModel.findByIdAndDelete(id).lean();
      if (!deleted) {
        throw new AppError(404, "ALERT_NOT_FOUND", "Teacher alert not found.");
      }
      await InterventionModel.updateMany({ alertId: deleted._id }, { $set: { alertId: null } });
      res.json({
        success: true,
        data: {
          id: deleted._id.toString(),
          deleted: true
        }
      });
    } catch (err) {
      next(err);
    }
  }
);
export {
  alertRoutes
};
