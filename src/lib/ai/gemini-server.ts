import { GoogleGenAI } from "@google/genai";
import fs from "node:fs";
import path from "node:path";

export const GEMINI_TEXT_MODEL = "gemini-3.5-flash-lite";
export const GEMINI_TRYON_IMAGE_MODEL = "gemini-nano-banana-2.1";
export const GEMINI_CUTOUT_IMAGE_MODEL = "gemini-nano-banana-3";

export function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label = "AI request"
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export function getGeminiApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  return key && key.trim().length > 0 ? key.trim() : null;
}

export function createGeminiClient(options?: {
  beta?: boolean;
  timeoutMs?: number;
}): GoogleGenAI | null {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;

  return new GoogleGenAI({
    apiKey,
    ...(options?.beta || options?.timeoutMs
      ? {
          httpOptions: {
            ...(options?.beta ? { apiVersion: "v1beta" } : {}),
            ...(options?.timeoutMs ? { timeout: options.timeoutMs } : {}),
          },
        }
      : {}),
  });
}

export interface ParsedImagePayload {
  base64: string;
  mimeType: string;
}

/**
 * Safely converts either a base64 data URL or a local /images/... public asset path
 * into raw base64 + mimeType for server-side multimodal AI calls.
 * Blocks path traversal outside public/images.
 */
export function resolveImageInput(source: string): ParsedImagePayload | null {
  if (!source) return null;

  const dataUrlMatch = source.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (dataUrlMatch) {
    return {
      mimeType: dataUrlMatch[1],
      base64: dataUrlMatch[2],
    };
  }

  if (source.startsWith("/images/")) {
    const publicRoot = path.resolve(process.cwd(), "public", "images");
    const target = path.resolve(process.cwd(), "public", source.replace(/^\//, ""));
    if (!target.startsWith(publicRoot) || !fs.existsSync(target)) {
      return null;
    }
    const ext = path.extname(target).toLowerCase();
    const mimeType =
      ext === ".png"
        ? "image/png"
        : ext === ".webp"
        ? "image/webp"
        : "image/jpeg";
    const buffer = fs.readFileSync(target);
    return {
      mimeType,
      base64: buffer.toString("base64"),
    };
  }

  return null;
}

export function getServerCapabilities() {
  const geminiConfigured = Boolean(getGeminiApiKey());
  const fashnConfigured = Boolean(process.env.FASHN_API_KEY?.trim());
  const replicateConfigured = Boolean(process.env.REPLICATE_API_TOKEN?.trim());
  const supabaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
  );

  const activePhotoTryOnEngine = fashnConfigured
    ? "FASHN VTON API + Gemini Nano Banana"
    : geminiConfigured
    ? "Gemini Nano Banana 2.1 (Server-Side Multimodal Image Synthesis)"
    : "Unconfigured (Requires GEMINI_API_KEY or FASHN_API_KEY on server)";

  return {
    geminiConfigured,
    fashnConfigured,
    replicateConfigured,
    supabaseConfigured,
    activePhotoTryOnEngine,
    liveTryOnEngine: "MediaPipe Pose Landmarker + Selfie Multiclass Segmentation + Three.js WebGL Cloth Mesh",
  };
}
