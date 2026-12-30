"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FlipHorizontal2,
  FolderOpen,
  Info,
  Layers,
  RefreshCw,
  Save,
  ShieldCheck,
  Sliders,
  Sparkles,
  SwitchCamera,
  Target,
  X,
} from "lucide-react";
import { useWardrobe } from "@/context/WardrobeContext";
import {
  type CVEngineStage,
  MediaPipeVisionEngine,
} from "@/lib/cv/mediapipe-engine";
import {
  type AmbientLightingPreset,
  Garment3DRenderer,
} from "@/lib/cv/garment-3d-renderer";
import {
  createCenteredFallbackGeometry,
  PoseSmoother,
  type SmoothedBodyGeometry,
} from "@/lib/cv/pose-smoother";
import { FolderClothesColumn } from "@/components/tryon/FolderClothesColumn";
import type { GarmentType, TryOnGarment } from "@/types/wardrobe";

interface LiveCameraTryOnProps {
  onSwitchToPhotoMode: () => void;
}

const CATEGORY_FILTERS: Array<{
  id: "all" | GarmentType;
  label: string;
}> = [
  { id: "all", label: "All" },
  { id: "shirt", label: "Shirts" },
  { id: "t-shirt", label: "T-Shirts" },
  { id: "top", label: "Tops" },
  { id: "dress", label: "Dresses" },
  { id: "saree", label: "Sarees" },
  { id: "kurta", label: "Kurtas" },
  { id: "jacket", label: "Jackets" },
  { id: "trousers", label: "Trousers" },
  { id: "jeans", label: "Jeans" },
  { id: "skirt", label: "Skirts" },
  { id: "traditional", label: "Traditional" },
];

type CameraState =
  | "prompt"
  | "requesting"
  | "active"
  | "denied"
  | "unsupported"
  | "error";

function computeCoverRect(
  videoW: number,
  videoH: number,
  canvasW: number,
  canvasH: number
) {
  if (!videoW || !videoH || !canvasW || !canvasH) {
    return { x: 0, y: 0, w: canvasW, h: canvasH };
  }
  const videoAspect = videoW / videoH;
  const canvasAspect = canvasW / canvasH;
  if (videoAspect > canvasAspect) {
    const h = canvasH;
    const w = canvasH * videoAspect;
    return { x: (canvasW - w) * 0.5, y: 0, w, h };
  } else {
    const w = canvasW;
    const h = canvasW / videoAspect;
    return { x: 0, y: (canvasH - h) * 0.5, w, h };
  }
}

async function requestCameraStreamWithFallbacks(
  requestedFacing: "user" | "environment"
): Promise<MediaStream> {
  const attempts: MediaStreamConstraints[] = [
    {
      video: {
        facingMode: { ideal: requestedFacing },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    },
    {
      video: { facingMode: requestedFacing },
      audio: false,
    },
    {
      video: true,
      audio: false,
    },
  ];

  let lastError: unknown;
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (err) {
      lastError = err;
      const name = err instanceof DOMException ? err.name : "";
      // Don't retry if user explicitly denied permission or no device exists
      if (
        name === "NotAllowedError" ||
        name === "PermissionDeniedError" ||
        name === "NotFoundError" ||
        name === "DevicesNotFoundError"
      ) {
        throw err;
      }
    }
  }
  throw lastError;
}

