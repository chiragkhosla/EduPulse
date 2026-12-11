import mongoose from "mongoose";
const teacherNoteSchema = new mongoose.Schema(
  {
    text: {
      type: String,
      required: [true, "Note text is required."],
      trim: true,
      minlength: [2, "Note must be at least 2 characters."],
      maxlength: [1200, "Note cannot exceed 1200 characters."]
    },
    isPrivate: {
      type: Boolean,
      default: false
    },
    category: {
      type: String,
      enum: ["remark", "academic", "attendance", "behavior", "counseling"],
      default: "remark"
    },
    authorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    authorName: {
      type: String,
      required: true,
      trim: true
    },
    authorRole: {
      type: String,
      required: true,
      trim: true
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: true }
);
const improvementTargetSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Target title is required."],
      trim: true,
      minlength: [3, "Target title must be at least 3 characters."],
      maxlength: [160, "Target title cannot exceed 160 characters."]
    },
    metric: {
      type: String,
      enum: ["assessment_score", "attendance", "engagement_clicks", "submissions", "custom"],
      default: "assessment_score"
    },
    targetValue: {
      type: Number,
      default: null
    },
    currentValue: {
      type: Number,
      default: null
    },
    unit: {
      type: String,
      trim: true,
      default: "%",
      maxlength: [20, "Unit cannot exceed 20 characters."]
    },
    deadline: {
      type: Date,
      default: null
    },
    achieved: {
      type: Boolean,
      default: false
    },
    createdByName: {
      type: String,
      trim: true,
      default: "Faculty"
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: true }
);
const recommendationOverrideSchema = new mongoose.Schema(
  {
    recommendationKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: [80, "Recommendation key cannot exceed 80 characters."]
    },
    status: {
      type: String,
      enum: ["accepted", "modified", "dismissed"],
      required: true
    },
    customAction: {
      type: String,
      trim: true,
      default: "",
      maxlength: [300, "Custom action cannot exceed 300 characters."]
    },
    reason: {
      type: String,
      trim: true,
      default: "",
      maxlength: [400, "Reason cannot exceed 400 characters."]
    },
    updatedByName: {
      type: String,
      trim: true,
      default: "Faculty"
    },
    updatedAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: false }
);
const studentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true
    },
    ouladId: {
      type: String,
      trim: true,
      default: null,
      index: true,
      maxlength: [32, "OULAD ID cannot exceed 32 characters."]
    },
    rollNo: {
      type: String,
      required: [true, "Roll number is required."],
      unique: true,
      uppercase: true,
      trim: true,
      minlength: [3, "Roll number must be at least 3 characters."],
      maxlength: [32, "Roll number cannot exceed 32 characters."]
    },
    name: {
      type: String,
      required: [true, "Student name is required."],
      trim: true,
      minlength: [2, "Student name must be at least 2 characters."],
      maxlength: [100, "Student name cannot exceed 100 characters."]
    },
    email: {
      type: String,
      required: [true, "Student email is required."],
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Please provide a valid student email."]
    },
    department: {
      type: String,
      required: [true, "Department is required."],
      trim: true,
      default: "B.E. CSE",
      maxlength: [100, "Department cannot exceed 100 characters."]
    },
    semester: {
      type: Number,
      required: [true, "Semester is required."],
      min: [1, "Semester must be between 1 and 8."],
      max: [8, "Semester must be between 1 and 8."]
    },
    section: {
      type: String,
      required: [true, "Section is required."],
      uppercase: true,
      trim: true,
      maxlength: [4, "Section cannot exceed 4 characters."],
      default: "A"
    },
    advisorName: {
      type: String,
      required: [true, "Faculty advisor name is required."],
      trim: true,
      minlength: [2, "Advisor name must be at least 2 characters."],
      maxlength: [100, "Advisor name cannot exceed 100 characters."]
    },
    enrollmentStatus: {
      type: String,
      enum: {
        values: ["Active", "Probation Review"],
        message: "Enrollment status must be Active or Probation Review."
      },
      default: "Active"
    },
    attendancePercentage: {
      type: Number,
      min: [0, "Attendance must be between 0 and 100."],
      max: [100, "Attendance must be between 0 and 100."],
      default: null
    },
    isPriority: {
      type: Boolean,
      default: false,
      index: true
    },
    isMonitored: {
      type: Boolean,
      default: false,
      index: true
    },
    monitoringStatus: {
      type: String,
      enum: ["auto", "normal", "watch", "high_priority", "intervening", "resolved"],
      default: "auto",
      index: true
    },
    monitoringStatusReason: {
      type: String,
      trim: true,
      default: "",
      maxlength: [400, "Monitoring status reason cannot exceed 400 characters."]
    },
    monitoringStatusUpdatedBy: {
      type: String,
      trim: true,
      default: null
    },
    monitoringStatusUpdatedAt: {
      type: Date,
      default: null
    },
    teacherNotes: {
      type: [teacherNoteSchema],
      default: []
    },
    improvementTargets: {
      type: [improvementTargetSchema],
      default: []
    },
    recommendationOverrides: {
      type: [recommendationOverrideSchema],
      default: []
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    }
  },
  {
    timestamps: true
  }
);
const StudentModel = mongoose.models.Student || mongoose.model("Student", studentSchema);
export {
  StudentModel
};
