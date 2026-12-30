"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  Camera,
  Check,
  Loader2,
  Palette,
  Scissors,
  Sparkles,
  Sun,
  Wand2,
} from "lucide-react";
import { useWardrobe } from "@/context/WardrobeContext";
import type { StylistRecommendation } from "@/types/wardrobe";

const QUICK_PRESETS = [
  {
    label: "College Farewell",
    prompt: "Suggest a stylish outfit for a college farewell.",
    occasion: "College Farewell",
    weather: "Pleasant Evening (22°C)",
    colorPreference: "Obsidian, Mist Lavender & Rose Gold",
    fashionStyle: "Luxury Editorial",
    dressCode: "Smart Cocktail / Modern Festive",
  },
  {
    label: "Wedding & Heritage",
    prompt:
      "Curate a regal Indian heritage look blending Banarasi silk or velvet bandhgala for a wedding reception.",
    occasion: "Wedding / Reception",
    weather: "Pleasant Evening (22°C)",
    colorPreference: "Plum Obsidian, Ivory & Rose Gold",
    fashionStyle: "Modern Indian Heritage",
    dressCode: "Festive Couture",
  },
  {
    label: "Quiet Luxury Pitch",
    prompt:
      "Build an architectural quiet-luxury outfit for a startup investor pitch.",
    occasion: "Startup Pitch / Formal",
    weather: "Air-Conditioned Indoor",
    colorPreference: "Obsidian Black & Cashmere Beige",
    fashionStyle: "Quiet Luxury Minimal",
    dressCode: "Smart Tailored Formal",
  },
  {
    label: "Rooftop Date Night",
    prompt:
      "Recommend a chic romantic rooftop dinner outfit using lavender, champagne, and rose gold.",
    occasion: "Date Night",
    weather: "Pleasant Evening (22°C)",
    colorPreference: "Mist Lavender, Champagne & Rose Gold",
    fashionStyle: "Romantic Evening",
    dressCode: "Chic Evening",
  },
];

