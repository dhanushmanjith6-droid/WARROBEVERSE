"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Camera,
  Check,
  Eraser,
  Heart,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from "lucide-react";
import { useWardrobe } from "@/context/WardrobeContext";
import { CLOTHING_CATEGORIES, wardrobeItemToTryOnGarment } from "@/data/catalog";
import { computeWardrobeMatches, type SmartMatchBundle } from "@/lib/fashion-engine";
import {
  fileToResizedDataUrl,
  removeGarmentBackgroundDataUrl,
} from "@/lib/image-processing";
import { LuxuryDialog } from "@/components/ui/LuxuryDialog";
import type {
  GarmentCategorySlug,
  GarmentType,
  GarmentZone,
  WardrobeItem,
} from "@/types/wardrobe";

function inferZoneFromCategory(cat: GarmentCategorySlug): GarmentZone {
  switch (cat) {
    case "tops":
      return "upper";
    case "bottoms":
      return "lower";
    case "dresses":
      return "full";
    case "jackets":
      return "outerwear";
    case "sarees":
    case "kurtas":
    case "traditional":
      return "traditional";
    case "footwear":
      return "footwear";
    case "accessories":
      return "accessory";
  }
}

function defaultRenderConfig(zone: GarmentZone, type: GarmentType) {
  if (zone === "lower") {
    return {
      widthScale: 1.8,
      heightScale: 2.0,
      yOffset: 0.06,
      fabricSheen: type === "skirt" ? 0.65 : 0.2,
      drapeFluidity: type === "skirt" ? 0.78 : 0.3,
    };
  }
  if (zone === "full" || type === "saree") {
    return {
      widthScale: 1.8,
      heightScale: 2.32,
      yOffset: 0.28,
      fabricSheen: 0.72,
      drapeFluidity: 0.82,
    };
  }
  return {
    widthScale: 1.85,
    heightScale: type === "kurta" ? 1.84 : 1.4,
    yOffset: type === "kurta" ? 0.16 : 0.05,
    fabricSheen: 0.35,
    drapeFluidity: 0.35,
  };
}

