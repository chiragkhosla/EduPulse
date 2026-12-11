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
import { UserModel } from "../models/User.js";
import { analyzeStudentPerformance, classifyRisk } from "../utils/studentAnalyzer.js";
import { findLinkedStudentsForUser, studentMatchesUser } from "../utils/studentOwnership.js";
import { serializeIntervention } from "./interventionRoutes.js";
const studentRoutes = Router();
const VALID_STATUSES = ["Active", "Probation Review"];
const VALID_MONITORING_STATUSES = [
  "auto",
  "normal",
  "watch",
  "high_priority",
  "intervening",
  "resolved"
];
const VALID_NOTE_CATEGORIES = ["remark", "academic", "attendance", "behavior", "counseling"];
const VALID_TARGET_METRICS = [
  "assessment_score",
  "attendance",
  "engagement_clicks",
  "submissions",
  "custom"
];
const VALID_OVERRIDE_STATUSES = ["accepted", "modified", "dismissed"];
function ensureDbReady() {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError(
      503,
      "DATABASE_UNAVAILABLE",
      "Database connection is not ready. Please check MongoDB status."
    );
  }
}
function serializeStudent(doc, options) {
  const includePrivate = options?.includePrivateNotes !== false;
  const notes = (doc.teacherNotes || []).filter((n) => includePrivate || !n.isPrivate).map((n) => ({
    id: n._id ? n._id.toString() : "",
    text: n.text,
    isPrivate: Boolean(n.isPrivate),
    category: n.category || "remark",
    authorName: n.authorName,
    authorRole: n.authorRole,
    createdAt: n.createdAt ? new Date(n.createdAt).toISOString() : null
  }));
  const targets = (doc.improvementTargets || []).map((t) => ({
    id: t._id ? t._id.toString() : "",
    title: t.title,
    metric: t.metric || "assessment_score",
    targetValue: typeof t.targetValue === "number" ? t.targetValue : null,
    currentValue: typeof t.currentValue === "number" ? t.currentValue : null,
    unit: t.unit || "%",
    deadline: t.deadline ? new Date(t.deadline).toISOString() : null,
    achieved: Boolean(t.achieved),
    createdByName: t.createdByName || "Faculty",
    createdAt: t.createdAt ? new Date(t.createdAt).toISOString() : null
  }));
  return {
    id: doc._id.toString(),
    userId: doc.userId ? doc.userId.toString() : null,
    ouladId: doc.ouladId ?? null,
    rollNo: doc.rollNo,
    name: doc.name,
    email: doc.email,
    department: doc.department,
    semester: doc.semester,
    section: doc.section,
    advisorName: doc.advisorName,
    enrollmentStatus: doc.enrollmentStatus,
    attendancePercentage: typeof doc.attendancePercentage === "number" ? doc.attendancePercentage : null,
    isPriority: Boolean(doc.isPriority),
    isMonitored: Boolean(doc.isMonitored),
    monitoringStatus: doc.monitoringStatus || "auto",
    monitoringStatusReason: doc.monitoringStatusReason || "",
    monitoringStatusUpdatedBy: doc.monitoringStatusUpdatedBy ?? null,
    monitoringStatusUpdatedAt: doc.monitoringStatusUpdatedAt ? new Date(doc.monitoringStatusUpdatedAt).toISOString() : null,
    teacherNotes: notes,
    improvementTargets: targets,
    recommendationOverrides: (doc.recommendationOverrides || []).map((o) => ({
      recommendationKey: o.recommendationKey,
      status: o.status,
      customAction: o.customAction || "",
      reason: o.reason || "",
      updatedByName: o.updatedByName || "Faculty",
      updatedAt: o.updatedAt ? new Date(o.updatedAt).toISOString() : null
    })),
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null
  };
}
function validateStudentInput(body, isPartial = false) {
  const errors = [];
  const payload = {};
  if (!isPartial || body.rollNo !== void 0) {
    const rollNo = typeof body.rollNo === "string" ? body.rollNo.trim().toUpperCase() : "";
    if (rollNo.length < 3 || rollNo.length > 32) {
      errors.push({
        field: "rollNo",
        message: "Roll number must be between 3 and 32 characters."
      });
    } else {
      payload.rollNo = rollNo;
    }
  }
  if (!isPartial || body.name !== void 0) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (name.length < 2 || name.length > 100) {
      errors.push({
        field: "name",
        message: "Student name must be between 2 and 100 characters."
      });
    } else {
      payload.name = name;
    }
  }
  if (!isPartial || body.email !== void 0) {
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.push({
        field: "email",
        message: "A valid student email address is required."
      });
    } else {
      payload.email = email;
    }
  }
  if (!isPartial || body.department !== void 0) {
    const department = typeof body.department === "string" && body.department.trim() ? body.department.trim() : isPartial ? "" : "B.E. CSE";
    if (!department || department.length > 100) {
      errors.push({
        field: "department",
        message: "Department must be between 1 and 100 characters."
      });
    } else {
      payload.department = department;
    }
  }
  if (!isPartial || body.semester !== void 0) {
    const semester = Number(body.semester);
    if (!Number.isInteger(semester) || semester < 1 || semester > 8) {
      errors.push({
        field: "semester",
        message: "Semester must be an integer between 1 and 8."
      });
    } else {
      payload.semester = semester;
    }
  }
  if (!isPartial || body.section !== void 0) {
    const section = typeof body.section === "string" && body.section.trim() ? body.section.trim().toUpperCase() : isPartial ? "" : "A";
    if (!section || section.length > 4) {
      errors.push({
        field: "section",
        message: "Section must be between 1 and 4 characters."
      });
    } else {
      payload.section = section;
    }
  }
  if (!isPartial || body.advisorName !== void 0) {
    const advisorName = typeof body.advisorName === "string" ? body.advisorName.trim() : "";
    if (advisorName.length < 2 || advisorName.length > 100) {
      errors.push({
        field: "advisorName",
        message: "Faculty advisor name must be between 2 and 100 characters."
      });
    } else {
      payload.advisorName = advisorName;
    }
  }
  if (body.enrollmentStatus !== void 0) {
    const status = typeof body.enrollmentStatus === "string" ? body.enrollmentStatus.trim() : "";
    if (!VALID_STATUSES.includes(status)) {
      errors.push({
        field: "enrollmentStatus",
        message: "Enrollment status must be Active or Probation Review."
      });
    } else {
      payload.enrollmentStatus = status;
    }
  } else if (!isPartial) {
    payload.enrollmentStatus = "Active";
  }
  if (body.ouladId !== void 0) {
    if (body.ouladId === null || body.ouladId === "") {
      payload.ouladId = null;
    } else if (typeof body.ouladId === "string" && body.ouladId.trim().length <= 32) {
      payload.ouladId = body.ouladId.trim();
    } else {
      errors.push({
        field: "ouladId",
        message: "OULAD Student ID cannot exceed 32 characters."
      });
    }
  }
  if (body.attendancePercentage !== void 0) {
    if (body.attendancePercentage === null || body.attendancePercentage === "") {
      payload.attendancePercentage = null;
    } else {
      const att = Number(body.attendancePercentage);
      if (!Number.isFinite(att) || att < 0 || att > 100) {
        errors.push({
          field: "attendancePercentage",
          message: "Attendance percentage must be between 0 and 100."
        });
      } else {
        payload.attendancePercentage = Math.round(att * 10) / 10;
      }
    }
  }
  if (body.userId !== void 0) {
    if (body.userId === null || body.userId === "") {
      payload.userId = null;
    } else if (typeof body.userId === "string" && mongoose.Types.ObjectId.isValid(body.userId.trim())) {
      payload.userId = new mongoose.Types.ObjectId(body.userId.trim());
    } else {
      errors.push({
        field: "userId",
        message: "userId must be a valid User ObjectId."
      });
    }
  }
  if (errors.length > 0) {
    throw new AppError(400, "VALIDATION_ERROR", errors[0].message, errors);
  }
  return payload;
}
studentRoutes.use(requireAuth);
studentRoutes.get(
  "/",
  async (req, res, next) => {
    try {
      ensureDbReady();
      const filter = {};
      const isStudent = req.user?.role === "student";
      const riskCategoryFilter = typeof req.query.riskCategory === "string" ? req.query.riskCategory.trim().toLowerCase() : "";
      let students = [];
      if (isStudent) {
        const linked = await findLinkedStudentsForUser(req.user);
        students = linked.students;
      } else {
        const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
        const status = typeof req.query.status === "string" ? req.query.status.trim() : "";
        const semester = typeof req.query.semester === "string" ? req.query.semester.trim() : "";
        const priority = typeof req.query.priority === "string" ? req.query.priority.trim() : "";
        const monitored = typeof req.query.monitored === "string" ? req.query.monitored.trim() : "";
        if (search) {
          const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
          filter.$or = [{ name: regex }, { rollNo: regex }, { email: regex }, { ouladId: regex }];
        }
        if (status && status !== "All") {
          if (!VALID_STATUSES.includes(status)) {
            throw new AppError(400, "VALIDATION_ERROR", "Invalid status query filter.");
          }
          filter.enrollmentStatus = status;
        }
        if (semester && semester !== "All") {
          const semNum = Number(semester);
          if (!Number.isInteger(semNum) || semNum < 1 || semNum > 8) {
            throw new AppError(
              400,
              "VALIDATION_ERROR",
              "Semester filter must be an integer between 1 and 8."
            );
          }
          filter.semester = semNum;
        }
        if (priority === "true") filter.isPriority = true;
        if (monitored === "true") filter.isMonitored = true;
        students = await StudentModel.find(filter).sort({ isPriority: -1, createdAt: -1 }).lean();
      }
      const [settings, latestPreds] = await Promise.all([
        getOrCreateMonitoringSettings(),
        students.length > 0
          ? PredictionRecordModel.find({})
              .select("studentId idStudent probability codeModule codePresentation avgScore createdAt")
              .sort({ createdAt: -1 })
              .lean()
          : Promise.resolve([])
      ]);
      const latestByStudentId = new Map();
      const latestByExternal = new Map();
      for (const p of latestPreds) {
        if (p.studentId) {
          const sid = p.studentId.toString();
          if (!latestByStudentId.has(sid)) latestByStudentId.set(sid, p);
        }
        if (p.idStudent) {
          const key = p.idStudent.trim().toUpperCase();
          if (!latestByExternal.has(key)) latestByExternal.set(key, p);
        }
      }
      let serialized = students.map((s) => {
        const sid = s._id.toString();
        const candidates = [
          latestByStudentId.get(sid),
          s.ouladId ? latestByExternal.get(s.ouladId.trim().toUpperCase()) : null,
          s.rollNo ? latestByExternal.get(s.rollNo.trim().toUpperCase()) : null
        ].filter(Boolean);
        candidates.sort((a, b) => {
          const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return tb - ta;
        });
        const latest = candidates[0] || null;
        const riskInfo = classifyRisk(latest?.probability, settings);
        return {
          ...serializeStudent(s, { includePrivateNotes: !isStudent }),
          riskSummary: {
            currentRiskPct: riskInfo.probabilityPct,
            riskCategory: riskInfo.category,
            riskCategoryLabel: riskInfo.label,
            latestModule: latest?.codeModule ?? null,
            latestPresentation: latest?.codePresentation ?? null,
            latestAssessedAt: latest?.createdAt ? new Date(latest.createdAt).toISOString() : null,
            avgScore: typeof latest?.avgScore === "number" ? latest.avgScore : null
          }
        };
      });
      if (riskCategoryFilter && riskCategoryFilter !== "all" && ["high", "medium", "low", "unassessed"].includes(riskCategoryFilter)) {
        serialized = serialized.filter((st) => st.riskSummary.riskCategory === riskCategoryFilter);
      }
      res.json({
        success: true,
        data: serialized
      });
    } catch (err) {
      next(err);
    }
  }
);
studentRoutes.get(
  "/:id/profile",
  async (req, res, next) => {
    try {
      ensureDbReady();
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(400, "INVALID_ID", "Invalid student ID format.");
      }
      const student = await StudentModel.findById(id).lean();
      if (!student) {
        throw new AppError(404, "STUDENT_NOT_FOUND", "Student record not found.");
      }
      const isStudent = req.user?.role === "student";
      if (isStudent && !studentMatchesUser(student, req.user)) {
        throw new AppError(
          403,
          "FORBIDDEN",
          "Students are only permitted to access their own linked profile."
        );
      }
      const predOr = [{ studentId: student._id }];
      if (student.ouladId) predOr.push({ idStudent: student.ouladId });
      predOr.push({ idStudent: student.rollNo });
      const alertOr = [{ studentId: student._id }];
      if (student.ouladId) alertOr.push({ idStudent: student.ouladId });
      const [settings, predictionsAsc, alerts, interventions] = await Promise.all([
        getOrCreateMonitoringSettings(),
        PredictionRecordModel.find({ $or: predOr }).sort({ createdAt: 1 }).lean(),
        TeacherAlertModel.find({ $or: alertOr }).sort({ createdAt: -1 }).limit(30).lean(),
        InterventionModel.find({ $or: alertOr }).sort({ createdAt: -1 }).limit(30).lean()
      ]);
      const analysis = analyzeStudentPerformance(student, predictionsAsc, settings);
      res.json({
        success: true,
        data: {
          student: serializeStudent(student, { includePrivateNotes: !isStudent }),
          settings,
          analysis,
          predictions: predictionsAsc.slice().reverse().map((p) => ({
            id: p._id.toString(),
            source: p.source,
            codeModule: p.codeModule,
            codePresentation: p.codePresentation,
            totalClicks: p.totalClicks ?? 0,
            avgScore: p.avgScore ?? 0,
            prediction: p.prediction,
            atRisk: p.atRisk,
            probability: p.probability,
            threshold: p.threshold,
            modelVersion: p.modelVersion,
            predictedByName: p.predictedByName,
            createdAt: p.createdAt ? new Date(p.createdAt).toISOString() : null
          })),
          alerts: alerts.map((a) => ({
            id: a._id.toString(),
            studentId: a.studentId ? a.studentId.toString() : null,
            predictionId: a.predictionId ? a.predictionId.toString() : null,
            idStudent: a.idStudent ?? null,
            studentName: a.studentName,
            codeModule: a.codeModule || "N/A",
            codePresentation: a.codePresentation || "N/A",
            probability: typeof a.probability === "number" ? a.probability : 0.4,
            severity: a.severity,
            category: a.category || "custom",
            source: a.source || "manual",
            status: a.status,
            title: a.title,
            notes: (a.notes || []).map((n) => ({
              id: n._id ? n._id.toString() : "",
              text: n.text,
              authorName: n.authorName,
              authorRole: n.authorRole,
              createdAt: n.createdAt ? new Date(n.createdAt).toISOString() : null
            })),
            createdByName: a.createdByName,
            resolvedAt: a.resolvedAt ? new Date(a.resolvedAt).toISOString() : null,
            resolvedByName: a.resolvedByName ?? null,
            createdAt: a.createdAt ? new Date(a.createdAt).toISOString() : null,
            updatedAt: a.updatedAt ? new Date(a.updatedAt).toISOString() : null
          })),
          interventions: interventions.map(serializeIntervention)
        }
      });
    } catch (err) {
      next(err);
    }
  }
);
studentRoutes.patch(
  "/:id/monitoring",
  requireRoles("teacher", "admin"),
  async (req, res, next) => {
    try {
      ensureDbReady();
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(400, "INVALID_ID", "Invalid student ID format.");
      }
      const body = req.body || {};
      const updates = {};
      if (body.isPriority !== void 0) {
        if (typeof body.isPriority !== "boolean") {
          throw new AppError(400, "VALIDATION_ERROR", "isPriority must be a boolean.");
        }
        updates.isPriority = body.isPriority;
      }
      if (body.isMonitored !== void 0) {
        if (typeof body.isMonitored !== "boolean") {
          throw new AppError(400, "VALIDATION_ERROR", "isMonitored must be a boolean.");
        }
        updates.isMonitored = body.isMonitored;
      }
      if (body.monitoringStatus !== void 0) {
        const st = typeof body.monitoringStatus === "string" ? body.monitoringStatus.trim() : "";
        if (!VALID_MONITORING_STATUSES.includes(st)) {
          throw new AppError(400, "VALIDATION_ERROR", "Invalid monitoring status.");
        }
        const reason = typeof body.monitoringStatusReason === "string" ? body.monitoringStatusReason.trim() : "";
        if (st !== "auto" && reason.length < 3) {
          throw new AppError(
            400,
            "VALIDATION_ERROR",
            "Please provide a brief reason (at least 3 characters) when manually setting monitoring status."
          );
        }
        if (reason.length > 400) {
          throw new AppError(400, "VALIDATION_ERROR", "Reason cannot exceed 400 characters.");
        }
        updates.monitoringStatus = st;
        updates.monitoringStatusReason = st === "auto" ? "" : reason;
        updates.monitoringStatusUpdatedBy = req.user?.name || "Faculty";
        updates.monitoringStatusUpdatedAt = new Date();
      }
      if (body.attendancePercentage !== void 0) {
        if (body.attendancePercentage === null || body.attendancePercentage === "") {
          updates.attendancePercentage = null;
        } else {
          const att = Number(body.attendancePercentage);
          if (!Number.isFinite(att) || att < 0 || att > 100) {
            throw new AppError(
              400,
              "VALIDATION_ERROR",
              "Attendance percentage must be between 0 and 100."
            );
          }
          updates.attendancePercentage = Math.round(att * 10) / 10;
        }
      }
      if (body.ouladId !== void 0) {
        if (body.ouladId === null || body.ouladId === "") {
          updates.ouladId = null;
        } else if (typeof body.ouladId === "string" && body.ouladId.trim().length <= 32) {
          updates.ouladId = body.ouladId.trim();
        } else {
          throw new AppError(400, "VALIDATION_ERROR", "OULAD ID cannot exceed 32 characters.");
        }
      }
      if (Object.keys(updates).length === 0) {
        throw new AppError(400, "VALIDATION_ERROR", "Provide at least one monitoring field to update.");
      }
      const updated = await StudentModel.findByIdAndUpdate(
        id,
        { $set: updates },
        { new: true, runValidators: true }
      ).lean();
      if (!updated) {
        throw new AppError(404, "STUDENT_NOT_FOUND", "Student record not found.");
      }
      res.json({
        success: true,
        data: serializeStudent(updated)
      });
    } catch (err) {
      next(err);
    }
  }
);
studentRoutes.post(
  "/:id/notes",
  requireRoles("teacher", "admin"),
  async (req, res, next) => {
    try {
      ensureDbReady();
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(400, "INVALID_ID", "Invalid student ID format.");
      }
      const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
      if (text.length < 2 || text.length > 1200) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          "Note text must be between 2 and 1200 characters."
        );
      }
      const isPrivate = Boolean(req.body?.isPrivate);
      const rawCat = typeof req.body?.category === "string" ? req.body.category.trim() : "remark";
      const category = VALID_NOTE_CATEGORIES.includes(
        rawCat
      ) ? rawCat : "remark";
      const updated = await StudentModel.findByIdAndUpdate(
        id,
        {
          $push: {
            teacherNotes: {
              $each: [
                {
                  text,
                  isPrivate,
                  category,
                  authorId: new mongoose.Types.ObjectId(req.user.id),
                  authorName: req.user.name,
                  authorRole: req.user.role,
                  createdAt: new Date()
                }
              ],
              $position: 0
            }
          }
        },
        { new: true, runValidators: true }
      ).lean();
      if (!updated) {
        throw new AppError(404, "STUDENT_NOT_FOUND", "Student record not found.");
      }
      res.status(201).json({
        success: true,
        data: serializeStudent(updated)
      });
    } catch (err) {
      next(err);
    }
  }
);
studentRoutes.delete(
  "/:id/notes/:noteId",
  requireRoles("teacher", "admin"),
  async (req, res, next) => {
    try {
      ensureDbReady();
      const { id, noteId } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(noteId)) {
        throw new AppError(400, "INVALID_ID", "Invalid student or note ID format.");
      }
      const updated = await StudentModel.findByIdAndUpdate(
        id,
        { $pull: { teacherNotes: { _id: new mongoose.Types.ObjectId(noteId) } } },
        { new: true }
      ).lean();
      if (!updated) {
        throw new AppError(404, "STUDENT_NOT_FOUND", "Student record not found.");
      }
      res.json({
        success: true,
        data: serializeStudent(updated)
      });
    } catch (err) {
      next(err);
    }
  }
);
studentRoutes.post(
  "/:id/targets",
  requireRoles("teacher", "admin"),
  async (req, res, next) => {
    try {
      ensureDbReady();
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(400, "INVALID_ID", "Invalid student ID format.");
      }
      const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
      if (title.length < 3 || title.length > 160) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          "Target title must be between 3 and 160 characters."
        );
      }
      const rawMetric = typeof req.body?.metric === "string" ? req.body.metric.trim() : "assessment_score";
      const metric = VALID_TARGET_METRICS.includes(
        rawMetric
      ) ? rawMetric : "assessment_score";
      const targetValue = req.body?.targetValue !== void 0 && req.body?.targetValue !== "" && req.body?.targetValue !== null ? Number(req.body.targetValue) : null;
      const currentValue = req.body?.currentValue !== void 0 && req.body?.currentValue !== "" && req.body?.currentValue !== null ? Number(req.body.currentValue) : null;
      if (targetValue !== null && !Number.isFinite(targetValue)) {
        throw new AppError(400, "VALIDATION_ERROR", "targetValue must be a valid number.");
      }
      if (currentValue !== null && !Number.isFinite(currentValue)) {
        throw new AppError(400, "VALIDATION_ERROR", "currentValue must be a valid number.");
      }
      const unit = typeof req.body?.unit === "string" && req.body.unit.trim() ? req.body.unit.trim().slice(0, 20) : metric === "engagement_clicks" ? "clicks" : metric === "submissions" ? "items" : "%";
      let deadline = null;
      if (req.body?.deadline) {
        const d = new Date(String(req.body.deadline));
        if (Number.isNaN(d.getTime())) {
          throw new AppError(400, "VALIDATION_ERROR", "Invalid deadline date.");
        }
        deadline = d;
      }
      const updated = await StudentModel.findByIdAndUpdate(
        id,
        {
          $push: {
            improvementTargets: {
              title,
              metric,
              targetValue,
              currentValue,
              unit,
              deadline,
              achieved: false,
              createdByName: req.user.name,
              createdAt: new Date()
            }
          }
        },
        { new: true, runValidators: true }
      ).lean();
      if (!updated) {
        throw new AppError(404, "STUDENT_NOT_FOUND", "Student record not found.");
      }
      res.status(201).json({
        success: true,
        data: serializeStudent(updated)
      });
    } catch (err) {
      next(err);
    }
  }
);
studentRoutes.patch(
  "/:id/targets/:targetId",
  requireRoles("teacher", "admin"),
  async (req, res, next) => {
    try {
      ensureDbReady();
      const { id, targetId } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(targetId)) {
        throw new AppError(400, "INVALID_ID", "Invalid student or target ID format.");
      }
      const setFields = {};
      if (typeof req.body?.achieved === "boolean") {
        setFields["improvementTargets.$.achieved"] = req.body.achieved;
      }
      if (req.body?.currentValue !== void 0 && req.body?.currentValue !== null) {
        const val = Number(req.body.currentValue);
        if (!Number.isFinite(val)) {
          throw new AppError(400, "VALIDATION_ERROR", "currentValue must be a valid number.");
        }
        setFields["improvementTargets.$.currentValue"] = val;
      }
      if (Object.keys(setFields).length === 0) {
        throw new AppError(400, "VALIDATION_ERROR", "Provide achieved or currentValue to update.");
      }
      const updated = await StudentModel.findOneAndUpdate(
        { _id: id, "improvementTargets._id": new mongoose.Types.ObjectId(targetId) },
        { $set: setFields },
        { new: true }
      ).lean();
      if (!updated) {
        throw new AppError(404, "TARGET_NOT_FOUND", "Student or target not found.");
      }
      res.json({
        success: true,
        data: serializeStudent(updated)
      });
    } catch (err) {
      next(err);
    }
  }
);
studentRoutes.delete(
  "/:id/targets/:targetId",
  requireRoles("teacher", "admin"),
  async (req, res, next) => {
    try {
      ensureDbReady();
      const { id, targetId } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(targetId)) {
        throw new AppError(400, "INVALID_ID", "Invalid student or target ID format.");
      }
      const updated = await StudentModel.findByIdAndUpdate(
        id,
        { $pull: { improvementTargets: { _id: new mongoose.Types.ObjectId(targetId) } } },
        { new: true }
      ).lean();
      if (!updated) {
        throw new AppError(404, "STUDENT_NOT_FOUND", "Student record not found.");
      }
      res.json({
        success: true,
        data: serializeStudent(updated)
      });
    } catch (err) {
      next(err);
    }
  }
);
studentRoutes.put(
  "/:id/recommendations",
  requireRoles("teacher", "admin"),
  async (req, res, next) => {
    try {
      ensureDbReady();
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(400, "INVALID_ID", "Invalid student ID format.");
      }
      const recommendationKey = typeof req.body?.recommendationKey === "string" ? req.body.recommendationKey.trim() : "";
      const status = typeof req.body?.status === "string" ? req.body.status.trim() : "";
      const customAction = typeof req.body?.customAction === "string" ? req.body.customAction.trim() : "";
      const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
      if (!recommendationKey || recommendationKey.length > 80) {
        throw new AppError(400, "VALIDATION_ERROR", "Valid recommendationKey is required.");
      }
      if (!VALID_OVERRIDE_STATUSES.includes(status)) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          "Status must be accepted, modified, or dismissed."
        );
      }
      if (status === "modified" && customAction.length < 3) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          "Provide custom action text (at least 3 characters) when modifying a recommendation."
        );
      }
      const student = await StudentModel.findById(id);
      if (!student) {
        throw new AppError(404, "STUDENT_NOT_FOUND", "Student record not found.");
      }
      const existingIdx = student.recommendationOverrides.findIndex(
        (o) => o.recommendationKey === recommendationKey
      );
      const nextOverride = {
        recommendationKey,
        status,
        customAction,
        reason,
        updatedByName: req.user.name,
        updatedAt: new Date()
      };
      if (existingIdx >= 0) {
        student.recommendationOverrides.splice(existingIdx, 1, nextOverride);
      } else {
        student.recommendationOverrides.push(nextOverride);
      }
      await student.save();
      res.json({
        success: true,
        data: serializeStudent(student.toObject())
      });
    } catch (err) {
      next(err);
    }
  }
);
studentRoutes.get(
  "/:id",
  async (req, res, next) => {
    try {
      ensureDbReady();
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(400, "INVALID_ID", "Invalid student ID format.");
      }
      const student = await StudentModel.findById(id).lean();
      if (!student) {
        throw new AppError(404, "STUDENT_NOT_FOUND", "Student record not found.");
      }
      const isStudent = req.user?.role === "student";
      if (isStudent && !studentMatchesUser(student, req.user)) {
        throw new AppError(
          403,
          "FORBIDDEN",
          "Students are only permitted to access their own linked record."
        );
      }
      res.json({
        success: true,
        data: serializeStudent(student, { includePrivateNotes: !isStudent })
      });
    } catch (err) {
      next(err);
    }
  }
);
studentRoutes.post(
  "/",
  requireRoles("teacher", "admin"),
  async (req, res, next) => {
    try {
      ensureDbReady();
      const payload = validateStudentInput(req.body || {}, false);
      if (payload.userId) {
        const linkedUser = await UserModel.findById(payload.userId).lean();
        if (!linkedUser) {
          throw new AppError(
            400,
            "VALIDATION_ERROR",
            "Referenced userId does not match an existing user."
          );
        }
      } else if (typeof payload.email === "string") {
        const matchingStudentUser = await UserModel.findOne({
          email: payload.email,
          role: "student"
        }).lean();
        if (matchingStudentUser) {
          payload.userId = matchingStudentUser._id;
        }
      }
      const created = await StudentModel.create({
        ...payload,
        createdBy: req.user?.id ? new mongoose.Types.ObjectId(req.user.id) : null
      });
      res.status(201).json({
        success: true,
        data: serializeStudent(created)
      });
    } catch (err) {
      next(err);
    }
  }
);
studentRoutes.put(
  "/:id",
  requireRoles("teacher", "admin"),
  async (req, res, next) => {
    try {
      ensureDbReady();
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(400, "INVALID_ID", "Invalid student ID format.");
      }
      const payload = validateStudentInput(req.body || {}, true);
      if (Object.keys(payload).length === 0) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          "Provide at least one field to update."
        );
      }
      if (payload.userId) {
        const linkedUser = await UserModel.findById(payload.userId).lean();
        if (!linkedUser) {
          throw new AppError(
            400,
            "VALIDATION_ERROR",
            "Referenced userId does not match an existing user."
          );
        }
      }
      const updated = await StudentModel.findByIdAndUpdate(
        id,
        { $set: payload },
        { new: true, runValidators: true }
      ).lean();
      if (!updated) {
        throw new AppError(404, "STUDENT_NOT_FOUND", "Student record not found.");
      }
      res.json({
        success: true,
        data: serializeStudent(updated)
      });
    } catch (err) {
      next(err);
    }
  }
);
studentRoutes.delete(
  "/:id",
  requireRoles("teacher", "admin"),
  async (req, res, next) => {
    try {
      ensureDbReady();
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(400, "INVALID_ID", "Invalid student ID format.");
      }
      const deleted = await StudentModel.findByIdAndDelete(id).lean();
      if (!deleted) {
        throw new AppError(404, "STUDENT_NOT_FOUND", "Student record not found.");
      }
      await Promise.all([
        PredictionRecordModel.updateMany({ studentId: deleted._id }, { $set: { studentId: null } }),
        TeacherAlertModel.updateMany({ studentId: deleted._id }, { $set: { studentId: null } }),
        InterventionModel.updateMany({ studentId: deleted._id }, { $set: { studentId: null } })
      ]);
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
  studentRoutes
};
