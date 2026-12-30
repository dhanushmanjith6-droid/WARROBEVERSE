"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Camera,
  Check,
  Download,
  Globe,
  Lock,
  Share2,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { useWardrobe } from "@/context/WardrobeContext";
import type { PrivacyLevel, SavedLook } from "@/types/wardrobe";

export default function SavedLooksPage() {
  const {
    savedLooks,
    profile,
    deleteSavedLook,
    updateLookPrivacy,
    publishPost,
  } = useWardrobe();

  const [sharedIds, setSharedIds] = useState<Record<string, boolean>>({});
  const [filterMode, setFilterMode] = useState<"all" | "live_camera" | "ai_photo">(
    "all"
  );

  const visibleLooks = savedLooks.filter((l) =>
    filterMode === "all" ? true : l.mode === filterMode
  );

  const handleShareToCommunity = (look: SavedLook) => {
    const sharePrivacy: PrivacyLevel =
      look.privacy === "private" ? "followers" : look.privacy;
    publishPost({
      authorId: profile.id,
      authorName: profile.displayName,
      authorHandle: profile.handle,
      caption: `${look.title} — created in WARDROBEVERSE ${
        look.mode === "ai_photo" ? "AI Photo Try-On" : "Live Virtual Trial Room"
      }.`,
      imageUrl: look.imageUrl,
      isVirtualTryOn: true,
      garmentTags: look.garmentNames,
      styleTags: look.tags.length > 0 ? look.tags : ["#WardrobeVerse"],
      privacy: sharePrivacy,
    });
    updateLookPrivacy(look.id, sharePrivacy);
    setSharedIds((prev) => ({ ...prev, [look.id]: true }));
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-black/10 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#8E6254]">
            Private Style Archive
          </p>
          <h1 className="mt-1 font-editorial text-4xl font-semibold text-[#0B0A0C] sm:text-5xl">
            Saved Looks
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#5E5866]">
            Every Live Camera capture and AI Photo Try-On preview defaults to{" "}
            <strong>Private</strong>. Manage visibility, download high-res PNGs,
            or publish chosen looks to the Fashion Community.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/try-on"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0B0A0C] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-white"
          >
            <Camera className="h-4 w-4 text-[#DFB6A7]" aria-hidden="true" />
            New Live Capture
          </Link>
          <Link
            href="/try-on?mode=photo"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-black/15 bg-white px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#0B0A0C]"
          >
            <Sparkles className="h-4 w-4 text-[#7D6AA6]" aria-hidden="true" />
            New AI Photo Look
          </Link>
        </div>
      </div>

      {/* Mode Filters */}
      <div className="mt-6 flex flex-wrap gap-2">
        {(
          [
            ["all", `All Looks (${savedLooks.length})`],
            [
              "live_camera",
              `Live Camera (${
                savedLooks.filter((l) => l.mode === "live_camera").length
              })`,
            ],
            [
              "ai_photo",
              `AI Photo Try-On (${
                savedLooks.filter((l) => l.mode === "ai_photo").length
              })`,
            ],
          ] as const
        ).map(([val, label]) => (
          <button
            key={val}
            type="button"
            onClick={() => setFilterMode(val)}
            className={`rounded-full px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] transition ${
              filterMode === val
                ? "bg-[#0B0A0C] text-white"
                : "border border-black/10 bg-white text-[#4E4955]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {visibleLooks.length === 0 ? (
        <div className="mt-10 rounded-3xl border border-dashed border-black/15 bg-white p-14 text-center">
          <Camera className="mx-auto h-10 w-10 text-[#C89B8B]" aria-hidden="true" />
          <h2 className="mt-4 font-editorial text-3xl font-semibold text-[#0B0A0C]">
            No Saved Looks Yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#65606C]">
            Open the Virtual Trial Room to capture a live camera fitting look or
            generate an AI Photo Try-On preview, then tap <strong>Save Look</strong>.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/try-on"
              className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#0B0A0C] px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.15em] text-white"
            >
              Open Virtual Trial Room
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {visibleLooks.map((look) => (
            <article
              key={look.id}
              className="flex flex-col overflow-hidden rounded-3xl border border-black/10 bg-white shadow-xs"
            >
              <div className="relative aspect-[3/4] bg-[#0B0A0C]">
                <img
                  src={look.imageUrl}
                  alt={look.title}
                  className="h-full w-full object-contain"
                />
                <span className="absolute left-3 top-3 rounded-full bg-black/75 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#DFB6A7]">
                  {look.mode === "ai_photo" ? "AI Photo Try-On" : "Live Camera"}
                </span>
              </div>

              <div className="flex flex-1 flex-col p-5">
                <h2 className="font-editorial text-2xl font-semibold text-[#0B0A0C]">
                  {look.title}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#5E5866]">
                  {look.description}
                </p>

                {/* Privacy Selector */}
                <div className="mt-4">
                  <label
                    htmlFor={`privacy-${look.id}`}
                    className="block text-[11px] font-semibold uppercase tracking-wider text-[#65606C]"
                  >
                    Image Privacy
                  </label>
                  <div className="mt-1.5 flex items-center gap-2">
                    {look.privacy === "private" ? (
                      <Lock className="h-4 w-4 text-[#65606C]" aria-hidden="true" />
                    ) : look.privacy === "followers" ? (
                      <Users className="h-4 w-4 text-[#7D6AA6]" aria-hidden="true" />
                    ) : (
                      <Globe className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                    )}
                    <select
                      id={`privacy-${look.id}`}
                      value={look.privacy}
                      onChange={(e) =>
                        updateLookPrivacy(look.id, e.target.value as PrivacyLevel)
                      }
                      className="min-h-[40px] flex-1 rounded-xl border border-black/15 bg-[#FAF8F5] px-3 text-xs font-medium"
                    >
                      <option value="private">Private (Only Me)</option>
                      <option value="followers">Followers Only</option>
                      <option value="public">Public Community</option>
                    </select>
                  </div>
                </div>

                {/* Actions */}
                <div className="mt-4 flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => handleShareToCommunity(look)}
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#0B0A0C] px-3.5 py-2 text-xs font-semibold text-white"
                  >
                    {sharedIds[look.id] ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                        Shared
                      </>
                    ) : (
                      <>
                        <Share2 className="h-3.5 w-3.5 text-[#DFB6A7]" aria-hidden="true" />
                        Share Look
                      </>
                    )}
                  </button>

                  <a
                    href={look.imageUrl}
                    download={`wardrobeverse-${look.id}.png`}
                    aria-label={`Download ${look.title}`}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-black/15 text-[#0B0A0C] hover:bg-[#F4EFE8]"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                  </a>

                  <button
                    type="button"
                    onClick={() => deleteSavedLook(look.id)}
                    aria-label={`Delete ${look.title}`}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-black/15 text-[#65606C] hover:border-red-300 hover:text-red-700"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