export default function WardrobePage() {
  const router = useRouter();
  const {
    wardrobe,
    outfits,
    addWardrobeItem,
    removeWardrobeItem,
    toggleWardrobeFavorite,
    selectOutfitForTryOn,
    saveOutfitCombination,
  } = useWardrobe();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<
    "all" | GarmentCategorySlug
  >("all");
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  // Add Garment Modal State
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [rawImageUrl, setRawImageUrl] = useState<string>("");
  const [processedImageUrl, setProcessedImageUrl] = useState<string>("");
  const [bgRemoved, setBgRemoved] = useState(false);
  const [processingBg, setProcessingBg] = useState(false);
  const [classifying, setClassifying] = useState(false);
  const [classifyStatus, setClassifyStatus] = useState<string>("");

  const [formName, setFormName] = useState("");
  const [formBrand, setFormBrand] = useState("");
  const [formCategory, setFormCategory] = useState<GarmentCategorySlug>("tops");
  const [formType, setFormType] = useState<GarmentType>("shirt");
  const [formColor, setFormColor] = useState("Obsidian Black");
  const [formColorHex, setFormColorHex] = useState("#18181B");
  const [formFabric, setFormFabric] = useState("Cotton Blend");
  const [formPattern, setFormPattern] = useState("Solid");
  const [formSize, setFormSize] = useState("M");
  const [formOccasions, setFormOccasions] = useState("Casual, Smart Casual");

  // Smart Clothing Matching State
  const [matchBundle, setMatchBundle] = useState<SmartMatchBundle | null>(null);
  const [aiEnhancingMatch, setAiEnhancingMatch] = useState(false);
  const [matchEngineLabel, setMatchEngineLabel] = useState(
    "Instant Color & Silhouette Engine"
  );
  const [outfitSavedMsg, setOutfitSavedMsg] = useState<string | null>(null);

  const filteredWardrobe = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return wardrobe.filter((item) => {
      if (selectedCategory !== "all" && item.categorySlug !== selectedCategory) {
        return false;
      }
      if (favoritesOnly && !item.favorite) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.brand.toLowerCase().includes(q) ||
        item.primaryColor.toLowerCase().includes(q) ||
        item.fabric.toLowerCase().includes(q) ||
        item.garmentType.toLowerCase().includes(q) ||
        item.occasions.some((o) => o.toLowerCase().includes(q))
      );
    });
  }, [wardrobe, selectedCategory, favoritesOnly, searchQuery]);

  const resetAddForm = () => {
    setRawImageUrl("");
    setProcessedImageUrl("");
    setBgRemoved(false);
    setClassifyStatus("");
    setFormName("");
    setFormBrand("");
    setFormCategory("tops");
    setFormType("shirt");
    setFormColor("Obsidian Black");
    setFormColorHex("#18181B");
    setFormFabric("Cotton Blend");
    setFormPattern("Solid");
    setFormSize("M");
    setFormOccasions("Casual, Smart Casual");
  };

  const handleGarmentUpload = async (file: File | undefined) => {
    if (!file) return;
    const dataUrl = await fileToResizedDataUrl(file, 960, 0.9);
    setRawImageUrl(dataUrl);
    setProcessedImageUrl(dataUrl);
    setBgRemoved(false);
    setClassifyStatus("");
  };

  const handleRemoveBackground = async () => {
    if (!rawImageUrl) return;
    setProcessingBg(true);
    try {
      const cutout = await removeGarmentBackgroundDataUrl(rawImageUrl, 40);
      setProcessedImageUrl(cutout);
      setBgRemoved(true);
    } finally {
      setProcessingBg(false);
    }
  };

  const handleAiAutoClassify = async () => {
    const img = processedImageUrl || rawImageUrl;
    if (!img) return;
    setClassifying(true);
    setClassifyStatus("Analyzing fabric, category, and color via Gemini Vision...");
    try {
      const res = await fetch("/api/ai/classify-garment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: img, extractCutout: false }),
      });
      const data = (await res.json()) as {
        classification?: {
          name?: string;
          categorySlug?: GarmentCategorySlug;
          garmentType?: GarmentType;
          primaryColor?: string;
          colorHex?: string;
          fabric?: string;
          pattern?: string;
          occasions?: string[];
          brandHint?: string;
        };
        engine?: string;
      };
      if (data.classification) {
        const c = data.classification;
        if (c.name) setFormName(c.name);
        if (c.categorySlug) setFormCategory(c.categorySlug);
        if (c.garmentType) setFormType(c.garmentType);
        if (c.primaryColor) setFormColor(c.primaryColor);
        if (c.colorHex) setFormColorHex(c.colorHex);
        if (c.fabric) setFormFabric(c.fabric);
        if (c.pattern) setFormPattern(c.pattern);
        if (c.brandHint) setFormBrand(c.brandHint);
        if (c.occasions?.length) setFormOccasions(c.occasions.join(", "));
        setClassifyStatus(`Classified with ${data.engine || "AI Vision"}`);
      }
    } catch {
      setClassifyStatus("Auto-classification unavailable — edit fields manually.");
    } finally {
      setClassifying(false);
    }
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!processedImageUrl && !rawImageUrl) return;
    const zone = inferZoneFromCategory(formCategory);
    const newItem: WardrobeItem = {
      id: `w-user-${Date.now()}`,
      name: formName.trim() || `${formColor} ${formType}`,
      brand: formBrand.trim() || "Personal Wardrobe",
      categorySlug: formCategory,
      garmentType: formType,
      zone,
      primaryColor: formColor.trim() || "Neutral",
      colorHex: formColorHex || "#18181B",
      fabric: formFabric.trim() || "Cotton Blend",
      pattern: formPattern.trim() || "Solid",
      seasons: ["All-Season"],
      occasions: formOccasions
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      sizeLabel: formSize.trim(),
      imageUrl: processedImageUrl || rawImageUrl,
      bgRemoved,
      favorite: false,
      wearCount: 0,
      renderConfig: defaultRenderConfig(zone, formType),
      createdAt: new Date().toISOString(),
    };

    addWardrobeItem(newItem);
    resetAddForm();
    setAddModalOpen(false);
  };

  const handleOpenSmartMatch = async (item: WardrobeItem) => {
    const instant = computeWardrobeMatches(item, wardrobe);
    setMatchBundle(instant);
    setMatchEngineLabel("Instant Color & Silhouette Engine");

    // Progressively enrich via Gemini AI on the server if configured
    setAiEnhancingMatch(true);
    try {
      const res = await fetch("/api/ai/match-wardrobe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          anchorItem: {
            id: item.id,
            name: item.name,
            categorySlug: item.categorySlug,
            garmentType: item.garmentType,
            primaryColor: item.primaryColor,
            fabric: item.fabric,
          },
          wardrobe: wardrobe.map((w) => ({
            id: w.id,
            name: w.name,
            categorySlug: w.categorySlug,
            garmentType: w.garmentType,
            primaryColor: w.primaryColor,
            fabric: w.fabric,
            occasions: w.occasions,
          })),
        }),
      });
      const data = (await res.json()) as {
        enhanced?: boolean;
        engine?: string;
        matches?: Array<{ itemId: string; score: number; reason: string }>;
        footwearTip?: string;
        accessoriesTip?: string;
        colorHarmonyNote?: string;
      };
      if (data.enhanced && data.matches?.length) {
        const mapped = data.matches
          .map((m) => {
            const found = wardrobe.find((w) => w.id === m.itemId);
            return found ? { item: found, score: m.score, reason: m.reason } : null;
          })
          .filter(Boolean) as SmartMatchBundle["matches"];

        if (mapped.length > 0) {
          setMatchBundle({
            anchorItem: item,
            matches: mapped,
            footwearTip: data.footwearTip || instant.footwearTip,
            accessoriesTip: data.accessoriesTip || instant.accessoriesTip,
            colorHarmonyNote: data.colorHarmonyNote || instant.colorHarmonyNote,
          });
          setMatchEngineLabel(data.engine || "Google Gemini Stylist");
        }
      }
    } catch {
      // Keep instant local match bundle
    } finally {
      setAiEnhancingMatch(false);
    }
  };

  const handleSaveMatchedOutfit = (anchor: WardrobeItem, partner: WardrobeItem) => {
    saveOutfitCombination({
      id: `outfit-${Date.now()}`,
      title: `${anchor.name} + ${partner.name}`,
      occasion: anchor.occasions[0] || "Smart Styling",
      weather: "All-Season",
      styleVibe: "Smart Wardrobe Match",
      itemIds: [anchor.id, partner.id],
      garments: [
        wardrobeItemToTryOnGarment(anchor),
        wardrobeItemToTryOnGarment(partner),
      ],
      footwearSuggestion: matchBundle?.footwearTip || "",
      accessoriesSuggestion: matchBundle?.accessoriesTip || "",
      hairstyleSuggestion: "Clean, natural styled finish aligned with occasion.",
      colorPalette: [anchor.colorHex, partner.colorHex],
      stylingNotes: matchBundle?.colorHarmonyNote || "",
      aiGenerated: true,
      createdAt: new Date().toISOString(),
    });
    setOutfitSavedMsg("Outfit combination saved to your Wardrobe.");
    setTimeout(() => setOutfitSavedMsg(null), 3000);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-black/10 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#8E6254]">
            Personal Digital Closet
          </p>
          <h1 className="mt-1 font-editorial text-4xl font-semibold text-[#0B0A0C] sm:text-5xl">
            My Wardrobe &amp; Smart Matching
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#5E5866]">
            Digitize your clothing with camera upload, studio background removal,
            and AI auto-classification. Tap <strong>Smart Match</strong> on any
            piece to discover instant pairings from your own closet.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAddModalOpen(true)}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#0B0A0C] px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-[#FAF8F5] shadow-sm transition hover:bg-[#1E1B22]"
        >
          <Plus className="h-4 w-4 text-[#DFB6A7]" aria-hidden="true" />
          Digitize New Garment
        </button>
      </div>

      {/* Search & Category Filters */}
      <search className="mt-6 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1">
            <label htmlFor="wardrobe-search" className="visually-hidden">
              Search wardrobe by name, brand, color, fabric, or occasion
            </label>
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#65606C]"
              aria-hidden="true"
            />
            <input
              id="wardrobe-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search black shirt, Banarasi saree, silk, farewell..."
              className="min-h-[48px] w-full rounded-full border border-black/12 bg-white pl-11 pr-4 text-sm text-[#0B0A0C] placeholder:text-[#7E7886]"
            />
          </div>

          <button
            type="button"
            onClick={() => setFavoritesOnly((v) => !v)}
            aria-pressed={favoritesOnly}
            className={`inline-flex min-h-[48px] items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] transition ${
              favoritesOnly
                ? "border-[#C89B8B] bg-[#C89B8B]/20 text-[#0B0A0C]"
                : "border-black/12 bg-white text-[#4E4955]"
            }`}
          >
            <Heart
              className={`h-4 w-4 ${favoritesOnly ? "fill-[#C89B8B] text-[#C89B8B]" : ""}`}
              aria-hidden="true"
            />
            Favorites
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory("all")}
            className={`rounded-full px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] transition ${
              selectedCategory === "all"
                ? "bg-[#0B0A0C] text-white"
                : "border border-black/10 bg-white text-[#4E4955] hover:bg-[#F4EFE8]"
            }`}
          >
            All ({wardrobe.length})
          </button>
          {CLOTHING_CATEGORIES.map((cat) => {
            const count = wardrobe.filter((w) => w.categorySlug === cat.slug).length;
            const active = selectedCategory === cat.slug;
            return (
              <button
                key={cat.slug}
                type="button"
                onClick={() => setSelectedCategory(cat.slug)}
                className={`rounded-full px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] transition ${
                  active
                    ? "bg-[#0B0A0C] text-white"
                    : "border border-black/10 bg-white text-[#4E4955] hover:bg-[#F4EFE8]"
                }`}
              >
                {cat.shortLabel} ({count})
              </button>
            );
          })}
        </div>
      </search>

      {/* SMART CLOTHING MATCHING PANEL */}
      {matchBundle && (
        <section
          aria-label="Smart clothing recommendations from your wardrobe"
          className="mt-8 rounded-3xl border border-[#C89B8B]/45 bg-[#0B0A0C] p-6 text-[#FAF8F5] shadow-xl"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
            <div className="flex items-center gap-4">
              <div className="h-16 w-14 overflow-hidden rounded-xl bg-white p-1.5">
                <img
                  src={matchBundle.anchorItem.imageUrl}
                  alt={matchBundle.anchorItem.name}
                  className="h-full w-full object-contain"
                />
              </div>
              <div>
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#D8CEF0]">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Smart Clothing Match · {matchEngineLabel}
                  {aiEnhancingMatch && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  )}
                </p>
                <h2 className="mt-0.5 font-editorial text-2xl font-semibold text-white">
                  Best Pairings for {matchBundle.anchorItem.name}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMatchBundle(null)}
              className="rounded-full border border-white/20 px-3.5 py-1.5 text-xs text-[#CFC8D4] hover:bg-white/10"
            >
              Close Panel
            </button>
          </div>

          <p className="mt-4 text-xs leading-relaxed text-[#EAE2D6]">
            {matchBundle.colorHarmonyNote}
          </p>

          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {matchBundle.matches.map(({ item, score, reason }) => (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-white/12 bg-white/6 p-4"
              >
                <div className="flex gap-3.5">
                  <div className="h-24 w-20 shrink-0 overflow-hidden rounded-xl bg-white p-1.5">
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <span className="inline-block rounded-full bg-[#C89B8B]/25 px-2.5 py-0.5 text-[10px] font-bold text-[#DFB6A7]">
                      {score}% Harmony
                    </span>
                    <h3 className="mt-1 line-clamp-2 text-sm font-semibold text-white">
                      {item.name}
                    </h3>
                    <p className="mt-1 text-xs text-[#CFC8D4]">{reason}</p>
                  </div>
                </div>

                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      selectOutfitForTryOn(matchBundle.anchorItem.id, item.id);
                      router.push(
                        `/try-on?garment=${encodeURIComponent(
                          matchBundle.anchorItem.id
                        )}&layer=${encodeURIComponent(item.id)}`
                      );
                    }}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-full bg-rosegold-gradient px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0B0A0C]"
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    Try Together
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleSaveMatchedOutfit(matchBundle.anchorItem, item)
                    }
                    className="inline-flex min-h-[38px] items-center justify-center rounded-full border border-white/20 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-white/10"
                  >
                    Save Outfit
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 grid gap-3 rounded-2xl border border-white/10 bg-white/5 p-4 text-xs sm:grid-cols-2">
            <div>
              <p className="font-semibold uppercase tracking-wider text-[#DFB6A7]">
                Recommended Footwear
              </p>
              <p className="mt-1 text-[#EAE2D6]">{matchBundle.footwearTip}</p>
            </div>
            <div>
              <p className="font-semibold uppercase tracking-wider text-[#D8CEF0]">
                Matching Accessories
              </p>
              <p className="mt-1 text-[#EAE2D6]">{matchBundle.accessoriesTip}</p>
            </div>
          </div>

          {outfitSavedMsg && (
            <p role="status" className="mt-3 inline-flex items-center gap-1.5 text-xs text-emerald-300">
              <Check className="h-4 w-4" aria-hidden="true" />
              {outfitSavedMsg}
            </p>
          )}
        </section>
      )}

      {/* WARDROBE GRID */}
      <section aria-label="Wardrobe garments" className="mt-8">
        {filteredWardrobe.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-black/15 bg-white p-12 text-center">
            <p className="font-editorial text-2xl text-[#0B0A0C]">
              No matching pieces found
            </p>
            <p className="mt-1 text-sm text-[#65606C]">
              Try clearing your filter or digitize a new clothing item into your
              wardrobe.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredWardrobe.map((item) => (
              <article
                key={item.id}
                className="group flex flex-col overflow-hidden rounded-3xl border border-black/8 bg-white shadow-xs transition hover:border-[#C89B8B]/60 hover:shadow-md"
              >
                <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#FAF8F5] p-4">
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    width={360}
                    height={480}
                    loading="lazy"
                    className="h-full w-full object-contain transition duration-300 group-hover:scale-103"
                  />
                  <div className="absolute left-3 top-3 flex gap-1.5">
                    <span className="rounded-full bg-[#0B0A0C]/85 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-white">
                      {item.garmentType}
                    </span>
                    {item.bgRemoved && (
                      <span className="rounded-full bg-[#D8CEF0] px-2.5 py-1 text-[10px] font-semibold text-[#0B0A0C]">
                        Cutout
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleWardrobeFavorite(item.id)}
                    aria-label={
                      item.favorite
                        ? `Remove ${item.name} from favorites`
                        : `Favorite ${item.name}`
                    }
                    aria-pressed={item.favorite}
                    className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#0B0A0C] shadow-xs transition hover:scale-105"
                  >
                    <Heart
                      className={`h-4 w-4 ${
                        item.favorite ? "fill-[#C89B8B] text-[#C89B8B]" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-center gap-2 text-[11px] text-[#65606C]">
                    <span
                      className="h-3 w-3 rounded-full border border-black/15"
                      style={{ backgroundColor: item.colorHex }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.brand}</span>
                    <span>·</span>
                    <span className="truncate">{item.primaryColor}</span>
                  </div>
                  <h2 className="mt-1 line-clamp-2 font-editorial text-xl font-semibold text-[#0B0A0C]">
                    {item.name}
                  </h2>
                  <p className="mt-1 text-xs text-[#65606C]">
                    {item.fabric} {item.sizeLabel ? `· Size ${item.sizeLabel}` : ""}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-2 pt-2">
                    {item.zone !== "footwear" && item.zone !== "accessory" && (
                      <Link
                        href={`/try-on?garment=${encodeURIComponent(item.id)}`}
                        className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#0B0A0C] px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-white hover:bg-[#232028]"
                      >
                        <Camera
                          className="h-3.5 w-3.5 text-[#DFB6A7]"
                          aria-hidden="true"
                        />
                        Try On
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenSmartMatch(item)}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full border border-[#C89B8B] bg-[#F4EFE8] px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#0B0A0C] hover:bg-[#EAE2D6]"
                    >
                      <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Smart Match
                    </button>
                    {item.id.startsWith("w-user-") && (
                      <button
                        type="button"
                        onClick={() => removeWardrobeItem(item.id)}
                        aria-label={`Delete ${item.name}`}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-black/10 text-[#65606C] hover:border-red-300 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* ORGANIZED OUTFITS SECTION */}
      {outfits.length > 0 && (
        <section className="mt-14 border-t border-black/10 pt-10">
          <h2 className="font-editorial text-3xl font-semibold text-[#0B0A0C]">
            Organized Outfit Combinations ({outfits.length})
          </h2>
          <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {outfits.map((outfit) => (
              <article
                key={outfit.id}
                className="rounded-3xl border border-black/8 bg-white p-5 shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-[#EAE2D6] px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#0B0A0C]">
                    {outfit.occasion}
                  </span>
                  <div className="flex gap-1">
                    {outfit.colorPalette.slice(0, 4).map((hex, i) => (
                      <span
                        key={`${hex}-${i}`}
                        className="h-4 w-4 rounded-full border border-black/15"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
                <h3 className="mt-3 font-editorial text-2xl font-semibold text-[#0B0A0C]">
                  {outfit.title}
                </h3>
                {outfit.garments.length > 0 && (
                  <div className="mt-3 flex gap-2">
                    {outfit.garments.map((g) => (
                      <div
                        key={g.id}
                        className="h-20 w-16 overflow-hidden rounded-xl bg-[#FAF8F5] p-1.5 ring-1 ring-black/8"
                      >
                        <img
                          src={g.imageUrl}
                          alt={g.name}
                          className="h-full w-full object-contain"
                        />
                      </div>
                    ))}
                  </div>
                )}
                {outfit.stylingNotes && (
                  <p className="mt-3 text-xs leading-relaxed text-[#5E5866]">
                    {outfit.stylingNotes}
                  </p>
                )}
                {outfit.itemIds[0] && (
                  <Link
                    href={`/try-on?garment=${encodeURIComponent(
                      outfit.itemIds[0]
                    )}${
                      outfit.itemIds[1]
                        ? `&layer=${encodeURIComponent(outfit.itemIds[1])}`
                        : ""
                    }`}
                    className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#0B0A0C] px-4 py-2 text-xs font-semibold text-white"
                  >
                    <Camera className="h-3.5 w-3.5 text-[#DFB6A7]" aria-hidden="true" />
                    Try Outfit Virtually
                  </Link>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      {/* ADD / DIGITIZE GARMENT MODAL (Native <dialog>) */}
      <LuxuryDialog
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Digitize a Clothing Item"
        subtitle="Upload or photograph clothing, remove the background cleanly, and auto-classify with Gemini AI."
      >
        <form onSubmit={handleAddSubmit} className="grid gap-6 md:grid-cols-12">
          {/* Left: Photo Upload + Cutout + AI Classify */}
          <div className="space-y-3 md:col-span-5">
            <label
              htmlFor="wv-garment-file"
              className="flex aspect-[3/4] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed border-[#C89B8B] bg-[#FAF8F5] p-4 text-center transition hover:bg-[#F4EFE8]"
            >
              {processedImageUrl ? (
                <img
                  src={processedImageUrl}
                  alt="Garment upload preview"
                  className="h-full w-full object-contain"
                />
              ) : (
                <>
                  <Upload className="h-8 w-8 text-[#8E6254]" aria-hidden="true" />
                  <span className="mt-2 text-sm font-semibold text-[#0B0A0C]">
                    Upload or Snap Garment
                  </span>
                  <span className="mt-1 text-xs text-[#65606C]">
                    Flat-lay or hanger photo on plain background works best
                  </span>
                </>
              )}
              <input
                id="wv-garment-file"
                type="file"
                accept="image/*"
                capture="environment"
                className="visually-hidden"
                onChange={(e) => handleGarmentUpload(e.target.files?.[0])}
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!rawImageUrl || processingBg}
                onClick={handleRemoveBackground}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-black/15 bg-white px-3 py-2 text-xs font-semibold text-[#0B0A0C] hover:bg-[#F4EFE8] disabled:opacity-50"
              >
                {processingBg ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {bgRemoved ? "BG Removed" : "Remove BG"}
              </button>

              <button
                type="button"
                disabled={!rawImageUrl || classifying}
                onClick={handleAiAutoClassify}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#D8CEF0] px-3 py-2 text-xs font-semibold text-[#0B0A0C] hover:brightness-95 disabled:opacity-50"
              >
                {classifying ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                AI Classify
              </button>
            </div>

            {classifyStatus && (
              <p role="status" className="text-xs text-[#65606C]">
                {classifyStatus}
              </p>
            )}
          </div>

          {/* Right: Structured Metadata Form */}
          <div className="space-y-4 md:col-span-7">
            <div>
              <label
                htmlFor="garment-name"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
              >
                Garment Name *
              </label>
              <input
                id="garment-name"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="e.g., Ivory Linen Overshirt"
                className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="garment-category"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
                >
                  Category
                </label>
                <select
                  id="garment-category"
                  value={formCategory}
                  onChange={(e) =>
                    setFormCategory(e.target.value as GarmentCategorySlug)
                  }
                  className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
                >
                  {CLOTHING_CATEGORIES.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="garment-type"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
                >
                  Specific Type
                </label>
                <select
                  id="garment-type"
                  value={formType}
                  onChange={(e) => setFormType(e.target.value as GarmentType)}
                  className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
                >
                  <option value="shirt">Shirt</option>
                  <option value="t-shirt">T-Shirt</option>
                  <option value="top">Top</option>
                  <option value="dress">Dress</option>
                  <option value="saree">Saree</option>
                  <option value="kurta">Kurta</option>
                  <option value="jacket">Jacket</option>
                  <option value="trousers">Trousers</option>
                  <option value="jeans">Jeans</option>
                  <option value="skirt">Skirt</option>
                  <option value="traditional">Traditional Indian Wear</option>
                  <option value="footwear">Footwear</option>
                  <option value="accessory">Accessory</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="garment-brand"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
                >
                  Brand
                </label>
                <input
                  id="garment-brand"
                  value={formBrand}
                  onChange={(e) => setFormBrand(e.target.value)}
                  placeholder="e.g., Zara / Fabindia"
                  className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="garment-color"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
                >
                  Color Name
                </label>
                <input
                  id="garment-color"
                  value={formColor}
                  onChange={(e) => setFormColor(e.target.value)}
                  className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="garment-hex"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
                >
                  Color Swatch
                </label>
                <input
                  id="garment-hex"
                  type="color"
                  value={formColorHex}
                  onChange={(e) => setFormColorHex(e.target.value)}
                  className="mt-1 h-[46px] w-full cursor-pointer rounded-xl border border-black/15 bg-white p-1"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="garment-fabric"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
                >
                  Fabric
                </label>
                <input
                  id="garment-fabric"
                  value={formFabric}
                  onChange={(e) => setFormFabric(e.target.value)}
                  className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="garment-pattern"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
                >
                  Pattern
                </label>
                <input
                  id="garment-pattern"
                  value={formPattern}
                  onChange={(e) => setFormPattern(e.target.value)}
                  className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="garment-size"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
                >
                  Size Label
                </label>
                <input
                  id="garment-size"
                  value={formSize}
                  onChange={(e) => setFormSize(e.target.value)}
                  className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="garment-occasions"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4E4955]"
              >
                Occasions (comma-separated)
              </label>
              <input
                id="garment-occasions"
                value={formOccasions}
                onChange={(e) => setFormOccasions(e.target.value)}
                className="mt-1 min-h-[46px] w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="min-h-[46px] rounded-full border border-black/15 px-5 text-xs font-semibold uppercase tracking-wider"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!rawImageUrl}
                className="min-h-[46px] rounded-full bg-[#0B0A0C] px-6 text-xs font-semibold uppercase tracking-[0.15em] text-white disabled:opacity-45"
              >
                Add to My Wardrobe
              </button>
            </div>
          </div>
        </form>
      </LuxuryDialog>
    </div>
  );
}
