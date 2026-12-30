import type {
  BodyMeasurements,
  MarketplaceProduct,
  SizeRecommendationResult,
} from "@/types/wardrobe";

const FIT_DISCLAIMER =
  "Estimated from voluntarily entered measurements and the brand's published garment chart. Virtual try-on visuals show styling appearance only and do not guarantee physical tailoring fit.";

/**
 * Computes a transparent, auditable size recommendation strictly from
 * user-provided body measurements against actual product size chart ranges.
 * Never infers sensitive traits or fabricates sizing without chart data.
 */
export function computeSizeRecommendation(
  measurements: BodyMeasurements,
  product: MarketplaceProduct
): SizeRecommendationResult {
  if (!product.sizeChart || product.sizeChart.length === 0) {
    return {
      recommendedSize: null,
      confidence: "insufficient",
      matchedMetrics: [],
      fitNote: "This seller has not published numeric garment measurements for this piece.",
      disclaimer: FIT_DISCLAIMER,
    };
  }

  const providedEntries = Object.entries(measurements).filter(
    ([, val]) => typeof val === "number" && Number.isFinite(val) && val > 0
  );

  if (providedEntries.length === 0) {
    return {
      recommendedSize: null,
      confidence: "insufficient",
      matchedMetrics: [],
      fitNote:
        "Add optional measurements in Profile & Settings (chest, waist, hip, shoulder, or height) for an estimated size match.",
      disclaimer: FIT_DISCLAIMER,
    };
  }

  // Score every size row by how well the user's measurements fall inside [min, max]
  let bestSize: string | null = null;
  let bestPenalty = Number.POSITIVE_INFINITY;
  let bestMatched: string[] = [];

  for (const row of product.sizeChart) {
    const metrics: Array<{
      label: string;
      userVal?: number | null;
      range?: [number, number];
      weight: number;
    }> = [
      { label: "Chest", userVal: measurements.chestCm, range: row.chestCm, weight: 1.4 },
      { label: "Waist", userVal: measurements.waistCm, range: row.waistCm, weight: 1.4 },
      { label: "Hip", userVal: measurements.hipCm, range: row.hipCm, weight: 1.2 },
      { label: "Shoulder", userVal: measurements.shoulderCm, range: row.shoulderCm, weight: 1.1 },
      { label: "Inseam", userVal: measurements.inseamCm, range: row.inseamCm, weight: 0.9 },
      { label: "Height", userVal: measurements.heightCm, range: row.heightCm, weight: 0.6 },
    ];

    let penalty = 0;
    const matched: string[] = [];

    for (const m of metrics) {
      if (typeof m.userVal === "number" && m.range) {
        matched.push(m.label);
        const [min, max] = m.range;
        const mid = (min + max) / 2;
        if (m.userVal >= min && m.userVal <= max) {
          // Small tie-breaker toward the center of the range
          penalty += Math.abs(m.userVal - mid) * 0.15 * m.weight;
        } else {
          const dist = m.userVal < min ? min - m.userVal : m.userVal - max;
          // Slightly prefer sizing up over sizing too tight
          const tightnessMultiplier = m.userVal > max ? 1.45 : 1.0;
          penalty += (5 + dist * 2.2 * tightnessMultiplier) * m.weight;
        }
      }
    }

    if (matched.length > 0 && penalty < bestPenalty) {
      bestPenalty = penalty;
      bestSize = row.size;
      bestMatched = matched;
    }
  }

  if (!bestSize || bestMatched.length === 0) {
    return {
      recommendedSize: product.sizeChart[0]?.size === "Free Size" ? "Free Size" : null,
      confidence: product.sizeChart[0]?.size === "Free Size" ? "medium" : "insufficient",
      matchedMetrics: [],
      fitNote:
        product.sizeChart[0]?.size === "Free Size"
          ? "Draped free-size silhouette designed to accommodate a broad measurement range."
          : "Add chest, waist, or hip measurements to match against this item's sizing chart.",
      disclaimer: FIT_DISCLAIMER,
    };
  }

  const confidence: SizeRecommendationResult["confidence"] =
    bestMatched.length >= 3 && bestPenalty < 8
      ? "high"
      : bestMatched.length >= 2 && bestPenalty < 18
      ? "medium"
      : "low";

  const fitNote =
    bestPenalty < 6
      ? `Balanced match across ${bestMatched.join(", ")} based on the brand's published centimeter chart.`
      : bestPenalty < 16
      ? `Closest match on ${bestMatched.join(", ")}. Between sizes? Consider sizing up for relaxed drape.`
      : `Approximate estimate using ${bestMatched.join(", ")}. Verify exact ease with the seller before purchasing.`;

  return {
    recommendedSize: bestSize,
    confidence,
    matchedMetrics: bestMatched,
    fitNote,
    disclaimer: FIT_DISCLAIMER,
  };
}
