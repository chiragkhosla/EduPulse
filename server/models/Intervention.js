import mongoose from "mongoose";
const metricSnapshotSchema = new mongoose.Schema(
  {
    riskProbability: { type: Number, min: 0, max: 1, default: null },
    avgScore: { type: Number, min: 0, max: 100, default: null },
    attendancePct: { type: Number, min: 0, max: 100, default: null },
    totalClicks: { type: Number, min: 0, default: null },
    recordedAt: { type: Date, default: null }
  },
  { _id: false }
);
const interventionSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      default: null,
      index: true
    },
    alertId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TeacherAlert",
      default: null,
      index: true
    },
    idStudent: {
      type: String,
      trim: true,
      default: null,
      index: true
    },
    studentName: {
      type: String,
      required: [true, "Student name is required."],
      trim: true,
      minlength: [2, "Student name must be at least 2 characters."],
      maxlength: [120, "Student name cannot exceed 120 characters."]
    },
    title: {
      type: String,
      required: [true, "Intervention title is required."],
      trim: true,
      minlength: [3, "Intervention title must be at least 3 characters."],
      maxlength: [180, "Intervention title cannot exceed 180 characters."]
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: [1e3, "Description cannot exceed 1000 characters."]
    },
    category: {
      type: String,
      enum: ["assessment", "attendance", "engagement", "study_plan", "counseling", "other"],
      default: "assessment",
      index: true
    },
    status: {
      type: String,
      enum: ["pending", "in_progress", "completed"],
      default: "pending",
      index: true
    },
    deadline: {
      type: Date,
      default: null,
      index: true
    },
    followUpDate: {
      type: Date,
      default: null
    },
    completedAt: {
      type: Date,
      default: null
    },
    baselineMetrics: {
      type: metricSnapshotSchema,
      default: () => ({
        riskProbability: null,
        avgScore: null,
        attendancePct: null,
        totalClicks: null,
        recordedAt: null
      })
    },
    outcomeMetrics: {
      type: metricSnapshotSchema,
      default: () => ({
        riskProbability: null,
        avgScore: null,
        attendancePct: null,
        totalClicks: null,
        recordedAt: null
      })
    },
    improvementStatus: {
      type: String,
      enum: ["pending", "improved", "no_change", "declined"],
      default: "pending"
    },
    outcomeNotes: {
      type: String,
      trim: true,
      default: "",
      maxlength: [1e3, "Outcome notes cannot exceed 1000 characters."]
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    assignedByName: {
      type: String,
      required: true,
      trim: true
    }
  },
  {
    timestamps: true
  }
);
const InterventionModel = mongoose.models.Intervention || mongoose.model("Intervention", interventionSchema);
export {
  InterventionModel
};