export function LiveCameraTryOn({ onSwitchToPhotoMode }: LiveCameraTryOnProps) {
  const {
    allTryOnGarments,
    selectedTryOnGarmentId,
    secondaryTryOnGarmentId,
    setSelectedTryOnGarmentId,
    setSecondaryTryOnGarmentId,
    saveLook,
  } = useWardrobe();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const webglCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const occlusionCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hudCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const visionRef = useRef<MediaPipeVisionEngine | null>(null);
  const rendererRef = useRef<Garment3DRenderer | null>(null);
  const smootherRef = useRef<PoseSmoother>(new PoseSmoother());
  const rafRef = useRef<number | null>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastPoseSeenAtRef = useRef<number>(0);

  const [cameraState, setCameraState] = useState<CameraState>("prompt");
  const [cameraError, setCameraError] = useState<string>("");
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [cvStage, setCvStage] = useState<CVEngineStage>("idle");
  const [cvMessage, setCvMessage] = useState<string>(
    "Ready to initialize pose tracker"
  );
  const [copiedUrl, setCopiedUrl] = useState(false);

  const [categoryFilter, setCategoryFilter] = useState<"all" | GarmentType>(
    "all"
  );
  const [outfitDrawerOpen, setOutfitDrawerOpen] = useState(false);
  const [folderColumnOpen, setFolderColumnOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);

  // Open the Folder Clothes column by default on desktop screens
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth >= 1024) {
      setFolderColumnOpen(true);
    }
  }, []);
  const [fitInfoOpen, setFitInfoOpen] = useState(false);

  // Advanced fitting controls
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [enableOcclusion, setEnableOcclusion] = useState(true);
  const [showShadows, setShowShadows] = useState(true);
  const [backViewPreview, setBackViewPreview] = useState(false);
  const [manualAssist, setManualAssist] = useState(true);
  const [scaleAdjust, setScaleAdjust] = useState(1.0);
  const [verticalAdjust, setVerticalAdjust] = useState(0);
  const [lightingPreset, setLightingPreset] =
    useState<AmbientLightingPreset>("natural");
  const [garmentOpacity, setGarmentOpacity] = useState(0.96);

  // Live telemetry
  const [telemetry, setTelemetry] = useState({
    fps: 0,
    poseDetected: false,
    usingAssist: false,
    confidence: 0,
    landmarksCount: 0,
    facing: "front" as "front" | "back",
    armOccluding: false,
  });

  const [capturedSnapshot, setCapturedSnapshot] = useState<string | null>(null);
  const [saveToast, setSaveToast] = useState<string | null>(null);

  const settingsRef = useRef({
    showSkeleton,
    enableOcclusion,
    showShadows,
    backViewPreview,
    manualAssist,
    scaleAdjust,
    verticalAdjust,
    lightingPreset,
    garmentOpacity,
    facingMode,
  });
  useEffect(() => {
    settingsRef.current = {
      showSkeleton,
      enableOcclusion,
      showShadows,
      backViewPreview,
      manualAssist,
      scaleAdjust,
      verticalAdjust,
      lightingPreset,
      garmentOpacity,
      facingMode,
    };
  }, [
    showSkeleton,
    enableOcclusion,
    showShadows,
    backViewPreview,
    manualAssist,
    scaleAdjust,
    verticalAdjust,
    lightingPreset,
    garmentOpacity,
    facingMode,
  ]);

  const filteredGarments = useMemo(() => {
    if (categoryFilter === "all") return allTryOnGarments;
    return allTryOnGarments.filter((g) => g.garmentType === categoryFilter);
  }, [allTryOnGarments, categoryFilter]);

  const activeGarments = useMemo<TryOnGarment[]>(() => {
    const primary =
      allTryOnGarments.find((g) => g.id === selectedTryOnGarmentId) ??
      allTryOnGarments[0];
    const secondary = secondaryTryOnGarmentId
      ? allTryOnGarments.find((g) => g.id === secondaryTryOnGarmentId)
      : undefined;
    const list: TryOnGarment[] = [];
    if (primary) list.push(primary);
    if (secondary && secondary.id !== primary?.id) list.push(secondary);
    return list;
  }, [allTryOnGarmentIdsKey(allTryOnGarments), allTryOnGarments, selectedTryOnGarmentId, secondaryTryOnGarmentId]);

  const primaryGarment = activeGarments[0];

  useEffect(() => {
    if (rendererRef.current && activeGarments.length > 0) {
      rendererRef.current.setGarments(activeGarments);
    }
  }, [activeGarments]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const drawOcclusionLayer = useCallback(
    (
      video: HTMLVideoElement,
      occCanvas: HTMLCanvasElement,
      mask: Uint8Array,
      maskW: number,
      maskH: number,
      body: SmoothedBodyGeometry | null,
      drawRect: { x: number; y: number; w: number; h: number },
      mirror: boolean
    ) => {
      const occCtx = occCanvas.getContext("2d");
      if (!occCtx) return;
      occCtx.clearRect(0, 0, occCanvas.width, occCanvas.height);

      if (!maskCanvasRef.current) {
        maskCanvasRef.current = document.createElement("canvas");
      }
      const mCanvas = maskCanvasRef.current;
      if (mCanvas.width !== maskW || mCanvas.height !== maskH) {
        mCanvas.width = maskW;
        mCanvas.height = maskH;
      }
      const mCtx = mCanvas.getContext("2d");
      if (!mCtx) return;

      const imgData = mCtx.createImageData(maskW, maskH);
      const out = imgData.data;

      const armsForward = Boolean(
        body && !body.isManualFallback && (body.leftArmInFront || body.rightArmInFront)
      );
      const wristZones: Array<{ x: number; y: number }> = [];
      if (body && !body.isManualFallback) {
        const pts = [
          body.leftWrist,
          body.rightWrist,
          body.leftElbow,
          body.rightElbow,
        ];
        for (const p of pts) {
          if ((p.visibility ?? 0) > 0.35) {
            wristZones.push({
              x: mirror ? 1 - p.x : p.x,
              y: p.y,
            });
          }
        }
      }

      for (let i = 0; i < mask.length; i++) {
        const cat = mask[i];
        let keep = false;
        if (cat === 1 || cat === 3) {
          keep = true; // hair & face skin stay cleanly in front of collars
        } else if (cat === 2) {
          if (armsForward) {
            keep = true;
          } else if (wristZones.length > 0) {
            const px = (i % maskW) / maskW;
            const py = Math.floor(i / maskW) / maskH;
            for (const wz of wristZones) {
              if (Math.hypot(px - wz.x, py - wz.y) < 0.13) {
                keep = true;
                break;
              }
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

      occCtx.save();
      if (mirror) {
        occCtx.translate(occCanvas.width, 0);
        occCtx.scale(-1, 1);
      }
      occCtx.filter = "blur(1.5px)";
      occCtx.drawImage(mCanvas, drawRect.x, drawRect.y, drawRect.w, drawRect.h);
      occCtx.filter = "none";
      occCtx.globalCompositeOperation = "source-in";
      occCtx.drawImage(video, drawRect.x, drawRect.y, drawRect.w, drawRect.h);
      occCtx.restore();
    },
    []
  );

  const drawSkeletonHud = useCallback(
    (
      hudCanvas: HTMLCanvasElement,
      body: SmoothedBodyGeometry | null,
      drawRect: { x: number; y: number; w: number; h: number }
    ) => {
      const ctx = hudCanvas.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, hudCanvas.width, hudCanvas.height);
      if (!body || !body.valid) return;

      const toPx = (p: { x: number; y: number }) => ({
        x: drawRect.x + p.x * drawRect.w,
        y: drawRect.y + p.y * drawRect.h,
      });

      const pairs: Array<[{ x: number; y: number }, { x: number; y: number }]> = [
        [body.leftShoulder, body.rightShoulder],
        [body.leftShoulder, body.leftHip],
        [body.rightShoulder, body.rightHip],
        [body.leftHip, body.rightHip],
        [body.leftShoulder, body.leftElbow],
        [body.leftElbow, body.leftWrist],
        [body.rightShoulder, body.rightElbow],
        [body.rightElbow, body.rightWrist],
        [body.leftHip, body.leftKnee],
        [body.rightHip, body.rightKnee],
        [body.leftKnee, body.leftAnkle],
        [body.rightKnee, body.rightAnkle],
      ];

      ctx.lineWidth = 2.5;
      ctx.strokeStyle = body.isManualFallback
        ? "rgba(223, 182, 167, 0.55)"
        : "rgba(216, 206, 240, 0.88)";
      for (const [a, b] of pairs) {
        const pa = toPx(a);
        const pb = toPx(b);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }

      const nodes = [
        body.leftShoulder,
        body.rightShoulder,
        body.leftElbow,
        body.rightElbow,
        body.leftWrist,
        body.rightWrist,
        body.leftHip,
        body.rightHip,
        body.leftKnee,
        body.rightKnee,
      ];
      for (const n of nodes) {
        const p = toPx(n);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
        ctx.fillStyle = "#DFB6A7";
        ctx.fill();
        ctx.strokeStyle = "#0B0A0C";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    },
    []
  );

  const startPipelineLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    let lastFpsStamp = performance.now();
    let frameCount = 0;
    lastPoseSeenAtRef.current = 0;

    const tick = (now: number) => {
      rafRef.current = requestAnimationFrame(tick);

      const video = videoRef.current;
      const webglCanvas = webglCanvasRef.current;
      const occCanvas = occlusionCanvasRef.current;
      const hudCanvas = hudCanvasRef.current;
      const container = containerRef.current;

      if (!video || !webglCanvas || !occCanvas || !hudCanvas || !container) return;
      if (video.readyState < 2 || video.videoWidth === 0) return;

      const cw = container.clientWidth || window.innerWidth;
      const ch = container.clientHeight || window.innerHeight;
      if (occCanvas.width !== cw || occCanvas.height !== ch) {
        occCanvas.width = cw;
        occCanvas.height = ch;
        hudCanvas.width = cw;
        hudCanvas.height = ch;
        rendererRef.current?.resize(cw, ch);
      }

      const cfg = settingsRef.current;
      const mirror = cfg.facingMode === "user";
      const drawRect = computeCoverRect(video.videoWidth, video.videoHeight, cw, ch);

      const cv = visionRef.current?.processFrame(video, now, cfg.enableOcclusion);
      let body =
        cv && cv.landmarks
          ? smootherRef.current.smooth(cv.landmarks, mirror)
          : null;

      let usingAssist = false;
      if (body?.valid) {
        lastPoseSeenAtRef.current = now;
      } else if (
        cfg.manualAssist &&
        (lastPoseSeenAtRef.current === 0 || now - lastPoseSeenAtRef.current > 1800)
      ) {
        // Gentle Mirror Assist keeps garment visible while seated close to laptop webcam;
        // instantaneously yields to real MediaPipe 33-point tracking the moment shoulders appear
        body = createCenteredFallbackGeometry(0.5, 0.38, 0.32);
        usingAssist = true;
      }

      const autoBack = Boolean(body && !body.isManualFallback && body.facing === "back");
      rendererRef.current?.render(body, {
        scaleAdjust: cfg.scaleAdjust,
        verticalAdjust: cfg.verticalAdjust,
        showShadows: cfg.showShadows,
        backViewMode: cfg.backViewPreview || autoBack,
        lightingPreset: cfg.lightingPreset,
        garmentOpacity: cfg.garmentOpacity,
        videoDrawRect: drawRect,
      });

      if (
        cfg.enableOcclusion &&
        cv?.segmentationMask &&
        cv.maskWidth > 0 &&
        cv.maskHeight > 0
      ) {
        drawOcclusionLayer(
          video,
          occCanvas,
          cv.segmentationMask,
          cv.maskWidth,
          cv.maskHeight,
          body,
          drawRect,
          mirror
        );
      } else {
        const ctx = occCanvas.getContext("2d");
        ctx?.clearRect(0, 0, occCanvas.width, occCanvas.height);
      }

      if (cfg.showSkeleton) {
        drawSkeletonHud(hudCanvas, body, drawRect);
      } else {
        const ctx = hudCanvas.getContext("2d");
        ctx?.clearRect(0, 0, hudCanvas.width, hudCanvas.height);
      }

      frameCount++;
      if (now - lastFpsStamp >= 420) {
        const fps = Math.round((frameCount * 1000) / (now - lastFpsStamp));
        frameCount = 0;
        lastFpsStamp = now;
        setTelemetry({
          fps,
          poseDetected: Boolean(body?.valid && !usingAssist),
          usingAssist,
          confidence: body && !usingAssist ? Math.round(body.confidence * 100) : 0,
          landmarksCount: body && !usingAssist ? body.visibleLandmarksCount : 0,
          facing: body?.facing ?? "front",
          armOccluding: Boolean(
            body && !usingAssist && (body.leftArmInFront || body.rightArmInFront)
          ),
        });
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [drawOcclusionLayer, drawSkeletonHud]);

  const startCameraSession = useCallback(
    async (requestedFacing: "user" | "environment") => {
      stopCamera();
      smootherRef.current.reset();

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== "function"
      ) {
        setCameraState("unsupported");
        setCameraError(
          "Live WebRTC camera access is unavailable in this browser context (requires HTTPS or localhost with camera enabled). Copy the URL into Chrome/Edge or use Photo Try-On Studio."
        );
        return;
      }

      setCameraState("requesting");
      setCameraError("");

      try {
        const stream = await requestCameraStreamWithFallbacks(requestedFacing);
        streamRef.current = stream;
        setFacingMode(requestedFacing);

        const video = videoRef.current;
        const webglCanvas = webglCanvasRef.current;
        if (!video || !webglCanvas) {
          throw new Error("Video stage not initialized. Please reload and retry.");
        }

        // Attach stream cleanly to the always-mounted video element
        video.muted = true;
        video.playsInline = true;
        video.srcObject = stream;

        await new Promise<void>((resolve) => {
          if (video.readyState >= 1 && video.videoWidth > 0) {
            resolve();
            return;
          }
          const onMeta = () => {
            video.removeEventListener("loadedmetadata", onMeta);
            resolve();
          };
          video.addEventListener("loadedmetadata", onMeta, { once: true });
          setTimeout(resolve, 2000);
        });

        await video.play().catch(() => {});

        // Show live video feed immediately so the user sees themselves with zero wait
        setCameraState("active");

        // Initialize Three.js WebGL renderer immediately
        try {
          if (!rendererRef.current) {
            rendererRef.current = new Garment3DRenderer(webglCanvas);
          }
          const container = containerRef.current;
          rendererRef.current.resize(
            container?.clientWidth || window.innerWidth,
            container?.clientHeight || window.innerHeight
          );
          await rendererRef.current.setGarments(activeGarments);
        } catch (glErr) {
          console.warn("[LiveCameraTryOn] WebGL init warning:", glErr);
        }

        // Start animation loop right away so live camera + garment respond immediately
        startPipelineLoop();

        // Boot local MediaPipe PoseLandmarker + ImageSegmenter without blocking live video
        if (!visionRef.current) {
          visionRef.current = new MediaPipeVisionEngine();
        }
        void visionRef.current.initialize((stage, msg) => {
          setCvStage(stage);
          setCvMessage(msg);
        });
      } catch (err) {
        stopCamera();
        const name = err instanceof DOMException ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setCameraState("denied");
          setCameraError(
            "Camera permission was blocked by this browser/webview. Click the camera icon in your address bar to Allow access (or open http://localhost:3000/try-on in Chrome/Edge), then retry — or switch to Photo Try-On Studio."
          );
        } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
          setCameraState("error");
          setCameraError(
            "No camera hardware was detected on this device. Use Mode B: Photo Try-On Studio to upload a full-body photo instead."
          );
        } else if (name === "NotReadableError" || name === "TrackStartError") {
          setCameraState("error");
          setCameraError(
            "Your webcam appears to be in use by another app (Zoom, Meet, Teams, or Camera). Close that app and tap Retry Camera."
          );
        } else {
          setCameraState("error");
          setCameraError(
            err instanceof Error
              ? err.message
              : "Could not start the camera stream. Try opening http://localhost:3000/try-on directly in Chrome or Edge."
          );
        }
      }
    },
    [activeGarments, startPipelineLoop, stopCamera]
  );

  // Dismiss captured snapshot overlay with Escape key
  useEffect(() => {
    if (!capturedSnapshot) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCapturedSnapshot(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [capturedSnapshot]);

  // Clean up WebRTC stream, MediaPipe models, and WebGL context on unmount
  useEffect(() => {
    return () => {
      stopCamera();
      visionRef.current?.dispose();
      rendererRef.current?.dispose();
    };
  }, [stopCamera]);

  const handleSwitchCamera = () => {
    const nextFacing = facingMode === "user" ? "environment" : "user";
    startCameraSession(nextFacing);
  };

  const handleCycleOutfit = (direction: -1 | 1) => {
    if (filteredGarments.length === 0) return;
    const idx = filteredGarments.findIndex((g) => g.id === selectedTryOnGarmentId);
    const nextIdx =
      idx === -1
        ? 0
        : (idx + direction + filteredGarments.length) % filteredGarments.length;
    setSelectedTryOnGarmentId(filteredGarments[nextIdx].id);
  };

  const captureCompositeFrame = useCallback((): string | null => {
    const video = videoRef.current;
    const webgl = webglCanvasRef.current;
    const occ = occlusionCanvasRef.current;
    const container = containerRef.current;
    if (!video || !webgl || !occ || !container || video.readyState < 2) {
      return null;
    }

    const w = container.clientWidth || 1280;
    const h = container.clientHeight || 720;
    const out = document.createElement("canvas");
    out.width = w;
    out.height = h;
    const ctx = out.getContext("2d");
    if (!ctx) return null;

    const drawRect = computeCoverRect(video.videoWidth, video.videoHeight, w, h);

    ctx.save();
    if (facingMode === "user") {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, drawRect.x, drawRect.y, drawRect.w, drawRect.h);
    ctx.restore();

    ctx.drawImage(webgl, 0, 0, w, h);
    ctx.drawImage(occ, 0, 0, w, h);

    ctx.fillStyle = "rgba(11, 10, 12, 0.55)";
    ctx.fillRect(16, h - 42, 270, 26);
    ctx.fillStyle = "#FAF8F5";
    ctx.font = "600 11px sans-serif";
    ctx.fillText("WARDROBEVERSE · LIVE VISUAL PREVIEW", 26, h - 25);

    return out.toDataURL("image/png");
  }, [facingMode]);

  const handleCapturePhoto = () => {
    const dataUrl = captureCompositeFrame();
    if (dataUrl) {
      setCapturedSnapshot(dataUrl);
    }
  };

  const handleSaveLook = () => {
    const img = capturedSnapshot || captureCompositeFrame();
    if (!img) {
      setSaveToast("Activate the camera first to capture and save your look.");
      setTimeout(() => setSaveToast(null), 3200);
      return;
    }
    saveLook({
      id: `look-live-${Date.now()}`,
      title: activeGarments.map((g) => g.name).join(" + "),
      description: `Live Camera Virtual Try-On capture (${
        cvStage === "ready" ? "Pose + Occlusion" : "Pose Tracked"
      }). Visual appearance preview only.`,
      imageUrl: img,
      mode: "live_camera",
      garmentNames: activeGarments.map((g) => g.name),
      garmentIds: activeGarments.map((g) => g.id),
      tags: activeGarments.map((g) => `#${g.garmentType}`),
      privacy: "private",
      createdAt: new Date().toISOString(),
    });
    setSaveToast("Look saved privately to Saved Looks.");
    setTimeout(() => setSaveToast(null), 3200);
  };

  const handleDownloadSnapshot = (dataUrl: string) => {
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `wardrobeverse-tryon-${Date.now()}.png`;
    a.click();
  };

  const handleCopyLocalUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2400);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-[#0B0A0C] text-[#FAF8F5]"
    >
      {/* PERMANENTLY MOUNTED VIDEO + WEBGL + OCCLUSION + HUD STACK (Zero Ref Race Conditions) */}
      <div
        className={`absolute inset-0 transition-opacity duration-300 ${
          cameraState === "active"
            ? "opacity-100"
            : "pointer-events-none opacity-0"
        }`}
      >
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          aria-label="Live virtual fitting room camera feed"
          className={`h-full w-full object-cover ${
            facingMode === "user" ? "-scale-x-100" : ""
          }`}
        />
        <canvas
          ref={webglCanvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
        <canvas
          ref={occlusionCanvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
        <canvas
          ref={hudCanvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
      </div>

      {/* PRE-PERMISSION / ERROR / UNSUPPORTED OVERLAY + MY FOLDER CLOTHES COLUMN */}
      {cameraState !== "active" && (
        <div className="relative z-10 flex flex-1 items-center justify-center overflow-y-auto bg-[radial-gradient(circle_at_25%_20%,rgba(216,206,240,0.18),transparent_42%),radial-gradient(circle_at_80%_75%,rgba(200,155,139,0.2),transparent_45%),#0B0A0C] p-4 sm:p-6">
          <div className="grid w-full max-w-5xl items-start gap-5 lg:grid-cols-12">
            <div className="w-full rounded-3xl border border-white/12 bg-[#151418]/92 p-7 shadow-2xl backdrop-blur-xl lg:col-span-7">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#C89B8B]/20 text-[#DFB6A7] ring-1 ring-[#C89B8B]/40">
                <Camera className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D8CEF0]">
                  Mode A · Real-Time Fitting Studio
                </p>
                <h1 className="font-editorial text-3xl font-semibold text-white">
                  Live Virtual Trial Room
                </h1>
              </div>
            </div>

            {cameraState === "requesting" ? (
              <div className="mt-6 rounded-2xl border border-[#D8CEF0]/25 bg-white/5 p-5">
                <p className="text-sm font-medium text-white">
                  Activating front-facing camera...
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#B9B2C0]">
                  Click <strong>Allow</strong> on your browser permission prompt.
                  MediaPipe Pose &amp; Segmentation models are bundled locally for
                  instant startup.
                </p>
              </div>
            ) : cameraState === "denied" ||
              cameraState === "unsupported" ||
              cameraState === "error" ? (
              <div
                role="alert"
                className="mt-6 space-y-3 rounded-2xl border border-[#DFB6A7]/40 bg-[#C89B8B]/10 p-5"
              >
                <div className="flex items-start gap-3">
                  <AlertTriangle
                    className="mt-0.5 h-5 w-5 shrink-0 text-[#DFB6A7]"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-sm font-semibold text-white">
                      {cameraState === "denied"
                        ? "Camera Permission Required"
                        : cameraState === "unsupported"
                        ? "Live Camera Unavailable In This View"
                        : "Camera Could Not Activate"}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#EAE2D6]">
                      {cameraError}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCopyLocalUrl}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/20 bg-black/40 px-3.5 py-1.5 text-[11px] font-semibold text-white hover:bg-white/10"
                  >
                    {copiedUrl ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                        Copied URL — Open in Chrome / Edge
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Copy URL to Open in Chrome / Edge
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-6 space-y-3 text-sm text-[#CFC8D4]">
                <p>
                  Stand <strong>1.5 – 2.5 meters</strong> from your camera (or
                  sit naturally at your laptop) so MediaPipe Pose tracks your
                  shoulders, torso, arms, waist, and hips in real time.
                </p>
                <ol className="space-y-1.5 rounded-2xl border border-white/10 bg-white/5 p-4 text-xs text-[#EAE2D6]">
                  <li>1. Grant front-facing camera access when prompted.</li>
                  <li>
                    2. Locally bundled MediaPipe tracks 33 body landmarks +
                    skin/arm occlusion privately on your device.
                  </li>
                  <li>
                    3. Three.js WebGL drapes curved, studio-lit garments with
                    sleeve &amp; knee articulation as you switch outfits live.
                  </li>
                </ol>
              </div>
            )}

            <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-white/10 bg-black/35 p-3.5 text-xs text-[#B9B2C0]">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-[#D8CEF0]"
                aria-hidden="true"
              />
              <p>
                <strong className="text-white">Honest Fit Disclosure:</strong>{" "}
                Live AR try-on previews styling, silhouette, and color harmony —
                not exact physical garment sizing or tailoring tightness.
              </p>
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => startCameraSession("user")}
                disabled={cameraState === "requesting"}
                className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-rosegold-gradient px-6 py-3 text-xs font-bold uppercase tracking-[0.16em] text-[#0B0A0C] transition hover:brightness-105 disabled:opacity-60"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                {cameraState === "prompt"
                  ? "Activate Front Camera"
                  : "Retry Camera Activation"}
              </button>

              <button
                type="button"
                onClick={onSwitchToPhotoMode}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-[#D8CEF0]/40 bg-white/8 px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5] transition hover:bg-white/15"
              >
                <Sparkles className="h-4 w-4 text-[#D8CEF0]" aria-hidden="true" />
                Use Photo Try-On Instead
              </button>
            </div>

            <div className="mt-4 flex justify-between text-xs text-[#9E96A8]">
              <Link
                href="/"
                className="inline-flex items-center gap-1 hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Exit Trial Room
              </Link>
              <span>Selected: {primaryGarment?.name}</span>
            </div>
            </div>

            {/* Dedicated Side Column to Load Customer's Own Clothes From Folder */}
            <div className="lg:col-span-5">
              <FolderClothesColumn variant="dark" inTrialRoom />
            </div>
          </div>
        </div>
      )}

      {/* TOP BAR OVERLAY (Active Camera State) */}
      {cameraState === "active" && (
        <div className="pointer-events-none relative z-20 flex items-start justify-between gap-3 p-4 sm:p-5">
          <div className="pointer-events-auto flex flex-wrap items-center gap-2">
            <Link
              href="/"
              onClick={stopCamera}
              aria-label="Exit virtual try-on"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/15 bg-black/55 px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-white backdrop-blur-md transition hover:bg-black/80"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              Exit
            </Link>

            <button
              type="button"
              onClick={() => {
                stopCamera();
                onSwitchToPhotoMode();
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#D8CEF0]/35 bg-black/55 px-4 py-2 text-xs font-medium text-[#D8CEF0] backdrop-blur-md transition hover:bg-black/80"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Photo Try-On Mode
            </button>

            <button
              type="button"
              onClick={() => setFolderColumnOpen((v) => !v)}
              aria-expanded={folderColumnOpen}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold backdrop-blur-md transition ${
                folderColumnOpen
                  ? "border-[#DFB6A7] bg-[#C89B8B] text-[#0B0A0C]"
                  : "border-white/20 bg-black/55 text-white hover:bg-black/80"
              }`}
            >
              <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
              My Folder Clothes
            </button>

            <button
              type="button"
              onClick={() => setFitInfoOpen((v) => !v)}
              aria-expanded={fitInfoOpen}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#DFB6A7]/35 bg-black/55 px-3.5 py-2 text-[11px] font-medium text-[#DFB6A7] backdrop-blur-md"
            >
              <Info className="h-3.5 w-3.5" aria-hidden="true" />
              Visual Preview Only
            </button>
          </div>

          {/* Live CV Telemetry Badge */}
          <div className="pointer-events-auto flex flex-col items-end gap-2">
            <div
              role="status"
              aria-live="polite"
              className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/12 bg-black/65 px-3.5 py-2 text-[11px] backdrop-blur-md"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  cvStage === "loading"
                    ? "animate-pulse bg-amber-400"
                    : telemetry.poseDetected
                    ? "bg-emerald-400"
                    : "bg-[#DFB6A7]"
                }`}
                aria-hidden="true"
              />
              <span className="font-medium text-white">
                {cvStage === "loading"
                  ? cvMessage
                  : telemetry.poseDetected
                  ? `Live Pose ${telemetry.confidence}% · ${telemetry.landmarksCount} pts`
                  : telemetry.usingAssist
                  ? "Mirror Assist · step back for full pose lock"
                  : "Detecting shoulders & torso..."}
              </span>
              {telemetry.fps > 0 && (
                <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-[#D8CEF0]">
                  {telemetry.fps} FPS
                </span>
              )}
              {telemetry.armOccluding && enableOcclusion && (
                <span className="rounded bg-[#C89B8B]/30 px-1.5 py-0.5 text-[10px] text-[#F5D7CB]">
                  Arm Occlusion
                </span>
              )}
            </div>

            {fitInfoOpen && (
              <div className="max-w-xs rounded-2xl border border-[#DFB6A7]/30 bg-[#151418]/95 p-3.5 text-xs text-[#EAE2D6] shadow-xl backdrop-blur-md">
                <p className="font-semibold text-white">
                  Visual Styling Preview vs. Physical Fit
                </p>
                <p className="mt-1 leading-relaxed text-[#CFC8D4]">
                  Real-time WebGL garment warping aligns clothing to your pose
                  landmarks for aesthetic exploration. It cannot measure fabric
                  tension, seam allowance, or true size fit.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* LEFT FLOATING "MY FOLDER CLOTHES" COLUMN (Active Camera State) */}
      {cameraState === "active" && folderColumnOpen && (
        <aside
          aria-label="Your uploaded folder clothes"
          className="pointer-events-auto absolute bottom-36 left-4 right-4 top-20 z-30 overflow-y-auto sm:right-auto sm:w-80"
        >
          <FolderClothesColumn
            variant="dark"
            inTrialRoom
            className="max-h-full shadow-2xl"
          />
        </aside>
      )}

      {/* RIGHT FLOATING FITTING TOOLS */}
      {cameraState === "active" && (
        <div className="pointer-events-auto absolute right-4 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-2.5 sm:right-5">
          <button
            type="button"
            onClick={handleSwitchCamera}
            aria-label="Switch front and rear camera"
            className="flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-md transition hover:border-[#C89B8B]"
          >
            <SwitchCamera className="h-5 w-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setOutfitDrawerOpen((v) => !v)}
            aria-label="Change outfit or layer garments"
            aria-expanded={outfitDrawerOpen}
            className={`flex h-12 w-12 items-center justify-center rounded-full border backdrop-blur-md transition ${
              outfitDrawerOpen
                ? "border-[#DFB6A7] bg-[#C89B8B] text-[#0B0A0C]"
                : "border-white/15 bg-black/60 text-white hover:border-[#C89B8B]"
            }`}
          >
            <Layers className="h-5 w-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setBackViewPreview((v) => !v)}
            aria-label="Toggle front and back outfit preview"
            aria-pressed={backViewPreview}
            className={`flex h-12 w-12 items-center justify-center rounded-full border backdrop-blur-md transition ${
              backViewPreview
                ? "border-[#D8CEF0] bg-[#D8CEF0] text-[#0B0A0C]"
                : "border-white/15 bg-black/60 text-white hover:border-[#D8CEF0]"
            }`}
          >
            <FlipHorizontal2 className="h-5 w-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setShowSkeleton((v) => !v)}
            aria-label="Toggle pose tracking landmarks overlay"
            aria-pressed={showSkeleton}
            className={`flex h-12 w-12 items-center justify-center rounded-full border backdrop-blur-md transition ${
              showSkeleton
                ? "border-[#D8CEF0] bg-[#D8CEF0] text-[#0B0A0C]"
                : "border-white/15 bg-black/60 text-white hover:border-[#D8CEF0]"
            }`}
          >
            <Eye className="h-5 w-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setManualAssist((v) => !v)}
            aria-label="Toggle mirror anchor assist"
            aria-pressed={manualAssist}
            className={`flex h-12 w-12 items-center justify-center rounded-full border backdrop-blur-md transition ${
              manualAssist
                ? "border-[#DFB6A7] bg-[#C89B8B]/30 text-[#DFB6A7]"
                : "border-white/15 bg-black/60 text-white hover:border-[#C89B8B]"
            }`}
          >
            <Target className="h-5 w-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setControlsOpen((v) => !v)}
            aria-label="Open fit calibration and rendering controls"
            aria-expanded={controlsOpen}
            className={`flex h-12 w-12 items-center justify-center rounded-full border backdrop-blur-md transition ${
              controlsOpen
                ? "border-[#DFB6A7] bg-[#C89B8B] text-[#0B0A0C]"
                : "border-white/15 bg-black/60 text-white hover:border-[#C89B8B]"
            }`}
          >
            <Sliders className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* CALIBRATION PANEL */}
      {cameraState === "active" && controlsOpen && (
        <aside
          aria-label="Virtual fitting adjustments"
          className="absolute right-20 top-1/2 z-30 w-72 -translate-y-1/2 rounded-3xl border border-white/15 bg-[#151418]/94 p-5 text-xs text-[#EAE2D6] shadow-2xl backdrop-blur-xl"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-lg font-semibold text-white">
              Drape Calibration
            </h2>
            <button
              type="button"
              onClick={() => {
                setScaleAdjust(1.0);
                setVerticalAdjust(0);
                setLightingPreset("natural");
                setGarmentOpacity(0.96);
              }}
              className="inline-flex items-center gap-1 text-[11px] text-[#DFB6A7] hover:underline"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" /> Reset
            </button>
          </div>

          <div className="mt-4 space-y-3.5">
            <div>
              <div className="flex justify-between">
                <label htmlFor="wv-scale-slider">Garment Proportion</label>
                <span>{Math.round(scaleAdjust * 100)}%</span>
              </div>
              <input
                id="wv-scale-slider"
                type="range"
                min={0.7}
                max={1.4}
                step={0.02}
                value={scaleAdjust}
                onChange={(e) => setScaleAdjust(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#C89B8B]"
              />
            </div>

            <div>
              <div className="flex justify-between">
                <label htmlFor="wv-offset-slider">Shoulder / Waist Shift</label>
                <span>
                  {verticalAdjust > 0 ? `+${verticalAdjust}` : verticalAdjust}
                </span>
              </div>
              <input
                id="wv-offset-slider"
                type="range"
                min={-1.2}
                max={1.2}
                step={0.05}
                value={verticalAdjust}
                onChange={(e) => setVerticalAdjust(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#C89B8B]"
              />
            </div>

            <div>
              <div className="flex justify-between">
                <label htmlFor="wv-opacity-slider">Fabric Blend Opacity</label>
                <span>{Math.round(garmentOpacity * 100)}%</span>
              </div>
              <input
                id="wv-opacity-slider"
                type="range"
                min={0.7}
                max={1}
                step={0.02}
                value={garmentOpacity}
                onChange={(e) => setGarmentOpacity(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#C89B8B]"
              />
            </div>

            <div>
              <label htmlFor="wv-room-lighting" className="block text-[#EAE2D6]">
                Room Lighting Match
              </label>
              <select
                id="wv-room-lighting"
                value={lightingPreset}
                onChange={(e) =>
                  setLightingPreset(e.target.value as AmbientLightingPreset)
                }
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/50 px-2.5 py-1.5 text-xs text-white"
              >
                <option value="natural">Natural Balanced</option>
                <option value="warm_atelier">Warm Atelier Glow</option>
                <option value="cool_daylight">Cool Daylight Window</option>
              </select>
            </div>

            <div className="space-y-2 border-t border-white/10 pt-3">
              <label className="flex cursor-pointer items-center justify-between">
                <span>Body/Arm Occlusion Mask</span>
                <input
                  type="checkbox"
                  checked={enableOcclusion}
                  onChange={(e) => setEnableOcclusion(e.target.checked)}
                  className="h-4 w-4 accent-[#D8CEF0]"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span>Realistic Contact Shadows</span>
                <input
                  type="checkbox"
                  checked={showShadows}
                  onChange={(e) => setShowShadows(e.target.checked)}
                  className="h-4 w-4 accent-[#D8CEF0]"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span>Mirror Assist (Seated Fallback)</span>
                <input
                  type="checkbox"
                  checked={manualAssist}
                  onChange={(e) => setManualAssist(e.target.checked)}
                  className="h-4 w-4 accent-[#D8CEF0]"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span>Back-View Drape Preview</span>
                <input
                  type="checkbox"
                  checked={backViewPreview}
                  onChange={(e) => setBackViewPreview(e.target.checked)}
                  className="h-4 w-4 accent-[#D8CEF0]"
                />
              </label>
            </div>
          </div>
        </aside>
      )}

      {/* OUTFIT DRAWER */}
      {cameraState === "active" && outfitDrawerOpen && (
        <aside
          aria-label="Outfit selector"
          className="absolute bottom-36 left-4 right-4 z-30 max-h-[54dvh] overflow-y-auto rounded-3xl border border-white/15 bg-[#151418]/94 p-5 shadow-2xl backdrop-blur-xl sm:left-auto sm:right-20 sm:w-96"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-editorial text-xl font-semibold text-white">
                Wardrobe &amp; Atelier Rail
              </h2>
              <p className="text-[11px] text-[#B9B2C0]">
                Select primary garment or tap + Layer to pair tops &amp; bottoms
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOutfitDrawerOpen(false)}
              aria-label="Close outfit drawer"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            {filteredGarments.map((item) => {
              const isPrimary = item.id === selectedTryOnGarmentId;
              const isSecondary = item.id === secondaryTryOnGarmentId;
              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border p-2.5 transition ${
                    isPrimary
                      ? "border-[#DFB6A7] bg-[#C89B8B]/18"
                      : isSecondary
                      ? "border-[#D8CEF0] bg-[#D8CEF0]/15"
                      : "border-white/10 bg-white/5 hover:border-white/25"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedTryOnGarmentId(item.id)}
                    className="w-full text-left"
                  >
                    <div className="aspect-[3/4] w-full overflow-hidden rounded-xl bg-white/95 p-2">
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <p className="mt-2 line-clamp-1 text-xs font-semibold text-white">
                      {item.name}
                    </p>
                    <p className="text-[10px] uppercase tracking-wider text-[#B9B2C0]">
                      {item.garmentType} · {item.brand}
                    </p>
                  </button>
                  {!isPrimary && (
                    <button
                      type="button"
                      onClick={() =>
                        setSecondaryTryOnGarmentId(isSecondary ? null : item.id)
                      }
                      className="mt-2 w-full rounded-full border border-white/15 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#EAE2D6] hover:bg-white/10"
                    >
                      {isSecondary ? "Remove Layer" : "+ Layer Item"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </aside>
      )}

      {/* BOTTOM CONTROL DOCK (Active Camera State) */}
      {cameraState === "active" && (
        <div className="pointer-events-auto relative z-20 mt-auto bg-gradient-to-t from-black/90 via-black/65 to-transparent px-4 pb-5 pt-6 sm:px-6">
          <div
            role="tablist"
            aria-label="Filter clothing categories"
            className="mx-auto mb-3 flex max-w-4xl gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]"
          >
            {CATEGORY_FILTERS.map((cat) => {
              const active = categoryFilter === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setCategoryFilter(cat.id);
                    const nextList =
                      cat.id === "all"
                        ? allTryOnGarments
                        : allTryOnGarments.filter((g) => g.garmentType === cat.id);
                    if (
                      nextList.length > 0 &&
                      !nextList.some((g) => g.id === selectedTryOnGarmentId)
                    ) {
                      setSelectedTryOnGarmentId(nextList[0].id);
                    }
                  }}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] transition ${
                    active
                      ? "bg-[#FAF8F5] text-[#0B0A0C]"
                      : "border border-white/15 bg-black/50 text-[#CFC8D4] hover:border-white/35"
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 rounded-3xl border border-white/12 bg-[#151418]/85 px-4 py-3 backdrop-blur-xl">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              {primaryGarment && (
                <div className="h-12 w-10 shrink-0 overflow-hidden rounded-lg bg-white p-1">
                  <img
                    src={primaryGarment.imageUrl}
                    alt={primaryGarment.name}
                    className="h-full w-full object-contain"
                  />
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">
                  {primaryGarment?.name || "Select a garment"}
                </p>
                <p className="truncate text-[11px] text-[#CFC8D4]">
                  {primaryGarment?.brand} · {primaryGarment?.fabric}
                  {activeGarments.length > 1
                    ? ` + ${activeGarments[1].name}`
                    : ""}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleCycleOutfit(-1)}
                aria-label="Previous outfit"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/8 text-white transition hover:bg-white/18"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={handleCapturePhoto}
                aria-label="Capture try-on photo"
                className="inline-flex h-14 w-14 items-center justify-center rounded-full border-4 border-[#FAF8F5] bg-rosegold-gradient text-[#0B0A0C] shadow-lg transition active:scale-95"
              >
                <Camera className="h-6 w-6" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => handleCycleOutfit(1)}
                aria-label="Next outfit"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/8 text-white transition hover:bg-white/18"
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={handleSaveLook}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#D8CEF0] px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] text-[#0B0A0C] transition hover:brightness-105"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                Save Look
              </button>

              <button
                type="button"
                onClick={() => setOutfitDrawerOpen((v) => !v)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-white transition hover:bg-white/20"
              >
                Change Outfit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CAPTURED SNAPSHOT PREVIEW OVERLAY */}
      {capturedSnapshot && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Captured virtual try-on snapshot"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
        >
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-[#C89B8B]/40 bg-[#151418] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
              <p className="font-editorial text-xl font-semibold text-white">
                Fitting Room Capture
              </p>
              <button
                type="button"
                onClick={() => setCapturedSnapshot(null)}
                aria-label="Close capture preview"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="p-4">
              <img
                src={capturedSnapshot}
                alt="Captured live virtual try-on preview"
                className="max-h-[55dvh] w-full rounded-2xl bg-black object-contain"
              />
              <div className="mt-4 flex gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    handleSaveLook();
                    setCapturedSnapshot(null);
                  }}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-rosegold-gradient px-4 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-[#0B0A0C]"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  Save to My Looks
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadSnapshot(capturedSnapshot)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-white/20 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Download
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {saveToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-full border border-[#DFB6A7]/40 bg-[#0B0A0C]/95 px-5 py-2.5 text-xs font-semibold text-[#FAF8F5] shadow-xl"
        >
          {saveToast}
        </div>
      )}
    </div>
  );
}

function allTryOnGarmentIdsKey(list: TryOnGarment[]): string {
  return list.map((g) => g.id).join(",");
}
