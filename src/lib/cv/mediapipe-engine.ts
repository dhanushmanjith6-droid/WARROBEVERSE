"use client";

import type { PoseLandmark } from "./pose-smoother";

export type CVEngineStage =
  | "idle"
  | "loading"
  | "ready"
  | "pose_only"
  | "error";

export interface CVFrameResult {
  landmarks: PoseLandmark[] | null;
  /** Multiclass category mask (width x height Uint8Array) where 1=hair, 2=body-skin, 3=face-skin, 4=clothes */
  segmentationMask: Uint8Array | null;
  maskWidth: number;
  maskHeight: number;
}

const VISION_WASM_PATH = "/mediapipe/wasm";
const POSE_MODEL_URL = "/mediapipe/models/pose_landmarker_lite.task";
const SEGMENTER_MODEL_URL = "/mediapipe/models/selfie_multiclass_256x256.tflite";

/**
 * Browser-side MediaPipe PoseLandmarker + Selfie Multiclass ImageSegmenter runner.
 * - Uses locally bundled WASM + ML models from /mediapipe/
 * - Initializes PoseLandmarker first so live tracking begins immediately, then
 *   brings up ImageSegmenter without blocking video frames
 * - Uses CPU delegate fallback automatically to avoid WebGL2 contention with Three.js
 */
export class MediaPipeVisionEngine {
  private poseLandmarker: {
    detectForVideo: (
      video: HTMLVideoElement,
      timestampMs: number
    ) => { landmarks?: PoseLandmark[][] };
    close: () => void;
  } | null = null;

  private imageSegmenter: {
    segmentForVideo: (
      video: HTMLVideoElement,
      timestampMs: number,
      callback: (result: {
        categoryMask?: {
          getAsUint8Array: () => Uint8Array;
          width: number;
          height: number;
          close?: () => void;
        };
      }) => void
    ) => void;
    close: () => void;
  } | null = null;

  public stage: CVEngineStage = "idle";
  public errorMessage: string | null = null;
  private lastTimestamp = -1;
  private frameCounter = 0;
  private cachedMask: Uint8Array | null = null;
  private cachedMaskW = 0;
  private cachedMaskH = 0;
  private disposed = false;

  async initialize(
    onStage?: (stage: CVEngineStage, message: string) => void
  ): Promise<CVEngineStage> {
    if (this.stage === "ready" || this.stage === "pose_only") {
      return this.stage;
    }

    this.disposed = false;
    this.stage = "loading";
    this.errorMessage = null;
    onStage?.("loading", "Loading local MediaPipe Vision WASM...");

    try {
      const vision = await import("@mediapipe/tasks-vision");
      const filesetResolver = await vision.FilesetResolver.forVisionTasks(
        VISION_WASM_PATH
      );

      if (this.disposed) return "idle";

      onStage?.("loading", "Activating 33-point body pose tracker...");
      // Use CPU delegate first for PoseLandmarker Lite (runs at 30-60 FPS on modern CPUs
      // and avoids WebGL2 context loss/contention alongside Three.js WebGLRenderer!)
      try {
        this.poseLandmarker = (await vision.PoseLandmarker.createFromOptions(
          filesetResolver,
          {
            baseOptions: {
              modelAssetPath: POSE_MODEL_URL,
              delegate: "CPU",
            },
            runningMode: "VIDEO",
            numPoses: 1,
            minPoseDetectionConfidence: 0.35,
            minPosePresenceConfidence: 0.35,
            minTrackingConfidence: 0.35,
          }
        )) as unknown as typeof this.poseLandmarker;
      } catch {
        this.poseLandmarker = (await vision.PoseLandmarker.createFromOptions(
          filesetResolver,
          {
            baseOptions: {
              modelAssetPath: POSE_MODEL_URL,
              delegate: "GPU",
            },
            runningMode: "VIDEO",
            numPoses: 1,
            minPoseDetectionConfidence: 0.35,
            minPosePresenceConfidence: 0.35,
            minTrackingConfidence: 0.35,
          }
        )) as unknown as typeof this.poseLandmarker;
      }

      if (this.disposed) {
        this.dispose();
        return "idle";
      }

      // Immediately unlock live pose tracking while segmenter loads in the background
      this.stage = "pose_only";
      onStage?.("pose_only", "Pose tracking live · loading arm occlusion...");

      // Load ImageSegmenter sequentially (never concurrently with PoseLandmarker per MediaPipe Emscripten note)
      void (async () => {
        try {
          const segmenter = (await vision.ImageSegmenter.createFromOptions(
            filesetResolver,
            {
              baseOptions: {
                modelAssetPath: SEGMENTER_MODEL_URL,
                delegate: "CPU",
              },
              runningMode: "VIDEO",
              outputCategoryMask: true,
              outputConfidenceMasks: false,
            }
          )) as unknown as typeof this.imageSegmenter;

          if (this.disposed) {
            segmenter?.close();
            return;
          }
          this.imageSegmenter = segmenter;
          this.stage = "ready";
          onStage?.("ready", "Pose tracking & arm occlusion active");
        } catch {
          if (!this.disposed) {
            this.stage = "pose_only";
            onStage?.("pose_only", "Pose tracking active");
          }
        }
      })();

      return this.stage;
    } catch (err) {
      this.stage = "error";
      this.errorMessage =
        err instanceof Error
          ? err.message
          : "Failed to load MediaPipe computer vision models.";
      onStage?.("error", this.errorMessage);
      return "error";
    }
  }

