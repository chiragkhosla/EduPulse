import { useState } from "react";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { ApiClientError } from "../services/apiClient";

const ROLE_OPTIONS = [
  { id: "teacher", label: "Teacher", subtitle: "Manage cohorts, predictions & advising alerts" },
  { id: "student", label: "Student", subtitle: "View own academic standing & advising notes" },
  { id: "admin", label: "Admin", subtitle: "Full departmental oversight & administration" }
];

const PLATFORM_HIGHLIGHTS = [
  {
    index: "01",
    title: "60-Day Early Risk Detection",
    description: "Score individual students or CSV cohorts from early engagement and assessment trends."
  },
  {
    index: "02",
    title: "Structured Advising & Interventions",
    description: "Assign follow-up plans, track deadlines, and monitor before-and-after risk change."
  },
  {
    index: "03",
    title: "Configurable Institutional Thresholds",
    description: "Align Low, Medium, and High risk boundaries to department policy without retraining."
  }
];

const focusRingClass =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1";

function LoginPage() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState("teacher");
  const [department, setDepartment] = useState("Computer Science & Engineering");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const handleModeSwitch = (nextMode) => {
    setMode(nextMode);
    setError(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await register({
          name,
          email,
          password,
          role,
          department
        });
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Authentication request failed.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    "w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-md placeholder:text-slate-400 transition-colors focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900";

  return (
    <div className="min-h-screen bg-white flex flex-col lg:flex-row">
      {/* Left Institutional Editorial Column */}
      <aside className="lg:w-[44%] bg-[#0F172A] text-slate-100 px-8 py-10 lg:px-14 lg:py-12 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-800">
        <div>
          <div className="flex items-center gap-2.5">
            <span
              className="w-7 h-7 rounded-[5px] bg-white text-slate-900 flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <svg viewBox="0 0 16 16" className="w-4 h-4" fill="none">
                <path
                  d="M2.5 11.5L5.75 7.25L8.75 9.5L13.5 4"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="13.5" cy="4" r="1.4" fill="#2563EB" />
              </svg>
            </span>
            <span className="text-[16px] font-bold tracking-tight font-display text-white">
              EduPulse
            </span>
          </div>

          <div className="mt-14 max-w-md">
            <p className="text-xs font-medium text-slate-400 tracking-wide">
              Academic Risk &amp; Advising Suite
            </p>
            <h1 className="mt-3 text-3xl lg:text-[34px] font-semibold tracking-tight text-white leading-[1.18]">
              Early academic risk monitoring built for faculty teams.
            </h1>
            <p className="mt-4 text-sm text-slate-400 leading-relaxed">
              Evaluate cohort risk probabilities, review student indicators, and coordinate timely
              academic support from a single institutional workspace.
            </p>
          </div>

          <div className="mt-12 max-w-md divide-y divide-slate-800 border-t border-b border-slate-800">
            {PLATFORM_HIGHLIGHTS.map((item) => (
              <div key={item.index} className="py-4 flex items-start gap-4">
                <span className="font-mono text-xs text-slate-500 pt-0.5 tabular-nums shrink-0">
                  {item.index}
                </span>
                <div>
                  <p className="text-sm font-medium text-slate-100">{item.title}</p>
                  <p className="text-xs text-slate-400 leading-relaxed mt-1">{item.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-12 pt-5 border-t border-slate-800 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-3">
          <span>EduPulse Institutional Platform</span>
          <span className="font-mono text-[11px] text-slate-400">OULAD 60-Day Model</span>
        </div>
      </aside>

      {/* Right Clean Auth Canvas */}
      <main className="flex-1 flex items-center justify-center px-6 py-12 sm:px-12 bg-white">
        <div className="w-full max-w-[390px]">
          <div className="mb-7">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
              {mode === "login" ? "Sign in to your account" : "Create an institutional account"}
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              {mode === "login"
                ? "Enter your university email and password to continue."
                : "Register as a Teacher, Student, or Department Administrator."}
            </p>
          </div>

          {/* Clean Underline Mode Tabs */}
          <div className="flex items-center gap-6 border-b border-slate-200 mb-6">
            <button
              type="button"
              onClick={() => handleModeSwitch("login")}
              className={`pb-2.5 text-sm font-medium border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap ${focusRingClass} ${
                mode === "login"
                  ? "border-slate-900 text-slate-900"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch("register")}
              className={`pb-2.5 text-sm font-medium border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap ${focusRingClass} ${
                mode === "register"
                  ? "border-slate-900 text-slate-900"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {mode === "register" && (
              <>
                <div>
                  <label
                    htmlFor="auth-name"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Prof. Ananya Deshmukh"
                    required
                    className={inputClass}
                  />
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-700 mb-1.5">
                    Account Role
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {ROLE_OPTIONS.map((opt) => {
                      const active = role === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setRole(opt.id)}
                          className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${focusRingClass} ${
                            active
                              ? "bg-slate-900 text-white border-slate-900"
                              : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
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
                  <input
                    id="auth-department"
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="Computer Science & Engineering"
                    className={inputClass}
                  />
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
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@edupulse.edu"
                required
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  required
                  className={`${inputClass} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className={`absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 rounded transition-colors cursor-pointer ${focusRingClass}`}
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
                className="px-3 py-2.5 text-xs font-medium text-red-700 bg-red-50/80 border border-red-200 rounded-md"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className={`w-full h-10 inline-flex items-center justify-center gap-2 px-4 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors duration-150 cursor-pointer disabled:opacity-60 ${focusRingClass}`}
            >
              <span>
                {submitting
                  ? mode === "login"
                    ? "Signing in..."
                    : "Creating account..."
                  : mode === "login"
                    ? "Sign In"
                    : "Create Account"}
              </span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}

export { LoginPage };
