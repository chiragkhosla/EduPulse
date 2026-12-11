import { Router } from "express";
import mongoose from "mongoose";
import {
  requireAuth,
  requireRoles
} from "../middleware/authMiddleware.js";
import { AppError } from "../middleware/errorHandler.js";
import { InterventionModel } from "../models/Intervention.js";
import { PredictionRecordModel } from "../models/PredictionRecord.js";
import { StudentModel } from "../models/Student.js";
import { TeacherAlertModel } from "../models/TeacherAlert.js";
import {
  buildStudentLinkedRecordsFilter,
  findLinkedStudentsForUser
} from "../utils/studentOwnership.js";
const interventionRoutes = Router();
const VALID_STATUSES = ["pending", "in_progress", "completed"];
const VALID_CATEGORIES = [
  "assessment",
  "attendance",
  "engagement",
  "study_plan",
  "counseling",
  "other"
];
const VALID_IMPROVEMENT = ["pending", "improved", "no_change", "declined"];
function ensureDbReady() {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError(
      503,
      "DATABASE_UNAVAILABLE",
      "Database connection is not ready. Please check MongoDB status."
    );
  }
}
function parseOptionalDate(val) {
  if (val === null || val === void 0 || val === "") return null;
  const d = new Date(String(val));
  if (Number.isNaN(d.getTime())) {
    throw new AppError(400, "VALIDATION_ERROR", "Invalid date format provided.");
  }
  return d;
}
function parseOptionalNumber(val, min, max) {
  if (val === null || val === void 0 || val === "") return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num < min || max !== void 0 && num > max) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      max !== void 0 ? `Metric value must be between ${min} and ${max}.` : `Metric value must be at least ${min}.`
    );
  }
  return num;
}
function serializeIntervention(doc) {
  return {
    id: doc._id.toString(),
    studentId: doc.studentId ? doc.studentId.toString() : null,
    alertId: doc.alertId ? doc.alertId.toString() : null,
    idStudent: doc.idStudent ?? null,
    studentName: doc.studentName,
    title: doc.title,
    description: doc.description || "",
    category: doc.category,
    status: doc.status,
    deadline: doc.deadline ? new Date(doc.deadline).toISOString() : null,
    followUpDate: doc.followUpDate ? new Date(doc.followUpDate).toISOString() : null,
    completedAt: doc.completedAt ? new Date(doc.completedAt).toISOString() : null,
    baselineMetrics: {
      riskProbability: doc.baselineMetrics?.riskProbability ?? null,
      avgScore: doc.baselineMetrics?.avgScore ?? null,
      attendancePct: doc.baselineMetrics?.attendancePct ?? null,
      totalClicks: doc.baselineMetrics?.totalClicks ?? null,
      recordedAt: doc.baselineMetrics?.recordedAt ? new Date(doc.baselineMetrics.recordedAt).toISOString() : null
    },
    outcomeMetrics: {
      riskProbability: doc.outcomeMetrics?.riskProbability ?? null,
      avgScore: doc.outcomeMetrics?.avgScore ?? null,
      attendancePct: doc.outcomeMetrics?.attendancePct ?? null,
      totalClicks: doc.outcomeMetrics?.totalClicks ?? null,
      recordedAt: doc.outcomeMetrics?.recordedAt ? new Date(doc.outcomeMetrics.recordedAt).toISOString() : null
    },
    improvementStatus: doc.improvementStatus || "pending",
    outcomeNotes: doc.outcomeNotes || "",
    assignedByName: doc.assignedByName,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null
  };
}
interventionRoutes.use(requireAuth);
interventionRoutes.get(
  "/",
  async (req, res, next) => {
    try {
      ensureDbReady();
      let baseFilter = {};
      if (req.user?.role === "student") {
        const linked = await findLinkedStudentsForUser(req.user);
        const ownedFilter = buildStudentLinkedRecordsFilter(linked);
        if (!ownedFilter) {
          res.json({
            success: true,
            data: {
              items: [],
              counts: { total: 0, pending: 0, inProgress: 0, completed: 0, improved: 0, overdue: 0 }
            }
          });
          return;
        }
        baseFilter = ownedFilter;
      }
      const clauses = [baseFilter];
      const status = typeof req.query.status === "string" ? req.query.status.trim() : "";
      const category = typeof req.query.category === "string" ? req.query.category.trim() : "";
      const studentId = typeof req.query.studentId === "string" ? req.query.studentId.trim() : "";
      const alertId = typeof req.query.alertId === "string" ? req.query.alertId.trim() : "";
      const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
      if (status && status !== "all") {
        if (!VALID_STATUSES.includes(status)) {
          throw new AppError(400, "VALIDATION_ERROR", "Invalid intervention status filter.");
        }
        clauses.push({ status });
      }
      if (category && category !== "all") {
        if (!VALID_CATEGORIES.includes(category)) {
          throw new AppError(400, "VALIDATION_ERROR", "Invalid intervention category filter.");
        }
        clauses.push({ category });
      }
      if (studentId && req.user?.role !== "student") {
        if (!mongoose.Types.ObjectId.isValid(studentId)) {
          throw new AppError(400, "INVALID_ID", "Invalid studentId filter.");
        }
        clauses.push({ studentId: new mongoose.Types.ObjectId(studentId) });
      }
      if (alertId) {
        if (!mongoose.Types.ObjectId.isValid(alertId)) {
          throw new AppError(400, "INVALID_ID", "Invalid alertId filter.");
        }
        clauses.push({ alertId: new mongoose.Types.ObjectId(alertId) });
      }
      if (search) {
        const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
        clauses.push({
          $or: [
            { studentName: regex },
            { title: regex },
            { description: regex },
            { idStudent: regex }
          ]
        });
      }
      const queryFilter = clauses.length === 1 ? clauses[0] : { $and: clauses };
      const [items, allBase] = await Promise.all([
        InterventionModel.find(queryFilter).sort({ createdAt: -1 }).limit(150).lean(),
        InterventionModel.find(baseFilter).select("status improvementStatus deadline").lean()
      ]);
      const now = Date.now();
      const counts = {
        total: allBase.length,
        pending: allBase.filter((i) => i.status === "pending").length,
        inProgress: allBase.filter((i) => i.status === "in_progress").length,
        completed: allBase.filter((i) => i.status === "completed").length,
        improved: allBase.filter((i) => i.improvementStatus === "improved").length,
        overdue: allBase.filter(
          (i) => i.status !== "completed" && i.deadline && new Date(i.deadline).getTime() < now
        ).length
      };
      res.json({
        success: true,
        data: {
          items: items.map(serializeIntervention),
          counts
        }
      });
    } catch (err) {
      next(err);
    }
  }
);
interventionRoutes.post(
  "/",
  requireRoles("teacher", "admin"),
  async (req, res, next) => {
    try {
      ensureDbReady();
      const body = req.body || {};
      const rawStudentId = typeof body.studentId === "string" ? body.studentId.trim() : "";
      const rawAlertId = typeof body.alertId === "string" ? body.alertId.trim() : "";
      let studentId = null;
      let alertId = null;
      let linkedAlertDoc = null;
      let studentName = typeof body.studentName === "string" ? body.studentName.trim() : "";
      let idStudent = typeof body.idStudent === "string" && body.idStudent.trim() ? body.idStudent.trim() : null;
      let baselineRisk = null;
      let baselineScore = null;
      let baselineAttendance = null;
      let baselineClicks = null;
      if (rawAlertId) {
        if (!mongoose.Types.ObjectId.isValid(rawAlertId)) {
          throw new AppError(400, "INVALID_ID", "Invalid alertId format.");
        }
        linkedAlertDoc = await TeacherAlertModel.findById(rawAlertId).lean();
        if (!linkedAlertDoc) {
          throw new AppError(404, "ALERT_NOT_FOUND", "Referenced teacher alert not found.");
        }
        alertId = linkedAlertDoc._id;
        if (!rawStudentId && linkedAlertDoc.studentId) {
          studentId = linkedAlertDoc.studentId;
        }
        studentName = studentName || linkedAlertDoc.studentName;
        idStudent = idStudent || linkedAlertDoc.idStudent || null;
        if (typeof linkedAlertDoc.probability === "number") {
          baselineRisk = linkedAlertDoc.probability;
        }
      }
      const effectiveStudentId = rawStudentId || (studentId ? studentId.toString() : "");
      if (effectiveStudentId) {
        if (!mongoose.Types.ObjectId.isValid(effectiveStudentId)) {
          throw new AppError(400, "INVALID_ID", "Invalid studentId format.");
        }
        const studentDoc = await StudentModel.findById(effectiveStudentId).lean();
        if (!studentDoc) {
          throw new AppError(404, "STUDENT_NOT_FOUND", "Student record not found.");
        }
        studentId = studentDoc._id;
        studentName = studentName || studentDoc.name;
        idStudent = idStudent || studentDoc.ouladId || studentDoc.rollNo;
        if (typeof studentDoc.attendancePercentage === "number") {
          baselineAttendance = studentDoc.attendancePercentage;
        }
        const predOr = [{ studentId: studentDoc._id }];
        if (studentDoc.ouladId) predOr.push({ idStudent: studentDoc.ouladId });
        if (studentDoc.rollNo) predOr.push({ idStudent: studentDoc.rollNo });
        const latestPred = await PredictionRecordModel.findOne({ $or: predOr }).sort({ createdAt: -1 }).lean();
        if (latestPred) {
          baselineRisk = latestPred.probability;
          baselineScore = latestPred.avgScore ?? null;
          baselineClicks = latestPred.totalClicks ?? null;
        }
      }
      if (!studentName || studentName.length < 2) {
        throw new AppError(400, "VALIDATION_ERROR", "Student name or valid studentId is required.");
      }
      const title = typeof body.title === "string" ? body.title.trim() : "";
      if (title.length < 3 || title.length > 180) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          "Intervention title must be between 3 and 180 characters."
        );
      }
      const description = typeof body.description === "string" ? body.description.trim() : "";
      const rawCategory = typeof body.category === "string" ? body.category.trim() : "assessment";
      const category = VALID_CATEGORIES.includes(
        rawCategory
      ) ? rawCategory : "assessment";
      const deadline = parseOptionalDate(body.deadline);
      const followUpDate = parseOptionalDate(body.followUpDate);
      const rawBase = typeof body.baselineMetrics === "object" && body.baselineMetrics !== null ? body.baselineMetrics : {};
      if (rawBase.riskProbability !== void 0) {
        baselineRisk = parseOptionalNumber(rawBase.riskProbability, 0, 1);
      }
      if (rawBase.avgScore !== void 0) {
        baselineScore = parseOptionalNumber(rawBase.avgScore, 0, 100);
      }
      if (rawBase.attendancePct !== void 0) {
        baselineAttendance = parseOptionalNumber(rawBase.attendancePct, 0, 100);
      }
      if (rawBase.totalClicks !== void 0) {
        baselineClicks = parseOptionalNumber(rawBase.totalClicks, 0);
      }
      const created = await InterventionModel.create({
        studentId,
        alertId,
        idStudent,
        studentName,
        title,
        description,
        category,
        status: "pending",
        deadline,
        followUpDate,
        baselineMetrics: {
          riskProbability: baselineRisk,
          avgScore: baselineScore,
          attendancePct: baselineAttendance,
          totalClicks: baselineClicks,
          recordedAt: new Date()
        },
        assignedBy: new mongoose.Types.ObjectId(req.user.id),
        assignedByName: req.user.name
      });
      if (linkedAlertDoc && linkedAlertDoc.status === "open") {
        await TeacherAlertModel.findByIdAndUpdate(linkedAlertDoc._id, {
          $set: { status: "in_progress" }
        });
      }
      res.status(201).json({
        success: true,
        data: serializeIntervention(created)
      });
    } catch (err) {
      next(err);
    }
  }
);
interventionRoutes.put(
  "/:id",
  requireRoles("teacher", "admin"),
  async (req, res, next) => {
    try {
      ensureDbReady();
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(400, "INVALID_ID", "Invalid intervention ID format.");
      }
      const existing = await InterventionModel.findById(id).lean();
      if (!existing) {
        throw new AppError(404, "INTERVENTION_NOT_FOUND", "Intervention record not found.");
      }
      const body = req.body || {};
      const updates = {};
      if (body.title !== void 0) {
        const title = typeof body.title === "string" ? body.title.trim() : "";
        if (title.length < 3 || title.length > 180) {
          throw new AppError(400, "VALIDATION_ERROR", "Title must be between 3 and 180 characters.");
        }
        updates.title = title;
      }
      if (body.description !== void 0) {
        updates.description = typeof body.description === "string" ? body.description.trim() : "";
      }
      if (body.category !== void 0) {
        const cat = typeof body.category === "string" ? body.category.trim() : "";
        if (!VALID_CATEGORIES.includes(cat)) {
          throw new AppError(400, "VALIDATION_ERROR", "Invalid intervention category.");
        }
        updates.category = cat;
      }
      if (body.status !== void 0) {
        const st = typeof body.status === "string" ? body.status.trim() : "";
        if (!VALID_STATUSES.includes(st)) {
          throw new AppError(400, "VALIDATION_ERROR", "Status must be pending, in_progress, or completed.");
        }
        updates.status = st;
        updates.completedAt = st === "completed" ? existing.completedAt || new Date() : null;
      }
      if (body.deadline !== void 0) {
        updates.deadline = parseOptionalDate(body.deadline);
      }
      if (body.followUpDate !== void 0) {
        updates.followUpDate = parseOptionalDate(body.followUpDate);
      }
      if (body.outcomeNotes !== void 0) {
        const notes = typeof body.outcomeNotes === "string" ? body.outcomeNotes.trim() : "";
        if (notes.length > 1e3) {
          throw new AppError(400, "VALIDATION_ERROR", "Outcome notes cannot exceed 1000 characters.");
        }
        updates.outcomeNotes = notes;
      }
      let outcomeObj = existing.outcomeMetrics ? { ...existing.outcomeMetrics } : {
        riskProbability: null,
        avgScore: null,
        attendancePct: null,
        totalClicks: null,
        recordedAt: null
      };
      if (typeof body.outcomeMetrics === "object" && body.outcomeMetrics !== null) {
        const om = body.outcomeMetrics;
        if (om.riskProbability !== void 0) {
          outcomeObj.riskProbability = parseOptionalNumber(om.riskProbability, 0, 1);
        }
        if (om.avgScore !== void 0) {
          outcomeObj.avgScore = parseOptionalNumber(om.avgScore, 0, 100);
        }
        if (om.attendancePct !== void 0) {
          outcomeObj.attendancePct = parseOptionalNumber(om.attendancePct, 0, 100);
        }
        if (om.totalClicks !== void 0) {
          outcomeObj.totalClicks = parseOptionalNumber(om.totalClicks, 0);
        }
        outcomeObj.recordedAt = new Date();
        updates.outcomeMetrics = outcomeObj;
      }
      if (body.improvementStatus !== void 0) {
        const imp = typeof body.improvementStatus === "string" ? body.improvementStatus.trim() : "";
        if (!VALID_IMPROVEMENT.includes(imp)) {
          throw new AppError(
            400,
            "VALIDATION_ERROR",
            "improvementStatus must be pending, improved, no_change, or declined."
          );
        }
        updates.improvementStatus = imp;
      } else if (updates.outcomeMetrics) {
        const baseRisk = existing.baselineMetrics?.riskProbability;
        const afterRisk = outcomeObj.riskProbability;
        const baseScore = existing.baselineMetrics?.avgScore;
        const afterScore = outcomeObj.avgScore;
        if (typeof baseRisk === "number" && typeof afterRisk === "number") {
          if (afterRisk <= baseRisk - 0.05) updates.improvementStatus = "improved";
          else if (afterRisk >= baseRisk + 0.05) updates.improvementStatus = "declined";
          else updates.improvementStatus = "no_change";
        } else if (typeof baseScore === "number" && typeof afterScore === "number") {
          if (afterScore >= baseScore + 5) updates.improvementStatus = "improved";
          else if (afterScore <= baseScore - 5) updates.improvementStatus = "declined";
          else updates.improvementStatus = "no_change";
        }
      }
      const updated = await InterventionModel.findByIdAndUpdate(
        id,
        { $set: updates },
        { new: true, runValidators: true }
      ).lean();
      res.json({
        success: true,
        data: serializeIntervention(updated)
      });
    } catch (err) {
      next(err);
    }
  }
);
interventionRoutes.delete(
  "/:id",
  requireRoles("teacher", "admin"),
  async (req, res, next) => {
    try {
      ensureDbReady();
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(400, "INVALID_ID", "Invalid intervention ID format.");
      }
      const deleted = await InterventionModel.findByIdAndDelete(id).lean();
      if (!deleted) {
        throw new AppError(404, "INTERVENTION_NOT_FOUND", "Intervention record not found.");
      }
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
  interventionRoutes,
  serializeIntervention
};
