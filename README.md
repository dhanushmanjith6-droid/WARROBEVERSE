# WARDROBEVERSE

**Your Style. Your Digital Wardrobe. Your Virtual Trial Room.**

WARDROBEVERSE is a luxury AI fashion technology web platform combining **real-time WebRTC + MediaPipe + Three.js Live Camera Virtual Try-On**, **Generative AI Photo Try-On**, an intelligent **Digital Wardrobe**, **AI Outfit Stylist**, **Smart Clothing Matcher**, **Fashion Community with Challenges & Privacy Controls**, and an **Approved Designer Marketplace** backed by Supabase PostgreSQL & Row-Level Security.

## Core Architecture

- **Frontend**: Next.js (App Router), TypeScript, Tailwind CSS v4, Framer Motion
- **Real-Time Virtual Try-On (Mode A — Browser On-Device)**:
  - **WebRTC (`getUserMedia`)** front (`user`) and rear (`environment`) camera switching
  - **MediaPipe Tasks Vision** (`PoseLandmarker` 33-point 3D body pose tracking + `ImageSegmenter` `selfie_multiclass_256x256` real-time skin/hair/arm occlusion) served 100% locally from `public/mediapipe/` (WASM + `.task` / `.tflite` models) with zero external CDN latency
  - **Three.js + WebGL** deformable curved 3D garment meshes with elbow-tracked sleeve articulation, split-leg knee tracking for jeans/trousers, fabric micro-weave bump maps, selectable room lighting presets (`Natural`, `Warm Atelier`, `Cool Daylight`), contact shadows, yaw depth compression, dynamic hem sway, and smooth cross-fade outfit switching
- **AI Photo Try-On (Mode B — Server-Side)**:
  - `/api/ai/photo-tryon` integrates Google Gemini (`gemini-nano-banana-2.1`) via `@google/genai` with optional pluggable adapter for dedicated VTON GPU models (`FASHN_API_KEY`)
  - Generates multiple identity-preserving previews with an interactive Before/After comparison slider
- **AI Stylist, Auto-Classifier & Smart Wardrobe Matcher**:
  - `/api/ai/stylist` (`gemini-3.5-flash-lite` structured JSON output + local fallback)
  - `/api/ai/classify-garment` (`gemini-3.5-flash-lite` multimodal vision + on-device edge flood-fill background remover + optional `gemini-nano-banana-3` alpha cutout)
  - `/api/ai/match-wardrobe` (color harmony & silhouette matcher enriched with `gemini-3.5-flash-lite`)
- **Database & Auth**:
  - Complete PostgreSQL schema + RLS policies + Storage buckets for all 15 domain tables in [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql) and [`002_seed_catalog.sql`](supabase/migrations/002_seed_catalog.sql)
  - Works out of the box in browser-persisted studio mode and automatically activates Supabase Auth + PostgreSQL sync when `.env.local` keys are configured

## Fit & Availability Transparency

- Virtual Try-On previews illustrate **visual appearance, silhouette, and color harmony** — never guaranteed physical sizing or tailoring fit.
- Body measurements in **Profile & Settings** are strictly voluntary, never inferred automatically, and matched transparently against published brand centimeter charts.
- Marketplace items are never marked "In Stock" without live merchant inventory integration.

## Running Locally

1. Copy `.env.example` to `.env.local` and set `GEMINI_API_KEY` (server-side only; optional `FASHN_API_KEY` and `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start development server:
   ```bash
   npm run dev
   ```
4. Open `http://localhost:3000`.
