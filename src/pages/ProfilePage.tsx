import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  Briefcase,
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  KeyRound,
  Loader2,
  Mail,
  Monitor,
  Moon,
  Palette,
  Phone,
  ShieldCheck,
  Sun,
  User,
} from "lucide-react";
import { ThemePaletteGrid } from "@/components/ThemePaletteGrid";
import { useAuth } from "@/contexts/AuthContext";
import { ACCENT_THEMES, useTheme } from "@/contexts/ThemeContext";
import { supabase } from "@/lib/supabase";
import { ROLE_META } from "@/lib/permissions";
import { formatDateOnly, formatDateTime, isValidPhone } from "@/lib/validators";
import { RoleBadge } from "@/components/ui/StatusBadge";
import type { Employee } from "@/types/database";

const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB

export function ProfilePage() {
  const { profile, user, refreshAuthData } = useAuth();
  const { preference, setThemePreference } = useTheme();

  const [employee, setEmployee] = useState<Employee | null>(null);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name);
    setPhone(profile.phone ?? "");

    const fetchOwnEmployee = async () => {
      if (!supabase) return;
      const { data } = await supabase
        .from("employees")
        .select("*")
        .eq("profile_id", profile.id)
        .maybeSingle();
      if (data) setEmployee(data as Employee);
    };
    void fetchOwnEmployee();
  }, [profile]);

  if (!profile) return null;

  const initials = profile.full_name
    .split(" ")
    .map((s) => s[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !supabase) return;

    setError(null);
    setNotice(null);

    if (file.size > MAX_AVATAR_BYTES) {
      setError("Profile photo must be under 2 MB.");
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Please select a JPG, PNG, or WebP image.");
      return;
    }

    setUploadingPhoto(true);
    const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const filePath = `${profile.id}/avatar_${Date.now()}.${ext}`;

    const { error: upErr } = await supabase.storage
      .from("avatars")
      .upload(filePath, file, { upsert: true });

    if (upErr) {
      setUploadingPhoto(false);
      setError(upErr.message);
      return;
    }

    const { data: pubData } = supabase.storage.from("avatars").getPublicUrl(filePath);
    const avatarUrl = pubData.publicUrl;

    const { error: profErr } = await supabase
      .from("profiles")
      .update({ avatar_url: avatarUrl })
      .eq("id", profile.id);

    setUploadingPhoto(false);
    if (profErr) {
      setError(profErr.message);
      return;
    }

    await refreshAuthData();
    setNotice("Profile photo updated across your CRM workspace.");
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setError(null);
    setNotice(null);

    if (fullName.trim().length < 2) {
      setError("Full name must be at least 2 characters.");
      return;
    }
    if (phone.trim() && !isValidPhone(phone)) {
      setError("Please enter a valid 10–15 digit phone number.");
      return;
    }

    setSavingProfile(true);
    const { error: upErr } = await supabase
      .from("profiles")
      .update({
        full_name: fullName.trim(),
        phone: phone.trim() || null,
      })
      .eq("id", profile.id);

    setSavingProfile(false);
    if (upErr) {
      setError(upErr.message);
      return;
    }

    await refreshAuthData();
    setNotice("Personal profile details saved.");
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setError(null);
    setNotice(null);

    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Password confirmation does not match.");
      return;
    }

    setSavingPassword(true);
    const { error: pwdErr } = await supabase.auth.updateUser({ password: newPassword });
    setSavingPassword(false);

    if (pwdErr) {
      setError(pwdErr.message);
      return;
    }

    setNewPassword("");
    setConfirmPassword("");
    setNotice("Your login password has been updated.");
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Profile Cover & Identity Card */}
      <section className="crm-surface rounded-2xl overflow-hidden shadow-sm">
        <div className="relative h-40 sm:h-48 bg-[#0A1D37]">
          <img
            src="/images/solar-operations.jpg"
            alt="TURZON SOLAR executive cover"
            onError={(e) => {
              e.currentTarget.src = "/images/solar-banner.jpg";
            }}
            className="w-full h-full object-cover object-center opacity-75"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#071529]/90 via-[#0A1D37]/40 to-transparent"
            aria-hidden="true"
          />
        </div>

        <div className="px-5 sm:px-8 pb-6 pt-3">
          <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              {/* Avatar with Upload Button (negative margin only on avatar so name never overlaps cover) */}
              <div className="relative -mt-14 sm:-mt-16 w-24 h-24 sm:w-28 sm:h-28 rounded-2xl border-4 border-[var(--bg-surface)] bg-[var(--accent-primary)] text-white shadow-lg overflow-hidden shrink-0 flex items-center justify-center">
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={profile.full_name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="font-display text-2xl sm:text-3xl font-extrabold">
                    {initials}
                  </span>
                )}
                <label
                  className="absolute bottom-1.5 right-1.5 w-8 h-8 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white flex items-center justify-center cursor-pointer shadow-md transition-colors"
                  title="Upload profile photo"
                >
                  {uploadingPhoto ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Camera className="w-4 h-4" />
                  )}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingPhoto}
                    onChange={(e) => void handleAvatarUpload(e)}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="pb-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">
                    {profile.full_name}
                  </h2>
                  <RoleBadge role={profile.role} />
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--accent-primary)]">
                    <Briefcase className="w-4 h-4" />
                    {employee?.designation ?? ROLE_META[profile.role].label}
                  </span>
                  {employee?.department && (
                    <span className="inline-flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-[var(--text-muted)]" />
                      {employee.department}
                    </span>
                  )}
                  {employee?.employee_code && (
                    <span className="font-mono text-xs px-2 py-0.5 rounded bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)]">
                      {employee.employee_code}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="text-xs text-[var(--text-muted)] space-y-0.5 sm:text-right">
              <div>Last Login: {formatDateTime(profile.last_login_at)}</div>
              {employee?.joining_date && (
                <div className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  Joined {formatDateOnly(employee.joining_date)}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Designation & Role Overview */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="crm-surface rounded-2xl p-4 space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
            <Briefcase className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            Designation
          </div>
          <div className="font-display text-base font-bold text-[var(--text-primary)]">
            {employee?.designation ?? ROLE_META[profile.role].label}
          </div>
          <div className="text-xs text-[var(--text-muted)]">
            {employee?.department ?? "TURZON SOLAR"}
          </div>
        </div>

        <div className="crm-surface rounded-2xl p-4 space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
            Access Authority
          </div>
          <div className="font-display text-base font-bold text-[var(--text-primary)]">
            {ROLE_META[profile.role].label}
          </div>
          <div className="text-xs text-[var(--text-muted)] line-clamp-2">
            {ROLE_META[profile.role].description}
          </div>
        </div>

        <div className="crm-surface rounded-2xl p-4 space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5 text-sky-500" />
            Corporate Account
          </div>
          <div className="font-semibold text-sm text-[var(--text-primary)] truncate">
            {user?.email ?? profile.email}
          </div>
          <div className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
            Active Employee Account
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Edit Personal Details */}
        <form onSubmit={handleSaveProfile} className="crm-surface rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-[var(--accent-primary)]" />
            <h3 className="font-display text-base font-bold">Personal Information</h3>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Full Name *
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="crm-input w-full rounded-xl px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Phone Number
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="crm-input w-full rounded-xl pl-10 pr-4 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold disabled:opacity-60"
            >
              {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Profile
            </button>
          </div>
        </form>

        {/* Change Password */}
        <form onSubmit={handleChangePassword} className="crm-surface rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[var(--accent-primary)]" />
            <h3 className="font-display text-base font-bold">Security &amp; Password</h3>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              New Password (min 8 chars)
            </label>
            <input
              type="password"
              minLength={8}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new password"
              className="crm-input w-full rounded-xl px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Confirm New Password
            </label>
            <input
              type="password"
              minLength={8}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              className="crm-input w-full rounded-xl px-3.5 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={savingPassword}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--accent-navy)] hover:opacity-90 text-white text-sm font-semibold disabled:opacity-60"
            >
              {savingPassword && <Loader2 className="w-4 h-4 animate-spin" />}
              Update Password
            </button>
          </div>
        </form>
      </div>

      {/* Theme Accent Selector & Mode */}
      <section className="crm-surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-[var(--accent-primary)]" />
            <div>
              <h3 className="font-display text-base font-bold">
                Workspace Color Theme ({ACCENT_THEMES.length} Themes)
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Pick a crisp Light sidebar or Vibrant colorful theme — changes apply across the whole CRM.
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-1 gap-1">
            {(
              [
                { value: "light", label: "Light", icon: Sun },
                { value: "dark", label: "Dark", icon: Moon },
                { value: "system", label: "Auto", icon: Monitor },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = preference === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setThemePreference(opt.value)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    active
                      ? "bg-[var(--bg-surface)] text-[var(--accent-primary)] shadow-xs"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <ThemePaletteGrid />
      </section>
    </div>
  );
}
