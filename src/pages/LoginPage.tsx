import React, { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Monitor,
  Moon,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  Sun,
  Users,
  Wrench,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { ALL_ROLES, ROLE_META } from "@/lib/permissions";
import { isValidEmail } from "@/lib/validators";
import type { AppRole } from "@/types/database";

type AuthMode = "password" | "otp_login" | "forgot_password";

export function LoginPage() {
  const {
    session,
    profile,
    signIn,
    requestEmailOtp,
    signInWithEmailOtp,
    resetPasswordWithEmailOtp,
    authError,
    isConfigured,
    loading,
  } = useAuth();
  const { preference, resolvedTheme, setThemePreference } = useTheme();

  const [mode, setMode] = useState<AuthMode>("password");
  const [selectedRole, setSelectedRole] = useState<AppRole | "all">("all");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [countdown, setCountdown] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [countdown]);

  if (!loading && session && profile) {
    return <Navigate to="/" replace />;
  }

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setFormError(null);
    setSuccessMsg(null);
    setOtpSent(false);
    setOtpCode("");
    setNewPassword("");
    setConfirmPassword("");
    setCountdown(0);
  };

  const handlePasswordSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMsg(null);

    if (!isValidEmail(email)) {
      setFormError("Please enter a valid work email address.");
      return;
    }
    if (password.length < 6) {
      setFormError("Password must be at least 6 characters.");
      return;
    }

    setSubmitting(true);
    const { error } = await signIn(email, password, selectedRole);
    setSubmitting(false);

    if (error) {
      setFormError(error);
    }
  };

  const handleSendOtp = async () => {
    setFormError(null);
    setSuccessMsg(null);

    if (!isValidEmail(email)) {
      setFormError("Please enter a valid work email address.");
      return;
    }

    const purpose = mode === "otp_login" ? "login" : "reset_password";
    setSubmitting(true);
    const { error, message } = await requestEmailOtp(email, purpose);
    setSubmitting(false);

    if (error) {
      setFormError(error);
      return;
    }

    setOtpSent(true);
    setCountdown(60);
    setSuccessMsg(message ?? `A 6-digit verification OTP has been sent to ${email.trim()}.`);
  };

  const handleVerifyOtpLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!otpSent) {
      await handleSendOtp();
      return;
    }
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setFormError("Enter the 6-digit numeric OTP sent to your work email.");
      return;
    }

    setSubmitting(true);
    const { error } = await signInWithEmailOtp(email, otpCode, selectedRole);
    setSubmitting(false);

    if (error) {
      setFormError(error);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!otpSent) {
      await handleSendOtp();
      return;
    }
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setFormError("Enter the 6-digit numeric OTP sent to your work email.");
      return;
    }
    if (newPassword.length < 8) {
      setFormError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setFormError("New password and confirmation do not match.");
      return;
    }

    setSubmitting(true);
    const { error, message } = await resetPasswordWithEmailOtp(email, otpCode, newPassword);
    setSubmitting(false);

    if (error) {
      setFormError(error);
      return;
    }

    setMode("password");
    setOtpSent(false);
    setOtpCode("");
    setPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setCountdown(0);
    setSuccessMsg(message ?? "Password updated successfully. Please sign in with your new password.");
  };

  const cycleTheme = () => {
    if (preference === "system") setThemePreference("light");
    else if (preference === "light") setThemePreference("dark");
    else setThemePreference("system");
  };

  const heading =
    mode === "password"
      ? {
          title: "Sign In to Your Workspace",
          subtitle: "Enter your corporate email and password or sign in with a 6-digit Email OTP.",
        }
      : mode === "otp_login"
        ? {
            title: "Sign In with Email OTP",
            subtitle: "Enter your work email to receive a 6-digit one-time verification code.",
          }
        : {
            title: "Reset Password",
            subtitle: "Verify your work email with a 6-digit OTP to set a new password.",
          };

  const pillars = [
    {
      icon: PhoneCall,
      title: "Calling & Follow-ups",
      desc: "Structured daily call queues, reminders & response timelines.",
    },
    {
      icon: FileText,
      title: "Sales & Solar Quotes",
      desc: "Site visit tracking, deal pipeline & branded PDF proposals.",
    },
    {
      icon: Wrench,
      title: "Project Execution",
      desc: "End-to-end solar installation milestones & site photos.",
    },
    {
      icon: Users,
      title: "HR & Team Control",
      desc: "Attendance, leave approvals, tasks & role-based access.",
    },
  ];

  return (
    <div className="min-h-dvh flex flex-col lg:flex-row bg-[var(--bg-canvas)]">
      {/* Left Brand Showcase — Architectural Solar Photography + Deep Navy Scrim */}
      <div className="lg:w-[46%] bg-[#071529] text-white p-8 sm:p-12 flex flex-col justify-between relative overflow-hidden border-b lg:border-b-0 lg:border-r border-white/10">
        <img
          src="/images/solar-hero.jpg"
          alt="TURZON SOLAR rooftop solar installation"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
        />
        <div
          className="absolute inset-0 bg-gradient-to-b from-[#061326]/85 via-[#091D38]/75 to-[#061326]/95"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center gap-3.5">
          <div className="bg-white rounded-2xl px-3.5 py-2 shadow-lg">
            <img
              src="/images/company-logo.png"
              alt="TRUZON SOLAR"
              className="h-9 sm:h-10 w-auto object-contain"
            />
          </div>
          <div className="hidden sm:block">
            <div className="text-[11px] uppercase tracking-[0.18em] text-emerald-300 font-semibold">
              Enterprise Solar CRM
            </div>
            <div className="text-xs text-slate-300">Business Operations Portal</div>
          </div>
        </div>

        <div className="relative z-10 my-10 lg:my-0 space-y-6 max-w-lg">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-sm border border-white/20 text-xs font-medium text-amber-300">
            <Sun className="w-3.5 h-3.5" />
            Internal Enterprise Portal
          </div>

          <h1 className="font-display text-3xl sm:text-4xl font-extrabold leading-[1.15] tracking-tight text-white drop-shadow-sm">
            Powering Every Solar Lead, Proposal &amp; Installation.
          </h1>

          <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
            A unified operational workspace built for TURZON SOLAR leadership, telecalling teams,
            sales engineers, project managers, and HR.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {pillars.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-xl bg-[#071529]/65 backdrop-blur-sm border border-white/15 px-4 py-3.5 hover:bg-[#0B2242]/75 transition-colors"
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    {item.title}
                  </div>
                  <div className="text-xs text-slate-200/90 mt-1 leading-relaxed">{item.desc}</div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 pt-6 border-t border-white/15 text-xs text-slate-300 flex flex-wrap items-center justify-between gap-2">
          <span>TURZON SOLAR COMPANY</span>
          <span>
            Designed &amp; Developed by <strong className="text-white">SYQORVA TECHNOLOGIES</strong>
          </span>
        </div>
      </div>

      {/* Right Authentication Panel */}
      <div className="flex-1 flex flex-col justify-between p-5 sm:p-10 lg:p-14">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={cycleTheme}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] shadow-xs"
          >
            {preference === "system" ? (
              <Monitor className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            ) : resolvedTheme === "dark" ? (
              <Moon className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-amber-500" />
            )}
            <span className="capitalize">{preference} theme</span>
          </button>
        </div>

        <div className="w-full max-w-[440px] mx-auto my-auto py-6">
          <div className="crm-surface rounded-2xl p-6 sm:p-8 shadow-xl shadow-slate-900/5 dark:shadow-black/30">
            <div className="mb-6">
              {mode !== "password" && (
                <button
                  type="button"
                  onClick={() => switchMode("password")}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A1D37] dark:text-emerald-400 hover:underline mb-3"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Password Sign In
                </button>
              )}
              <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                {heading.title}
              </h2>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">{heading.subtitle}</p>
            </div>

            {!isConfigured && (
              <div className="mb-5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200 space-y-1.5">
                <div className="flex items-center gap-2 font-bold">
                  <Database className="w-4 h-4 shrink-0" />
                  Database Connection Required
                </div>
                <p>
                  Configure <code className="break-all font-mono">.env.local</code> with your
                  project keys to enable sign-in.
                </p>
              </div>
            )}

            {successMsg && (
              <div
                role="status"
                className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-sm text-emerald-700 dark:text-emerald-300"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            {(formError || authError) && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-sm text-rose-700 dark:text-rose-300"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError || authError}</span>
              </div>
            )}

            {/* MODE 1: Email + Password Sign In */}
            {mode === "password" && (
              <form onSubmit={handlePasswordSignIn} className="space-y-4" noValidate>
                <div>
                  <label
                    htmlFor="login-role"
                    className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
                  >
                    Sign In As (Role)
                  </label>
                  <div className="relative">
                    <ShieldCheck className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      id="login-role"
                      value={selectedRole}
                      onChange={(e) => setSelectedRole(e.target.value as AppRole | "all")}
                      className="crm-input w-full rounded-xl pl-10 pr-4 py-2.5 text-sm font-medium"
                    >
                      <option value="all">All Roles (Auto-Detect)</option>
                      {ALL_ROLES.map((role) => (
                        <option key={role} value={role}>
                          {ROLE_META[role].label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
                  >
                    Work Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@turzonsolar.com"
                      className="crm-input w-full rounded-xl pl-10 pr-4 py-2.5 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="crm-input w-full rounded-xl pl-10 pr-11 py-2.5 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => switchMode("otp_login")}
                      className="inline-flex items-center gap-1.5 font-semibold text-[#0E9F6E] dark:text-emerald-400 hover:underline"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      Login with Email OTP
                    </button>
                    <button
                      type="button"
                      onClick={() => switchMode("forgot_password")}
                      className="font-semibold text-[var(--text-secondary)] hover:text-[#0A1D37] dark:hover:text-white hover:underline"
                    >
                      Forgot Password?
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || !isConfigured}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0A1D37] hover:bg-[#13325C] dark:bg-[#10B981] dark:hover:bg-[#059669] disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold py-2.5 px-4 text-sm transition-colors shadow-sm"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{submitting ? "Signing In..." : "Sign In to TURZON CRM"}</span>
                </button>
              </form>
            )}

            {/* MODE 2: Login with 6-Digit Email OTP */}
            {mode === "otp_login" && (
              <form onSubmit={handleVerifyOtpLogin} className="space-y-4" noValidate>
                <div>
                  <label
                    htmlFor="otp-login-role"
                    className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
                  >
                    Sign In As (Role)
                  </label>
                  <div className="relative">
                    <ShieldCheck className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      id="otp-login-role"
                      value={selectedRole}
                      disabled={otpSent}
                      onChange={(e) => setSelectedRole(e.target.value as AppRole | "all")}
                      className="crm-input w-full rounded-xl pl-10 pr-4 py-2.5 text-sm font-medium disabled:opacity-70"
                    >
                      <option value="all">All Roles (Auto-Detect)</option>
                      {ALL_ROLES.map((role) => (
                        <option key={role} value={role}>
                          {ROLE_META[role].label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="otp-login-email"
                    className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
                  >
                    Work Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="otp-login-email"
                      type="email"
                      autoComplete="email"
                      required
                      disabled={otpSent}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@turzonsolar.com"
                      className="crm-input w-full rounded-xl pl-10 pr-4 py-2.5 text-sm disabled:opacity-70"
                    />
                  </div>
                </div>

                {otpSent && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="otp-login-code"
                        className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]"
                      >
                        6-Digit Email OTP
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setOtpSent(false);
                          setOtpCode("");
                          setCountdown(0);
                        }}
                        className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        Change email
                      </button>
                    </div>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="otp-login-code"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        required
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        placeholder="••••••"
                        className="crm-input w-full rounded-xl pl-10 pr-4 py-2.5 text-base font-mono tracking-[0.35em]"
                      />
                    </div>

                    <div className="mt-2.5 flex items-center justify-between text-xs">
                      <span className="text-[var(--text-muted)]">
                        {countdown > 0 ? `Resend OTP in ${countdown}s` : "Didn't receive the code?"}
                      </span>
                      <button
                        type="button"
                        disabled={countdown > 0 || submitting}
                        onClick={() => void handleSendOtp()}
                        className="inline-flex items-center gap-1 font-semibold text-[#0E9F6E] dark:text-emerald-400 hover:underline disabled:opacity-40 disabled:no-underline"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Resend OTP
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || !isConfigured}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0A1D37] hover:bg-[#13325C] dark:bg-[#10B981] dark:hover:bg-[#059669] disabled:opacity-50 text-white font-semibold py-2.5 px-4 text-sm transition-colors shadow-sm"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {!otpSent
                      ? submitting
                        ? "Sending OTP..."
                        : "Send 6-Digit Email OTP"
                      : submitting
                        ? "Verifying..."
                        : "Verify OTP & Sign In"}
                  </span>
                </button>
              </form>
            )}

            {/* MODE 3: Forgot Password / Reset Password */}
            {mode === "forgot_password" && (
              <form onSubmit={handleResetPasswordSubmit} className="space-y-4" noValidate>
                <div>
                  <label
                    htmlFor="reset-email"
                    className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
                  >
                    Work Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reset-email"
                      type="email"
                      autoComplete="email"
                      required
                      disabled={otpSent}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@turzonsolar.com"
                      className="crm-input w-full rounded-xl pl-10 pr-4 py-2.5 text-sm disabled:opacity-70"
                    />
                  </div>
                </div>

                {otpSent && (
                  <>
                    <div>
                      <label
                        htmlFor="reset-otp-code"
                        className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
                      >
                        6-Digit Verification OTP
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="reset-otp-code"
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          required
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                          placeholder="••••••"
                          className="crm-input w-full rounded-xl pl-10 pr-4 py-2.5 text-base font-mono tracking-[0.35em]"
                        />
                      </div>
                      <div className="mt-2 flex items-center justify-between text-xs">
                        <span className="text-[var(--text-muted)]">
                          {countdown > 0 ? `Resend OTP in ${countdown}s` : "Ready to resend OTP"}
                        </span>
                        <button
                          type="button"
                          disabled={countdown > 0 || submitting}
                          onClick={() => void handleSendOtp()}
                          className="inline-flex items-center gap-1 font-semibold text-[#0E9F6E] dark:text-emerald-400 hover:underline disabled:opacity-40 disabled:no-underline"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Resend OTP
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="reset-new-password"
                        className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
                      >
                        New Password (min 8 characters)
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="reset-new-password"
                          type={showNewPassword ? "text" : "password"}
                          autoComplete="new-password"
                          minLength={8}
                          required
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Enter new password"
                          className="crm-input w-full rounded-xl pl-10 pr-11 py-2.5 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassword((s) => !s)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1"
                          aria-label={showNewPassword ? "Hide password" : "Show password"}
                        >
                          {showNewPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="reset-confirm-password"
                        className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
                      >
                        Confirm New Password
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="reset-confirm-password"
                          type={showNewPassword ? "text" : "password"}
                          autoComplete="new-password"
                          minLength={8}
                          required
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Re-enter new password"
                          className="crm-input w-full rounded-xl pl-10 pr-4 py-2.5 text-sm"
                        />
                      </div>
                    </div>
                  </>
                )}

                <button
                  type="submit"
                  disabled={submitting || !isConfigured}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0A1D37] hover:bg-[#13325C] dark:bg-[#10B981] dark:hover:bg-[#059669] disabled:opacity-50 text-white font-semibold py-2.5 px-4 text-sm transition-colors shadow-sm"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {!otpSent
                      ? submitting
                        ? "Sending OTP..."
                        : "Send 6-Digit Reset OTP"
                      : submitting
                        ? "Updating Password..."
                        : "Verify OTP & Reset Password"}
                  </span>
                </button>
              </form>
            )}
          </div>
        </div>

        <div className="text-center text-xs text-[var(--text-muted)]">
          Designed &amp; Developed by{" "}
          <strong className="text-[var(--text-primary)]">SYQORVA TECHNOLOGIES</strong>
        </div>
      </div>
    </div>
  );
}
