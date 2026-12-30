"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LiveCameraTryOn } from "@/components/tryon/LiveCameraTryOn";
import { AiPhotoTryOn } from "@/components/tryon/AiPhotoTryOn";
import { useWardrobe } from "@/context/WardrobeContext";

function TrialRoomInner() {
  const searchParams = useSearchParams();
  const { setSelectedTryOnGarmentId, setSecondaryTryOnGarmentId } = useWardrobe();

  const initialMode = searchParams.get("mode") === "photo" ? "photo" : "live";
  const [mode, setMode] = useState<"live" | "photo">(initialMode);

  useEffect(() => {
    const garmentParam = searchParams.get("garment");
    const layerParam = searchParams.get("layer");
    if (garmentParam) {
      setSelectedTryOnGarmentId(garmentParam);
    }
    if (layerParam) {
      setSecondaryTryOnGarmentId(layerParam);
    }
  }, [searchParams, setSelectedTryOnGarmentId, setSecondaryTryOnGarmentId]);

  if (mode === "photo") {
    return <AiPhotoTryOn onSwitchToLiveCamera={() => setMode("live")} />;
  }

  return <LiveCameraTryOn onSwitchToPhotoMode={() => setMode("photo")} />;
}

export default function VirtualTrialRoomPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[100dvh] items-center justify-center bg-[#0B0A0C] text-sm text-[#EAE2D6]">
          Preparing Virtual Trial Room...
        </div>
      }
    >
      <TrialRoomInner />
    </Suspense>
  );
}
