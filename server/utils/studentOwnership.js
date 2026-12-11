import mongoose from "mongoose";
import { StudentModel } from "../models/Student.js";
import { TeacherAlertModel } from "../models/TeacherAlert.js";

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function studentMatchesUser(studentDoc, user) {
  if (!studentDoc || !user) return false;
  if (studentDoc.userId && user.id && studentDoc.userId.toString() === String(user.id)) {
    return true;
  }
  const userEmail = typeof user.email === "string" ? user.email.trim().toLowerCase() : "";
  const studentEmail = typeof studentDoc.email === "string" ? studentDoc.email.trim().toLowerCase() : "";
  return Boolean(userEmail && studentEmail && userEmail === studentEmail);
}

async function findLinkedStudentsForUser(user) {
  if (!user?.id) {
    return { students: [], studentIds: [], externalRegexes: [], externalKeys: [] };
  }
  const normalizedEmail = typeof user.email === "string" ? user.email.trim().toLowerCase() : "";
  const orClauses = [];
  if (mongoose.Types.ObjectId.isValid(user.id)) {
    orClauses.push({ userId: new mongoose.Types.ObjectId(user.id) });
  }
  if (normalizedEmail) {
    orClauses.push({ email: normalizedEmail });
  }
  if (orClauses.length === 0) {
    return { students: [], studentIds: [], externalRegexes: [], externalKeys: [] };
  }
  const students = await StudentModel.find({ $or: orClauses }).lean();
  const studentIds = students.map((s) => s._id);
  const externalRegexes = [];
  const externalKeys = [];
  const seen = new Set();
  for (const st of students) {
    for (const candidate of [st.ouladId, st.rollNo]) {
      const cleaned = typeof candidate === "string" ? candidate.trim() : "";
      if (cleaned && !seen.has(cleaned.toUpperCase())) {
        seen.add(cleaned.toUpperCase());
        externalKeys.push(cleaned);
        externalRegexes.push(new RegExp(`^${escapeRegex(cleaned)}$`, "i"));
      }
    }
  }
  return { students, studentIds, externalRegexes, externalKeys };
}

function buildStudentLinkedRecordsFilter(linked) {
  if (!linked || linked.studentIds.length === 0) return null;
  if (linked.externalRegexes.length === 0) {
    return { studentId: { $in: linked.studentIds } };
  }
  return {
    $or: [
      { studentId: { $in: linked.studentIds } },
      { idStudent: { $in: linked.externalRegexes } }
    ]
  };
}

async function upsertModelRiskAlert({
  studentId,
  predictionId,
  idStudent,
  studentName,
  codeModule,
  codePresentation,
  probability,
  riskCategory,
  settings,
  userId,
  userName
}) {
  const isHigh = riskCategory === "high";
  const isMedium = riskCategory === "medium";
  const categoryEnabled =
    (isHigh && Boolean(settings?.alertCategories?.highRisk)) ||
    (isMedium && Boolean(settings?.alertCategories?.mediumRisk));
  if (!categoryEnabled) {
    return { alertId: null, created: false, updated: false };
  }

  const riskPct = probability * 100;
  const severity = isHigh ? "high" : "medium";
  const category = isHigh ? "high_risk" : "medium_risk";
  const displayName =
    studentName || (idStudent ? `OULAD Student #${idStudent}` : "OULAD Student");
  const normalizedModule = String(codeModule || "N/A");
  const normalizedPres = String(codePresentation || "N/A");
  const title = `${isHigh ? "High-risk" : "Medium-risk"} prediction flagged (${riskPct.toFixed(1)}% probability)`;

  let existing = null;
  if (studentId || idStudent) {
    const matchTarget = studentId
      ? { studentId }
      : { idStudent: new RegExp(`^${escapeRegex(String(idStudent).trim())}$`, "i") };
    existing = await TeacherAlertModel.findOne({
      ...matchTarget,
      codeModule: normalizedModule,
      source: "model",
      status: { $in: ["open", "in_progress"] }
    }).sort({ createdAt: -1 });
  }

  if (existing) {
    existing.predictionId = predictionId || existing.predictionId;
    existing.studentId = studentId || existing.studentId;
    existing.studentName = displayName || existing.studentName;
    existing.codePresentation = normalizedPres;
    existing.probability = probability;
    existing.severity = severity;
    existing.category = category;
    existing.title = title;
    await existing.save();
    return { alertId: existing._id.toString(), created: false, updated: true };
  }

  const created = await TeacherAlertModel.create({
    studentId: studentId || null,
    predictionId: predictionId || null,
    idStudent: idStudent || null,
    studentName: displayName,
    codeModule: normalizedModule,
    codePresentation: normalizedPres,
    probability,
    severity,
    category,
    source: "model",
    status: "open",
    title,
    notes: [],
    createdBy: new mongoose.Types.ObjectId(userId),
    createdByName: userName
  });

  return { alertId: created._id.toString(), created: true, updated: false };
}

export {
  buildStudentLinkedRecordsFilter,
  escapeRegex,
  findLinkedStudentsForUser,
  studentMatchesUser,
  upsertModelRiskAlert
};