export default function StylistPage() {
  const router = useRouter();
  const { allTryOnGarments, selectOutfitForTryOn, saveOutfitCombination } =
    useWardrobe();

  const [prompt, setPrompt] = useState(QUICK_PRESETS[0].prompt);
  const [occasion, setOccasion] = useState(QUICK_PRESETS[0].occasion);
  const [weather, setWeather] = useState(QUICK_PRESETS[0].weather);
  const [colorPreference, setColorPreference] = useState(
    QUICK_PRESETS[0].colorPreference
  );
  const [fashionStyle, setFashionStyle] = useState(QUICK_PRESETS[0].fashionStyle);
  const [budget, setBudget] = useState("₹5,000 – ₹18,000");
  const [dressCode, setDressCode] = useState(QUICK_PRESETS[0].dressCode);
  const [personalPreferences, setPersonalPreferences] = useState("");

  const [loading, setLoading] = useState(false);
  const [engineUsed, setEngineUsed] = useState<string>("");
  const [recommendations, setRecommendations] = useState<StylistRecommendation[]>(
    []
  );
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const didAutoRunRef = useRef(false);

  const runStylist = useCallback(
    async (override?: {
      prompt: string;
      occasion: string;
      weather: string;
      colorPreference: string;
      fashionStyle: string;
      budget: string;
      dressCode: string;
      personalPreferences: string;
    }) => {
      const payload = override ?? {
        prompt,
        occasion,
        weather,
        colorPreference,
        fashionStyle,
        budget,
        dressCode,
        personalPreferences,
      };
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetch("/api/ai/stylist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...payload,
            availableGarments: allTryOnGarments.map((g) => ({
              id: g.id,
              source: g.source,
              name: g.name,
              categorySlug: g.categorySlug,
              garmentType: g.garmentType,
              colorName: g.colorName,
              fabric: g.fabric,
            })),
          }),
        });
        const json = (await res.json()) as {
          recommendations?: StylistRecommendation[];
          engine?: string;
          error?: string;
        };
        if (!res.ok || !json.recommendations) {
          setErrorMsg(
            json.error || "Could not generate stylist recommendations."
          );
          return;
        }
        setRecommendations(json.recommendations);
        setEngineUsed(json.engine || "AI Stylist");
      } catch {
        setErrorMsg("Network error while contacting the AI stylist.");
      } finally {
        setLoading(false);
      }
    },
    [
      allTryOnGarments,
      budget,
      colorPreference,
      dressCode,
      fashionStyle,
      occasion,
      personalPreferences,
      prompt,
      weather,
    ]
  );

  // Auto-generate initial live AI styles on first page open so users immediately see styled outfits
  useEffect(() => {
    if (didAutoRunRef.current || allTryOnGarments.length === 0) return;
    didAutoRunRef.current = true;
    void runStylist();
  }, [allTryOnGarments.length, runStylist]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    await runStylist();
  };

  const handleQuickPreset = (preset: (typeof QUICK_PRESETS)[number]) => {
    setPrompt(preset.prompt);
    setOccasion(preset.occasion);
    setWeather(preset.weather);
    setColorPreference(preset.colorPreference);
    setFashionStyle(preset.fashionStyle);
    setDressCode(preset.dressCode);
    void runStylist({
      prompt: preset.prompt,
      occasion: preset.occasion,
      weather: preset.weather,
      colorPreference: preset.colorPreference,
      fashionStyle: preset.fashionStyle,
      budget,
      dressCode: preset.dressCode,
      personalPreferences,
    });
  };

  const resolveGarmentIdsForLook = (rec: StylistRecommendation): string[] => {
    const ids: string[] = [];
    for (const item of rec.outfitItems) {
      if (
        item.matchedGarmentId &&
        allTryOnGarments.some((g) => g.id === item.matchedGarmentId)
      ) {
        ids.push(item.matchedGarmentId);
      } else {
        // Fuzzy-match by item name if AI returned a garment title without ID
        const fuzzy = allTryOnGarments.find((g) =>
          g.name.toLowerCase().includes(item.name.toLowerCase().slice(0, 12))
        );
        if (fuzzy && !ids.includes(fuzzy.id)) ids.push(fuzzy.id);
      }
    }
    if (ids.length === 0 && allTryOnGarments[0]) {
      ids.push(allTryOnGarments[0].id);
    }
    return ids;
  };

  const handleTryLookVirtually = (
    rec: StylistRecommendation,
    mode: "live" | "photo"
  ) => {
    const ids = resolveGarmentIdsForLook(rec);
    selectOutfitForTryOn(ids[0], ids[1] ?? null);
    const params = new URLSearchParams();
    if (mode === "photo") params.set("mode", "photo");
    params.set("garment", ids[0]);
    if (ids[1]) params.set("layer", ids[1]);
    router.push(`/try-on?${params.toString()}`);
  };

  const handleSaveLookOutfit = (rec: StylistRecommendation) => {
    const ids = resolveGarmentIdsForLook(rec);
    const matchedGarments = ids
      .map((id) => allTryOnGarments.find((g) => g.id === id))
      .filter(Boolean) as typeof allTryOnGarments;

    saveOutfitCombination({
      id: `ai-outfit-${Date.now()}`,
      title: rec.title,
      occasion,
      weather,
      styleVibe: fashionStyle,
      itemIds: ids,
      garments: matchedGarments,
      footwearSuggestion: rec.footwear,
      accessoriesSuggestion: rec.accessories.join(", "),
      hairstyleSuggestion: rec.hairstyle,
      colorPalette: rec.colorPalette.map((c) => c.hex),
      stylingNotes: rec.stylingRationale,
      aiGenerated: true,
      createdAt: new Date().toISOString(),
    });
    setSavedIds((prev) => ({ ...prev, [rec.id]: true }));
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-black/10 pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#7D6AA6]">
          AI Fashion Concierge · Powered by Google Gemini
        </p>
        <h1 className="mt-1 font-editorial text-4xl font-semibold text-[#0B0A0C] sm:text-5xl">
          AI Stylist &amp; Outfit Generator
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[#5E5866]">
          Tap a quick style preset or describe your event, weather, budget, and
          dress code. Launch any curated outfit straight into Live Camera or
          Photo Try-On.
        </p>
      </div>

      {/* ONE-CLICK STYLE PRESET BAR */}
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#65606C]">
          Instant AI Briefs:
        </span>
        {QUICK_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            disabled={loading}
            onClick={() => handleQuickPreset(preset)}
            className={`min-h-[40px] rounded-full px-4 py-2 text-xs font-semibold transition ${
              occasion === preset.occasion
                ? "bg-[#0B0A0C] text-white"
                : "border border-black/12 bg-white text-[#2E2936] hover:border-[#C89B8B] hover:bg-[#F4EFE8]"
            }`}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-12">
        {/* STYLIST BRIEF FORM */}
        <form
          onSubmit={handleGenerate}
          className="space-y-5 rounded-3xl border border-black/10 bg-white p-6 shadow-xs lg:col-span-5"
        >
          <div>
            <label
              htmlFor="stylist-prompt"
              className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
            >
              Ask Your AI Stylist
            </label>
            <textarea
              id="stylist-prompt"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Suggest a stylish outfit for a college farewell..."
              className="mt-1.5 w-full rounded-2xl border border-black/15 bg-[#FAF8F5] p-3.5 text-sm text-[#0B0A0C]"
            />
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="stylist-occasion"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
              >
                Occasion
              </label>
              <select
                id="stylist-occasion"
                value={occasion}
                onChange={(e) => setOccasion(e.target.value)}
                className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
              >
                <option>College Farewell</option>
                <option>Wedding / Reception</option>
                <option>Cocktail Evening</option>
                <option>Startup Pitch / Formal</option>
                <option>Festive Celebration</option>
                <option>Date Night</option>
                <option>Smart Casual Brunch</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="stylist-weather"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
              >
                Weather
              </label>
              <select
                id="stylist-weather"
                value={weather}
                onChange={(e) => setWeather(e.target.value)}
                className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
              >
                <option>Pleasant Evening (22°C)</option>
                <option>Warm &amp; Humid (32°C)</option>
                <option>Cool Winter Night (12°C)</option>
                <option>Monsoon Breeze</option>
                <option>Air-Conditioned Indoor</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="stylist-style"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
              >
                Fashion Style
              </label>
              <select
                id="stylist-style"
                value={fashionStyle}
                onChange={(e) => setFashionStyle(e.target.value)}
                className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
              >
                <option>Luxury Editorial</option>
                <option>Quiet Luxury Minimal</option>
                <option>Modern Indian Heritage</option>
                <option>Architectural Streetwear</option>
                <option>Romantic Evening</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="stylist-budget"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
              >
                Budget Range
              </label>
              <select
                id="stylist-budget"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
              >
                <option>Use Existing Wardrobe (₹0)</option>
                <option>₹2,500 – ₹8,000</option>
                <option>₹5,000 – ₹18,000</option>
                <option>₹18,000 – ₹45,000 (Couture)</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="stylist-color"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
              >
                Color Preference
              </label>
              <input
                id="stylist-color"
                value={colorPreference}
                onChange={(e) => setColorPreference(e.target.value)}
                className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="stylist-dresscode"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
              >
                Dress Code
              </label>
              <input
                id="stylist-dresscode"
                value={dressCode}
                onChange={(e) => setDressCode(e.target.value)}
                className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="stylist-prefs"
              className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
            >
              Personal Preferences (Optional)
            </label>
            <input
              id="stylist-prefs"
              value={personalPreferences}
              onChange={(e) => setPersonalPreferences(e.target.value)}
              placeholder="e.g., breathable silk, no heels, love rose-gold jewelry"
              className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm"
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
            className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-[#0B0A0C] px-6 py-3 text-xs font-bold uppercase tracking-[0.16em] text-[#FAF8F5] transition hover:bg-[#1E1B22] disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2
                  className="h-4 w-4 animate-spin text-[#DFB6A7]"
                  aria-hidden="true"
                />
                Curating Bespoke Outfits with Gemini AI...
              </>
            ) : (
              <>
                <Wand2 className="h-4 w-4 text-[#DFB6A7]" aria-hidden="true" />
                Generate AI Outfit Combinations
              </>
            )}
          </button>
        </form>

        {/* STYLIST RESULTS */}
        <section
          aria-label="Curated outfit recommendations"
          className="space-y-5 lg:col-span-7"
        >
          {loading && recommendations.length === 0 ? (
            <div className="flex min-h-[460px] flex-col items-center justify-center rounded-3xl border border-black/10 bg-white p-10 text-center">
              <Loader2
                className="h-10 w-10 animate-spin text-[#C89B8B]"
                aria-hidden="true"
              />
              <h2 className="mt-4 font-editorial text-3xl font-semibold text-[#0B0A0C]">
                Curating Your Bespoke Looks...
              </h2>
              <p className="mt-2 max-w-md text-sm text-[#65606C]">
                Google Gemini is analyzing your wardrobe, occasion, weather, and
                color palette to assemble 3 ready-to-try outfits.
              </p>
            </div>
          ) : recommendations.length === 0 ? (
            <div className="flex min-h-[460px] flex-col items-center justify-center rounded-3xl border border-dashed border-black/15 bg-white/75 p-10 text-center">
              <Sparkles className="h-10 w-10 text-[#C89B8B]" aria-hidden="true" />
              <h2 className="mt-4 font-editorial text-3xl font-semibold text-[#0B0A0C]">
                Ready to Style Your Look
              </h2>
              <p className="mt-2 max-w-md text-sm text-[#65606C]">
                Click any Instant AI Brief above or tap{" "}
                <strong>Generate AI Outfit Combinations</strong>.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-editorial text-2xl font-semibold text-[#0B0A0C]">
                  {recommendations.length} Curated AI Looks Ready to Try
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFEAF8] px-3 py-1 text-[11px] font-semibold text-[#4B3B73]">
                  {loading && (
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  )}
                  {engineUsed}
                </span>
              </div>

              {recommendations.map((rec) => {
                const resolvedIds = resolveGarmentIdsForLook(rec);
                return (
                  <article
                    key={rec.id}
                    className="rounded-3xl border border-black/10 bg-white p-6 shadow-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8E6254]">
                          {rec.tagline}
                        </p>
                        <h3 className="mt-0.5 font-editorial text-3xl font-semibold text-[#0B0A0C]">
                          {rec.title}
                        </h3>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Palette
                          className="h-4 w-4 text-[#65606C]"
                          aria-hidden="true"
                        />
                        {rec.colorPalette.map((sw, idx) => (
                          <span
                            key={`${sw.hex}-${idx}`}
                            title={sw.name}
                            className="h-6 w-6 rounded-full border border-black/15 shadow-xs"
                            style={{ backgroundColor: sw.hex }}
                          />
                        ))}
                      </div>
                    </div>

                    <p className="mt-3 text-sm leading-relaxed text-[#4E4955]">
                      {rec.stylingRationale}
                    </p>

                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      {rec.outfitItems.map((oi, i) => {
                        const matched =
                          allTryOnGarments.find(
                            (g) => g.id === oi.matchedGarmentId
                          ) ??
                          allTryOnGarments.find((g) => g.id === resolvedIds[i]);
                        return (
                          <div
                            key={`${oi.name}-${i}`}
                            className="flex items-center gap-3 rounded-2xl border border-black/8 bg-[#FAF8F5] p-3"
                          >
                            {matched && (
                              <img
                                src={matched.imageUrl}
                                alt={matched.name}
                                className="h-16 w-12 shrink-0 rounded-lg bg-white object-contain p-1"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8E6254]">
                                {oi.role}
                              </p>
                              <p className="truncate text-sm font-semibold text-[#0B0A0C]">
                                {oi.name}
                              </p>
                              <p className="text-xs text-[#65606C]">
                                {oi.color} · {oi.fabric}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="mt-4 grid gap-3 rounded-2xl bg-[#F4EFE8] p-4 text-xs sm:grid-cols-3">
                      <div>
                        <p className="font-semibold uppercase tracking-wider text-[#0B0A0C]">
                          Footwear
                        </p>
                        <p className="mt-1 text-[#4E4955]">{rec.footwear}</p>
                      </div>
                      <div>
                        <p className="font-semibold uppercase tracking-wider text-[#0B0A0C]">
                          Accessories
                        </p>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[#4E4955]">
                          {rec.accessories.map((acc) => (
                            <li key={acc}>{acc}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider text-[#0B0A0C]">
                          <Scissors className="h-3 w-3" aria-hidden="true" />
                          Hairstyle
                        </p>
                        <p className="mt-1 text-[#4E4955]">{rec.hairstyle}</p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#65606C]">
                      <span className="inline-flex items-center gap-1">
                        <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                        {rec.weatherNote}
                      </span>
                      <span className="font-medium text-[#0B0A0C]">
                        Budget: {rec.budgetEstimate}
                      </span>
                    </div>

                    <div className="mt-5 flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleTryLookVirtually(rec, "live")}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0B0A0C] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-white transition hover:bg-[#1E1B22]"
                      >
                        <Camera
                          className="h-4 w-4 text-[#DFB6A7]"
                          aria-hidden="true"
                        />
                        Live Camera Try-On
                      </button>

                      <button
                        type="button"
                        onClick={() => handleTryLookVirtually(rec, "photo")}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#D8CEF0] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-[#0B0A0C] transition hover:brightness-95"
                      >
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                        Photo Try-On
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSaveLookOutfit(rec)}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-black/15 bg-white px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#0B0A0C] hover:bg-[#F4EFE8]"
                      >
                        {savedIds[rec.id] ? (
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
            </>
          )}
        </section>
      </div>
    </div>
  );
}
