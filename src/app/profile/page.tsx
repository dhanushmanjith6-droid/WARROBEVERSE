"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Database,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Ruler,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useWardrobe } from "@/context/WardrobeContext";
import { computeSizeRecommendation } from "@/lib/sizing-engine";
import type { BodyMeasurements, PrivacyLevel } from "@/types/wardrobe";

interface SystemStatus {
  geminiConfigured: boolean;
  fashnConfigured: boolean;
  supabaseConfigured: boolean;
  activePhotoTryOnEngine: string;
  liveTryOnEngine: string;
}

export default function ProfilePage() {
  const {
    profile,
    products,
    supabaseReady,
    updateProfile,
    updateMeasurements,
    signInWithSupabase,
    signUpWithSupabase,
    signOutSupabase,
  } = useWardrobe();

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [handle, setHandle] = useState(profile.handle);
  const [bio, setBio] = useState(profile.bio);
  const [defaultPrivacy, setDefaultPrivacy] = useState<PrivacyLevel>(
    profile.defaultPostPrivacy
  );
  const [storeConsent, setStoreConsent] = useState(profile.storeBodyPhotosConsent);

  const [measurements, setMeasurements] = useState<BodyMeasurements>(
    profile.measurements
  );
  const [profileSaved, setProfileSaved] = useState(false);
  const [measurementsSaved, setMeasurementsSaved] = useState(false);

  // Auth form state
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [authEmail, setAuthEmail] = useState(profile.email);
  const [authPassword, setAuthPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [authStatus, setAuthStatus] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [sysStatus, setSysStatus] = useState<SystemStatus | null>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setHandle(profile.handle);
    setBio(profile.bio);
    setDefaultPrivacy(profile.defaultPostPrivacy);
    setStoreConsent(profile.storeBodyPhotosConsent);
    setMeasurements(profile.measurements);
  }, [profile]);

  useEffect(() => {
    fetch("/api/ai/status")
      .then((r) => r.json())
      .then((d: SystemStatus) => setSysStatus(d))
      .catch(() => {});
  }, []);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({
      displayName: displayName.trim() || "Atelier Member",
      handle: handle.trim().startsWith("@")
        ? handle.trim()
        : `@${handle.trim() || "member"}`,
      bio: bio.trim(),
      defaultPostPrivacy: defaultPrivacy,
      storeBodyPhotosConsent: storeConsent,
    });
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2600);
  };

  const handleSaveMeasurements = (e: React.FormEvent) => {
    e.preventDefault();
    updateMeasurements(measurements);
    setMeasurementsSaved(true);
    setTimeout(() => setMeasurementsSaved(false), 2600);
  };

  const handleClearMeasurements = () => {
    const empty: BodyMeasurements = {
      heightCm: null,
      shoulderCm: null,
      chestCm: null,
      waistCm: null,
      hipCm: null,
      inseamCm: null,
    };
    setMeasurements(empty);
    updateMeasurements(empty);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthStatus(null);
    if (authMode === "signin") {
      const res = await signInWithSupabase(authEmail, authPassword);
      if (res.error) setAuthError(res.error);
      else setAuthStatus("Signed in successfully.");
    } else {
      const res = await signUpWithSupabase(authEmail, authPassword, displayName);
      if (res.error) setAuthError(res.error);
      else setAuthStatus(res.message || "Account created.");
    }
  };

  // Sample live size match preview across top & bottom products
  const sampleTop = products.find((p) => p.id === "prod-black-shirt");
  const sampleBottom = products.find((p) => p.id === "prod-selvedge-jeans");
  const topRec = sampleTop
    ? computeSizeRecommendation(measurements, sampleTop)
    : null;
  const bottomRec = sampleBottom
    ? computeSizeRecommendation(measurements, sampleBottom)
    : null;

  const parseOptionalNumber = (raw: string): number | null => {
    if (!raw.trim()) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-black/10 pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#8E6254]">
          Identity, Sizing &amp; Data Sovereignty
        </p>
        <h1 className="mt-1 font-editorial text-4xl font-semibold text-[#0B0A0C] sm:text-5xl">
          Profile, Body Measurements &amp; Settings
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[#5E5866]">
          Manage your creator profile, voluntarily enter optional body
          measurements for transparent garment size estimates, and control image
          privacy and Supabase cloud authentication.
        </p>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* LEFT: Voluntary Body Measurements & Fit Personalization */}
        <section
          aria-labelledby="measurements-heading"
          className="space-y-6 lg:col-span-7"
        >
          <form
            onSubmit={handleSaveMeasurements}
            className="rounded-3xl border border-black/10 bg-white p-6 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#EFEAF8] text-[#4B3B73]">
                  <Ruler className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2
                    id="measurements-heading"
                    className="font-editorial text-2xl font-semibold text-[#0B0A0C]"
                  >
                    Voluntary Body &amp; Size Personalization
                  </h2>
                  <p className="text-xs text-[#65606C]">
                    All fields are completely optional (in centimeters)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClearMeasurements}
                className="text-xs font-medium text-[#8E6254] hover:underline"
              >
                Clear All Measurements
              </button>
            </div>

            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#C89B8B]/35 bg-[#F4EFE8] p-3.5 text-xs text-[#3C3643]">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-[#8E6254]"
                aria-hidden="true"
              />
              <p>
                <strong>Zero-Inference Guarantee:</strong> WARDROBEVERSE never
                guesses your measurements or sensitive traits from your camera or
                photos, and never stores body photographs unless you explicitly
                click <em>Save Look</em>.
              </p>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {(
                [
                  ["heightCm", "Height (cm)", "140 – 210"],
                  ["shoulderCm", "Shoulder Width (cm)", "34 – 58"],
                  ["chestCm", "Chest / Bust (cm)", "70 – 135"],
                  ["waistCm", "Waist (cm)", "55 – 125"],
                  ["hipCm", "Hip (cm)", "75 – 140"],
                  ["inseamCm", "Inseam (cm)", "60 – 95"],
                ] as const
              ).map(([field, label, hint]) => (
                <div key={field}>
                  <label
                    htmlFor={`m-${field}`}
                    className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
                  >
                    {label}
                  </label>
                  <input
                    id={`m-${field}`}
                    type="text"
                    inputMode="decimal"
                    value={measurements[field] ?? ""}
                    onChange={(e) =>
                      setMeasurements((prev) => ({
                        ...prev,
                        [field]: parseOptionalNumber(e.target.value),
                      }))
                    }
                    placeholder={hint}
                    className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-[#FAF8F5] px-3.5 text-sm"
                  />
                </div>
              ))}
            </div>

            {/* Live Size Estimate Preview */}
            <div className="mt-6 grid gap-3 rounded-2xl border border-black/8 bg-[#FAF8F5] p-4 sm:grid-cols-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#65606C]">
                  Tailored Tops / Shirts Estimate
                </p>
                <p className="mt-1 text-lg font-bold text-[#0B0A0C]">
                  {topRec?.recommendedSize || "Enter Chest / Shoulder"}
                </p>
                <p className="mt-0.5 text-[11px] text-[#5E5866]">
                  {topRec?.fitNote}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#65606C]">
                  Trousers / Selvedge Jeans Estimate
                </p>
                <p className="mt-1 text-lg font-bold text-[#0B0A0C]">
                  {bottomRec?.recommendedSize || "Enter Waist / Hip"}
                </p>
                <p className="mt-0.5 text-[11px] text-[#5E5866]">
                  {bottomRec?.fitNote}
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-3">
              <button
                type="submit"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#0B0A0C] px-6 text-xs font-semibold uppercase tracking-[0.15em] text-white"
              >
                Save Measurement Profile
              </button>
              {measurementsSaved && (
                <span
                  role="status"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"
                >
                  <Check className="h-4 w-4" aria-hidden="true" /> Saved
                </span>
              )}
            </div>
          </form>

          {/* Profile & Privacy Preferences */}
          <form
            onSubmit={handleSaveProfile}
            className="rounded-3xl border border-black/10 bg-white p-6 shadow-xs"
          >
            <h2 className="font-editorial text-2xl font-semibold text-[#0B0A0C]">
              Profile &amp; Privacy Controls
            </h2>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="profile-name"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
                >
                  Display Name
                </label>
                <input
                  id="profile-name"
                  autoComplete="name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-handle"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
                >
                  Creator Handle
                </label>
                <input
                  id="profile-handle"
                  autoComplete="username"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm"
                />
              </div>
            </div>

            <div className="mt-4">
              <label
                htmlFor="profile-bio"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
              >
                Style Bio
              </label>
              <textarea
                id="profile-bio"
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="mt-1 w-full rounded-xl border border-black/15 bg-white p-3 text-sm"
              />
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="default-privacy"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
                >
                  Default Upload Privacy
                </label>
                <select
                  id="default-privacy"
                  value={defaultPrivacy}
                  onChange={(e) =>
                    setDefaultPrivacy(e.target.value as PrivacyLevel)
                  }
                  className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
                >
                  <option value="private">Private (Recommended)</option>
                  <option value="followers">Followers Only</option>
                  <option value="public">Public Community</option>
                </select>
              </div>

              <div className="flex items-center gap-3 rounded-2xl border border-black/10 bg-[#FAF8F5] px-4 py-3">
                <input
                  id="body-photo-consent"
                  type="checkbox"
                  checked={storeConsent}
                  onChange={(e) => setStoreConsent(e.target.checked)}
                  className="h-5 w-5 accent-[#0B0A0C]"
                />
                <label
                  htmlFor="body-photo-consent"
                  className="text-xs leading-snug text-[#3C3643]"
                >
                  Allow saving original photos alongside AI Try-On looks (off by
                  default)
                </label>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-3">
              <button
                type="submit"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#0B0A0C] px-6 text-xs font-semibold uppercase tracking-[0.15em] text-white"
              >
                Save Profile &amp; Privacy
              </button>
              {profileSaved && (
                <span
                  role="status"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"
                >
                  <Check className="h-4 w-4" aria-hidden="true" /> Updated
                </span>
              )}
            </div>
          </form>
        </section>

        {/* RIGHT: Supabase Authentication + Platform Engine Diagnostics */}
        <aside className="space-y-6 lg:col-span-5">
          {/* Authentication Card */}
          <div className="rounded-3xl border border-black/10 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#0B0A0C] text-[#DFB6A7]">
                  <Lock className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-editorial text-2xl font-semibold text-[#0B0A0C]">
                    Account &amp; Supabase Auth
                  </h2>
                  <p className="text-xs text-[#65606C]">
                    {supabaseReady
                      ? "Connected to Supabase Auth"
                      : "Running in Local Browser Studio Mode"}
                  </p>
                </div>
              </div>
            </div>

            {profile.authMode === "supabase" ? (
              <div className="mt-5 space-y-4">
                <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 p-3.5 text-xs text-emerald-900">
                  <UserCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Signed in as {profile.email}</span>
                </div>
                <button
                  type="button"
                  onClick={signOutSupabase}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-black/15 px-5 text-xs font-semibold"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Sign Out
                </button>
              </div>
            ) : (
              <form onSubmit={handleAuthSubmit} className="mt-5 space-y-3.5">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setAuthMode("signin")}
                    className={`flex-1 rounded-full py-2 text-xs font-semibold uppercase tracking-wider ${
                      authMode === "signin"
                        ? "bg-[#0B0A0C] text-white"
                        : "bg-[#F4EFE8] text-[#4E4955]"
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode("signup")}
                    className={`flex-1 rounded-full py-2 text-xs font-semibold uppercase tracking-wider ${
                      authMode === "signup"
                        ? "bg-[#0B0A0C] text-white"
                        : "bg-[#F4EFE8] text-[#4E4955]"
                    }`}
                  >
                    Create Account
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
                  >
                    Email Address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="auth-password"
                      className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      aria-pressed={showPassword}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      onClick={() => setShowPassword((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs text-[#65606C] hover:text-[#0B0A0C]"
                    >
                      {showPassword ? (
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={
                      authMode === "signin" ? "current-password" : "new-password"
                    }
                    minLength={8}
                    required
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm"
                  />
                </div>

                {authError && (
                  <p role="alert" className="text-xs font-medium text-red-700">
                    {authError}
                  </p>
                )}
                {authStatus && (
                  <p role="status" className="text-xs font-medium text-emerald-700">
                    {authStatus}
                  </p>
                )}

                <button
                  type="submit"
                  className="min-h-[46px] w-full rounded-full bg-rosegold-gradient text-xs font-bold uppercase tracking-[0.15em] text-[#0B0A0C]"
                >
                  {authMode === "signin" ? "Sign In" : "Create Account"}
                </button>
              </form>
            )}
          </div>

          {/* Live Platform Infrastructure & External Model Transparency Card */}
          <div className="rounded-3xl border border-black/10 bg-[#0B0A0C] p-6 text-[#FAF8F5]">
            <div className="flex items-center gap-2.5">
              <Database className="h-5 w-5 text-[#DFB6A7]" aria-hidden="true" />
              <h2 className="font-editorial text-2xl font-semibold text-white">
                Platform Engine Status
              </h2>
            </div>

            <dl className="mt-4 space-y-3 text-xs">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                <dt className="font-semibold uppercase tracking-wider text-[#DFB6A7]">
                  Mode A · Live Camera Engine
                </dt>
                <dd className="mt-1 text-[#EAE2D6]">
                  {sysStatus?.liveTryOnEngine ||
                    "MediaPipe Pose + Selfie Multiclass Segmentation + Three.js WebGL"}
                </dd>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                <dt className="font-semibold uppercase tracking-wider text-[#D8CEF0]">
                  Mode B · AI Photo Try-On Engine
                </dt>
                <dd className="mt-1 text-[#EAE2D6]">
                  {sysStatus?.activePhotoTryOnEngine || "Inspecting server..."}
                </dd>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                <dt className="font-semibold uppercase tracking-wider text-[#EAE2D6]">
                  Supabase PostgreSQL &amp; Storage
                </dt>
                <dd className="mt-1 text-[#B9B2C0]">
                  {sysStatus?.supabaseConfigured
                    ? "Connected via environment credentials (15 tables + RLS ready)."
                    : "Schema migrations ready in supabase/migrations/. Running locally in browser persistence mode until NEXT_PUBLIC_SUPABASE_URL is set."}
                </dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
}
