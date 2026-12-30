import type { WardrobeItem } from "@/types/wardrobe";

export interface SmartMatchResult {
  item: WardrobeItem;
  score: number;
  reason: string;
}

export interface SmartMatchBundle {
  anchorItem: WardrobeItem;
  matches: SmartMatchResult[];
  footwearTip: string;
  accessoriesTip: string;
  colorHarmonyNote: string;
}

const COLOR_FAMILIES: Record<string, string[]> = {
  black: ["white", "ivory", "beige", "blue", "indigo", "lavender", "rose gold", "grey", "black", "maroon", "burgundy", "champagne"],
  white: ["black", "indigo", "blue", "beige", "lavender", "olive", "rose gold", "grey", "navy", "maroon"],
  ivory: ["rose gold", "beige", "black", "maroon", "indigo", "lavender", "olive", "champagne"],
  beige: ["black", "white", "ivory", "indigo", "blue", "brown", "rose gold", "lavender", "olive"],
  lavender: ["white", "ivory", "black", "beige", "champagne", "grey", "indigo", "rose gold"],
  indigo: ["white", "black", "beige", "ivory", "lavender", "rose gold", "grey"],
  blue: ["white", "black", "beige", "ivory", "lavender", "grey", "rose gold"],
  "rose gold": ["black", "ivory", "beige", "champagne", "lavender", "maroon", "white"],
  champagne: ["black", "ivory", "beige", "rose gold", "lavender", "maroon"],
  maroon: ["ivory", "beige", "rose gold", "champagne", "black", "gold"],
};

function normalizeColor(c: string): string {
  const low = c.toLowerCase();
  for (const key of Object.keys(COLOR_FAMILIES)) {
    if (low.includes(key)) return key;
  }
  return "beige";
}

function getComplementaryZones(item: WardrobeItem): string[] {
  switch (item.zone) {
    case "upper":
      return ["lower", "outerwear", "footwear", "accessory"];
    case "lower":
      return ["upper", "outerwear", "footwear", "accessory"];
    case "outerwear":
      return ["upper", "lower", "full", "footwear", "accessory"];
    case "full":
      return ["outerwear", "footwear", "accessory"];
    case "traditional":
      return ["lower", "footwear", "accessory", "outerwear"];
    case "footwear":
      return ["upper", "lower", "full", "traditional", "outerwear"];
    case "accessory":
      return ["upper", "lower", "full", "traditional", "outerwear"];
    default:
      return ["upper", "lower", "footwear", "accessory"];
  }
}

/**
 * Fashion-intelligence wardrobe matching engine (works instantly offline and
 * can be enriched by Gemini AI via /api/ai/match-wardrobe).
 */
export function computeWardrobeMatches(
  anchorItem: WardrobeItem,
  wardrobe: WardrobeItem[]
): SmartMatchBundle {
  const anchorColor = normalizeColor(anchorItem.primaryColor);
  const harmoniousColors = COLOR_FAMILIES[anchorColor] ?? COLOR_FAMILIES.black;
  const targetZones = getComplementaryZones(anchorItem);

  const scored: SmartMatchResult[] = wardrobe
    .filter((candidate) => candidate.id !== anchorItem.id)
    .filter((candidate) => targetZones.includes(candidate.zone))
    .map((candidate) => {
      let score = 52;
      const reasons: string[] = [];
      const candColor = normalizeColor(candidate.primaryColor);

      // 1. Color harmony
      if (harmoniousColors.includes(candColor)) {
        score += 24;
        if (anchorColor === "black" && (candColor === "blue" || candColor === "indigo")) {
          reasons.push("classic high-contrast dark & denim pairing");
        } else if (anchorColor === "black" && candColor === "black") {
          reasons.push("sleek monochrome silhouette");
        } else if (candColor === "rose gold" || candColor === "champagne") {
          reasons.push("luminous metallic accent balance");
        } else {
          reasons.push(`${candidate.primaryColor} harmonizes cleanly with ${anchorItem.primaryColor}`);
        }
      }

      // 2. Occasion overlap
      const sharedOccasions = candidate.occasions.filter((o) =>
        anchorItem.occasions.includes(o)
      );
      if (sharedOccasions.length > 0) {
        score += Math.min(16, sharedOccasions.length * 8);
        reasons.push(`aligned for ${sharedOccasions[0].toLowerCase()} wear`);
      }

      // 3. Silhouette contrast (structured + fluid)
      if (
        (anchorItem.renderConfig.drapeFluidity < 0.4 &&
          candidate.renderConfig.drapeFluidity >= 0.5) ||
        (anchorItem.zone === "upper" && candidate.zone === "lower")
      ) {
        score += 8;
        reasons.push("balanced proportions");
      }

      // 4. Cultural / heritage pairing boost
      if (
        (anchorItem.categorySlug === "kurtas" || anchorItem.categorySlug === "traditional") &&
        (candidate.garmentType === "trousers" || candidate.categorySlug === "traditional")
      ) {
        score += 10;
        reasons.push("tailored contemporary ethnic pairing");
      }

      const finalScore = Math.min(99, score);
      return {
        item: candidate,
        score: finalScore,
        reason:
          reasons.length > 0
            ? reasons.slice(0, 2).join(" · ")
            : `Complementary ${candidate.garmentType} pairing`,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  const isEthnic =
    anchorItem.categorySlug === "sarees" ||
    anchorItem.categorySlug === "kurtas" ||
    anchorItem.categorySlug === "traditional";

  const footwearTip = isEthnic
    ? "Sculpted rose-gold juttis, handcrafted kolhapuris, or strappy metallic block heels."
    : anchorColor === "black"
    ? "Polished obsidian leather loafers, sleek Chelsea boots, or minimalist white architectural sneakers."
    : "Soft beige suede loafers, strappy satin heels, or clean tonal leather mules.";

  const accessoriesTip = isEthnic
    ? "Brushed rose-gold chandbalis or minimal kundan studs, paired with a structured silk potli."
    : "Slim rose-gold cuff bracelet, matte black leather belt with brushed hardware, and minimalist sunglasses.";

  const colorHarmonyNote =
    anchorColor === "black"
      ? "Obsidian anchors virtually every neutral and jewel tone — pair with indigo denim for effortless edge, black trousers for monochrome authority, or soft beige/lavender for editorial contrast."
      : `Your ${anchorItem.primaryColor} ${anchorItem.garmentType} pairs best with ${harmoniousColors
          .slice(0, 4)
          .join(", ")} tones to preserve a luxury atelier balance.`;

  return {
    anchorItem,
    matches: scored,
    footwearTip,
    accessoriesTip,
    colorHarmonyNote,
  };
}
