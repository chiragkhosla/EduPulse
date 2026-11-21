import mongoose, { type InferSchemaType, type Model } from 'mongoose';

const studentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    rollNo: {
      type: String,
      required: [true, 'Roll number is required.'],
      unique: true,
      uppercase: true,
      trim: true,
      minlength: [3, 'Roll number must be at least 3 characters.'],
      maxlength: [32, 'Roll number cannot exceed 32 characters.'],
    },
    name: {
      type: String,
      required: [true, 'Student name is required.'],
      trim: true,
      minlength: [2, 'Student name must be at least 2 characters.'],
      maxlength: [100, 'Student name cannot exceed 100 characters.'],
    },
    email: {
      type: String,
      required: [true, 'Student email is required.'],
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid student email.'],
    },
    department: {
      type: String,
      required: [true, 'Department is required.'],
      trim: true,
      default: 'B.E. CSE',
      maxlength: [100, 'Department cannot exceed 100 characters.'],
    },
    semester: {
      type: Number,
      required: [true, 'Semester is required.'],
      min: [1, 'Semester must be between 1 and 8.'],
      max: [8, 'Semester must be between 1 and 8.'],
    },
    section: {
      type: String,
      required: [true, 'Section is required.'],
      uppercase: true,
      trim: true,
      maxlength: [4, 'Section cannot exceed 4 characters.'],
      default: 'A',
    },
    advisorName: {
      type: String,
      required: [true, 'Faculty advisor name is required.'],
      trim: true,
      minlength: [2, 'Advisor name must be at least 2 characters.'],
      maxlength: [100, 'Advisor name cannot exceed 100 characters.'],
    },
    enrollmentStatus: {
      type: String,
      enum: {
        values: ['Active', 'Probation Review'],
        message: 'Enrollment status must be Active or Probation Review.',
      },
      default: 'Active',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

export type StudentDoc = InferSchemaType<typeof studentSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const StudentModel: Model<StudentDoc> =
  (mongoose.models.Student as Model<StudentDoc>) ||
  mongoose.model<StudentDoc>('Student', studentSchema);
