"use client";

import React, { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  FolderOpen,
  ImagePlus,
  Layers,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { useWardrobe } from "@/context/WardrobeContext";
import {
  fileToResizedDataUrl,
  removeGarmentBackgroundDataUrl,
} from "@/lib/image-processing";
import type {
  GarmentCategorySlug,
  GarmentRenderConfig,
  GarmentType,
  GarmentZone,
  WardrobeItem,
} from "@/types/wardrobe";

interface FolderClothesColumnProps {
  /** Dark atelier styling for /try-on studio, or light porcelain styling for Home / Wardrobe */
  variant?: "dark" | "light";
  /** When inside /try-on, selecting equips immediately instead of navigating */
  inTrialRoom?: boolean;
  /** Optional callback when a newly uploaded or clicked item is equipped */
  onSelectGarment?: (id: string) => void;
  /** Optional callback to layer as secondary garment */
  onLayerGarment?: (id: string) => void;
  /** Optional class override */
  className?: string;
}

const GARMENT_TYPE_META: Record<
  Exclude<GarmentType, "footwear" | "accessory">,
  {
    label: string;
    categorySlug: GarmentCategorySlug;
    zone: GarmentZone;
    renderConfig: GarmentRenderConfig;
  }
> = {
  shirt: {
    label: "Shirt",
    categorySlug: "tops",
    zone: "upper",
    renderConfig: { widthScale: 1.82, heightScale: 1.38, yOffset: 0.04, fabricSheen: 0.35, drapeFluidity: 0.32, hasBackPreview: true },
  },
  "t-shirt": {
    label: "T-Shirt",
    categorySlug: "tops",
    zone: "upper",
    renderConfig: { widthScale: 1.78, heightScale: 1.32, yOffset: 0.03, fabricSheen: 0.14, drapeFluidity: 0.35, hasBackPreview: true },
  },
  top: {
    label: "Top",
    categorySlug: "tops",
    zone: "upper",
    renderConfig: { widthScale: 1.66, heightScale: 1.26, yOffset: 0.02, fabricSheen: 0.5, drapeFluidity: 0.55, hasBackPreview: false },
  },
  jacket: {
    label: "Jacket / Blazer",
    categorySlug: "jackets",
    zone: "outerwear",
    renderConfig: { widthScale: 1.94, heightScale: 1.46, yOffset: 0.06, fabricSheen: 0.24, drapeFluidity: 0.2, hasBackPreview: true },
  },
  dress: {
    label: "Dress",
    categorySlug: "dresses",
    zone: "full",
    renderConfig: { widthScale: 1.74, heightScale: 2.24, yOffset: 0.26, fabricSheen: 0.65, drapeFluidity: 0.78, hasBackPreview: true },
  },
  saree: {
    label: "Saree",
    categorySlug: "sarees",
    zone: "traditional",
    renderConfig: { widthScale: 1.88, heightScale: 2.48, yOffset: 0.34, fabricSheen: 0.82, drapeFluidity: 0.86, hasBackPreview: true },
  },
  kurta: {
    label: "Kurta",
    categorySlug: "kurtas",
    zone: "traditional",
    renderConfig: { widthScale: 1.84, heightScale: 1.86, yOffset: 0.18, fabricSheen: 0.42, drapeFluidity: 0.56, hasBackPreview: true },
  },
  traditional: {
    label: "Traditional / Sherwani",
    categorySlug: "traditional",
    zone: "outerwear",
    renderConfig: { widthScale: 1.92, heightScale: 1.6, yOffset: 0.08, fabricSheen: 0.55, drapeFluidity: 0.26, hasBackPreview: true },
  },
  jeans: {
    label: "Jeans",
    categorySlug: "bottoms",
    zone: "lower",
    renderConfig: { widthScale: 1.76, heightScale: 2.05, yOffset: 0.08, fabricSheen: 0.15, drapeFluidity: 0.2, hasBackPreview: true },
  },
  trousers: {
    label: "Trousers",
    categorySlug: "bottoms",
    zone: "lower",
    renderConfig: { widthScale: 1.82, heightScale: 2.1, yOffset: 0.08, fabricSheen: 0.25, drapeFluidity: 0.42, hasBackPreview: true },
  },
  skirt: {
    label: "Skirt",
    categorySlug: "bottoms",
    zone: "lower",
    renderConfig: { widthScale: 1.92, heightScale: 1.76, yOffset: 0.04, fabricSheen: 0.7, drapeFluidity: 0.82, hasBackPreview: true },
  },
};

function inferTypeFromFilename(
  filename: string
): Exclude<GarmentType, "footwear" | "accessory"> {
  const f = filename.toLowerCase();
  if (/saree|sari/.test(f)) return "saree";
  if (/kurta|kurti/.test(f)) return "kurta";
  if (/sherwani|bandhgala|lehenga|ethnic|traditional/.test(f)) return "traditional";
  if (/dress|gown|frock|midi|maxi/.test(f)) return "dress";
  if (/jacket|blazer|coat|hoodie|cardigan/.test(f)) return "jacket";
  if (/jean|denim/.test(f)) return "jeans";
  if (/trouser|pant|chino|cargo|palazzo/.test(f)) return "trousers";
  if (/skirt/.test(f)) return "skirt";
  if (/t-shirt|tshirt|tee/.test(f)) return "t-shirt";
  if (/top|blouse|crop|cami/.test(f)) return "top";
  return "shirt";
}

function cleanDisplayName(filename: string): string {
  const base = filename.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
  if (!base) return "My Uploaded Garment";
  return base.replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 46);
}

