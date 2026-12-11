import mongoose from "mongoose";
const DEFAULT_MONITORING_SETTINGS = {
  key: "default",
  mediumRiskMin: 40,
  highRiskMin: 70,
  minAssessmentScore: 50,
  attendanceWarningPct: 75,
  engagementClicksThreshold: 200,
  activeDaysThreshold: 15,
  recentClicksThreshold: 25,
  minSubmissionsThreshold: 1,
  alertCategories: {
    highRisk: true,
    mediumRisk: true,
    lowAttendance: true,
    lowAssessment: true,
    lowEngagement: true,
    decliningPerformance: true
  }
};
const alertCategoriesSchema = new mongoose.Schema(
  {
    highRisk: { type: Boolean, default: true },
    mediumRisk: { type: Boolean, default: true },
    lowAttendance: { type: Boolean, default: true },
    lowAssessment: { type: Boolean, default: true },
    lowEngagement: { type: Boolean, default: true },
    decliningPerformance: { type: Boolean, default: true }
  },
  { _id: false }
);
const monitoringSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "default"
    },
    mediumRiskMin: {
      type: Number,
      required: true,
      min: 5,
      max: 90,
      default: 40
    },
    highRiskMin: {
      type: Number,
      required: true,
      min: 10,
      max: 99,
      default: 70
    },
    minAssessmentScore: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
      default: 50
    },
    attendanceWarningPct: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
      default: 75
    },
    engagementClicksThreshold: {
      type: Number,
      required: true,
      min: 0,
      max: 1e4,
      default: 200
    },
    activeDaysThreshold: {
      type: Number,
      required: true,
      min: 0,
      max: 60,
      default: 15
    },
    recentClicksThreshold: {
      type: Number,
      required: true,
      min: 0,
      max: 5e3,
      default: 25
    },
    minSubmissionsThreshold: {
      type: Number,
      required: true,
      min: 0,
      max: 20,
      default: 1
    },
    alertCategories: {
      type: alertCategoriesSchema,
      default: () => ({ ...DEFAULT_MONITORING_SETTINGS.alertCategories })
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },
    updatedByName: {
      type: String,
      trim: true,
      default: "System Default"
    }
  },
  {
    timestamps: true
  }
);
const MonitoringSettingsModel = mongoose.models.MonitoringSettings || mongoose.model("MonitoringSettings", monitoringSettingsSchema);
function serializeMonitoringSettings(doc) {
  const mediumRiskMin = typeof doc?.mediumRiskMin === "number" ? doc.mediumRiskMin : DEFAULT_MONITORING_SETTINGS.mediumRiskMin;
  const highRiskMin = typeof doc?.highRiskMin === "number" ? doc.highRiskMin : DEFAULT_MONITORING_SETTINGS.highRiskMin;
  const cats = doc?.alertCategories;
  return {
    id: doc?._id ? doc._id.toString() : "default",
    mediumRiskMin,
    highRiskMin,
    lowRiskMax: Math.max(0, mediumRiskMin - 1),
    mediumRiskMax: Math.max(mediumRiskMin, highRiskMin - 1),
    minAssessmentScore: typeof doc?.minAssessmentScore === "number" ? doc.minAssessmentScore : DEFAULT_MONITORING_SETTINGS.minAssessmentScore,
    attendanceWarningPct: typeof doc?.attendanceWarningPct === "number" ? doc.attendanceWarningPct : DEFAULT_MONITORING_SETTINGS.attendanceWarningPct,
    engagementClicksThreshold: typeof doc?.engagementClicksThreshold === "number" ? doc.engagementClicksThreshold : DEFAULT_MONITORING_SETTINGS.engagementClicksThreshold,
    activeDaysThreshold: typeof doc?.activeDaysThreshold === "number" ? doc.activeDaysThreshold : DEFAULT_MONITORING_SETTINGS.activeDaysThreshold,
    recentClicksThreshold: typeof doc?.recentClicksThreshold === "number" ? doc.recentClicksThreshold : DEFAULT_MONITORING_SETTINGS.recentClicksThreshold,
    minSubmissionsThreshold: typeof doc?.minSubmissionsThreshold === "number" ? doc.minSubmissionsThreshold : DEFAULT_MONITORING_SETTINGS.minSubmissionsThreshold,
    alertCategories: {
      highRisk: cats?.highRisk ?? true,
      mediumRisk: cats?.mediumRisk ?? true,
      lowAttendance: cats?.lowAttendance ?? true,
      lowAssessment: cats?.lowAssessment ?? true,
      lowEngagement: cats?.lowEngagement ?? true,
      decliningPerformance: cats?.decliningPerformance ?? true
    },
    updatedByName: doc?.updatedByName || "System Default",
    updatedAt: doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : null
  };
}
async function getOrCreateMonitoringSettings() {
  if (mongoose.connection.readyState !== 1) {
    return serializeMonitoringSettings(null);
  }
  let doc = await MonitoringSettingsModel.findOne({ key: "default" }).lean();
  if (!doc) {
    const created = await MonitoringSettingsModel.create({
      ...DEFAULT_MONITORING_SETTINGS,
      alertCategories: { ...DEFAULT_MONITORING_SETTINGS.alertCategories }
    });
    doc = created.toObject();
  }
  return serializeMonitoringSettings(doc);
}
export {
  DEFAULT_MONITORING_SETTINGS,
  MonitoringSettingsModel,
  getOrCreateMonitoringSettings,
  serializeMonitoringSettings
};
