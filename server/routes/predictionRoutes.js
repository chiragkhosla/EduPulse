import crypto from "node:crypto";
import { Router } from "express";
import mongoose from "mongoose";
import {
  requireAuth,
  requireRoles
} from "../middleware/authMiddleware.js";
import { AppError } from "../middleware/errorHandler.js";
import {
  mlClient
} from "../mlClient.js";
import {
  getOrCreateMonitoringSettings
} from "../models/MonitoringSettings.js";
import { PredictionRecordModel } from "../models/PredictionRecord.js";
import { StudentModel } from "../models/Student.js";
import { parseCsvText } from "../utils/csvParser.js";
import { explainPredictionRisk } from "../utils/riskExplainer.js";
import {
  buildStudentLinkedRecordsFilter,
  escapeRegex,
  findLinkedStudentsForUser,
  upsertModelRiskAlert
} from "../utils/studentOwnership.js";
const predictionRoutes = Router();
const REQUIRED_OULAD_FIELDS = [
  "code_module",
  "code_presentation",
  "gender",
  "region",
  "highest_education",
  "age_band",
  "num_of_prev_attempts",
  "studied_credits",
  "disability",
  "date_registration"
];
const METADATA_ONLY_KEYS = new Set(["studentId", "studentName", "saveHistory", "createAlert"]);
const MAX_BULK_ROWS = 1e4;
function classifyProbability(probability, settings) {
  const pct = probability * 100;
  if (pct >= settings.highRiskMin) {
    return { riskCategory: "high", riskCategoryLabel: "High Risk", teacherAtRisk: true };
  }
  if (pct >= settings.mediumRiskMin) {
    return { riskCategory: "medium", riskCategoryLabel: "Medium Risk", teacherAtRisk: true };
  }
  return { riskCategory: "low", riskCategoryLabel: "Low Risk", teacherAtRisk: false };
}
function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isDbConnected() {
  return mongoose.connection.readyState === 1;
}
function ensureDbReady() {
  if (!isDbConnected()) {
    throw new AppError(
      503,
      "DATABASE_UNAVAILABLE",
      "Database connection is not ready. Please check MongoDB status."
    );
  }
}
function toSafeNumber(val, fallback = 0) {
  if (val === null || val === void 0 || val === "") return fallback;
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
}
function validateOuladRow(raw, requireAllRequiredFields) {
  if (!isPlainObject(raw)) {
    return {
      errors: [{ field: "body", message: "Student feature payload must be a JSON object." }]
    };
  }
  const entries = Object.entries(raw).filter(([key]) => !METADATA_ONLY_KEYS.has(key));
  if (entries.length === 0) {
    return {
      errors: [{ field: "body", message: "Student feature payload cannot be empty." }]
    };
  }
  const errors = [];
  const cleaned = {};
  for (const [key, val] of entries) {
    if (!key.trim()) {
      errors.push({ field: "unknown", message: "Feature keys must be non-empty strings." });
      continue;
    }
    if (val === null) {
      cleaned[key] = null;
      continue;
    }
    const validType = typeof val === "number" || typeof val === "string" || typeof val === "boolean";
    if (!validType) {
      errors.push({
        field: key,
        message: `Feature "${key}" must be a string, number, boolean, or null.`
      });
      continue;
    }
    if (typeof val === "number" && !Number.isFinite(val)) {
      errors.push({
        field: key,
        message: `Feature "${key}" must be a finite numeric value.`
      });
      continue;
    }
    cleaned[key] = typeof val === "string" ? val.trim() : val;
  }
  if (requireAllRequiredFields) {
    for (const field of REQUIRED_OULAD_FIELDS) {
      const value = cleaned[field];
      if (value === void 0 || value === null || value === "") {
        errors.push({
          field,
          message: `${field} is required.`
        });
      }
    }
  }
  if (errors.length > 0) {
    return { errors };
  }
  return { row: cleaned, errors: [] };
}
function serializePredictionRecord(doc, settings, resolvedStudent) {
  const classification = classifyProbability(doc.probability, settings);
  const explanation = explainPredictionRisk(doc.inputFeatures, settings, doc.probability);
  return {
    id: doc._id.toString(),
    studentId: doc.studentId ? doc.studentId.toString() : resolvedStudent?.id ?? null,
    idStudent: doc.idStudent ?? null,
    studentName: doc.studentName ?? resolvedStudent?.name ?? null,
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
    riskCategory: classification.riskCategory,
    riskCategoryLabel: classification.riskCategoryLabel,
    teacherAtRisk: classification.teacherAtRisk,
    explanation,
    predictedBy: doc.predictedBy ? doc.predictedBy.toString() : null,
    predictedByName: doc.predictedByName,
    createdAt: doc.createdAt?.toISOString() ?? null
  };
}
async function buildStudentMatchIndex() {
  const byId = new Map();
  const byExternalKey = new Map();
  if (!isDbConnected()) return { byId, byExternalKey };
  const existingStudents = await StudentModel.find({}).select("_id rollNo ouladId name").lean();
  for (const st of existingStudents) {
    const entry = { id: st._id.toString(), name: st.name };
    byId.set(entry.id, entry);
    if (st.ouladId) byExternalKey.set(st.ouladId.trim().toUpperCase(), entry);
    if (st.rollNo) byExternalKey.set(st.rollNo.trim().toUpperCase(), entry);
  }
  return { byId, byExternalKey };
}
async function buildStudentOwnershipFilter(userId, userEmail) {
  const linked = await findLinkedStudentsForUser({ id: userId, email: userEmail });
  return buildStudentLinkedRecordsFilter(linked);
}
async function persistBatchPredictions(params) {
  const matchedStudents = new Map();
  if (!isDbConnected()) return { savedCount: 0, matchedStudents, alertsCreated: 0, alertsUpdated: 0 };
  const { byExternalKey } = await buildStudentMatchIndex();
  const docsToInsert = [];
  for (const item of params.results) {
    if (item.status !== "ok" || item.atRisk === void 0 || item.probability === void 0) {
      continue;
    }
    const row = params.rows[item.index] || {};
    const predictionClass = typeof item.predictionClass === "number" ? item.predictionClass : item.atRisk ? 1 : 0;
    const resolvedIdStudent = row.id_student !== void 0 && row.id_student !== null && String(row.id_student).trim() !== "" ? String(row.id_student).trim() : item.id_student !== void 0 && item.id_student !== null ? String(item.id_student) : null;
    const matchedStudent = resolvedIdStudent ? byExternalKey.get(resolvedIdStudent.toUpperCase()) : void 0;
    if (matchedStudent) {
      matchedStudents.set(item.index, matchedStudent);
    }
    docsToInsert.push({
      studentId: matchedStudent ? new mongoose.Types.ObjectId(matchedStudent.id) : null,
      idStudent: resolvedIdStudent,
      studentName: matchedStudent ? matchedStudent.name : null,
      source: params.source,
      batchId: params.batchId,
      fileName: params.fileName ?? null,
      codeModule: String(row.code_module ?? "UNKNOWN"),
      codePresentation: String(row.code_presentation ?? "UNKNOWN"),
      region: String(row.region ?? "UNKNOWN"),
      highestEducation: String(row.highest_education ?? "UNKNOWN"),
      ageBand: String(row.age_band ?? "UNKNOWN"),
      gender: String(row.gender ?? "UNKNOWN"),
      totalClicks: toSafeNumber(row.total_clicks, 0),
      avgScore: toSafeNumber(row.avg_score, 0),
      inputFeatures: row,
      prediction: item.prediction || (item.atRisk ? "At-risk" : "Not at-risk"),
      predictionClass,
      atRisk: item.atRisk,
      probability: item.probability,
      threshold: params.threshold,
      modelVersion: params.modelVersion,
      predictedBy: new mongoose.Types.ObjectId(params.userId),
      predictedByName: params.userName
    });
  }
  if (docsToInsert.length === 0) {
    return { savedCount: 0, matchedStudents, alertsCreated: 0, alertsUpdated: 0 };
  }
  const inserted = await PredictionRecordModel.insertMany(docsToInsert, { ordered: false });
  let alertsCreated = 0;
  let alertsUpdated = 0;
  if (params.settings && params.settings.alertCategories?.highRisk) {
    const highRiskDocs = inserted
      .filter((doc) => classifyProbability(doc.probability, params.settings).riskCategory === "high")
      .slice(0, 50);
    for (const doc of highRiskDocs) {
      const outcome = await upsertModelRiskAlert({
        studentId: doc.studentId || null,
        predictionId: doc._id,
        idStudent: doc.idStudent || null,
        studentName: doc.studentName || null,
        codeModule: doc.codeModule,
        codePresentation: doc.codePresentation,
        probability: doc.probability,
        riskCategory: "high",
        settings: params.settings,
        userId: params.userId,
        userName: params.userName
      });
      if (outcome.created) alertsCreated += 1;
      if (outcome.updated) alertsUpdated += 1;
    }
  }
  return { savedCount: inserted.length, matchedStudents, alertsCreated, alertsUpdated };
}
predictionRoutes.get("/health", async (_req, res, next) => {
  try {
    const health = await mlClient.checkHealth();
    res.json({
      success: true,
      data: {
        gateway: "ok",
        mlService: health
      }
    });
  } catch (err) {
    next(err);
  }
});
predictionRoutes.post(
  "/individual",
  requireAuth,
  requireRoles("teacher", "admin"),
  async (req, res, next) => {
    try {
      const candidate = isPlainObject(req.body) && isPlainObject(req.body.features) ? req.body.features : req.body;
      const { row, errors } = validateOuladRow(candidate, true);
      if (errors.length > 0 || !row) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          errors[0]?.message || "Invalid student prediction input.",
          errors
        );
      }
      const rawStudentId = typeof req.body?.studentId === "string" ? req.body.studentId.trim() : "";
      let linkedStudentId = null;
      let resolvedStudentName = typeof req.body?.studentName === "string" && req.body.studentName.trim() ? req.body.studentName.trim() : null;
      const cleanedIdStudent = row.id_student !== void 0 && row.id_student !== null && String(row.id_student).trim() !== "" ? String(row.id_student).trim() : null;
      if (rawStudentId) {
        if (!mongoose.Types.ObjectId.isValid(rawStudentId)) {
          throw new AppError(400, "INVALID_ID", "studentId must be a valid Student ObjectId.");
        }
        if (isDbConnected()) {
          const studentDoc = await StudentModel.findById(rawStudentId).lean();
          if (!studentDoc) {
            throw new AppError(404, "STUDENT_NOT_FOUND", "Referenced student record not found.");
          }
          linkedStudentId = studentDoc._id;
          resolvedStudentName = resolvedStudentName || studentDoc.name;
        }
      } else if (cleanedIdStudent && isDbConnected()) {
        const exactRegex = new RegExp(`^${escapeRegex(cleanedIdStudent)}$`, "i");
        const matchedStudent = await StudentModel.findOne({
          $or: [{ ouladId: exactRegex }, { rollNo: exactRegex }]
        }).select("_id name").lean();
        if (matchedStudent) {
          linkedStudentId = matchedStudent._id;
          resolvedStudentName = resolvedStudentName || matchedStudent.name;
        }
      }
      const [result, settings] = await Promise.all([
        mlClient.predictIndividual(row),
        getOrCreateMonitoringSettings()
      ]);
      const predictionClass = typeof result.predictionClass === "number" ? result.predictionClass : result.atRisk ? 1 : 0;
      const teacherClassification = classifyProbability(result.probability, settings);
      const shouldSave = req.body?.saveHistory !== false && isDbConnected() && Boolean(req.user?.id);
      let historyId = null;
      if (shouldSave && req.user) {
        const predictionLabel = result.atRisk ? "At-risk" : "Not at-risk";
        const normalizedClass = predictionClass === 1 ? 1 : 0;
        const created = await PredictionRecordModel.create({
          studentId: linkedStudentId,
          idStudent: cleanedIdStudent,
          studentName: resolvedStudentName,
          source: "individual",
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
          predictedByName: req.user.name
        });
        historyId = created._id.toString();
      }
      let alertId = null;
      let alertCreated = false;
      let alertUpdated = false;
      if (req.body?.createAlert !== false && isDbConnected() && req.user) {
        const alertOutcome = await upsertModelRiskAlert({
          studentId: linkedStudentId,
          predictionId: historyId ? new mongoose.Types.ObjectId(historyId) : null,
          idStudent: cleanedIdStudent,
          studentName: resolvedStudentName,
          codeModule: String(row.code_module),
          codePresentation: String(row.code_presentation),
          probability: result.probability,
          riskCategory: teacherClassification.riskCategory,
          settings,
          userId: req.user.id,
          userName: req.user.name
        });
        alertId = alertOutcome.alertId;
        alertCreated = alertOutcome.created;
        alertUpdated = alertOutcome.updated;
      }
      const explanation = explainPredictionRisk(row, settings, result.probability);
      res.json({
        success: true,
        data: {
          ...cleanedIdStudent ? { id_student: cleanedIdStudent } : {},
          studentId: linkedStudentId ? linkedStudentId.toString() : null,
          studentName: resolvedStudentName,
          prediction: result.prediction,
          predictionClass,
          atRisk: result.atRisk,
          probability: result.probability,
          threshold: result.threshold,
          modelVersion: result.modelVersion,
          riskCategory: teacherClassification.riskCategory,
          riskCategoryLabel: teacherClassification.riskCategoryLabel,
          teacherAtRisk: teacherClassification.teacherAtRisk,
          explanation,
          historyId,
          savedToHistory: historyId !== null,
          alertId,
          alertCreated,
          alertUpdated
        }
      });
    } catch (err) {
      next(err);
    }
  }
);
predictionRoutes.post(
  "/bulk",
  requireAuth,
  requireRoles("teacher", "admin"),
  async (req, res, next) => {
    try {
      const rawRows = Array.isArray(req.body?.rows) ? req.body.rows : Array.isArray(req.body?.records) ? req.body.records.map(
        (item) => isPlainObject(item) && isPlainObject(item.features) ? item.features : item
      ) : null;
      if (!rawRows || rawRows.length === 0) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          'Request body must include a non-empty "rows" array.'
        );
      }
      if (rawRows.length > MAX_BULK_ROWS) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          `At most ${MAX_BULK_ROWS} rows are allowed per bulk request.`
        );
      }
      const cleanedRows = [];
      for (let i = 0; i < rawRows.length; i += 1) {
        const { row, errors } = validateOuladRow(rawRows[i], false);
        if (errors.length > 0 || !row) {
          throw new AppError(
            400,
            "VALIDATION_ERROR",
            `Invalid item at rows[${i}]: ${errors[0]?.message || "Invalid JSON object."}`,
            errors
          );
        }
        cleanedRows.push(row);
      }
      const [result, settings] = await Promise.all([
        mlClient.predictBulk(cleanedRows),
        getOrCreateMonitoringSettings()
      ]);
      const batchId = crypto.randomUUID();
      const shouldSave = req.body?.saveHistory !== false && Boolean(req.user?.id);
      const persistOut = shouldSave && req.user ? await persistBatchPredictions({
        rows: cleanedRows,
        results: result.results,
        source: "bulk",
        batchId,
        fileName: null,
        modelVersion: result.modelVersion,
        threshold: result.threshold,
        settings,
        userId: req.user.id,
        userName: req.user.name
      }) : { savedCount: 0, matchedStudents: new Map(), alertsCreated: 0, alertsUpdated: 0 };
      const enrichedResults = result.results.map((item) => {
        const matched = persistOut.matchedStudents.get(item.index);
        const cls = item.status === "ok" && typeof item.probability === "number" ? classifyProbability(item.probability, settings) : null;
        return {
          ...item,
          studentId: matched?.id ?? null,
          studentName: matched?.name ?? null,
          ...cls ?? {}
        };
      });
      res.json({
        success: true,
        data: {
          ...result,
          results: enrichedResults,
          batchId,
          savedCount: persistOut.savedCount,
          alertsCreated: persistOut.alertsCreated,
          alertsUpdated: persistOut.alertsUpdated
        }
      });
    } catch (err) {
      next(err);
    }
  }
);
predictionRoutes.post(
  "/csv",
  requireAuth,
  requireRoles("teacher", "admin"),
  async (req, res, next) => {
    try {
      const csvText = typeof req.body?.csvText === "string" ? req.body.csvText : "";
      const fileName = typeof req.body?.fileName === "string" && req.body.fileName.trim() ? req.body.fileName.trim().slice(0, 140) : "uploaded_students.csv";
      if (!csvText.trim()) {
        throw new AppError(400, "VALIDATION_ERROR", "CSV content cannot be empty.");
      }
      const { headers, rows } = parseCsvText(csvText);
      if (headers.length === 0) {
        throw new AppError(400, "VALIDATION_ERROR", "CSV file is missing a header row.");
      }
      const headerSet = new Set(headers.map((h) => h.trim()));
      const missingHeaders = REQUIRED_OULAD_FIELDS.filter((col) => !headerSet.has(col));
      if (missingHeaders.length > 0) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          `CSV is missing required OULAD column(s): ${missingHeaders.join(", ")}`,
          missingHeaders.map((field) => ({
            field,
            message: `Required CSV column "${field}" is missing.`
          }))
        );
      }
      if (rows.length === 0) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          "CSV file has headers but contains no student data rows."
        );
      }
      if (rows.length > MAX_BULK_ROWS) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          `CSV contains ${rows.length} rows, exceeding the maximum of ${MAX_BULK_ROWS} rows.`
        );
      }
      const [result, settings] = await Promise.all([
        mlClient.predictBulk(rows),
        getOrCreateMonitoringSettings()
      ]);
      const batchId = crypto.randomUUID();
      const persistOut = req.user ? await persistBatchPredictions({
        rows,
        results: result.results,
        source: "csv",
        batchId,
        fileName,
        modelVersion: result.modelVersion,
        threshold: result.threshold,
        settings,
        userId: req.user.id,
        userName: req.user.name
      }) : { savedCount: 0, matchedStudents: new Map(), alertsCreated: 0, alertsUpdated: 0 };
      const enrichedResults = result.results.map((item) => {
        const srcRow = rows[item.index] || {};
        const matched = persistOut.matchedStudents.get(item.index);
        const cls = item.status === "ok" && typeof item.probability === "number" ? classifyProbability(item.probability, settings) : null;
        return {
          ...item,
          studentId: matched?.id ?? null,
          studentName: matched?.name ?? null,
          code_module: srcRow.code_module || "",
          code_presentation: srcRow.code_presentation || "",
          region: srcRow.region || "",
          ...cls ?? {}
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
          savedCount: persistOut.savedCount,
          alertsCreated: persistOut.alertsCreated,
          alertsUpdated: persistOut.alertsUpdated,
          results: enrichedResults
        }
      });
    } catch (err) {
      next(err);
    }
  }
);
predictionRoutes.get(
  "/history",
  requireAuth,
  async (req, res, next) => {
    try {
      ensureDbReady();
      const settings = await getOrCreateMonitoringSettings();
      const andClauses = [];
      if (req.user?.role === "student") {
        const ownershipFilter = await buildStudentOwnershipFilter(req.user.id, req.user.email);
        if (!ownershipFilter) {
          res.json({
            success: true,
            data: {
              items: [],
              total: 0,
              page: 1,
              limit: 50,
              myCount: 0,
              settings
            }
          });
          return;
        }
        andClauses.push(ownershipFilter);
      } else {
        const scope = typeof req.query.scope === "string" ? req.query.scope.trim() : "all";
        if (scope === "mine" && req.user?.id) {
          andClauses.push({ predictedBy: new mongoose.Types.ObjectId(req.user.id) });
        }
        const studentId = typeof req.query.studentId === "string" ? req.query.studentId.trim() : "";
        if (studentId) {
          if (!mongoose.Types.ObjectId.isValid(studentId)) {
            throw new AppError(400, "INVALID_ID", "Invalid studentId filter.");
          }
          andClauses.push({ studentId: new mongoose.Types.ObjectId(studentId) });
        }
      }
      const risk = typeof req.query.risk === "string" ? req.query.risk.trim() : "";
      const moduleCode = typeof req.query.module === "string" ? req.query.module.trim() : "";
      const source = typeof req.query.source === "string" ? req.query.source.trim() : "";
      const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 100) : "";
      const medCutoff = settings.mediumRiskMin / 100;
      const highCutoff = settings.highRiskMin / 100;
      if (risk === "high") {
        andClauses.push({ probability: { $gte: highCutoff } });
      } else if (risk === "medium") {
        andClauses.push({ probability: { $gte: medCutoff, $lt: highCutoff } });
      } else if (risk === "low") {
        andClauses.push({ probability: { $lt: medCutoff } });
      } else if (risk === "at_risk") {
        andClauses.push({ probability: { $gte: medCutoff } });
      } else if (risk === "not_at_risk") {
        andClauses.push({ probability: { $lt: medCutoff } });
      }
      if (moduleCode && moduleCode !== "All") {
        andClauses.push({ codeModule: moduleCode });
      }
      if (source && source !== "All") {
        if (!["individual", "bulk", "csv"].includes(source)) {
          throw new AppError(400, "VALIDATION_ERROR", "Invalid source filter.");
        }
        andClauses.push({ source });
      }
      if (search) {
        const regex = new RegExp(escapeRegex(search), "i");
        andClauses.push({
          $or: [
            { idStudent: regex },
            { studentName: regex },
            { codeModule: regex },
            { codePresentation: regex },
            { region: regex },
            { fileName: regex },
            { predictedByName: regex }
          ]
        });
      }
      const finalFilter = andClauses.length === 0 ? {} : andClauses.length === 1 ? andClauses[0] : { $and: andClauses };
      const rawLimit = Number(req.query.limit || 50);
      const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 200) : 50;
      const rawPage = Number(req.query.page || 1);
      const page = Number.isFinite(rawPage) ? Math.max(Math.trunc(rawPage), 1) : 1;
      const skip = (page - 1) * limit;
      const [items, total, myCount, studentIndex] = await Promise.all([
        PredictionRecordModel.find(finalFilter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
        PredictionRecordModel.countDocuments(finalFilter),
        req.user?.role !== "student" && req.user?.id ? PredictionRecordModel.countDocuments({
          predictedBy: new mongoose.Types.ObjectId(req.user.id)
        }) : Promise.resolve(0),
        buildStudentMatchIndex()
      ]);
      const serialized = items.map((doc) => {
        const byStudentId = doc.studentId ? studentIndex.byId.get(doc.studentId.toString()) : void 0;
        const byExt = doc.idStudent ? studentIndex.byExternalKey.get(doc.idStudent.trim().toUpperCase()) : void 0;
        return serializePredictionRecord(doc, settings, byStudentId || byExt);
      });
      res.json({
        success: true,
        data: {
          items: serialized,
          total,
          page,
          limit,
          myCount,
          settings
        }
      });
    } catch (err) {
      next(err);
    }
  }
);
predictionRoutes.delete(
  "/history/:id",
  requireAuth,
  requireRoles("teacher", "admin"),
  async (req, res, next) => {
    try {
      ensureDbReady();
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(400, "INVALID_ID", "Invalid prediction history ID format.");
      }
      const deleted = await PredictionRecordModel.findByIdAndDelete(id).lean();
      if (!deleted) {
        throw new AppError(404, "PREDICTION_NOT_FOUND", "Prediction history record not found.");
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
predictionRoutes.get(
  "/analytics",
  requireAuth,
  async (req, res, next) => {
    try {
      ensureDbReady();
      const settings = await getOrCreateMonitoringSettings();
      const dynamicCutoff = settings.mediumRiskMin / 100;
      const highCutoff = settings.highRiskMin / 100;
      const atRiskExpr = { $gte: ["$probability", dynamicCutoff] };
      const highRiskExpr = { $gte: ["$probability", highCutoff] };
      const mediumRiskExpr = {
        $and: [
          { $gte: ["$probability", dynamicCutoff] },
          { $lt: ["$probability", highCutoff] }
        ]
      };
      let matchStage = {};
      let studentCountFilter = {};
      if (req.user?.role === "student") {
        const userObjectId = new mongoose.Types.ObjectId(req.user.id);
        const normalizedEmail = req.user.email.trim().toLowerCase();
        studentCountFilter = {
          $or: [
            { userId: userObjectId },
            ...normalizedEmail ? [{ email: normalizedEmail }] : []
          ]
        };
        const ownershipFilter = await buildStudentOwnershipFilter(req.user.id, req.user.email);
        matchStage = ownershipFilter ?? { _id: { $in: [] } };
      }
      const [
        summaryAgg,
        moduleAgg,
        sourceAgg,
        probBucketsAgg,
        batchesAgg,
        trendAgg,
        highRiskDocs,
        totalEnrolledStudents,
        studentIndex
      ] = await Promise.all([
        PredictionRecordModel.aggregate([
          { $match: matchStage },
          {
            $group: {
              _id: null,
              totalPredictions: { $sum: 1 },
              atRiskCount: { $sum: { $cond: [atRiskExpr, 1, 0] } },
              highRiskCount: { $sum: { $cond: [highRiskExpr, 1, 0] } },
              mediumRiskCount: { $sum: { $cond: [mediumRiskExpr, 1, 0] } },
              avgProbability: { $avg: "$probability" },
              avgClicks: { $avg: "$totalClicks" },
              avgScore: { $avg: "$avgScore" },
              uniqueIds: { $addToSet: "$idStudent" },
              uniqueStudentIds: { $addToSet: "$studentId" }
            }
          }
        ]),
        PredictionRecordModel.aggregate([
          { $match: matchStage },
          {
            $group: {
              _id: "$codeModule",
              total: { $sum: 1 },
              atRiskCount: { $sum: { $cond: [atRiskExpr, 1, 0] } },
              highRiskCount: { $sum: { $cond: [highRiskExpr, 1, 0] } },
              avgProbability: { $avg: "$probability" }
            }
          },
          { $sort: { total: -1, _id: 1 } }
        ]),
        PredictionRecordModel.aggregate([
          { $match: matchStage },
          {
            $group: {
              _id: "$source",
              total: { $sum: 1 },
              atRiskCount: { $sum: { $cond: [atRiskExpr, 1, 0] } }
            }
          }
        ]),
        PredictionRecordModel.aggregate([
          { $match: matchStage },
          {
            $bucket: {
              groupBy: "$probability",
              boundaries: [0, 0.2, 0.4, 0.6, 0.8, 1.0001],
              default: "other",
              output: { count: { $sum: 1 } }
            }
          }
        ]),
        PredictionRecordModel.aggregate([
          { $match: { $and: [matchStage, { batchId: { $ne: null } }] } },
          {
            $group: {
              _id: "$batchId",
              fileName: { $first: "$fileName" },
              source: { $first: "$source" },
              total: { $sum: 1 },
              atRiskCount: { $sum: { $cond: [atRiskExpr, 1, 0] } },
              createdAt: { $max: "$createdAt" }
            }
          },
          { $sort: { createdAt: -1 } },
          { $limit: 6 }
        ]),
        PredictionRecordModel.aggregate([
          { $match: { $and: [matchStage, { createdAt: { $ne: null } }] } },
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
              total: { $sum: 1 },
              atRiskCount: { $sum: { $cond: [atRiskExpr, 1, 0] } },
              highRiskCount: { $sum: { $cond: [highRiskExpr, 1, 0] } },
              avgProbability: { $avg: "$probability" }
            }
          },
          { $sort: { _id: -1 } },
          { $limit: 14 },
          { $sort: { _id: 1 } }
        ]),
        PredictionRecordModel.find({
          $and: [matchStage, { probability: { $gte: dynamicCutoff } }]
        }).sort({ probability: -1, createdAt: -1 }).limit(8).lean(),
        StudentModel.countDocuments(studentCountFilter),
        buildStudentMatchIndex()
      ]);
      const rawSummary = summaryAgg[0] || {
        totalPredictions: 0,
        atRiskCount: 0,
        highRiskCount: 0,
        mediumRiskCount: 0,
        avgProbability: 0,
        avgClicks: 0,
        avgScore: 0,
        uniqueIds: [],
        uniqueStudentIds: []
      };
      const totalPredictions = Number(rawSummary.totalPredictions || 0);
      const atRiskCount = Number(rawSummary.atRiskCount || 0);
      const highRiskCount = Number(rawSummary.highRiskCount || 0);
      const mediumRiskCount = Number(rawSummary.mediumRiskCount || 0);
      const notAtRiskCount = Math.max(0, totalPredictions - atRiskCount);
      const atRiskRate = totalPredictions > 0 ? Math.round(atRiskCount / totalPredictions * 1e3) / 10 : 0;
      const enrolledStudentsAssessed = Array.isArray(rawSummary.uniqueStudentIds)
        ? rawSummary.uniqueStudentIds.filter((v) => v !== null && v !== void 0).length
        : 0;
      const uniqueExternalIds = Array.isArray(rawSummary.uniqueIds)
        ? rawSummary.uniqueIds.filter((v) => v !== null && v !== "").length
        : 0;
      const uniqueStudentsPredicted = Math.max(enrolledStudentsAssessed, uniqueExternalIds);
      const bucketLabels = [
        { lower: 0, label: "0\u201320%", isAtRiskZone: 0.2 > dynamicCutoff },
        { lower: 0.2, label: "20\u201340%", isAtRiskZone: 0.4 > dynamicCutoff },
        { lower: 0.4, label: "40\u201360%", isAtRiskZone: 0.6 > dynamicCutoff },
        { lower: 0.6, label: "60\u201380%", isAtRiskZone: 0.8 > dynamicCutoff },
        { lower: 0.8, label: "80\u2013100%", isAtRiskZone: true }
      ];
      const bucketMap = new Map();
      for (const b of probBucketsAgg) {
        if (typeof b._id === "number") {
          bucketMap.set(b._id, Number(b.count || 0));
        }
      }
      res.json({
        success: true,
        data: {
          settings,
          summary: {
            totalPredictions,
            atRiskCount,
            highRiskCount,
            mediumRiskCount,
            lowRiskCount: notAtRiskCount,
            notAtRiskCount,
            atRiskRate,
            avgProbability: totalPredictions > 0 ? Math.round(Number(rawSummary.avgProbability || 0) * 1e3) / 1e3 : 0,
            avgClicks: Math.round(Number(rawSummary.avgClicks || 0)),
            avgScore: Math.round(Number(rawSummary.avgScore || 0) * 10) / 10,
            uniqueStudentsPredicted,
            enrolledStudentsAssessed,
            totalEnrolledStudents,
            threshold: dynamicCutoff,
            highThreshold: highCutoff
          },
          riskTiers: [
            {
              key: "low",
              label: `Low Risk (0\u2013${settings.lowRiskMax}%)`,
              count: notAtRiskCount,
              pct: totalPredictions > 0 ? Math.round(notAtRiskCount / totalPredictions * 1e3) / 10 : 0
            },
            {
              key: "medium",
              label: `Medium Risk (${settings.mediumRiskMin}\u2013${settings.mediumRiskMax}%)`,
              count: mediumRiskCount,
              pct: totalPredictions > 0 ? Math.round(mediumRiskCount / totalPredictions * 1e3) / 10 : 0
            },
            {
              key: "high",
              label: `High Risk (${settings.highRiskMin}\u2013100%)`,
              count: highRiskCount,
              pct: totalPredictions > 0 ? Math.round(highRiskCount / totalPredictions * 1e3) / 10 : 0
            }
          ],
          riskTrend: trendAgg.map((t) => {
            const total = Number(t.total || 0);
            const atRisk = Number(t.atRiskCount || 0);
            return {
              date: String(t._id),
              total,
              atRiskCount: atRisk,
              highRiskCount: Number(t.highRiskCount || 0),
              avgProbabilityPct: Math.round(Number(t.avgProbability || 0) * 1e3) / 10,
              atRiskRate: total > 0 ? Math.round(atRisk / total * 1e3) / 10 : 0
            };
          }),
          byModule: moduleAgg.map((m) => {
            const total = Number(m.total || 0);
            const risk = Number(m.atRiskCount || 0);
            return {
              codeModule: String(m._id || "UNKNOWN"),
              total,
              atRiskCount: risk,
              highRiskCount: Number(m.highRiskCount || 0),
              notAtRiskCount: total - risk,
              atRiskRate: total > 0 ? Math.round(risk / total * 1e3) / 10 : 0,
              avgProbability: Math.round(Number(m.avgProbability || 0) * 1e3) / 1e3
            };
          }),
          bySource: sourceAgg.map((s) => ({
            source: String(s._id || "individual"),
            total: Number(s.total || 0),
            atRiskCount: Number(s.atRiskCount || 0)
          })),
          probabilityDistribution: bucketLabels.map((b) => ({
            label: b.label,
            count: bucketMap.get(b.lower) || 0,
            isAtRiskZone: b.isAtRiskZone
          })),
          recentBatches: batchesAgg.map((batch) => ({
            batchId: String(batch._id),
            fileName: batch.fileName || "Bulk JSON Batch",
            source: batch.source,
            total: Number(batch.total || 0),
            atRiskCount: Number(batch.atRiskCount || 0),
            createdAt: batch.createdAt ? new Date(batch.createdAt).toISOString() : null
          })),
          highRiskStudents: highRiskDocs.map((doc) => {
            const byStudentId = doc.studentId ? studentIndex.byId.get(doc.studentId.toString()) : void 0;
            const byExt = doc.idStudent ? studentIndex.byExternalKey.get(doc.idStudent.trim().toUpperCase()) : void 0;
            return serializePredictionRecord(doc, settings, byStudentId || byExt);
          })
        }
      });
    } catch (err) {
      next(err);
    }
  }
);
predictionRoutes.get(
  "/model-evaluation",
  requireAuth,
  async (_req, res, next) => {
    try {
      let liveMl = null;
      try {
        liveMl = await mlClient.checkHealth();
      } catch {
        liveMl = null;
      }
      res.json({
        success: true,
        data: {
          modelInfo: {
            dataset: "Open University Learning Analytics Dataset (OULAD)",
            algorithm: "HistGradientBoostingClassifier (scikit-learn 1.6.1)",
            task: "Supervised Binary Classification (at_risk)",
            targetDefinition: "1 if final_result in [Fail, Withdrawn], else 0",
            cutoffDays: 60,
            threshold: 0.4,
            featureCount: 36,
            rawInputFields: 18,
            totalRows: 26346,
            trainRows: 21035,
            testRows: 5311,
            splitStrategy: "GroupShuffleSplit (80/20 grouped by id_student, random_state=42)",
            liveService: liveMl
          },
          selectedEvaluation: {
            threshold: 0.4,
            accuracy: 0.75,
            macroF1: 0.75,
            weightedF1: 0.75,
            totalSupport: 5311,
            classes: [
              {
                label: "Pass/Distinction (0)",
                precision: 0.79,
                recall: 0.78,
                f1Score: 0.79,
                support: 3120
              },
              {
                label: "At-risk (1)",
                precision: 0.7,
                recall: 0.71,
                f1Score: 0.7,
                support: 2191
              }
            ]
          },
          modelComparison: [
            {
              model: "Logistic Regression",
              threshold: 0.5,
              accuracy: 0.75,
              macroF1: 0.74,
              atRiskPrecision: 0.69,
              atRiskRecall: 0.7,
              atRiskF1: 0.7,
              selected: false
            },
            {
              model: "Random Forest (300 trees)",
              threshold: 0.5,
              accuracy: 0.76,
              macroF1: 0.75,
              atRiskPrecision: 0.76,
              atRiskRecall: 0.62,
              atRiskF1: 0.69,
              selected: false
            },
            {
              model: "Gradient Boosting (Default)",
              threshold: 0.5,
              accuracy: 0.77,
              macroF1: 0.75,
              atRiskPrecision: 0.77,
              atRiskRecall: 0.63,
              atRiskF1: 0.69,
              selected: false
            },
            {
              model: "Gradient Boosting (Early-Warning Cutoff)",
              threshold: 0.4,
              accuracy: 0.75,
              macroF1: 0.75,
              atRiskPrecision: 0.7,
              atRiskRecall: 0.71,
              atRiskF1: 0.7,
              selected: true
            }
          ],
          cutoffProgression: [
            { cutoffDays: 0, students: 29252, atRiskShare: 0.478, macroF1WithScores: 0.609, macroF1NoScores: 0.608 },
            { cutoffDays: 30, students: 27443, atRiskShare: 0.44, macroF1WithScores: 0.704, macroF1NoScores: 0.678 },
            { cutoffDays: 60, students: 26346, atRiskShare: 0.416, macroF1WithScores: 0.747, macroF1NoScores: 0.702 },
            { cutoffDays: 90, students: 25551, atRiskShare: 0.398, macroF1WithScores: 0.777, macroF1NoScores: 0.721 },
            { cutoffDays: 120, students: 24768, atRiskShare: 0.379, macroF1WithScores: 0.805, macroF1NoScores: 0.748 },
            { cutoffDays: 180, students: 23269, atRiskShare: 0.339, macroF1WithScores: 0.86, macroF1NoScores: 0.801 }
          ]
        }
      });
    } catch (err) {
      next(err);
    }
  }
);
export {
  predictionRoutes
};