export function FolderClothesColumn({
  variant = "dark",
  inTrialRoom = false,
  onSelectGarment,
  onLayerGarment,
  className = "",
}: FolderClothesColumnProps) {
  const router = useRouter();
  const {
    wardrobe,
    selectedTryOnGarmentId,
    secondaryTryOnGarmentId,
    addWardrobeItem,
    updateWardrobeItem,
    removeWardrobeItem,
    setSelectedTryOnGarmentId,
    setSecondaryTryOnGarmentId,
  } = useWardrobe();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [autoCutout, setAutoCutout] = useState(true);
  const [importingCount, setImportingCount] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const uploadedItems = useMemo(
    () =>
      wardrobe.filter(
        (w) => w.id.startsWith("w-user-") || w.id.startsWith("w-folder-")
      ),
    [wardrobe]
  );

  const processFiles = async (fileList: FileList | File[]) => {
    const imageFiles = Array.from(fileList)
      .filter((f) => f.type.startsWith("image/") || /\.(png|jpe?g|webp)$/i.test(f.name))
      .slice(0, 12);

    if (imageFiles.length === 0) {
      setStatusMessage("No PNG, JPEG, or WebP clothing images found in selection.");
      return;
    }

    setImportingCount(imageFiles.length);
    setStatusMessage(
      `Preparing ${imageFiles.length} garment${imageFiles.length > 1 ? "s" : ""} for virtual try-on...`
    );

    let firstAddedId: string | null = null;

    for (let i = 0; i < imageFiles.length; i++) {
      const file = imageFiles[i];
      try {
        const resizedUrl = await fileToResizedDataUrl(file, 900, 0.9);
        const finalImageUrl = autoCutout
          ? await removeGarmentBackgroundDataUrl(resizedUrl, 36)
          : resizedUrl;

        const inferredType = inferTypeFromFilename(file.name);
        const meta = GARMENT_TYPE_META[inferredType];
        const newId = `w-folder-${Date.now()}-${i}`;

        const newItem: WardrobeItem = {
          id: newId,
          name: cleanDisplayName(file.name),
          brand: "My Folder Upload",
          categorySlug: meta.categorySlug,
          garmentType: inferredType,
          zone: meta.zone,
          primaryColor: "Custom Upload",
          colorHex: "#C89B8B",
          fabric: "Uploaded Photo",
          pattern: "Custom",
          seasons: ["All-Season"],
          occasions: ["Custom Try-On"],
          imageUrl: finalImageUrl,
          bgRemoved: autoCutout,
          favorite: false,
          wearCount: 0,
          renderConfig: meta.renderConfig,
          createdAt: new Date().toISOString(),
        };

        addWardrobeItem(newItem);
        if (!firstAddedId) firstAddedId = newId;

        // Background Gemini Vision refinement (non-blocking — updates garment name/type/color automatically)
        void (async () => {
          try {
            const res = await fetch("/api/ai/classify-garment", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ image: resizedUrl, extractCutout: false }),
            });
            if (!res.ok) return;
            const json = (await res.json()) as {
              classification?: {
                name?: string;
                garmentType?: GarmentType;
                primaryColor?: string;
                colorHex?: string;
                fabric?: string;
              };
            };
            const c = json.classification;
            if (!c) return;
            const validType =
              c.garmentType &&
              c.garmentType !== "footwear" &&
              c.garmentType !== "accessory" &&
              c.garmentType in GARMENT_TYPE_META
                ? (c.garmentType as Exclude<GarmentType, "footwear" | "accessory">)
                : null;
            const updatedMeta = validType ? GARMENT_TYPE_META[validType] : null;
            updateWardrobeItem(newId, {
              ...(c.name ? { name: c.name } : {}),
              ...(c.primaryColor ? { primaryColor: c.primaryColor } : {}),
              ...(c.colorHex ? { colorHex: c.colorHex } : {}),
              ...(c.fabric ? { fabric: c.fabric } : {}),
              ...(updatedMeta && validType
                ? {
                    garmentType: validType,
                    categorySlug: updatedMeta.categorySlug,
                    zone: updatedMeta.zone,
                    renderConfig: updatedMeta.renderConfig,
                  }
                : {}),
            });
          } catch {
            // Keep instant local metadata
          }
        })();
      } catch (err) {
        console.warn("[FolderClothesColumn] Failed processing file:", file.name, err);
      }
    }

    setImportingCount(0);
    setStatusMessage(
      `Added ${imageFiles.length} garment${imageFiles.length > 1 ? "s" : ""} — ready to try on!`
    );
    setTimeout(() => setStatusMessage(null), 4000);

    // Automatically equip the first newly added garment when inside Trial Room
    if (firstAddedId && inTrialRoom) {
      setSelectedTryOnGarmentId(firstAddedId);
      onSelectGarment?.(firstAddedId);
    }
  };

  const handleEquip = (id: string, mode: "live" | "photo" = "live") => {
    setSelectedTryOnGarmentId(id);
    onSelectGarment?.(id);
    if (!inTrialRoom) {
      router.push(
        mode === "photo"
          ? `/try-on?mode=photo&garment=${encodeURIComponent(id)}`
          : `/try-on?garment=${encodeURIComponent(id)}`
      );
    }
  };

  const handleLayer = (id: string) => {
    const next = secondaryTryOnGarmentId === id ? null : id;
    setSecondaryTryOnGarmentId(next);
    onLayerGarment?.(id);
  };

  const handleTypeChange = (
    id: string,
    newType: Exclude<GarmentType, "footwear" | "accessory">
  ) => {
    const meta = GARMENT_TYPE_META[newType];
    updateWardrobeItem(id, {
      garmentType: newType,
      categorySlug: meta.categorySlug,
      zone: meta.zone,
      renderConfig: meta.renderConfig,
    });
  };

  const isDark = variant === "dark";

  return (
    <section
      aria-label="Try your own clothes from folder"
      className={`flex flex-col rounded-3xl border p-4 sm:p-5 ${
        isDark
          ? "border-white/12 bg-[#151418]/92 text-[#FAF8F5] backdrop-blur-xl"
          : "border-[#C89B8B]/40 bg-white text-[#0B0A0C] shadow-sm"
      } ${className}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p
            className={`text-[10px] font-semibold uppercase tracking-[0.2em] ${
              isDark ? "text-[#DFB6A7]" : "text-[#8E6254]"
            }`}
          >
            Direct Folder Import
          </p>
          <h2
            className={`font-editorial text-2xl font-semibold ${
              isDark ? "text-white" : "text-[#0B0A0C]"
            }`}
          >
            Try Your Own Clothes
          </h2>
        </div>
        <span
          className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
            isDark
              ? "bg-[#D8CEF0]/15 text-[#D8CEF0]"
              : "bg-[#EFEAF8] text-[#4B3B73]"
          }`}
        >
          {uploadedItems.length} added
        </span>
      </div>

      <p
        className={`mt-1.5 text-xs leading-relaxed ${
          isDark ? "text-[#B9B2C0]" : "text-[#5E5866]"
        }`}
      >
        Drop images or import a folder of your clothes from your computer—we
        auto-clean the backdrop and detect garment type so you can wear them
        immediately.
      </p>

      {/* Drag & Drop + File/Folder Picker Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files?.length) {
            void processFiles(e.dataTransfer.files);
          }
        }}
        className={`mt-3.5 rounded-2xl border border-dashed p-4 text-center transition ${
          isDragging
            ? "border-[#DFB6A7] bg-[#C89B8B]/18"
            : isDark
            ? "border-white/20 bg-black/35 hover:border-[#DFB6A7]/70"
            : "border-[#C89B8B]/60 bg-[#FAF8F5] hover:border-[#8E6254]"
        }`}
      >
        <Upload
          className={`mx-auto h-6 w-6 ${
            isDark ? "text-[#DFB6A7]" : "text-[#8E6254]"
          }`}
          aria-hidden="true"
        />
        <p
          className={`mt-1.5 text-xs font-semibold ${
            isDark ? "text-white" : "text-[#0B0A0C]"
          }`}
        >
          Drag &amp; drop clothing photos here
        </p>

        <div className="mt-3 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            disabled={importingCount > 0}
            onClick={() => fileInputRef.current?.click()}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider transition ${
              isDark
                ? "bg-rosegold-gradient text-[#0B0A0C]"
                : "bg-[#0B0A0C] text-white"
            }`}
          >
            <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Images
          </button>

          <button
            type="button"
            disabled={importingCount > 0}
            onClick={() => folderInputRef.current?.click()}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider transition ${
              isDark
                ? "border-[#D8CEF0]/40 bg-white/8 text-[#FAF8F5] hover:bg-white/15"
                : "border-black/15 bg-white text-[#0B0A0C] hover:bg-[#F4EFE8]"
            }`}
          >
            <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Import Folder
          </button>
        </div>

        {/* Hidden Multi-Image Input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          className="visually-hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              void processFiles(e.target.files);
              e.target.value = "";
            }
          }}
        />

        {/* Hidden Folder Input (webkitdirectory) */}
        <input
          ref={folderInputRef}
          type="file"
          accept="image/*"
          multiple
          {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
          className="visually-hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              void processFiles(e.target.files);
              e.target.value = "";
            }
          }}
        />

        <label
          className={`mt-3 inline-flex cursor-pointer items-center gap-2 text-[11px] ${
            isDark ? "text-[#CFC8D4]" : "text-[#5E5866]"
          }`}
        >
          <input
            type="checkbox"
            checked={autoCutout}
            onChange={(e) => setAutoCutout(e.target.checked)}
            className="h-3.5 w-3.5 accent-[#C89B8B]"
          />
          Auto-remove light backdrop on upload
        </label>
      </div>

      {/* Status Banner */}
      {(importingCount > 0 || statusMessage) && (
        <p
          role="status"
          className={`mt-2.5 flex items-center gap-1.5 text-xs ${
            isDark ? "text-[#D8CEF0]" : "text-[#4B3B73]"
          }`}
        >
          {importingCount > 0 && (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          )}
          <span>{statusMessage}</span>
        </p>
      )}

      {/* Uploaded Garments List */}
      <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto pr-1 max-h-[420px]">
        {uploadedItems.length === 0 ? (
          <div
            className={`rounded-2xl border p-4 text-center text-xs ${
              isDark
                ? "border-white/10 bg-white/4 text-[#9E96A8]"
                : "border-black/8 bg-[#FAF8F5] text-[#65606C]"
            }`}
          >
            No personal clothing photos added yet. Click{" "}
            <strong>Add Images</strong> or <strong>Import Folder</strong> above
            to load shirts, dresses, sarees, kurtas, jackets, or trousers
            directly from your device.
          </div>
        ) : (
          uploadedItems.map((item) => {
            const isPrimary = item.id === selectedTryOnGarmentId;
            const isLayered = item.id === secondaryTryOnGarmentId;
            const currentType = (
              item.garmentType in GARMENT_TYPE_META ? item.garmentType : "shirt"
            ) as Exclude<GarmentType, "footwear" | "accessory">;

            return (
              <article
                key={item.id}
                className={`rounded-2xl border p-2.5 transition ${
                  isPrimary && inTrialRoom
                    ? "border-[#DFB6A7] bg-[#C89B8B]/18"
                    : isLayered && inTrialRoom
                    ? "border-[#D8CEF0] bg-[#D8CEF0]/15"
                    : isDark
                    ? "border-white/10 bg-white/5 hover:border-white/25"
                    : "border-black/10 bg-[#FAF8F5] hover:border-[#C89B8B]"
                }`}
              >
                <div className="flex gap-3">
                  <div className="h-20 w-16 shrink-0 overflow-hidden rounded-xl bg-white p-1 ring-1 ring-black/10">
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-1">
                      <h3
                        className={`truncate text-xs font-semibold ${
                          isDark ? "text-white" : "text-[#0B0A0C]"
                        }`}
                      >
                        {item.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => removeWardrobeItem(item.id)}
                        aria-label={`Remove ${item.name}`}
                        className={`rounded-full p-1 transition ${
                          isDark
                            ? "text-[#9E96A8] hover:text-red-300"
                            : "text-[#65606C] hover:text-red-700"
                        }`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    {/* Inline Body-Zone / Type Selector so 3D rigging always matches */}
                    <label className="visually-hidden" htmlFor={`type-${item.id}`}>
                      Garment type for {item.name}
                    </label>
                    <select
                      id={`type-${item.id}`}
                      value={currentType}
                      onChange={(e) =>
                        handleTypeChange(
                          item.id,
                          e.target.value as Exclude<
                            GarmentType,
                            "footwear" | "accessory"
                          >
                        )
                      }
                      className={`mt-1 w-full rounded-lg border px-2 py-1 text-[11px] ${
                        isDark
                          ? "border-white/15 bg-black/50 text-[#EAE2D6]"
                          : "border-black/12 bg-white text-[#0B0A0C]"
                      }`}
                    >
                      {Object.entries(GARMENT_TYPE_META).map(([val, meta]) => (
                        <option key={val} value={val}>
                          {meta.label}
                        </option>
                      ))}
                    </select>

                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleEquip(item.id, "live")}
                        className={`inline-flex min-h-[30px] flex-1 items-center justify-center gap-1 rounded-full px-2.5 text-[10px] font-bold uppercase tracking-wider ${
                          isPrimary && inTrialRoom
                            ? "bg-rosegold-gradient text-[#0B0A0C]"
                            : isDark
                            ? "bg-white text-[#0B0A0C] hover:bg-[#EAE2D6]"
                            : "bg-[#0B0A0C] text-white hover:bg-[#242029]"
                        }`}
                      >
                        <Camera className="h-3 w-3" aria-hidden="true" />
                        {isPrimary && inTrialRoom ? "Wearing" : "Try Live"}
                      </button>

                      {inTrialRoom ? (
                        !isPrimary && (
                          <button
                            type="button"
                            onClick={() => handleLayer(item.id)}
                            className={`inline-flex min-h-[30px] items-center justify-center gap-1 rounded-full border px-2.5 text-[10px] font-semibold uppercase tracking-wider ${
                              isLayered
                                ? "border-[#D8CEF0] bg-[#D8CEF0] text-[#0B0A0C]"
                                : "border-white/20 text-[#EAE2D6] hover:bg-white/10"
                            }`}
                          >
                            <Layers className="h-3 w-3" aria-hidden="true" />
                            {isLayered ? "Layered" : "+ Layer"}
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleEquip(item.id, "photo")}
                          className="inline-flex min-h-[30px] items-center justify-center gap-1 rounded-full bg-[#EFEAF8] px-2.5 text-[10px] font-semibold uppercase tracking-wider text-[#3B2E5B] hover:bg-[#D8CEF0]"
                        >
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          Photo
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
