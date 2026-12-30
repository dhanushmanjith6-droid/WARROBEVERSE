"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  Check,
  Columns2,
  Download,
  Info,
  Loader2,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from "lucide-react";
import { useWardrobe } from "@/context/WardrobeContext";
import { fileToResizedDataUrl, loadImageElement } from "@/lib/image-processing";
import { renderOnDevicePhotoTryOn } from "@/lib/cv/photo-tryon-local";
import { FolderClothesColumn } from "@/components/tryon/FolderClothesColumn";

interface AiPhotoTryOnProps {
  onSwitchToLiveCamera: () => void;
}

interface GeneratedPreview {
  id: string;
  label: string;
  imageDataUrl: string;
  provider: string;
  model: string;
}

interface StyleReview {
  headline: string;
  harmonyScore: number;
  verdict: string;
  footwearTip: string;
  accessoriesTip: string;
  engine: string;
}

async function ensureRasterGarmentInput(imageUrl: string): Promise<string> {
  if (!imageUrl.endsWith(".svg")) return imageUrl;
  const img = await loadImageElement(imageUrl);
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d");
  if (!ctx) return imageUrl;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}

export function AiPhotoTryOn({ onSwitchToLiveCamera }: AiPhotoTryOnProps) {
  const {
    allTryOnGarments,
    selectedTryOnGarmentId,
    secondaryTryOnGarmentId,
    setSelectedTryOnGarmentId,
    setSecondaryTryOnGarmentId,
    saveLook,
  } = useWardrobe();

  const [personPhoto, setPersonPhoto] = useState<string>("/images/look-farewell.jpg");
  const [enginePreference, setEnginePreference] = useState<
    "instant_pose" | "cloud_diffusion"
  >("instant_pose");
  const [lightingPreference, setLightingPreference] = useState<
    "preserve_original" | "atelier_editorial" | "natural_daylight"
  >("preserve_original");
  const [variationCount, setVariationCount] = useState<1 | 2>(2);
  const [stylingNotes, setStylingNotes] = useState("");
  const [generating, setGenerating] = useState(false);
  const [progressNote, setProgressNote] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [engineNotice, setEngineNotice] = useState<string | null>(null);
  const [previews, setPreviews] = useState<GeneratedPreview[]>([]);
  const [activePreviewIdx, setActivePreviewIdx] = useState(0);
  const [styleReview, setStyleReview] = useState<StyleReview | null>(null);

  const [compareMode, setCompareMode] = useState<"slider" | "side-by-side">("slider");
  const [splitPercent, setSplitPercent] = useState(50);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [serverEngineInfo, setServerEngineInfo] = useState<string>(
    "Checking server AI engine..."
  );

  useEffect(() => {
    fetch("/api/ai/status")
      .then((r) => r.json())
      .then(
        (data: {
          activePhotoTryOnEngine?: string;
          fashnConfigured?: boolean;
          replicateConfigured?: boolean;
        }) => {
          if (data.activePhotoTryOnEngine) {
            setServerEngineInfo(data.activePhotoTryOnEngine);
          }
          // Default to cloud diffusion automatically if dedicated VTON GPU key is set
          if (data.fashnConfigured || data.replicateConfigured) {
            setEnginePreference("cloud_diffusion");
          }
        }
      )
      .catch(() => {
        setServerEngineInfo("On-Device Pose Fit + Gemini Stylist");
      });
  }, []);

  const selectedGarments = [
    allTryOnGarments.find((g) => g.id === selectedTryOnGarmentId) ??
      allTryOnGarments[0],
    ...(secondaryTryOnGarmentId
      ? [allTryOnGarments.find((g) => g.id === secondaryTryOnGarmentId)]
      : []),
  ].filter(Boolean) as typeof allTryOnGarments;

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    setErrorMessage(null);
    setEngineNotice(null);
    try {
      const dataUrl = await fileToResizedDataUrl(file, 1024, 0.9);
      setPersonPhoto(dataUrl);
      setPreviews([]);
    } catch {
      setErrorMessage(
        "Could not read this image file. Please try a JPG, PNG, or WebP photo."
      );
    }
  };

  const fetchLiveStyleReview = async () => {
    try {
      const res = await fetch("/api/ai/style-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          garments: selectedGarments.map((g) => ({
            name: g.name,
            category: g.garmentType,
            color: g.colorName,
            fabric: g.fabric,
          })),
          lightingPreference,
          stylingNotes: stylingNotes.trim() || undefined,
        }),
      });
      if (res.ok) {
        const review = (await res.json()) as StyleReview;
        setStyleReview(review);
      }
    } catch {
      // Optional AI review
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!personPhoto || selectedGarments.length === 0) {
      setErrorMessage("Upload a full-body photograph or load the atelier sample first.");
      return;
    }

    setGenerating(true);
    setErrorMessage(null);
    setEngineNotice(null);

    // Kick off live Gemini AI styling critique in parallel (runs on Free Tier in ~3s!)
    const reviewPromise = fetchLiveStyleReview();

    try {
      let generatedPreviews: GeneratedPreview[] = [];

      if (enginePreference === "cloud_diffusion") {
        setProgressNote("Calling server-side Cloud VTON / Gemini Nano Banana...");
        const preparedGarments = await Promise.all(
          selectedGarments.map(async (g) => ({
            id: g.id,
            name: g.name,
            category: g.garmentType,
            color: g.colorName,
            fabric: g.fabric,
            imageUrl: await ensureRasterGarmentInput(g.imageUrl),
          }))
        );

        const res = await fetch("/api/ai/photo-tryon", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            personImage: personPhoto,
            garments: preparedGarments,
            variationCount,
            lightingPreference,
            stylingNotes: stylingNotes.trim() || undefined,
          }),
        });

        const json = (await res.json()) as {
          previews?: GeneratedPreview[];
          error?: string;
        };

        if (res.ok && json.previews?.length) {
          generatedPreviews = json.previews;
        } else {
          setEngineNotice(
            `${
              json.error ||
              "Cloud generative image synthesis requires Paid Gemini tier, FASHN_API_KEY, or REPLICATE_API_TOKEN."
            } Falling back automatically to real On-Device MediaPipe Pose + Three.js 3D Fitting.`
          );
        }
      }

      if (generatedPreviews.length === 0) {
        setProgressNote(
          "Running MediaPipe Pose Detection, Segmentation & Three.js 3D Cloth Draping on your photo..."
        );
        const localRes = await renderOnDevicePhotoTryOn(
          personPhoto,
          selectedGarments,
          variationCount,
          lightingPreference
        );
        generatedPreviews = localRes.previews;
        if (!engineNotice) {
          setEngineNotice(
            `Rendered via On-Device MediaPipe (${
              localRes.poseDetected
                ? `${localRes.landmarksCount} pose landmarks detected`
                : "centered studio portrait fit"
            }) + Three.js 3D Cloth Mesh, paired with live Gemini AI Styling Critique. Switch to Cloud Diffusion when Paid Gemini / FASHN / Replicate GPU keys are configured.`
          );
        }
      }

      setPreviews(generatedPreviews);
      setActivePreviewIdx(0);
      await reviewPromise;
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Unexpected error while generating photo try-on preview."
      );
    } finally {
      setGenerating(false);
      setProgressNote("");
    }
  };

  const activePreview = previews[activePreviewIdx];

  const handleSavePreview = () => {
    if (!activePreview) return;
    saveLook({
      id: `look-ai-${Date.now()}`,
      title: selectedGarments.map((g) => g.name).join(" + "),
      description: `${activePreview.label} · ${activePreview.provider} (${activePreview.model}).`,
      imageUrl: activePreview.imageDataUrl,
      originalImageUrl: personPhoto || undefined,
      mode: "ai_photo",
      garmentNames: selectedGarments.map((g) => g.name),
      garmentIds: selectedGarments.map((g) => g.id),
      tags: ["#PhotoTryOn", ...selectedGarments.map((g) => `#${g.garmentType}`)],
      privacy: "private",
      createdAt: new Date().toISOString(),
    });
    setSavedNotice("Preview saved privately to Saved Looks.");
    setTimeout(() => setSavedNotice(null), 3200);
  };

  return (
    <div className="min-h-[100dvh] bg-[#0B0A0C] text-[#FAF8F5]">
      {/* Studio Top Header */}
      <div className="border-b border-white/10 bg-[#141318]/90 px-4 py-3.5 backdrop-blur-xl sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/15 px-3.5 py-1.5 text-xs font-medium text-[#EAE2D6] hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Exit Studio
            </Link>
            <div>
              <h1 className="font-editorial text-2xl font-semibold text-white">
                AI Photo Try-On Studio
              </h1>
              <p className="text-[11px] text-[#B9B2C0]">
                On-Device Pose Fit + Live Gemini Stylist · Cloud Adapter:{" "}
                {serverEngineInfo}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSwitchToLiveCamera}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-rosegold-gradient px-5 py-2 text-xs font-bold uppercase tracking-[0.14em] text-[#0B0A0C]"
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            Switch to Live Camera Try-On
          </button>
        </div>
      </div>

      <div className="mx-auto grid max-w-[1440px] gap-5 p-4 sm:p-6 lg:grid-cols-12">
        {/* COLUMN 1: DEDICATED CUSTOMER FOLDER CLOTHES UPLOAD */}
        <div className="lg:col-span-3">
          <FolderClothesColumn variant="dark" inTrialRoom className="h-full" />
        </div>

        {/* COLUMN 2: FULL-BODY PHOTO & CATALOG CONTROLS */}
        <form
          onSubmit={handleGenerate}
          className="space-y-5 rounded-3xl border border-white/10 bg-[#151418] p-5 lg:col-span-4"
        >
          {/* Step 1: Full-Body Photo Upload */}
          <div>
            <h2 className="font-editorial text-xl font-semibold text-white">
              1. Full-Body Photograph
            </h2>
            <p className="mt-1 text-xs text-[#B9B2C0]">
              Upload your own full-body photo or test immediately with our
              atelier studio model.
            </p>

            <label
              htmlFor="wv-person-photo"
              className="mt-3 flex min-h-[156px] cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-[#DFB6A7]/45 bg-black/35 p-4 text-center transition hover:border-[#DFB6A7] hover:bg-white/5"
            >
              {personPhoto ? (
                <div className="flex items-center gap-4">
                  <img
                    src={personPhoto}
                    alt="Selected full-body photograph"
                    className="h-32 w-24 rounded-xl object-cover ring-1 ring-white/20"
                  />
                  <div className="text-left">
                    <p className="text-sm font-semibold text-white">
                      {personPhoto === "/images/look-farewell.jpg"
                        ? "Atelier Sample Model Ready"
                        : "Your Photograph Ready"}
                    </p>
                    <p className="mt-1 text-xs text-[#CFC8D4]">
                      Click here to upload your own PNG/JPEG photo
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <Upload
                    className="h-7 w-7 text-[#DFB6A7]"
                    aria-hidden="true"
                  />
                  <span className="mt-2 text-sm font-semibold text-white">
                    Upload Full-Body Photo
                  </span>
                </>
              )}
              <input
                id="wv-person-photo"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="visually-hidden"
                onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
              />
            </label>

            {personPhoto !== "/images/look-farewell.jpg" && (
              <button
                type="button"
                onClick={() => {
                  setPersonPhoto("/images/look-farewell.jpg");
                  setPreviews([]);
                }}
                className="mt-2 text-xs font-semibold text-[#D8CEF0] hover:underline"
              >
                Reset to Atelier Sample Model
              </button>
            )}
          </div>

          {/* Step 2: Garment Selection */}
          <div>
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-xl font-semibold text-white">
                2. Select Clothing (Up to 2 Pieces)
              </h2>
              {secondaryTryOnGarmentId && (
                <button
                  type="button"
                  onClick={() => setSecondaryTryOnGarmentId(null)}
                  className="text-xs text-[#DFB6A7] hover:underline"
                >
                  Clear 2nd item
                </button>
              )}
            </div>

            <div className="mt-3 grid max-h-60 grid-cols-3 gap-2.5 overflow-y-auto pr-1">
              {allTryOnGarments.map((item) => {
                const isPrimary = item.id === selectedTryOnGarmentId;
                const isSecondary = item.id === secondaryTryOnGarmentId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (isPrimary) return;
                      if (isSecondary) {
                        setSecondaryTryOnGarmentId(null);
                      } else if (!selectedTryOnGarmentId) {
                        setSelectedTryOnGarmentId(item.id);
                      } else if (
                        item.zone === "lower" &&
                        selectedGarments[0]?.zone !== "lower"
                      ) {
                        setSecondaryTryOnGarmentId(item.id);
                      } else {
                        setSelectedTryOnGarmentId(item.id);
                      }
                    }}
                    className={`rounded-2xl border p-2 text-left transition ${
                      isPrimary
                        ? "border-[#DFB6A7] bg-[#C89B8B]/20"
                        : isSecondary
                        ? "border-[#D8CEF0] bg-[#D8CEF0]/18"
                        : "border-white/10 bg-white/5 hover:border-white/25"
                    }`}
                  >
                    <div className="aspect-[3/4] w-full overflow-hidden rounded-lg bg-white p-1.5">
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <p className="mt-1.5 line-clamp-1 text-[11px] font-medium text-white">
                      {item.name}
                    </p>
                    <p className="text-[10px] text-[#B9B2C0]">
                      {isPrimary ? "Primary" : isSecondary ? "Layered" : item.garmentType}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 3: Rendering Engine & Options */}
          <div>
            <label
              htmlFor="wv-engine-select"
              className="block text-xs font-medium text-[#EAE2D6]"
            >
              Try-On Synthesis Engine
            </label>
            <select
              id="wv-engine-select"
              value={enginePreference}
              onChange={(e) =>
                setEnginePreference(
                  e.target.value as "instant_pose" | "cloud_diffusion"
                )
              }
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2.5 text-sm text-white"
            >
              <option value="instant_pose">
                Instant Pose-Fitted 3D + Live Gemini Stylist (Works Immediately)
              </option>
              <option value="cloud_diffusion">
                Cloud Diffusion VTON (Paid Gemini / FASHN / Replicate + Auto Fallback)
              </option>
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="wv-lighting-select"
                className="block text-xs font-medium text-[#EAE2D6]"
              >
                Scene Lighting
              </label>
              <select
                id="wv-lighting-select"
                value={lightingPreference}
                onChange={(e) =>
                  setLightingPreference(
                    e.target.value as typeof lightingPreference
                  )
                }
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2.5 text-sm text-white"
              >
                <option value="preserve_original">Match Original Photo</option>
                <option value="atelier_editorial">Atelier Studio Editorial</option>
                <option value="natural_daylight">Natural Window Daylight</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="wv-variations-select"
                className="block text-xs font-medium text-[#EAE2D6]"
              >
                Preview Count
              </label>
              <select
                id="wv-variations-select"
                value={variationCount}
                onChange={(e) =>
                  setVariationCount(Number(e.target.value) as 1 | 2)
                }
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2.5 text-sm text-white"
              >
                <option value={2}>2 Previews (Natural + Warm Atelier)</option>
                <option value={1}>1 Fast Preview</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="wv-styling-notes"
              className="block text-xs font-medium text-[#EAE2D6]"
            >
              Optional Styling Note
            </label>
            <input
              id="wv-styling-notes"
              type="text"
              value={stylingNotes}
              onChange={(e) => setStylingNotes(e.target.value)}
              placeholder="e.g., Evening college farewell, rose-gold accessories"
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-sm text-white placeholder:text-[#847C8E]"
            />
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-red-400/35 bg-red-950/40 p-3.5 text-xs text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>{errorMessage}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={generating}
            className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-rosegold-gradient px-6 py-3 text-xs font-bold uppercase tracking-[0.16em] text-[#0B0A0C] shadow-lg transition hover:brightness-105 disabled:opacity-60"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                {progressNote || "Generating Virtual Try-On..."}
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Generate Outfit Preview &amp; AI Style Critique
              </>
            )}
          </button>

          <div className="flex items-start gap-2 rounded-2xl border border-white/10 bg-black/30 p-3 text-[11px] text-[#B9B2C0]">
            <ShieldCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-[#D8CEF0]"
              aria-hidden="true"
            />
            <p>
              Previews illustrate visual styling and color harmony only — not
              guaranteed physical garment tailoring or exact sizing fit.
            </p>
          </div>
        </form>

        {/* COLUMN 3: BEFORE / AFTER COMPARISON STAGE + LIVE GEMINI REVIEW */}
        <section
          aria-label="Virtual try-on comparison preview"
          className="flex flex-col rounded-3xl border border-white/10 bg-[#151418] p-5 lg:col-span-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div>
              <h2 className="font-editorial text-2xl font-semibold text-white">
                Before &amp; After Atelier Comparison
              </h2>
              <p className="text-xs text-[#B9B2C0]">
                {activePreview
                  ? `${activePreview.label} · ${activePreview.provider} (${activePreview.model})`
                  : "Click Generate Outfit Preview to see pose-fitted Before/After comparison + Gemini AI critique"}
              </p>
            </div>

            {activePreview && (
              <button
                type="button"
                onClick={() =>
                  setCompareMode((m) =>
                    m === "slider" ? "side-by-side" : "slider"
                  )
                }
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/15 bg-white/8 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-white/15"
              >
                {compareMode === "slider" ? (
                  <>
                    <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Side by Side
                  </>
                ) : (
                  <>
                    <SlidersHorizontal
                      className="h-3.5 w-3.5"
                      aria-hidden="true"
                    />
                    Drag Slider
                  </>
                )}
              </button>
            )}
          </div>

          {engineNotice && (
            <div className="mt-4 flex items-start gap-2 rounded-2xl border border-[#D8CEF0]/30 bg-[#D8CEF0]/10 p-3 text-xs text-[#EAE2D6]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#D8CEF0]" aria-hidden="true" />
              <p>{engineNotice}</p>
            </div>
          )}

          <div className="mt-5 flex-1">
            {activePreview && personPhoto ? (
              <div className="space-y-5">
                {compareMode === "slider" ? (
                  <div className="relative mx-auto aspect-[3/4] max-h-[58dvh] w-full max-w-lg overflow-hidden rounded-2xl border border-white/15 bg-black">
                    <img
                      src={activePreview.imageDataUrl}
                      alt="Generated virtual try-on outfit preview"
                      className="h-full w-full object-contain"
                    />
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        clipPath: `inset(0 ${100 - splitPercent}% 0 0)`,
                      }}
                    >
                      <img
                        src={personPhoto}
                        alt="Original photograph"
                        className="h-full w-full bg-black object-contain"
                      />
                    </div>
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 w-0.5 bg-[#DFB6A7] shadow-[0_0_12px_rgba(223,182,167,0.9)]"
                      style={{ left: `${splitPercent}%` }}
                    />
                    <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/70 px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-white">
                      Original
                    </span>
                    <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-[#C89B8B] px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-[#0B0A0C]">
                      Virtual Try-On
                    </span>
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <figure className="overflow-hidden rounded-2xl border border-white/12 bg-black">
                      <img
                        src={personPhoto}
                        alt="Original photograph"
                        className="aspect-[3/4] w-full object-contain"
                      />
                      <figcaption className="border-t border-white/10 px-3 py-2 text-center text-xs text-[#CFC8D4]">
                        Original Photo
                      </figcaption>
                    </figure>
                    <figure className="overflow-hidden rounded-2xl border border-[#DFB6A7]/40 bg-black">
                      <img
                        src={activePreview.imageDataUrl}
                        alt={activePreview.label}
                        className="aspect-[3/4] w-full object-contain"
                      />
                      <figcaption className="border-t border-white/10 px-3 py-2 text-center text-xs text-[#DFB6A7]">
                        {activePreview.label}
                      </figcaption>
                    </figure>
                  </div>
                )}

                {compareMode === "slider" && (
                  <div className="mx-auto max-w-lg">
                    <label
                      htmlFor="wv-compare-slider"
                      className="flex justify-between text-xs text-[#CFC8D4]"
                    >
                      <span>Drag slider to compare Original vs. Virtual Try-On</span>
                      <span>{splitPercent}%</span>
                    </label>
                    <input
                      id="wv-compare-slider"
                      type="range"
                      min={0}
                      max={100}
                      value={splitPercent}
                      onChange={(e) => setSplitPercent(Number(e.target.value))}
                      className="mt-1.5 w-full accent-[#DFB6A7]"
                    />
                  </div>
                )}

                {previews.length > 1 && (
                  <div className="flex flex-wrap gap-2">
                    {previews.map((p, idx) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setActivePreviewIdx(idx)}
                        className={`flex items-center gap-2 rounded-2xl border px-3 py-2 text-xs font-medium transition ${
                          idx === activePreviewIdx
                            ? "border-[#DFB6A7] bg-[#C89B8B]/20 text-white"
                            : "border-white/10 bg-white/5 text-[#CFC8D4]"
                        }`}
                      >
                        <img
                          src={p.imageDataUrl}
                          alt=""
                          className="h-10 w-8 rounded object-cover"
                        />
                        <span>{p.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* LIVE GEMINI AI STYLING CRITIQUE */}
                {styleReview && (
                  <div className="rounded-2xl border border-[#C89B8B]/35 bg-white/5 p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[#DFB6A7]">
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        AI Stylist Critique · {styleReview.engine}
                      </p>
                      <span className="rounded-full bg-[#D8CEF0] px-2.5 py-0.5 font-bold text-[#0B0A0C]">
                        {styleReview.harmonyScore}% Style Harmony
                      </span>
                    </div>
                    <h3 className="mt-2 font-editorial text-xl font-semibold text-white">
                      {styleReview.headline}
                    </h3>
                    <p className="mt-1 leading-relaxed text-[#EAE2D6]">
                      {styleReview.verdict}
                    </p>
                    <div className="mt-3 grid gap-2 border-t border-white/10 pt-3 sm:grid-cols-2">
                      <p className="text-[#CFC8D4]">
                        <strong className="text-white">Footwear:</strong>{" "}
                        {styleReview.footwearTip}
                      </p>
                      <p className="text-[#CFC8D4]">
                        <strong className="text-white">Accessories:</strong>{" "}
                        {styleReview.accessoriesTip}
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleSavePreview}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#D8CEF0] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-[#0B0A0C]"
                  >
                    <Save className="h-4 w-4" aria-hidden="true" />
                    Save Look
                  </button>
                  <a
                    href={activePreview.imageDataUrl}
                    download={`wardrobeverse-photo-tryon-${Date.now()}.png`}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/20 px-5 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    Download PNG
                  </a>
                  {savedNotice && (
                    <span
                      role="status"
                      className="inline-flex items-center gap-1 text-xs text-emerald-300"
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                      {savedNotice}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex min-h-[420px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/12 bg-black/30 p-8 text-center">
                <Sparkles
                  className="h-10 w-10 text-[#D8CEF0]/75"
                  aria-hidden="true"
                />
                <p className="mt-4 font-editorial text-2xl text-white">
                  Ready to Style Your Photograph
                </p>
                <p className="mt-2 max-w-md text-xs leading-relaxed text-[#B9B2C0]">
                  The Atelier Sample Model is pre-loaded (or upload your own
                  full-body photo on the left). Pick up to 2 garments and click{" "}
                  <strong>Generate Outfit Preview &amp; AI Style Critique</strong>{" "}
                  for real MediaPipe pose-fitted draping, interactive Before/After
                  comparison, and live Google Gemini styling feedback.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
