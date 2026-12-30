"use client";

import { loadImageElement } from "@/lib/image-processing";
import {
  createCenteredFallbackGeometry,
  PoseSmoother,
  type PoseLandmark,
  type SmoothedBodyGeometry,
} from "./pose-smoother";
import {
  type AmbientLightingPreset,
  Garment3DRenderer,
} from "./garment-3d-renderer";
import type { TryOnGarment } from "@/types/wardrobe";

const VISION_WASM_PATH = "/mediapipe/wasm";
const POSE_MODEL_URL = "/mediapipe/models/pose_landmarker_lite.task";
const SEGMENTER_MODEL_URL = "/mediapipe/models/selfie_multiclass_256x256.tflite";

export interface LocalPhotoTryOnPreview {
  id: string;
  label: string;
  imageDataUrl: string;
  provider: string;
  model: string;
}

export interface LocalPhotoTryOnResult {
  previews: LocalPhotoTryOnPreview[];
  poseDetected: boolean;
  landmarksCount: number;
}

/**
 * Runs real on-device MediaPipe PoseLandmarker (IMAGE mode) + Selfie Multiclass
 * ImageSegmenter (IMAGE mode) + Three.js WebGL 3D garment draping directly on
 * an uploaded full-body photograph. Produces studio-lit visual try-on previews
 * with face/hair/arm occlusion even without paid cloud image-diffusion quota.
 */
