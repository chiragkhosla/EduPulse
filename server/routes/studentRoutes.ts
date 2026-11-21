import { Router, type NextFunction, type Response } from 'express';
import mongoose from 'mongoose';
import {
  type AuthenticatedRequest,
  requireAuth,
  requireRoles,
} from '../middleware/authMiddleware.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { StudentModel } from '../models/Student.ts';
import { UserModel } from '../models/User.ts';

export const studentRoutes = Router();

const VALID_STATUSES = ['Active', 'Probation Review'] as const;

function ensureDbReady() {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError(
      503,
      'DATABASE_UNAVAILABLE',
      'Database connection is not ready. Please check MongoDB status.',
    );
  }
}

function serializeStudent(doc: {
  _id: mongoose.Types.ObjectId;
  userId?: mongoose.Types.ObjectId | null;
  rollNo: string;
  name: string;
  email: string;
  department: string;
  semester: number;
  section: string;
  advisorName: string;
  enrollmentStatus: string;
  createdAt?: Date;
  updatedAt?: Date;
}) {
  return {
    id: doc._id.toString(),
    userId: doc.userId ? doc.userId.toString() : null,
    rollNo: doc.rollNo,
    name: doc.name,
    email: doc.email,
    department: doc.department,
    semester: doc.semester,
    section: doc.section,
    advisorName: doc.advisorName,
    enrollmentStatus: doc.enrollmentStatus,
    createdAt: doc.createdAt?.toISOString() ?? null,
    updatedAt: doc.updatedAt?.toISOString() ?? null,
  };
}

function validateStudentInput(body: Record<string, unknown>, isPartial = false) {
  const errors: Array<{ field: string; message: string }> = [];
  const payload: Record<string, unknown> = {};

  if (!isPartial || body.rollNo !== undefined) {
    const rollNo = typeof body.rollNo === 'string' ? body.rollNo.trim().toUpperCase() : '';
    if (rollNo.length < 3 || rollNo.length > 32) {
      errors.push({
        field: 'rollNo',
        message: 'Roll number must be between 3 and 32 characters.',
      });
    } else {
      payload.rollNo = rollNo;
    }
  }

  if (!isPartial || body.name !== undefined) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (name.length < 2 || name.length > 100) {
      errors.push({
        field: 'name',
        message: 'Student name must be between 2 and 100 characters.',
      });
    } else {
      payload.name = name;
    }
  }

  if (!isPartial || body.email !== undefined) {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.push({
        field: 'email',
        message: 'A valid student email address is required.',
      });
    } else {
      payload.email = email;
    }
  }

  if (!isPartial || body.department !== undefined) {
    const department =
      typeof body.department === 'string' && body.department.trim()
        ? body.department.trim()
        : isPartial
          ? ''
          : 'B.E. CSE';
    if (!department || department.length > 100) {
      errors.push({
        field: 'department',
        message: 'Department must be between 1 and 100 characters.',
      });
    } else {
      payload.department = department;
    }
  }

  if (!isPartial || body.semester !== undefined) {
    const semester = Number(body.semester);
    if (!Number.isInteger(semester) || semester < 1 || semester > 8) {
      errors.push({
        field: 'semester',
        message: 'Semester must be an integer between 1 and 8.',
      });
    } else {
      payload.semester = semester;
    }
  }

  if (!isPartial || body.section !== undefined) {
    const section =
      typeof body.section === 'string' && body.section.trim()
        ? body.section.trim().toUpperCase()
        : isPartial
          ? ''
          : 'A';
    if (!section || section.length > 4) {
      errors.push({
        field: 'section',
        message: 'Section must be between 1 and 4 characters.',
      });
    } else {
      payload.section = section;
    }
  }

  if (!isPartial || body.advisorName !== undefined) {
    const advisorName =
      typeof body.advisorName === 'string' ? body.advisorName.trim() : '';
    if (advisorName.length < 2 || advisorName.length > 100) {
      errors.push({
        field: 'advisorName',
        message: 'Faculty advisor name must be between 2 and 100 characters.',
      });
    } else {
      payload.advisorName = advisorName;
    }
  }

  if (body.enrollmentStatus !== undefined) {
    const status = typeof body.enrollmentStatus === 'string' ? body.enrollmentStatus.trim() : '';
    if (!VALID_STATUSES.includes(status as (typeof VALID_STATUSES)[number])) {
      errors.push({
        field: 'enrollmentStatus',
        message: 'Enrollment status must be Active or Probation Review.',
      });
    } else {
      payload.enrollmentStatus = status;
    }
  } else if (!isPartial) {
    payload.enrollmentStatus = 'Active';
  }

  if (body.userId !== undefined) {
    if (body.userId === null || body.userId === '') {
      payload.userId = null;
    } else if (
      typeof body.userId === 'string' &&
      mongoose.Types.ObjectId.isValid(body.userId.trim())
    ) {
      payload.userId = new mongoose.Types.ObjectId(body.userId.trim());
    } else {
      errors.push({
        field: 'userId',
        message: 'userId must be a valid User ObjectId.',
      });
    }
  }

  if (errors.length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', errors[0].message, errors);
  }

  return payload;
}

