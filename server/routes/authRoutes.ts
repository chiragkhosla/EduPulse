import bcrypt from 'bcryptjs';
import { Router, type NextFunction, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import {
  type AuthenticatedRequest,
  requireAuth,
  signAuthToken,
  type UserRole,
} from '../middleware/authMiddleware.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { loginRateLimiter } from '../middleware/rateLimiter.ts';
import { StudentModel } from '../models/Student.ts';
import { UserModel } from '../models/User.ts';

export const authRoutes = Router();

const VALID_ROLES: UserRole[] = ['student', 'teacher', 'admin'];

function ensureDbReady() {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError(
      503,
      'DATABASE_UNAVAILABLE',
      'Database connection is not ready. Please check MongoDB status.',
    );
  }
}

function formatUserResponse(user: {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  role: string;
  department?: string | null;
}) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role as UserRole,
    department: user.department || 'Computer Science & Engineering',
  };
}

authRoutes.post(
  '/register',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      ensureDbReady();

      const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const rawEmail =
        typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
      const rawRole =
        typeof req.body?.role === 'string' ? req.body.role.trim().toLowerCase() : 'student';
      const rawDepartment =
        typeof req.body?.department === 'string' && req.body.department.trim()
          ? req.body.department.trim()
          : 'Computer Science & Engineering';

      const validationErrors: Array<{ field: string; message: string }> = [];

      if (rawName.length < 2 || rawName.length > 100) {
        validationErrors.push({
          field: 'name',
          message: 'Name must be between 2 and 100 characters.',
        });
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
        validationErrors.push({
          field: 'email',
          message: 'A valid email address is required.',
        });
      }
      if (rawPassword.length < 6) {
        validationErrors.push({
          field: 'password',
          message: 'Password must be at least 6 characters long.',
        });
      }
      if (!VALID_ROLES.includes(rawRole as UserRole)) {
        validationErrors.push({
          field: 'role',
          message: 'Role must be student, teacher, or admin.',
        });
      }

      if (validationErrors.length > 0) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          validationErrors[0].message,
          validationErrors,
        );
      }

      const existing = await UserModel.findOne({ email: rawEmail }).lean();
      if (existing) {
        throw new AppError(
          409,
          'DUPLICATE_EMAIL',
          'An account with this email already exists.',
        );
      }

      const passwordHash = await bcrypt.hash(rawPassword, 10);
      const created = await UserModel.create({
        name: rawName,
        email: rawEmail,
        passwordHash,
        role: rawRole as UserRole,
        department: rawDepartment,
      });

      // Automatically link unlinked student profile with matching email
      if (created.role === 'student') {
        await StudentModel.updateMany(
          { email: rawEmail, userId: null },
          { $set: { userId: created._id } },
        );
      }

      const userDto = formatUserResponse(created);
      const token = signAuthToken(userDto);

      res.status(201).json({
        success: true,
        data: {
          token,
          user: userDto,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

authRoutes.post(
  '/login',
  loginRateLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      ensureDbReady();

      const rawEmail =
        typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

      const validationErrors: Array<{ field: string; message: string }> = [];
      if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
        validationErrors.push({
          field: 'email',
          message: 'A valid email address is required.',
        });
      }
      if (!rawPassword) {
        validationErrors.push({
          field: 'password',
          message: 'Password is required.',
        });
      }

      if (validationErrors.length > 0) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          validationErrors[0].message,
          validationErrors,
        );
      }

      const user = await UserModel.findOne({ email: rawEmail }).select('+passwordHash');
      if (!user) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
      }

      const matches = await bcrypt.compare(rawPassword, user.passwordHash);
      if (!matches) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
      }

      const userDto = formatUserResponse(user);
      const token = signAuthToken(userDto);

      res.json({
        success: true,
        data: {
          token,
          user: userDto,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

authRoutes.get(
  '/me',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      ensureDbReady();
      const user = await UserModel.findById(req.user?.id).lean();
      if (!user) {
        throw new AppError(404, 'USER_NOT_FOUND', 'User account no longer exists.');
      }
      res.json({
        success: true,
        data: {
          user: formatUserResponse(user),
        },
      });
    } catch (err) {
      next(err);
    }
  },
);
