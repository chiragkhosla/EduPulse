import mongoose, { type InferSchemaType, type Model } from 'mongoose';

const followUpNoteSchema = new mongoose.Schema(
  {
    text: {
      type: String,
      required: [true, 'Follow-up note text is required.'],
      trim: true,
      minlength: [2, 'Follow-up note must be at least 2 characters.'],
      maxlength: [1000, 'Follow-up note cannot exceed 1000 characters.'],
    },
    authorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    authorName: {
      type: String,
      required: true,
      trim: true,
    },
    authorRole: {
      type: String,
      required: true,
      trim: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true },
);

const teacherAlertSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      default: null,
      index: true,
    },
    predictionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PredictionRecord',
      default: null,
      index: true,
    },
    idStudent: {
      type: String,
      trim: true,
      default: null,
      index: true,
    },
    studentName: {
      type: String,
      required: [true, 'Student label or name is required.'],
      trim: true,
      maxlength: [120, 'Student name cannot exceed 120 characters.'],
    },
    codeModule: {
      type: String,
      trim: true,
      default: 'N/A',
    },
    codePresentation: {
      type: String,
      trim: true,
      default: 'N/A',
    },
    probability: {
      type: Number,
      min: 0,
      max: 1,
      default: 0.4,
    },
    severity: {
      type: String,
      enum: ['high', 'medium'],
      required: true,
      default: 'medium',
      index: true,
    },
    status: {
      type: String,
      enum: ['open', 'in_progress', 'resolved'],
      required: true,
      default: 'open',
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Alert title is required.'],
      trim: true,
      minlength: [3, 'Alert title must be at least 3 characters.'],
      maxlength: [180, 'Alert title cannot exceed 180 characters.'],
    },
    notes: {
      type: [followUpNoteSchema],
      default: [],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    createdByName: {
      type: String,
      required: true,
      trim: true,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    resolvedByName: {
      type: String,
      trim: true,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

export type TeacherAlertDoc = InferSchemaType<typeof teacherAlertSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const TeacherAlertModel: Model<TeacherAlertDoc> =
  (mongoose.models.TeacherAlert as Model<TeacherAlertDoc>) ||
  mongoose.model<TeacherAlertDoc>('TeacherAlert', teacherAlertSchema);