export async function renderOnDevicePhotoTryOn(
  personPhotoSrc: string,
  garments: TryOnGarment[],
  variationCount: 1 | 2 = 2,
  preferredLighting: "preserve_original" | "atelier_editorial" | "natural_daylight" = "preserve_original"
): Promise<LocalPhotoTryOnResult> {
  const img = await loadImageElement(personPhotoSrc);

  // Normalize working resolution to crisp 3:4 / natural aspect up to 960px
  const maxDim = 960;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(320, Math.round(img.width * scale));
  const h = Math.max(400, Math.round(img.height * scale));

  // Source photo canvas
  const srcCanvas = document.createElement("canvas");
  srcCanvas.width = w;
  srcCanvas.height = h;
  const srcCtx = srcCanvas.getContext("2d");
  if (!srcCtx) throw new Error("2D canvas context unavailable.");
  srcCtx.drawImage(img, 0, 0, w, h);

  // 1. Detect static pose landmarks + multiclass body/hair/face mask using local MediaPipe models
  let body: SmoothedBodyGeometry | null = null;
  let maskData: Uint8Array | null = null;
  let maskW = 0;
  let maskH = 0;
  let poseDetected = false;

  try {
    const vision = await import("@mediapipe/tasks-vision");
    const fileset = await vision.FilesetResolver.forVisionTasks(VISION_WASM_PATH);

    const poseLandmarker = await vision.PoseLandmarker.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath: POSE_MODEL_URL,
        delegate: "CPU",
      },
      runningMode: "IMAGE",
      numPoses: 1,
      minPoseDetectionConfidence: 0.25,
      minPosePresenceConfidence: 0.25,
    });

    try {
      const poseResult = poseLandmarker.detect(srcCanvas);
      const rawLm = poseResult.landmarks?.[0] as PoseLandmark[] | undefined;
      if (rawLm && rawLm.length >= 29) {
        const smoother = new PoseSmoother();
        const geo = smoother.smooth(rawLm, false);
        if (geo?.valid) {
          body = geo;
          poseDetected = true;
        }
      }
    } finally {
      poseLandmarker.close();
    }

    // Sequentially run ImageSegmenter for clean face/hair/arm foreground occlusion
    try {
      const segmenter = await vision.ImageSegmenter.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath: SEGMENTER_MODEL_URL,
          delegate: "CPU",
        },
        runningMode: "IMAGE",
        outputCategoryMask: true,
        outputConfidenceMasks: false,
      });

      try {
        const segResult = segmenter.segment(srcCanvas);
        const catMask = segResult.categoryMask;
        if (catMask) {
          const raw = catMask.getAsUint8Array();
          maskData = new Uint8Array(raw.length);
          maskData.set(raw);
          maskW = catMask.width;
          maskH = catMask.height;
          catMask.close?.();
        }
      } finally {
        segmenter.close();
      }
    } catch {
      // Occlusion mask is optional enhancement
    }
  } catch (err) {
    console.warn("[LocalPhotoTryOn] MediaPipe IMAGE fallback:", err);
  }

  // If uploaded photo is cropped or artistic and shoulders weren't detected, use centered portrait anchors
  if (!body) {
    body = createCenteredFallbackGeometry(0.5, 0.3, 0.3);
  }

  // Build reusable foreground occlusion layer (hair, face skin, and wrists/hands in front)
  let occLayerCanvas: HTMLCanvasElement | null = null;
  if (maskData && maskW > 0 && maskH > 0) {
    const mCanvas = document.createElement("canvas");
    mCanvas.width = maskW;
    mCanvas.height = maskH;
    const mCtx = mCanvas.getContext("2d");
    if (mCtx) {
      const imgData = mCtx.createImageData(maskW, maskH);
      const out = imgData.data;
      const wristPts = [body.leftWrist, body.rightWrist, body.leftElbow, body.rightElbow].filter(
        (p) => (p.visibility ?? 0) > 0.35
      );
      for (let i = 0; i < maskData.length; i++) {
        const cat = maskData[i];
        let keep = cat === 1 || cat === 3; // hair or face skin always above neckline
        if (!keep && cat === 2 && wristPts.length > 0) {
          const px = (i % maskW) / maskW;
          const py = Math.floor(i / maskW) / maskH;
          for (const wp of wristPts) {
            if (Math.hypot(px - wp.x, py - wp.y) < 0.11) {
              keep = true;
              break;
            }
          }
        }
        const o = i * 4;
        out[o] = 255;
        out[o + 1] = 255;
        out[o + 2] = 255;
        out[o + 3] = keep ? 255 : 0;
      }
      mCtx.putImageData(imgData, 0, 0);

      occLayerCanvas = document.createElement("canvas");
      occLayerCanvas.width = w;
      occLayerCanvas.height = h;
      const oCtx = occLayerCanvas.getContext("2d");
      if (oCtx) {
        oCtx.filter = "blur(1.5px)";
        oCtx.drawImage(mCanvas, 0, 0, w, h);
        oCtx.filter = "none";
        oCtx.globalCompositeOperation = "source-in";
        oCtx.drawImage(srcCanvas, 0, 0, w, h);
      }
    }
  }

  // 2. Render 3D WebGL garment overlays across requested studio lighting presets
  const glCanvas = document.createElement("canvas");
  glCanvas.width = w;
  glCanvas.height = h;
  const renderer = new Garment3DRenderer(glCanvas);
  renderer.resize(w, h);
  await renderer.setGarments(garments);

  const primaryPreset: AmbientLightingPreset =
    preferredLighting === "atelier_editorial"
      ? "warm_atelier"
      : preferredLighting === "natural_daylight"
      ? "cool_daylight"
      : "natural";

  const allVariants: Array<{
    label: string;
    preset: AmbientLightingPreset;
    filter: string;
    scaleMul: number;
  }> = [
    {
      label: poseDetected
        ? "Pose-Fitted Visual Preview"
        : "Studio-Aligned Visual Preview",
      preset: primaryPreset,
      filter: "none",
      scaleMul: 1.0,
    },
    {
      label: "Warm Atelier Lighting Look",
      preset: "warm_atelier",
      filter: "contrast(1.04) saturate(1.06)",
      scaleMul: 1.03,
    },
  ];
  const variants = allVariants.slice(0, variationCount);

  const previews: LocalPhotoTryOnPreview[] = [];

  try {
    for (let idx = 0; idx < variants.length; idx++) {
      const v = variants[idx];
      // Step several ticks so cross-fade reaches full opacity cleanly
      for (let step = 0; step < 8; step++) {
        renderer.render(body, {
          scaleAdjust: v.scaleMul,
          verticalAdjust: 0,
          showShadows: true,
          backViewMode: false,
          lightingPreset: v.preset,
          garmentOpacity: 0.98,
          videoDrawRect: { x: 0, y: 0, w, h },
        });
      }

      const comp = document.createElement("canvas");
      comp.width = w;
      comp.height = h;
      const cCtx = comp.getContext("2d");
      if (!cCtx) continue;

      cCtx.filter = v.filter;
      cCtx.drawImage(srcCanvas, 0, 0, w, h);
      cCtx.filter = "none";
      cCtx.drawImage(glCanvas, 0, 0, w, h);
      if (occLayerCanvas) {
        cCtx.drawImage(occLayerCanvas, 0, 0, w, h);
      }

      previews.push({
        id: `local-cv-${Date.now()}-${idx}`,
        label: v.label,
        imageDataUrl: comp.toDataURL("image/png"),
        provider: "On-Device MediaPipe + Three.js",
        model: poseDetected
          ? `PoseLandmarker (${body.visibleLandmarksCount} pts) + 3D Cloth Mesh`
          : "3D Cloth Mesh Studio Preview",
      });
    }
  } finally {
    renderer.dispose();
  }

  return {
    previews,
    poseDetected,
    landmarksCount: body.visibleLandmarksCount,
  };
}
