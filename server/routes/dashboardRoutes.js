import { Router } from "express";
import mongoose from "mongoose";
import { requireAuth } from "../middleware/authMiddleware.js";
import { AppError } from "../middleware/errorHandler.js";
import { InterventionModel } from "../models/Intervention.js";
import { getOrCreateMonitoringSettings } from "../models/MonitoringSettings.js";
import { PredictionRecordModel } from "../models/PredictionRecord.js";
import { StudentModel } from "../models/Student.js";
import { TeacherAlertModel } from "../models/TeacherAlert.js";
import {
  analyzeStudentPerformance
} from "../utils/studentAnalyzer.js";
import {
  buildStudentLinkedRecordsFilter,
  findLinkedStudentsForUser
} from "../utils/studentOwnership.js";
import { serializeIntervention } from "./interventionRoutes.js";
const dashboardRoutes = Router();
function ensureDbReady() {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError(
      503,
      "DATABASE_UNAVAILABLE",
      "Database connection is not ready. Please check MongoDB status."
    );
  }
}
dashboardRoutes.use(requireAuth);
dashboardRoutes.get(
  "/overview",
  async (req, res, next) => {
    try {
      ensureDbReady();
      const settings = await getOrCreateMonitoringSettings();
      const moduleFilter = typeof req.query.module === "string" ? req.query.module.trim() : "All";
      const presentationFilter = typeof req.query.presentation === "string" ? req.query.presentation.trim() : "All";
      const riskFilter = typeof req.query.riskCategory === "string" ? req.query.riskCategory.trim() : "all";
      const performanceFilter = typeof req.query.performance === "string" ? req.query.performance.trim() : "all";
      let students = [];
      let predFilter = {};
      let alertFilter = {};
      let interventionFilter = {};
      if (req.user?.role === "student") {
        const linked = await findLinkedStudentsForUser(req.user);
        students = linked.students;
        const ownedFilter = buildStudentLinkedRecordsFilter(linked) || { _id: { $in: [] } };
        predFilter = ownedFilter;
        alertFilter = ownedFilter;
        interventionFilter = ownedFilter;
      } else {
        students = await StudentModel.find({}).sort({ createdAt: -1 }).lean();
      }
      const openAlertFilter = {
        $and: [alertFilter, { status: { $ne: "resolved" } }]
      };
      const recentAlertClauses = [alertFilter];
      if (moduleFilter && moduleFilter !== "All") {
        recentAlertClauses.push({ codeModule: moduleFilter });
      }
      if (presentationFilter && presentationFilter !== "All") {
        recentAlertClauses.push({ codePresentation: presentationFilter });
      }
      const recentAlertFilter = recentAlertClauses.length === 1 ? recentAlertClauses[0] : { $and: recentAlertClauses };
      const activeInterventionFilter = {
        $and: [interventionFilter, { status: { $ne: "completed" } }]
      };
      const [predictions, allOpenAlerts, recentAlertsDocs, allPendingInterventions, pendingInterventionsDocs] = await Promise.all([
        PredictionRecordModel.find(predFilter).sort({ createdAt: 1 }).lean(),
        TeacherAlertModel.find(openAlertFilter).select("studentId").lean(),
        TeacherAlertModel.find(recentAlertFilter).sort({ createdAt: -1 }).limit(6).lean(),
        InterventionModel.find(activeInterventionFilter).select("studentId").lean(),
        InterventionModel.find(activeInterventionFilter).sort({ createdAt: -1 }).limit(6).lean()
      ]);
      const moduleSet = new Set();
      const presentationSet = new Set();
      for (const p of predictions) {
        if (p.codeModule) moduleSet.add(p.codeModule);
        if (p.codePresentation) presentationSet.add(p.codePresentation);
      }
      const predsByStudentId = new Map();
      const predsByOuladId = new Map();
      for (const p of predictions) {
        if (p.studentId) {
          const sid = p.studentId.toString();
          const list = predsByStudentId.get(sid) || [];
          list.push(p);
          predsByStudentId.set(sid, list);
        }
        if (p.idStudent) {
          const key = p.idStudent.trim().toUpperCase();
          const list = predsByOuladId.get(key) || [];
          list.push(p);
          predsByOuladId.set(key, list);
        }
      }
      const openAlertsByStudent = new Map();
      for (const a of allOpenAlerts) {
        if (a.studentId) {
          const key = a.studentId.toString();
          openAlertsByStudent.set(key, (openAlertsByStudent.get(key) || 0) + 1);
        }
      }
      const pendingInterventionsByStudent = new Map();
      for (const inv of allPendingInterventions) {
        if (inv.studentId) {
          const key = inv.studentId.toString();
          pendingInterventionsByStudent.set(key, (pendingInterventionsByStudent.get(key) || 0) + 1);
        }
      }
      const allStudentSummaries = students.map((st) => {
        const sid = st._id.toString();
        const directPreds = predsByStudentId.get(sid) || [];
        const ouladMatches = st.ouladId ? predsByOuladId.get(st.ouladId.trim().toUpperCase()) || [] : [];
        const rollMatches = predsByOuladId.get(st.rollNo.trim().toUpperCase()) || [];
        const mergedMap = new Map();
        for (const p of [...directPreds, ...ouladMatches, ...rollMatches]) {
          mergedMap.set(p._id.toString(), p);
        }
        const mergedPreds = Array.from(mergedMap.values()).sort((a, b) => {
          const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return ta - tb;
        });
        const analysis = analyzeStudentPerformance(st, mergedPreds, settings);
        const openAlertCount = openAlertsByStudent.get(sid) || 0;
        const pendingInterventionCount = pendingInterventionsByStudent.get(sid) || 0;
        const needsImmediateAttention = analysis.riskCategory === "high" || st.isPriority === true || st.monitoringStatus === "high_priority" || openAlertCount > 0 || analysis.weakAreas.length >= 2;
        return {
          id: sid,
          rollNo: st.rollNo,
          ouladId: st.ouladId ?? null,
          name: st.name,
          email: st.email,
          department: st.department,
          semester: st.semester,
          section: st.section,
          advisorName: st.advisorName,
          enrollmentStatus: st.enrollmentStatus,
          isPriority: Boolean(st.isPriority),
          isMonitored: Boolean(st.isMonitored),
          monitoringStatus: st.monitoringStatus || "auto",
          monitoringStatusReason: st.monitoringStatusReason || "",
          currentRiskPct: analysis.currentRiskPct,
          riskCategory: analysis.riskCategory,
          riskCategoryLabel: analysis.riskCategoryLabel,
          latestModule: analysis.latestModule,
          latestPresentation: analysis.latestPresentation,
          avgScore: analysis.measuredOverview.avgScore,
          attendancePct: analysis.measuredOverview.attendancePct,
          attendanceOrigin: analysis.measuredOverview.attendanceOrigin,
          totalClicks: analysis.measuredOverview.totalClicks,
          trendDirection: analysis.trend.direction,
          riskDeltaPct: analysis.trend.riskDeltaPct,
          weakAreasCount: analysis.weakAreas.length,
          weakAreaLabels: analysis.weakAreas.map((w) => w.label),
          openAlertCount,
          pendingInterventionCount,
          needsImmediateAttention
        };
      });
      const filteredSummaries = allStudentSummaries.filter((item) => {
        if (moduleFilter && moduleFilter !== "All") {
          if (item.latestModule !== moduleFilter) return false;
        }
        if (presentationFilter && presentationFilter !== "All") {
          if (item.latestPresentation !== presentationFilter) return false;
        }
        if (riskFilter && riskFilter !== "all") {
          if (item.riskCategory !== riskFilter) return false;
        }
        if (performanceFilter && performanceFilter !== "all") {
          if (performanceFilter === "declining" && item.trendDirection !== "declining") return false;
          if (performanceFilter === "improving" && item.trendDirection !== "improving") return false;
          if (performanceFilter === "low_assessment" && !(item.avgScore !== null && item.avgScore < settings.minAssessmentScore)) {
            return false;
          }
          if (performanceFilter === "low_attendance" && !(item.attendancePct !== null && item.attendancePct < settings.attendanceWarningPct)) {
            return false;
          }
          if (performanceFilter === "low_engagement" && !(item.totalClicks !== null && item.totalClicks < settings.engagementClicksThreshold)) {
            return false;
          }
          if (performanceFilter === "priority" && !item.isPriority) return false;
          if (performanceFilter === "monitored" && !item.isMonitored) return false;
          if (performanceFilter === "immediate_attention" && !item.needsImmediateAttention) {
            return false;
          }
        }
        return true;
      });
      const unlinkedLatestByOulad = new Map();
      for (const p of predictions) {
        if (!p.studentId && p.idStudent) {
          unlinkedLatestByOulad.set(p.idStudent, p);
        }
      }
      const activeSet = filteredSummaries;
      const highRiskCount = activeSet.filter((s) => s.riskCategory === "high").length;
      const mediumRiskCount = activeSet.filter((s) => s.riskCategory === "medium").length;
      const lowRiskCount = activeSet.filter((s) => s.riskCategory === "low").length;
      const unassessedCount = activeSet.filter((s) => s.riskCategory === "unassessed").length;
      const immediateAttentionCount = activeSet.filter((s) => s.needsImmediateAttention).length;
      const decliningCount = activeSet.filter((s) => s.trendDirection === "declining").length;
      const improvingCount = activeSet.filter((s) => s.trendDirection === "improving").length;
      const priorityCount = activeSet.filter((s) => s.isPriority).length;
      const monitoredCount = activeSet.filter((s) => s.isMonitored).length;
      const filteredAlerts = recentAlertsDocs.map((a) => ({
        id: a._id.toString(),
        studentId: a.studentId ? a.studentId.toString() : null,
        studentName: a.studentName,
        codeModule: a.codeModule || "N/A",
        codePresentation: a.codePresentation || "N/A",
        probability: a.probability ?? 0.4,
        severity: a.severity,
        category: a.category || "custom",
        source: a.source || "manual",
        status: a.status,
        title: a.title,
        notesCount: Array.isArray(a.notes) ? a.notes.length : 0,
        createdAt: a.createdAt ? new Date(a.createdAt).toISOString() : null
      }));
      const activeInterventions = pendingInterventionsDocs.map(serializeIntervention);
      const sortedSummaries = [...filteredSummaries].sort((a, b) => {
        if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;
        const ra = a.currentRiskPct ?? -1;
        const rb = b.currentRiskPct ?? -1;
        return rb - ra;
      });
      res.json({
        success: true,
        data: {
          settings,
          filterOptions: {
            modules: Array.from(moduleSet).sort(),
            presentations: Array.from(presentationSet).sort()
          },
          kpis: {
            totalStudents: activeSet.length,
            totalAllStudents: allStudentSummaries.length,
            highRiskCount,
            mediumRiskCount,
            lowRiskCount,
            unassessedCount,
            immediateAttentionCount,
            decliningCount,
            improvingCount,
            priorityCount,
            monitoredCount,
            openAlertsCount: allOpenAlerts.length,
            pendingInterventionsCount: allPendingInterventions.length,
            unlinkedOuladCount: unlinkedLatestByOulad.size
          },
          studentSummaries: sortedSummaries,
          recentAlerts: filteredAlerts,
          pendingInterventions: activeInterventions
        }
      });
    } catch (err) {
      next(err);
    }
  }
);
export {
  dashboardRoutes
};
