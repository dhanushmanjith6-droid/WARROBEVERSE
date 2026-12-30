"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Bookmark,
  Camera,
  CheckCircle2,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  Sparkles,
  User,
  Users,
  Wand2,
} from "lucide-react";
import { useWardrobe } from "@/context/WardrobeContext";
import { FolderClothesColumn } from "@/components/tryon/FolderClothesColumn";

interface SystemCapabilities {
  geminiConfigured: boolean;
  fashnConfigured: boolean;
  supabaseConfigured: boolean;
  activePhotoTryOnEngine: string;
}

export default function HomePage() {
  const { wardrobe, savedLooks, wishlistIds, posts, allTryOnGarments } =
    useWardrobe();
  const [caps, setCaps] = useState<SystemCapabilities | null>(null);

  useEffect(() => {
    fetch("/api/ai/status")
      .then((r) => r.json())
      .then((d: SystemCapabilities) => setCaps(d))
      .catch(() => {});
  }, []);

  const quickTryGarments = allTryOnGarments.slice(0, 6);

  const dashboardModules = [
    {
      href: "/try-on",
      title: "Virtual Trial Room",
      desc: "Real-time front camera AR try-on with MediaPipe pose tracking, body occlusion & Three.js cloth drape, plus AI Photo Try-On.",
      meta: "Mode A Live + Mode B AI Photo",
      icon: Camera,
      accent: "bg-[#0B0A0C] text-white",
    },
    {
      href: "/wardrobe",
      title: "My Wardrobe",
      desc: "Digitize clothes via upload or camera, auto-remove backgrounds, AI-classify fabrics & match outfits from your own closet.",
      meta: `${wardrobe.length} garments digitized`,
      icon: Shirt,
      accent: "bg-[#F4EFE8] text-[#0B0A0C]",
    },
    {
      href: "/match",
      title: "AI Perfect Match",
      desc: "Personal color analysis & fit matchmaker scored by occasion, voluntary skin tone & undertone, size, silhouette, weather, and fabric.",
      meta: "Skin Tone + Size + Occasion",
      icon: Wand2,
      accent: "bg-[#EFEAF8] text-[#0B0A0C]",
    },
    {
      href: "/stylist",
      title: "AI Stylist & Generator",
      desc: "Generate complete looks by occasion, weather, budget & dress code — including footwear, accessories, hairstyle & palette.",
      meta: "Instant virtual try-on links",
      icon: Sparkles,
      accent: "bg-[#EAE2D6] text-[#0B0A0C]",
    },
    {
      href: "/looks",
      title: "Saved Looks",
      desc: "Curated archive of your Live Camera snapshots, AI Photo Try-On before/after previews & saved outfit combinations.",
      meta: `${savedLooks.length} saved looks`,
      icon: Bookmark,
      accent: "bg-[#F4EFE8] text-[#0B0A0C]",
    },
    {
      href: "/community",
      title: "Fashion Community",
      desc: "Share virtual try-on looks with granular privacy controls, follow creators, vote in outfit challenges & explore trends.",
      meta: `${posts.length} community looks`,
      icon: Users,
      accent: "bg-[#EFEAF8] text-[#0B0A0C]",
    },
    {
      href: "/marketplace",
      title: "Designer Marketplace",
      desc: "Browse approved luxury & Indian heritage labels, compare partner pricing, check measurement-based size estimates & try virtually.",
      meta: `${wishlistIds.length} wishlisted`,
      icon: ShoppingBag,
      accent: "bg-[#F4EFE8] text-[#0B0A0C]",
    },
    {
      href: "/profile",
      title: "Profile & Fit Settings",
      desc: "Voluntary body measurements for transparent size chart recommendations, privacy preferences & Supabase account sync.",
      meta: "Privacy-first controls",
      icon: User,
      accent: "bg-[#F4EFE8] text-[#0B0A0C]",
    },
  ];

  return (
    <div className="bg-atelier-mesh">
      {/* EDITORIAL HERO */}
      <section className="relative overflow-hidden bg-[#0B0A0C] text-[#FAF8F5]">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-20">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            className="lg:col-span-6"
          >
            <p className="inline-flex items-center gap-2 rounded-full border border-[#DFB6A7]/35 bg-white/5 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#DFB6A7]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              AI Computer Vision × Luxury Atelier
            </p>
            <h1 className="mt-5 font-editorial text-5xl font-medium leading-[1.05] text-white sm:text-6xl">
              Your Style. Your Digital Wardrobe.{" "}
              <span className="italic text-[#D8CEF0]">
                Your Virtual Trial Room.
              </span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#CFC8D4]">
              Step in front of your camera to try tailored shirts, Banarasi
              sarees, Chanderi kurtas, silk dresses, and architectural outerwear
              in real time — powered by MediaPipe Pose Tracking, Body Occlusion,
              Three.js WebGL draping, and generative AI Photo Try-On.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link
                href="/try-on"
                className="inline-flex min-h-[52px] items-center gap-2.5 rounded-full bg-rosegold-gradient px-7 py-3.5 text-xs font-bold uppercase tracking-[0.16em] text-[#0B0A0C] shadow-lg transition hover:brightness-105"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                Open Live Camera Trial Room
              </Link>
              <Link
                href="/try-on?mode=photo"
                className="inline-flex min-h-[52px] items-center gap-2 rounded-full border border-[#D8CEF0]/45 bg-white/8 px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.15em] text-white transition hover:bg-white/15"
              >
                <Sparkles className="h-4 w-4 text-[#D8CEF0]" aria-hidden="true" />
                AI Photo Try-On
              </Link>
              <Link
                href="/match"
                className="inline-flex min-h-[52px] items-center gap-2 rounded-full border border-[#DFB6A7]/45 bg-white/5 px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.15em] text-[#DFB6A7] transition hover:bg-white/12"
              >
                <Wand2 className="h-4 w-4" aria-hidden="true" />
                AI Perfect Match
              </Link>
            </div>

            {/* Live Technology Transparency Bar */}
            <div className="mt-8 flex flex-wrap gap-3 text-xs text-[#B9B2C0]">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1">
                <CheckCircle2
                  className="h-3.5 w-3.5 text-emerald-400"
                  aria-hidden="true"
                />
                Real WebRTC + MediaPipe + Three.js
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1">
                <CheckCircle2
                  className={`h-3.5 w-3.5 ${
                    caps?.geminiConfigured
                      ? "text-emerald-400"
                      : "text-[#DFB6A7]"
                  }`}
                  aria-hidden="true"
                />
                {caps?.geminiConfigured
                  ? "Gemini AI Stylist & Photo Try-On Live"
                  : "Server AI Ready (Configure GEMINI_API_KEY)"}
              </span>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.65, delay: 0.1 }}
            className="lg:col-span-6"
          >
            <div className="relative overflow-hidden rounded-[2rem] border border-[#C89B8B]/35 bg-[#151418] shadow-2xl">
              <img
                src="/images/hero-editorial.jpg"
                alt="WARDROBEVERSE Milanese atelier smart fitting mirror editorial look"
                width={1280}
                height={720}
                fetchPriority="high"
                className="aspect-[16/10] w-full object-cover"
              />
              <div className="absolute inset-x-4 bottom-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-black/70 px-4 py-3 backdrop-blur-md">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#DFB6A7]">
                    Two Authentic Fitting Modes
                  </p>
                  <p className="text-xs text-white">
                    Live AR Camera Pose-Tracking + Generative AI Full-Body Photo
                    Synthesis
                  </p>
                </div>
                <Link
                  href="/try-on"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#D8CEF0] hover:underline"
                >
                  Enter Studio <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* INSTANT TRY-ON RAIL + DEDICATED "TRY YOUR OWN CLOTHES FROM FOLDER" COLUMN */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid items-start gap-8 lg:grid-cols-12">
          {/* Left 8 cols: Curated Atelier Rail */}
          <div className="lg:col-span-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#8E6254]">
                  Instant Atelier Rail
                </p>
                <h2 className="mt-1 font-editorial text-4xl font-semibold text-[#0B0A0C]">
                  Select a Piece &amp; Launch the Camera
                </h2>
              </div>
              <Link
                href="/wardrobe"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B0A0C] hover:text-[#8E6254]"
              >
                Explore Full Wardrobe{" "}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-7 grid grid-cols-2 gap-4 sm:grid-cols-3">
              {quickTryGarments.map((item) => (
                <article
                  key={item.id}
                  className="group flex flex-col overflow-hidden rounded-3xl border border-black/8 bg-white p-3 shadow-sm transition hover:-translate-y-1 hover:border-[#C89B8B]/60 hover:shadow-md"
                >
                  <div className="aspect-[3/4] w-full overflow-hidden rounded-2xl bg-[#FAF8F5] p-2">
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      width={300}
                      height={400}
                      loading="lazy"
                      className="h-full w-full object-contain transition duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="mt-3 flex flex-1 flex-col">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8E6254]">
                      {item.garmentType}
                    </p>
                    <h3 className="mt-0.5 line-clamp-2 text-xs font-semibold text-[#0B0A0C]">
                      {item.name}
                    </h3>
                    <Link
                      href={`/try-on?garment=${encodeURIComponent(item.id)}`}
                      className="mt-3 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full bg-[#0B0A0C] px-3 py-1.5 text-[11px] font-semibold text-[#FAF8F5] transition hover:bg-[#242029]"
                    >
                      <Camera
                        className="h-3 w-3 text-[#DFB6A7]"
                        aria-hidden="true"
                      />
                      Try Virtually
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </div>

          {/* Right 4 cols: Dedicated Customer Folder Upload & Instant Try-On Column */}
          <div className="lg:col-span-4">
            <FolderClothesColumn variant="light" />
          </div>
        </div>
      </section>

      {/* USER DASHBOARD HUB */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#7D6AA6]">
              Unified Fashion OS
            </p>
            <h2 className="mt-1 font-editorial text-4xl font-semibold text-[#0B0A0C]">
              Your WardrobeVerse Dashboard
            </h2>
          </div>
        </div>

        <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {dashboardModules.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.href}
                href={mod.href}
                className={`group flex flex-col justify-between rounded-3xl border border-black/8 p-6 transition hover:-translate-y-0.5 hover:border-[#C89B8B]/70 hover:shadow-lg ${mod.accent}`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span
                      className={`flex h-11 w-11 items-center justify-center rounded-2xl ${
                        mod.accent.includes("bg-[#0B0A0C]")
                          ? "bg-[#C89B8B]/20 text-[#DFB6A7]"
                          : "bg-white text-[#0B0A0C] shadow-xs"
                      }`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span
                      className={`rounded-full px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] ${
                        mod.accent.includes("bg-[#0B0A0C]")
                          ? "bg-white/10 text-[#D8CEF0]"
                          : "bg-black/6 text-[#544E5C]"
                      }`}
                    >
                      {mod.meta}
                    </span>
                  </div>
                  <h3 className="mt-5 font-editorial text-2xl font-semibold">
                    {mod.title}
                  </h3>
                  <p
                    className={`mt-2 text-sm leading-relaxed ${
                      mod.accent.includes("bg-[#0B0A0C]")
                        ? "text-[#CFC8D4]"
                        : "text-[#585260]"
                    }`}
                  >
                    {mod.desc}
                  </p>
                </div>
                <span className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em]">
                  Open Module{" "}
                  <ArrowRight
                    className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </span>
              </Link>
            );
          })}
        </div>

        {/* Fit & Privacy Integrity Banner */}
        <div className="mt-12 flex flex-col items-start justify-between gap-4 rounded-3xl border border-[#C89B8B]/35 bg-white p-6 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3.5">
            <ShieldCheck
              className="mt-0.5 h-6 w-6 shrink-0 text-[#8E6254]"
              aria-hidden="true"
            />
            <div>
              <h3 className="text-sm font-semibold text-[#0B0A0C]">
                Built for Real Computer Vision — Transparent About Physical Fit
              </h3>
              <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[#5E5866]">
                WARDROBEVERSE clearly separates visual virtual try-on previews
                from physical garment sizing. Body measurements are always
                voluntary, never inferred silently, and used strictly to match
                published brand measurement charts.
              </p>
            </div>
          </div>
          <Link
            href="/profile"
            className="shrink-0 rounded-full border border-black/15 px-4 py-2 text-xs font-semibold text-[#0B0A0C] hover:bg-[#F4EFE8]"
          >
            Manage Fit &amp; Privacy
          </Link>
        </div>
      </section>
    </div>
  );
}
