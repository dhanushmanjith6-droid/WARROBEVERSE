"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Award,
  Bookmark,
  Camera,
  Check,
  Gem,
  Loader2,
  Palette,
  Ruler,
  Scissors,
  ShieldCheck,
  Sparkles,
  Wand2,
} from "lucide-react";
import { useWardrobe } from "@/context/WardrobeContext";
import {
  SKIN_TONE_OPTIONS,
  type PerfectMatchOutfit,
  type PerfectMatchResponse,
  type SkinToneId,
  type SkinUndertone,
} from "@/lib/perfect-match-engine";

const UNDERTONES: Array<{ id: SkinUndertone; label: string; hint: string }> = [
  { id: "warm", label: "Warm", hint: "Golden / peachy glow" },
  { id: "neutral", label: "Neutral", hint: "Balanced warm & cool" },
  { id: "olive", label: "Olive", hint: "Warm-green / bronze" },
  { id: "cool", label: "Cool", hint: "Rosy / blue undertone" },
];

const SIZES = ["XS", "S", "M", "L", "XL", "XXL", "Free Size"];

export default function PerfectMatchPage() {
  const router = useRouter();
  const {
    profile,
    allTryOnGarments,
    selectOutfitForTryOn,
    saveOutfitCombination,
  } = useWardrobe();

  const [occasion, setOccasion] = useState("College Farewell");
  const [skinTone, setSkinTone] = useState<SkinToneId>("warm_wheatish");
  const [undertone, setUndertone] = useState<SkinUndertone>("warm");
  const [preferredSize, setPreferredSize] = useState("M");
  const [bodySilhouette, setBodySilhouette] = useState("Tailored & Structured");
  const [weather, setWeather] = useState("Pleasant Evening (22°C)");
  const [budget, setBudget] = useState("₹5,000 – ₹18,000");
  const [fabricPreference, setFabricPreference] = useState("Any");
  const [styleVibe, setStyleVibe] = useState("Modern Luxury");
  const [extraNotes, setExtraNotes] = useState("");

  // Optional voluntary body measurement overrides pre-populated from Profile
  const [heightCm, setHeightCm] = useState<string>(
    profile.measurements.heightCm ? String(profile.measurements.heightCm) : ""
  );
  const [chestCm, setChestCm] = useState<string>(
    profile.measurements.chestCm ? String(profile.measurements.chestCm) : ""
  );
  const [waistCm, setWaistCm] = useState<string>(
    profile.measurements.waistCm ? String(profile.measurements.waistCm) : ""
  );
  const [hipCm, setHipCm] = useState<string>(
    profile.measurements.hipCm ? String(profile.measurements.hipCm) : ""
  );

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PerfectMatchResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const didAutoRun = useRef(false);

  const toNum = (s: string) => {
    const n = Number(s);
    return Number.isFinite(n) && n > 0 ? n : null;
  };

  const runPerfectMatch = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/ai/perfect-match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          occasion,
          skinTone,
          undertone,
          preferredSize,
          bodySilhouette,
          weather,
          budget,
          fabricPreference,
          styleVibe,
          measurements: {
            heightCm: toNum(heightCm),
            chestCm: toNum(chestCm),
            waistCm: toNum(waistCm),
            hipCm: toNum(hipCm),
            shoulderCm: profile.measurements.shoulderCm ?? null,
            inseamCm: profile.measurements.inseamCm ?? null,
          },
          extraNotes,
          availableGarments: allTryOnGarments.map((g) => ({
            id: g.id,
            source: g.source,
            name: g.name,
            brand: g.brand,
            categorySlug: g.categorySlug,
            garmentType: g.garmentType,
            zone: g.zone,
            colorName: g.colorName,
            colorHex: g.colorHex,
            fabric: g.fabric,
            imageUrl: g.imageUrl,
            renderConfig: g.renderConfig,
          })),
        }),
      });
      const json = (await res.json()) as PerfectMatchResponse & { error?: string };
      if (!res.ok || !json.matches) {
        setErrorMsg(json.error || "Could not compute Perfect Match.");
        return;
      }
      setResult(json);
    } catch {
      setErrorMsg("Network error while contacting AI Perfect Match.");
    } finally {
      setLoading(false);
    }
  }, [
    allTryOnGarments,
    bodySilhouette,
    budget,
    chestCm,
    extraNotes,
    fabricPreference,
    heightCm,
    hipCm,
    occasion,
    preferredSize,
    profile.measurements.inseamCm,
    profile.measurements.shoulderCm,
    skinTone,
    styleVibe,
    undertone,
    waistCm,
    weather,
  ]);

  useEffect(() => {
    if (didAutoRun.current || allTryOnGarments.length === 0) return;
    didAutoRun.current = true;
    void runPerfectMatch();
  }, [allTryOnGarments.length, runPerfectMatch]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runPerfectMatch();
  };

  const resolveIds = (match: PerfectMatchOutfit): string[] => {
    const ids: string[] = [];
    for (const id of match.matchedGarmentIds || []) {
      if (allTryOnGarments.some((g) => g.id === id) && !ids.includes(id)) {
        ids.push(id);
      }
    }
    for (const p of match.outfitPieces || []) {
      if (
        p.garmentId &&
        allTryOnGarments.some((g) => g.id === p.garmentId) &&
        !ids.includes(p.garmentId)
      ) {
        ids.push(p.garmentId);
      }
    }
    if (ids.length === 0 && allTryOnGarments[0]) {
      ids.push(allTryOnGarments[0].id);
    }
    return ids;
  };

  const handleLaunchTryOn = (
    match: PerfectMatchOutfit,
    mode: "live" | "photo"
  ) => {
    const ids = resolveIds(match);
    selectOutfitForTryOn(ids[0], ids[1] ?? null);
    const params = new URLSearchParams();
    if (mode === "photo") params.set("mode", "photo");
    params.set("garment", ids[0]);
    if (ids[1]) params.set("layer", ids[1]);
    router.push(`/try-on?${params.toString()}`);
  };

  const handleSaveMatch = (match: PerfectMatchOutfit) => {
    const ids = resolveIds(match);
    const linked = ids
      .map((id) => allTryOnGarments.find((g) => g.id === id))
      .filter(Boolean) as typeof allTryOnGarments;

    saveOutfitCombination({
      id: `pm-saved-${Date.now()}`,
      title: match.title,
      occasion,
      weather,
      styleVibe,
      itemIds: ids,
      garments: linked,
      footwearSuggestion: match.footwear,
      accessoriesSuggestion: match.accessories.join(", "),
      hairstyleSuggestion: match.hairstyle,
      colorPalette: match.paletteSwatches.map((s) => s.hex),
      stylingNotes: `${match.whyItFlattersYou} (Est. Size: ${match.recommendedSize})`,
      aiGenerated: true,
      createdAt: new Date().toISOString(),
    });
    setSavedIds((prev) => ({ ...prev, [match.id]: true }));
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="border-b border-black/10 pb-6">
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.22em] text-[#8E6254]">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Personal Color Analysis × Fit &amp; Occasion AI
        </p>
        <h1 className="mt-1 font-editorial text-4xl font-semibold text-[#0B0A0C] sm:text-5xl">
          AI Perfect Match Finder
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-[#5E5866]">
          Select your occasion, voluntary skin tone &amp; undertone, size or
          measurements, silhouette goal, weather, and fabric preferences. Our
          Google Gemini matchmaker scores your wardrobe, uploaded folder clothes,
          and designer catalog to pinpoint your most flattering outfits.
        </p>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* LEFT COLUMN: VOLUNTARY PERSONAL SPECS FORM */}
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-3xl border border-black/10 bg-white p-6 shadow-xs lg:col-span-5"
        >
          {/* 1. Voluntary Skin Tone & Undertone Picker */}
          <fieldset>
            <legend className="text-xs font-semibold uppercase tracking-wider text-[#4E4955]">
              1. Skin Tone (Voluntary Color Harmony Selection)
            </legend>
            <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {SKIN_TONE_OPTIONS.map((tone) => {
                const selected = skinTone === tone.id;
                return (
                  <button
                    key={tone.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setSkinTone(tone.id)}
                    className={`flex items-center gap-2.5 rounded-2xl border p-2.5 text-left transition ${
                      selected
                        ? "border-[#0B0A0C] bg-[#F4EFE8] ring-1 ring-[#0B0A0C]"
                        : "border-black/10 bg-white hover:border-[#C89B8B]"
                    }`}
                  >
                    <span
                      className="h-7 w-7 shrink-0 rounded-full border border-black/15 shadow-inner"
                      style={{ backgroundColor: tone.swatchHex }}
                      aria-hidden="true"
                    />
                    <span className="text-xs font-semibold leading-tight text-[#0B0A0C]">
                      {tone.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#65606C]">
                Undertone
              </p>
              <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {UNDERTONES.map((ut) => {
                  const selected = undertone === ut.id;
                  return (
                    <button
                      key={ut.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setUndertone(ut.id)}
                      className={`rounded-xl border px-2.5 py-2 text-center transition ${
                        selected
                          ? "border-[#0B0A0C] bg-[#0B0A0C] text-white"
                          : "border-black/12 bg-[#FAF8F5] text-[#2E2936] hover:border-[#C89B8B]"
                      }`}
                    >
                      <span className="block text-xs font-semibold">
                        {ut.label}
                      </span>
                      <span
                        className={`block text-[9px] ${
                          selected ? "text-[#D8CEF0]" : "text-[#65606C]"
                        }`}
                      >
                        {ut.hint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </fieldset>

          {/* 2. Occasion, Weather & Style */}
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="pm-occasion"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
              >
                2. Occasion
              </label>
              <select
                id="pm-occasion"
                value={occasion}
                onChange={(e) => setOccasion(e.target.value)}
                className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
              >
                <option>College Farewell</option>
                <option>Wedding / Reception</option>
                <option>Festive Celebration</option>
                <option>Cocktail Evening</option>
                <option>Startup Pitch / Formal</option>
                <option>Date Night</option>
                <option>Smart Casual / Everyday</option>
                <option>Vacation / Resort</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="pm-weather"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
              >
                Weather / Setting
              </label>
              <select
                id="pm-weather"
                value={weather}
                onChange={(e) => setWeather(e.target.value)}
                className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
              >
                <option>Pleasant Evening (22°C)</option>
                <option>Warm &amp; Humid (32°C)</option>
                <option>Cool Winter Night (12°C)</option>
                <option>Air-Conditioned Indoor</option>
                <option>Monsoon Breeze</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="pm-silhouette"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
              >
                Fit &amp; Silhouette Goal
              </label>
              <select
                id="pm-silhouette"
                value={bodySilhouette}
                onChange={(e) => setBodySilhouette(e.target.value)}
                className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
              >
                <option>Tailored &amp; Structured</option>
                <option>Fluid &amp; Draped</option>
                <option>Elongating Monochrome</option>
                <option>Relaxed Architectural</option>
                <option>Regal Heritage</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="pm-style"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
              >
                Style Aesthetic
              </label>
              <select
                id="pm-style"
                value={styleVibe}
                onChange={(e) => setStyleVibe(e.target.value)}
                className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
              >
                <option>Modern Luxury</option>
                <option>Quiet Luxury Minimal</option>
                <option>Contemporary Indian Couture</option>
                <option>Editorial Streetwear</option>
                <option>Romantic Evening</option>
              </select>
            </div>
          </div>

          {/* 3. Size & Optional Measurements */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#4E4955]">
              3. Size &amp; Optional Measurements (cm)
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SIZES.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  aria-pressed={preferredSize === sz}
                  onClick={() => setPreferredSize(sz)}
                  className={`min-h-[38px] rounded-full px-3.5 text-xs font-semibold transition ${
                    preferredSize === sz
                      ? "bg-[#0B0A0C] text-white"
                      : "border border-black/12 bg-[#FAF8F5] text-[#2E2936] hover:border-[#C89B8B]"
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div>
                <label htmlFor="pm-height" className="block text-[11px] text-[#65606C]">
                  Height (cm)
                </label>
                <input
                  id="pm-height"
                  type="text"
                  inputMode="decimal"
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  placeholder="172"
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-black/12 bg-[#FAF8F5] px-2.5 text-xs"
                />
              </div>
              <div>
                <label htmlFor="pm-chest" className="block text-[11px] text-[#65606C]">
                  Chest (cm)
                </label>
                <input
                  id="pm-chest"
                  type="text"
                  inputMode="decimal"
                  value={chestCm}
                  onChange={(e) => setChestCm(e.target.value)}
                  placeholder="94"
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-black/12 bg-[#FAF8F5] px-2.5 text-xs"
                />
              </div>
              <div>
                <label htmlFor="pm-waist" className="block text-[11px] text-[#65606C]">
                  Waist (cm)
                </label>
                <input
                  id="pm-waist"
                  type="text"
                  inputMode="decimal"
                  value={waistCm}
                  onChange={(e) => setWaistCm(e.target.value)}
                  placeholder="78"
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-black/12 bg-[#FAF8F5] px-2.5 text-xs"
                />
              </div>
              <div>
                <label htmlFor="pm-hip" className="block text-[11px] text-[#65606C]">
                  Hip (cm)
                </label>
                <input
                  id="pm-hip"
                  type="text"
                  inputMode="decimal"
                  value={hipCm}
                  onChange={(e) => setHipCm(e.target.value)}
                  placeholder="96"
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-black/12 bg-[#FAF8F5] px-2.5 text-xs"
                />
              </div>
            </div>
          </div>

          {/* 4. Budget, Fabric & Extra Specs */}
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="pm-budget"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
              >
                Budget Preference
              </label>
              <select
                id="pm-budget"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
              >
                <option>Use My Wardrobe / Folder (₹0)</option>
                <option>₹5,000 – ₹18,000</option>
                <option>₹18,000 – ₹35,000 (Designer)</option>
                <option>Any Budget (Best Overall Match)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="pm-fabric"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
              >
                Fabric Preference
              </label>
              <select
                id="pm-fabric"
                value={fabricPreference}
                onChange={(e) => setFabricPreference(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
              >
                <option>Any</option>
                <option>Silk &amp; Satin</option>
                <option>Cotton &amp; Linen</option>
                <option>Banarasi / Chanderi</option>
                <option>Cashmere &amp; Wool</option>
                <option>Velvet</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="pm-notes"
              className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
            >
              Other Specs / Personal Notes (Optional)
            </label>
            <input
              id="pm-notes"
              value={extraNotes}
              onChange={(e) => setExtraNotes(e.target.value)}
              placeholder="e.g., modest neckline, love rose gold, prefer comfortable flats"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm"
            />
          </div>

          {errorMsg && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#0B0A0C] px-6 py-3 text-xs font-bold uppercase tracking-[0.16em] text-[#FAF8F5] shadow-md transition hover:bg-[#1E1B22] disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2
                  className="h-4 w-4 animate-spin text-[#DFB6A7]"
                  aria-hidden="true"
                />
                Analyzing Skin Tone, Size &amp; Occasion...
              </>
            ) : (
              <>
                <Wand2 className="h-4 w-4 text-[#DFB6A7]" aria-hidden="true" />
                Find My Perfect AI Match
              </>
            )}
          </button>

          <div className="flex items-start gap-2 rounded-2xl bg-[#F4EFE8] p-3 text-[11px] text-[#4E4955]">
            <ShieldCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-[#8E6254]"
              aria-hidden="true"
            />
            <p>
              Skin tone, undertone, and measurements are strictly voluntary and
              never guessed automatically from camera or photos.
            </p>
          </div>
        </form>

        {/* RIGHT COLUMN: PERSONAL COLOR PROFILE + RANKED PERFECT MATCHES */}
        <section
          aria-label="AI Perfect Match results"
          className="space-y-6 lg:col-span-7"
        >
          {loading && !result ? (
            <div className="flex min-h-[520px] flex-col items-center justify-center rounded-3xl border border-black/10 bg-white p-10 text-center">
              <Loader2
                className="h-10 w-10 animate-spin text-[#C89B8B]"
                aria-hidden="true"
              />
              <h2 className="mt-4 font-editorial text-3xl font-semibold text-[#0B0A0C]">
                Running Personal Color &amp; Fit Matchmaking...
              </h2>
              <p className="mt-2 max-w-md text-sm text-[#65606C]">
                Scoring your wardrobe, uploaded folder clothes, and curated
                couture catalog across skin-tone harmony, occasion, and size.
              </p>
            </div>
          ) : result ? (
            <>
              {/* Personal Color & Metal Profile Card */}
              <div className="rounded-3xl border border-[#C89B8B]/40 bg-[#0B0A0C] p-6 text-[#FAF8F5] shadow-xl">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#DFB6A7]">
                      Your Personal Color Analysis
                    </p>
                    <h2 className="mt-0.5 font-editorial text-3xl font-semibold text-white">
                      {result.colorAnalysis.seasonName}
                    </h2>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-[#D8CEF0]">
                    {loading && (
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    )}
                    {result.engine}
                  </span>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-[#EAE2D6]">
                  {result.colorAnalysis.summary}
                </p>

                <div className="mt-4 grid gap-4 border-t border-white/10 pt-4 sm:grid-cols-2">
                  <div>
                    <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#DFB6A7]">
                      <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                      Power Palette Swatches
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {result.colorAnalysis.powerColors.map((c, idx) => (
                        <span
                          key={`${c.hex}-${idx}`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/8 px-2.5 py-1 text-xs text-white"
                        >
                          <span
                            className="h-3.5 w-3.5 rounded-full border border-white/30"
                            style={{ backgroundColor: c.hex }}
                          />
                          {c.name}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    <p className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[#D8CEF0]">
                      <Gem className="h-3.5 w-3.5" aria-hidden="true" />
                      Best Jewelry Metals
                    </p>
                    <p className="text-[#EAE2D6]">
                      {result.colorAnalysis.metalRecommendation}
                    </p>
                    {result.colorAnalysis.colorsToBalance.length > 0 && (
                      <p className="text-[11px] text-[#9E96A8]">
                        Use sparingly:{" "}
                        {result.colorAnalysis.colorsToBalance.join(", ")}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Ranked Perfect Match Outfits */}
              <div className="space-y-5">
                {result.matches.map((match) => {
                  const ids = resolveIds(match);
                  return (
                    <article
                      key={match.id}
                      className="rounded-3xl border border-black/10 bg-white p-6 shadow-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#0B0A0C] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#DFB6A7]">
                              <Award className="h-3 w-3" aria-hidden="true" />
                              {match.rank === 1
                                ? "Ultimate Perfect Match"
                                : `Match #${match.rank}`}
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#EFEAF8] px-3 py-1 text-[11px] font-semibold text-[#3B2E5B]">
                              <Ruler className="h-3 w-3" aria-hidden="true" />
                              Est. Size: {match.recommendedSize}
                            </span>
                          </div>
                          <h3 className="mt-2 font-editorial text-3xl font-semibold text-[#0B0A0C]">
                            {match.title}
                          </h3>
                          <p className="text-xs text-[#65606C]">
                            {match.tagline}
                          </p>
                        </div>

                        <div className="flex flex-col items-end">
                          <span className="rounded-2xl bg-rosegold-gradient px-4 py-2 text-lg font-extrabold text-[#0B0A0C] shadow-xs">
                            {Math.round(match.overallScore)}% Match
                          </span>
                        </div>
                      </div>

                      {/* 3-Factor Transparent Score Breakdown */}
                      <div className="mt-4 grid gap-3 rounded-2xl bg-[#FAF8F5] p-3.5 text-xs sm:grid-cols-3">
                        {[
                          ["Skin-Tone Harmony", match.colorHarmonyScore],
                          ["Occasion & Weather", match.occasionFitScore],
                          ["Size & Silhouette", match.sizeFitScore],
                        ].map(([label, score]) => (
                          <div key={String(label)}>
                            <div className="flex justify-between font-medium text-[#3C3643]">
                              <span>{label}</span>
                              <span>{Math.round(Number(score))}%</span>
                            </div>
                            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-black/10">
                              <div
                                className="h-full rounded-full bg-[#0B0A0C]"
                                style={{
                                  width: `${Math.min(100, Math.max(0, Number(score)))}%`,
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>

                      <p className="mt-4 text-sm leading-relaxed text-[#3E3946]">
                        {match.whyItFlattersYou}
                      </p>
                      <p className="mt-1 text-xs text-[#65606C]">
                        <strong>Fit Note:</strong> {match.sizeNote}
                      </p>

                      {/* Matched Garment Pieces */}
                      <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        {match.outfitPieces.map((piece, idx) => {
                          const linked =
                            allTryOnGarments.find(
                              (g) => g.id === piece.garmentId
                            ) ??
                            allTryOnGarments.find((g) => g.id === ids[idx]);
                          return (
                            <div
                              key={`${piece.name}-${idx}`}
                              className="flex items-center gap-3 rounded-2xl border border-black/8 bg-[#FAF8F5] p-3"
                            >
                              {linked && (
                                <img
                                  src={linked.imageUrl}
                                  alt={linked.name}
                                  className="h-16 w-12 shrink-0 rounded-lg bg-white object-contain p-1"
                                />
                              )}
                              <div className="min-w-0">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8E6254]">
                                  {piece.role}
                                </p>
                                <p className="truncate text-sm font-semibold text-[#0B0A0C]">
                                  {piece.name}
                                </p>
                                <p className="text-xs text-[#65606C]">
                                  {piece.color} · {piece.fabric}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Finishing Touches */}
                      <div className="mt-4 grid gap-3 rounded-2xl bg-[#F4EFE8] p-4 text-xs sm:grid-cols-3">
                        <div>
                          <p className="font-semibold uppercase tracking-wider text-[#0B0A0C]">
                            Footwear
                          </p>
                          <p className="mt-1 text-[#4E4955]">{match.footwear}</p>
                        </div>
                        <div>
                          <p className="font-semibold uppercase tracking-wider text-[#0B0A0C]">
                            Accessories
                          </p>
                          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[#4E4955]">
                            {match.accessories.map((a) => (
                              <li key={a}>{a}</li>
                            ))}
                          </ul>
                        </div>
                        <div>
                          <p className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider text-[#0B0A0C]">
                            <Scissors className="h-3 w-3" aria-hidden="true" />
                            Hairstyle
                          </p>
                          <p className="mt-1 text-[#4E4955]">
                            {match.hairstyle}
                          </p>
                        </div>
                      </div>

                      {/* Try Virtually Actions */}
                      <div className="mt-5 flex flex-wrap gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleLaunchTryOn(match, "live")}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0B0A0C] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-white transition hover:bg-[#1E1B22]"
                        >
                          <Camera
                            className="h-4 w-4 text-[#DFB6A7]"
                            aria-hidden="true"
                          />
                          Try Live on Camera
                        </button>

                        <button
                          type="button"
                          onClick={() => handleLaunchTryOn(match, "photo")}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#D8CEF0] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-[#0B0A0C] transition hover:brightness-95"
                        >
                          <Sparkles className="h-4 w-4" aria-hidden="true" />
                          Try on Photo
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSaveMatch(match)}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-black/15 bg-white px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#0B0A0C] hover:bg-[#F4EFE8]"
                        >
                          {savedIds[match.id] ? (
                            <>
                              <Check
                                className="h-4 w-4 text-emerald-700"
                                aria-hidden="true"
                              />
                              Saved
                            </>
                          ) : (
                            <>
                              <Bookmark className="h-4 w-4" aria-hidden="true" />
                              Save
                            </>
                          )}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              <p className="text-xs leading-relaxed text-[#65606C]">
                {result.transparencyNote}
              </p>
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}