  processFrame(
    video: HTMLVideoElement,
    timestampMs: number,
    enableSegmentation: boolean
  ): CVFrameResult {
    if (
      !this.poseLandmarker ||
      video.readyState < 2 ||
      video.videoWidth === 0 ||
      video.videoHeight === 0
    ) {
      return {
        landmarks: null,
        segmentationMask: null,
        maskWidth: 0,
        maskHeight: 0,
      };
    }

    const safeTs =
      timestampMs <= this.lastTimestamp ? this.lastTimestamp + 1 : timestampMs;
    this.lastTimestamp = safeTs;
    this.frameCounter++;

    let landmarks: PoseLandmark[] | null = null;
    try {
      const poseRes = this.poseLandmarker.detectForVideo(video, safeTs);
      if (poseRes.landmarks && poseRes.landmarks.length > 0) {
        landmarks = poseRes.landmarks[0];
      }
    } catch {
      // Skip transient frame stall
    }

    // Segment every 3rd frame to maintain silky-smooth FPS
    if (
      enableSegmentation &&
      this.imageSegmenter &&
      this.frameCounter % 3 === 0
    ) {
      try {
        this.imageSegmenter.segmentForVideo(video, safeTs, (result) => {
          const mask = result.categoryMask;
          if (mask) {
            const raw = mask.getAsUint8Array();
            if (!this.cachedMask || this.cachedMask.length !== raw.length) {
              this.cachedMask = new Uint8Array(raw.length);
            }
            this.cachedMask.set(raw);
            this.cachedMaskW = mask.width;
            this.cachedMaskH = mask.height;
            mask.close?.();
          }
        });
      } catch {
        // Keep previous cached mask
      }
    }

    return {
      landmarks,
      segmentationMask: enableSegmentation ? this.cachedMask : null,
      maskWidth: this.cachedMaskW,
      maskHeight: this.cachedMaskH,
    };
  }

  dispose() {
    this.disposed = true;
    try {
      this.poseLandmarker?.close();
    } catch {
      // ignore
    }
    try {
      this.imageSegmenter?.close();
    } catch {
      // ignore
    }
    this.poseLandmarker = null;
    this.imageSegmenter = null;
    this.cachedMask = null;
    this.stage = "idle";
  }
}
