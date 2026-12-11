import { Router } from "express";
import mongoose from "mongoose";
import {
  requireAuth,
  requireRoles
} from "../middleware/authMiddleware.js";
import { AppError } from "../middleware/errorHandler.js";
import {
  DEFAULT_MONITORING_SETTINGS,
  getOrCreateMonitoringSettings,
  MonitoringSettingsModel,
  serializeMonitoringSettings
} from "../models/MonitoringSettings.js";
const settingsRoutes = Router();
function ensureDbReady() {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError(
      503,
      "DATABASE_UNAVAILABLE",
      "Database connection is not ready. Please check MongoDB status."
    );
  }
}
settingsRoutes.use(requireAuth);
settingsRoutes.get(
  "/",
  async (_req, res, next) => {
    try {
      const settings = await getOrCreateMonitoringSettings();
      res.json({
        success: true,
        data: settings
      });
    } catch (err) {
      next(err);
    }
  }
);
settingsRoutes.put(
  "/",
  requireRoles("teacher", "admin"),
  async (req, res, next) => {
    try {
      ensureDbReady();
      const body = req.body || {};
      const errors = [];
      const current = await getOrCreateMonitoringSettings();
      const mediumRiskMin = body.mediumRiskMin !== void 0 ? Number(body.mediumRiskMin) : current.mediumRiskMin;
      const highRiskMin = body.highRiskMin !== void 0 ? Number(body.highRiskMin) : current.highRiskMin;
      const minAssessmentScore = body.minAssessmentScore !== void 0 ? Number(body.minAssessmentScore) : current.minAssessmentScore;
      const attendanceWarningPct = body.attendanceWarningPct !== void 0 ? Number(body.attendanceWarningPct) : current.attendanceWarningPct;
      const engagementClicksThreshold = body.engagementClicksThreshold !== void 0 ? Number(body.engagementClicksThreshold) : current.engagementClicksThreshold;
      const activeDaysThreshold = body.activeDaysThreshold !== void 0 ? Number(body.activeDaysThreshold) : current.activeDaysThreshold;
      const recentClicksThreshold = body.recentClicksThreshold !== void 0 ? Number(body.recentClicksThreshold) : current.recentClicksThreshold;
      const minSubmissionsThreshold = body.minSubmissionsThreshold !== void 0 ? Number(body.minSubmissionsThreshold) : current.minSubmissionsThreshold;
      if (!Number.isFinite(mediumRiskMin) || mediumRiskMin < 5 || mediumRiskMin > 90) {
        errors.push({
          field: "mediumRiskMin",
          message: "Medium-risk minimum threshold must be between 5 and 90%."
        });
      }
      if (!Number.isFinite(highRiskMin) || highRiskMin < 10 || highRiskMin > 99) {
        errors.push({
          field: "highRiskMin",
          message: "High-risk minimum threshold must be between 10 and 99%."
        });
      }
      if (Number.isFinite(mediumRiskMin) && Number.isFinite(highRiskMin) && mediumRiskMin >= highRiskMin) {
        errors.push({
          field: "highRiskMin",
          message: "High-risk threshold must be strictly greater than medium-risk threshold."
        });
      }
      if (!Number.isFinite(minAssessmentScore) || minAssessmentScore < 0 || minAssessmentScore > 100) {
        errors.push({
          field: "minAssessmentScore",
          message: "Minimum assessment score must be between 0 and 100."
        });
      }
      if (!Number.isFinite(attendanceWarningPct) || attendanceWarningPct < 0 || attendanceWarningPct > 100) {
        errors.push({
          field: "attendanceWarningPct",
          message: "Attendance warning percentage must be between 0 and 100."
        });
      }
      if (!Number.isFinite(engagementClicksThreshold) || engagementClicksThreshold < 0 || engagementClicksThreshold > 1e4) {
        errors.push({
          field: "engagementClicksThreshold",
          message: "Engagement clicks threshold must be between 0 and 10,000."
        });
      }
      if (!Number.isFinite(activeDaysThreshold) || activeDaysThreshold < 0 || activeDaysThreshold > 60) {
        errors.push({
          field: "activeDaysThreshold",
          message: "Active days threshold must be between 0 and 60."
        });
      }
      if (!Number.isFinite(recentClicksThreshold) || recentClicksThreshold < 0 || recentClicksThreshold > 5e3) {
        errors.push({
          field: "recentClicksThreshold",
          message: "Recent 14-day clicks threshold must be between 0 and 5,000."
        });
      }
      if (!Number.isFinite(minSubmissionsThreshold) || minSubmissionsThreshold < 0 || minSubmissionsThreshold > 20) {
        errors.push({
          field: "minSubmissionsThreshold",
          message: "Minimum submissions threshold must be between 0 and 20."
        });
      }
      if (errors.length > 0) {
        throw new AppError(400, "VALIDATION_ERROR", errors[0].message, errors);
      }
      const rawCats = typeof body.alertCategories === "object" && body.alertCategories !== null ? body.alertCategories : {};
      const alertCategories = {
        highRisk: typeof rawCats.highRisk === "boolean" ? rawCats.highRisk : current.alertCategories.highRisk,
        mediumRisk: typeof rawCats.mediumRisk === "boolean" ? rawCats.mediumRisk : current.alertCategories.mediumRisk,
        lowAttendance: typeof rawCats.lowAttendance === "boolean" ? rawCats.lowAttendance : current.alertCategories.lowAttendance,
        lowAssessment: typeof rawCats.lowAssessment === "boolean" ? rawCats.lowAssessment : current.alertCategories.lowAssessment,
        lowEngagement: typeof rawCats.lowEngagement === "boolean" ? rawCats.lowEngagement : current.alertCategories.lowEngagement,
        decliningPerformance: typeof rawCats.decliningPerformance === "boolean" ? rawCats.decliningPerformance : current.alertCategories.decliningPerformance
      };
      const updated = await MonitoringSettingsModel.findOneAndUpdate(
        { key: "default" },
        {
          $set: {
            mediumRiskMin: Math.round(mediumRiskMin),
            highRiskMin: Math.round(highRiskMin),
            minAssessmentScore: Math.round(minAssessmentScore),
            attendanceWarningPct: Math.round(attendanceWarningPct),
            engagementClicksThreshold: Math.round(engagementClicksThreshold),
            activeDaysThreshold: Math.round(activeDaysThreshold),
            recentClicksThreshold: Math.round(recentClicksThreshold),
            minSubmissionsThreshold: Math.round(minSubmissionsThreshold),
            alertCategories,
            updatedBy: req.user?.id ? new mongoose.Types.ObjectId(req.user.id) : null,
            updatedByName: req.user?.name || "Faculty"
          }
        },
        { upsert: true, new: true, runValidators: true }
      ).lean();
      res.json({
        success: true,
        data: serializeMonitoringSettings(updated)
      });
    } catch (err) {
      next(err);
    }
  }
);
settingsRoutes.post(
  "/reset",
  requireRoles("teacher", "admin"),
  async (req, res, next) => {
    try {
      ensureDbReady();
      const updated = await MonitoringSettingsModel.findOneAndUpdate(
        { key: "default" },
        {
          $set: {
            ...DEFAULT_MONITORING_SETTINGS,
            alertCategories: { ...DEFAULT_MONITORING_SETTINGS.alertCategories },
            updatedBy: req.user?.id ? new mongoose.Types.ObjectId(req.user.id) : null,
            updatedByName: req.user?.name || "Faculty"
          }
        },
        { upsert: true, new: true, runValidators: true }
      ).lean();
      res.json({
        success: true,
        data: serializeMonitoringSettings(updated)
      });
    } catch (err) {
      next(err);
    }
  }
);
export {
  settingsRoutes
};
