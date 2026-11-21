import mongoose, { type InferSchemaType, type Model } from 'mongoose';

const predictionRecordSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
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
      trim: true,
      default: null,
    },
    source: {
      type: String,
      enum: ['individual', 'bulk', 'csv'],
      required: true,
      default: 'individual',
      index: true,
    },
    batchId: {
      type: String,
      trim: true,
      default: null,
      index: true,
    },
    fileName: {
      type: String,
      trim: true,
      default: null,
    },
    codeModule: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    codePresentation: {
      type: String,
      required: true,
      trim: true,
    },
    region: {
      type: String,
      required: true,
      trim: true,
    },
    highestEducation: {
      type: String,
      required: true,
      trim: true,
    },
    ageBand: {
      type: String,
      required: true,
      trim: true,
    },
    gender: {
      type: String,
      required: true,
      trim: true,
    },
    totalClicks: {
      type: Number,
      default: 0,
    },
    avgScore: {
      type: Number,
      default: 0,
    },
    inputFeatures: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    prediction: {
      type: String,
      enum: ['At-risk', 'Not at-risk'],
      required: true,
    },
    predictionClass: {
      type: Number,
      enum: [0, 1],
      required: true,
    },
    atRisk: {
      type: Boolean,
      required: true,
      index: true,
    },
    probability: {
      type: Number,
      required: true,
      min: 0,
      max: 1,
    },
    threshold: {
      type: Number,
      required: true,
      default: 0.4,
    },
    modelVersion: {
      type: String,
      required: true,
      default: 'oulad-gb-60d-v1',
    },
    predictedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    predictedByName: {
      type: String,
      required: true,
      trim: true,
    },
  },
  {
    timestamps: true,
  },
);

export type PredictionRecordDoc = InferSchemaType<typeof predictionRecordSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const PredictionRecordModel: Model<PredictionRecordDoc> =
  (mongoose.models.PredictionRecord as Model<PredictionRecordDoc>) ||
  mongoose.model<PredictionRecordDoc>('PredictionRecord', predictionRecordSchema);
