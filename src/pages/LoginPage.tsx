import React, { useState } from 'react';
import {
  ArrowRight,
  BrainCircuit,
  Building2,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  Mail,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiClientError } from '../services/apiClient';
import type { UserRole } from '../types';

const ROLE_OPTIONS: { id: UserRole; label: string; subtitle: string }[] = [
  { id: 'teacher', label: 'Teacher', subtitle: 'Manage cohorts, predictions & advising alerts' },
  { id: 'student', label: 'Student', subtitle: 'View own academic standing & advising notes' },
  { id: 'admin', label: 'Admin', subtitle: 'Full departmental oversight & administration' },
];

const PLATFORM_HIGHLIGHTS = [
  {
    icon: BrainCircuit,
    title: '60-Day Early Risk Detection',
    description: 'Identify struggling students early using engagement and assessment trajectories.',
  },
  {
    icon: Users,
    title: 'Faculty Advising Workflows',
    description: 'Track follow-up interventions, severity queues, and advisor notes in one place.',
  },
  {
    icon: ShieldCheck,
    title: 'Role-Scoped Institutional Access',
    description: 'Dedicated workspaces for Teachers, Students, and Department Administrators.',
  },
];

const focusRingClass =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2';

export function LoginPage() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<UserRole>('teacher');
  const [department, setDepartment] = useState('Computer Science & Engineering');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleModeSwitch = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register({
          name,
          email,
          password,
          role,
          department,
        });
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Authentication request failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Institutional Panel */}
      <aside className="relative overflow-hidden lg:w-[45%] bg-gradient-to-br from-blue-950 via-blue-900 to-blue-800 text-white px-8 py-10 lg:px-14 lg:py-14 flex flex-col justify-between">
        <div
          className="absolute inset-0 bg-academic-grid pointer-events-none opacity-80"
          aria-hidden="true"
        />

        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shadow-xs">
              <GraduationCap className="w-5 h-5 text-white" aria-hidden="true" />
            </div>
            <div>
              <span className="text-xl font-bold tracking-tight font-display block leading-none">
                EduPulse
              </span>
              <span className="text-[11px] text-blue-200 font-medium tracking-wide">
                Academic Risk &amp; Advising Platform
              </span>
            </div>
          </div>

          <div className="mt-12 max-w-md">
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-200">
              Student Success Intelligence
            </p>
            <h1 className="mt-3 text-3xl lg:text-4xl font-bold leading-tight text-balance">
              Early Academic Risk Detection for Educators
            </h1>
            <p className="mt-4 text-sm text-blue-100/90 leading-relaxed">
              Sign in or create an institutional account to evaluate cohort risk, score uploaded
              records, and coordinate timely faculty advising.
            </p>
          </div>

          <ul className="mt-10 space-y-4 max-w-md" aria-label="Platform capabilities">
            {PLATFORM_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.title} className="flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-4 h-4 text-blue-200" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">{item.title}</p>
                    <p className="text-xs text-blue-100/80 leading-relaxed mt-0.5">
                      {item.description}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="relative z-10 mt-10 pt-6 border-t border-white/15 text-xs text-blue-200 flex flex-wrap items-center justify-between gap-4">
          <span>EduPulse Institutional Advising Suite</span>
          <span className="text-blue-100/90">OULAD Early-Warning Analytics</span>
        </div>
      </aside>

      {/* Right Auth Form */}
      <main className="flex-1 flex items-center justify-center px-6 py-10 sm:px-12">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8 shadow-sm">
          {/* Login / Register Segmented Control */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg border border-slate-200 mb-6">
            <button
              type="button"
              onClick={() => handleModeSwitch('login')}
              className={`px-3 py-2 text-xs font-semibold rounded-md transition-all duration-150 cursor-pointer ${focusRingClass} ${
                mode === 'login'
                  ? 'bg-white text-blue-700 border border-slate-200 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 border border-transparent'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('register')}
              className={`px-3 py-2 text-xs font-semibold rounded-md transition-all duration-150 cursor-pointer ${focusRingClass} ${
                mode === 'register'
                  ? 'bg-white text-blue-700 border border-slate-200 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 border border-transparent'
              }`}
            >
              Create Account
            </button>
          </div>

          <div className="mb-6">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              {mode === 'login' ? 'Sign in to EduPulse' : 'Register an account'}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              {mode === 'login'
                ? 'Enter your institutional email and password to continue.'
                : 'Create a Student, Teacher, or Admin institutional workspace account.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {mode === 'register' && (
              <>
                <div>
                  <label
                    htmlFor="auth-name"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Full Name
                  </label>
                  <div className="relative">
                    <User
                      className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Prof. Ananya Deshmukh"
                      required
                      className="w-full h-10 pl-9 pr-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-700 mb-1.5">
                    Account Role
                  </span>
                  <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg border border-slate-200">
                    {ROLE_OPTIONS.map((opt) => {
                      const active = role === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setRole(opt.id)}
                          className={`px-3 py-2 text-xs font-semibold rounded-md transition-all duration-150 whitespace-nowrap cursor-pointer ${focusRingClass} ${
                            active
                              ? 'bg-white text-blue-700 border border-slate-200 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900 border border-transparent'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500">
                    {ROLE_OPTIONS.find((r) => r.id === role)?.subtitle}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="auth-department"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Department
                  </label>
                  <div className="relative">
                    <Building2
                      className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-department"
                      type="text"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      placeholder="Computer Science & Engineering"
                      className="w-full h-10 pl-9 pr-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Institutional Email
              </label>
              <div className="relative">
                <Mail
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@edupulse.edu"
                  required
                  className="w-full h-10 pl-9 pr-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  required
                  className="w-full h-10 pl-9 pr-10 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className={`absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 rounded-md transition-colors cursor-pointer ${focusRingClass}`}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="px-3.5 py-2.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className={`w-full h-10 inline-flex items-center justify-center gap-2 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors duration-150 cursor-pointer disabled:opacity-60 ${focusRingClass}`}
            >
              <span>
                {submitting
                  ? mode === 'login'
                    ? 'Signing in...'
                    : 'Creating account...'
                  : mode === 'login'
                    ? 'Sign In'
                    : 'Create Account'}
              </span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