studentRoutes.use(requireAuth);

// GET /api/students
// Students can only read their own record (filtered by userId); Teachers & Admins can query all
studentRoutes.get(
  '/',
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      ensureDbReady();

      const filter: Record<string, unknown> = {};

      if (req.user?.role === 'student') {
        filter.userId = new mongoose.Types.ObjectId(req.user.id);
      } else {
        const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
        const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
        const semester = typeof req.query.semester === 'string' ? req.query.semester.trim() : '';

        if (search) {
          const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
          filter.$or = [{ name: regex }, { rollNo: regex }, { email: regex }];
        }
        if (status && status !== 'All') {
          if (!VALID_STATUSES.includes(status as (typeof VALID_STATUSES)[number])) {
            throw new AppError(
              400,
              'VALIDATION_ERROR',
              'Invalid status query filter.',
            );
          }
          filter.enrollmentStatus = status;
        }
        if (semester && semester !== 'All') {
          const semNum = Number(semester);
          if (!Number.isInteger(semNum) || semNum < 1 || semNum > 8) {
            throw new AppError(
              400,
              'VALIDATION_ERROR',
              'Semester filter must be an integer between 1 and 8.',
            );
          }
          filter.semester = semNum;
        }
      }

      const students = await StudentModel.find(filter).sort({ createdAt: -1 }).lean();

      res.json({
        success: true,
        data: students.map(serializeStudent),
      });
    } catch (err) {
      next(err);
    }
  },
);

// GET /api/students/:id
// Students can only read their own linked record (403 otherwise)
studentRoutes.get(
  '/:id',
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      ensureDbReady();
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(400, 'INVALID_ID', 'Invalid student ID format.');
      }

      const student = await StudentModel.findById(id).lean();
      if (!student) {
        throw new AppError(404, 'STUDENT_NOT_FOUND', 'Student record not found.');
      }

      if (
        req.user?.role === 'student' &&
        student.userId?.toString() !== req.user.id
      ) {
        throw new AppError(
          403,
          'FORBIDDEN',
          'Students are only permitted to access their own linked record.',
        );
      }

      res.json({
        success: true,
        data: serializeStudent(student),
      });
    } catch (err) {
      next(err);
    }
  },
);

// POST /api/students (Teacher & Admin only)
studentRoutes.post(
  '/',
  requireRoles('teacher', 'admin'),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      ensureDbReady();
      const payload = validateStudentInput((req.body || {}) as Record<string, unknown>, false);

      if (payload.userId) {
        const linkedUser = await UserModel.findById(payload.userId).lean();
        if (!linkedUser) {
          throw new AppError(
            400,
            'VALIDATION_ERROR',
            'Referenced userId does not match an existing user.',
          );
        }
      } else if (typeof payload.email === 'string') {
        const matchingStudentUser = await UserModel.findOne({
          email: payload.email,
          role: 'student',
        }).lean();
        if (matchingStudentUser) {
          payload.userId = matchingStudentUser._id;
        }
      }

      const created = await StudentModel.create({
        ...payload,
        createdBy: req.user?.id ? new mongoose.Types.ObjectId(req.user.id) : null,
      });

      res.status(201).json({
        success: true,
        data: serializeStudent(created),
      });
    } catch (err) {
      next(err);
    }
  },
);

// PUT /api/students/:id (Teacher & Admin only)
studentRoutes.put(
  '/:id',
  requireRoles('teacher', 'admin'),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      ensureDbReady();
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(400, 'INVALID_ID', 'Invalid student ID format.');
      }

      const payload = validateStudentInput((req.body || {}) as Record<string, unknown>, true);
      if (Object.keys(payload).length === 0) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          'Provide at least one field to update.',
        );
      }

      if (payload.userId) {
        const linkedUser = await UserModel.findById(payload.userId).lean();
        if (!linkedUser) {
          throw new AppError(
            400,
            'VALIDATION_ERROR',
            'Referenced userId does not match an existing user.',
          );
        }
      }

      const updated = await StudentModel.findByIdAndUpdate(
        id,
        { $set: payload },
        { new: true, runValidators: true },
      ).lean();

      if (!updated) {
        throw new AppError(404, 'STUDENT_NOT_FOUND', 'Student record not found.');
      }

      res.json({
        success: true,
        data: serializeStudent(updated),
      });
    } catch (err) {
      next(err);
    }
  },
);

// DELETE /api/students/:id (Teacher & Admin only)
studentRoutes.delete(
  '/:id',
  requireRoles('teacher', 'admin'),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      ensureDbReady();
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(400, 'INVALID_ID', 'Invalid student ID format.');
      }

      const deleted = await StudentModel.findByIdAndDelete(id).lean();
      if (!deleted) {
        throw new AppError(404, 'STUDENT_NOT_FOUND', 'Student record not found.');
      }

      res.json({
        success: true,
        data: {
          id: deleted._id.toString(),
          deleted: true,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);
