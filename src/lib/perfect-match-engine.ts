import { computeSizeRecommendation } from "@/lib/sizing-engine";
import type {
  BodyMeasurements,
  MarketplaceProduct,
  TryOnGarment,
} from "@/types/wardrobe";

export type SkinToneId =
  | "fair_porcelain"
  | "light_ivory"
  | "warm_wheatish"
  | "golden_olive"
  | "rich_caramel"
  | "deep_espresso";

export type SkinUndertone = "cool" | "neutral" | "warm" | "olive";

export interface SkinToneOption {
  id: SkinToneId;
  label: string;
  swatchHex: string;
  description: string;
}

export const SKIN_TONE_OPTIONS: SkinToneOption[] = [
  {
    id: "fair_porcelain",
    label: "Fair / Porcelain",
    swatchHex: "#F4DCC8",
    description: "Lightest tone — pops in soft lavender, obsidian, indigo, and plum.",
  },
  {
    id: "light_ivory",
    label: "Light Ivory",
    swatchHex: "#E8C3A6",
    description: "Balanced light tone — glows in rose gold, cashmere beige, and charcoal.",
  },
  {
    id: "warm_wheatish",
    label: "Warm Wheatish",
    swatchHex: "#D3A27B",
    description: "Medium warm tone — shines in ivory, Banarasi plum, lavender, and rose gold.",
  },
  {
    id: "golden_olive",
    label: "Golden Tan / Olive",
    swatchHex: "#B57E52",
    description: "Warm golden-olive tone — elevated by champagne satin, obsidian, and zari gold.",
  },
  {
    id: "rich_caramel",
    label: "Rich Caramel / Bronze",
    swatchHex: "#8A5634",
    description: "Rich bronze tone — radiates in mist lavender, ivory Chanderi, and rose gold.",
  },
  {
    id: "deep_espresso",
    label: "Deep Espresso / Ebony",
    swatchHex: "#513121",
    description: "Deep luminous tone — commanding in crisp ivory, lavender silk, champagne, and velvet.",
  },
];

export interface PerfectMatchSpecs {
  occasion: string;
  skinTone: SkinToneId;
  undertone: SkinUndertone;
  preferredSize: string;
  bodySilhouette: string;
  weather: string;
  budget: string;
  fabricPreference: string;
  styleVibe: string;
  measurements: BodyMeasurements;
  extraNotes: string;
}

export interface PerfectMatchOutfit {
  id: string;
  rank: number;
  title: string;
  tagline: string;
  overallScore: number;
  colorHarmonyScore: number;
  occasionFitScore: number;
  sizeFitScore: number;
  recommendedSize: string;
  sizeNote: string;
  matchedGarmentIds: string[];
  outfitPieces: {
    role: string;
    name: string;
    color: string;
    fabric: string;
    garmentId?: string;
    source?: "wardrobe" | "marketplace";
  }[];
  whyItFlattersYou: string;
  footwear: string;
  accessories: string[];
  hairstyle: string;
  paletteSwatches: { name: string; hex: string }[];
}

export interface PerfectMatchResponse {
  colorAnalysis: {
    seasonName: string;
    metalRecommendation: string;
    summary: string;
    powerColors: { name: string; hex: string }[];
    colorsToBalance: string[];
  };
  matches: PerfectMatchOutfit[];
  engine: string;
  transparencyNote: string;
}

interface ColorProfileRule {
  seasonName: string;
  metal: string;
  powerColors: { name: string; hex: string }[];
  favoredKeywords: string[];
  balanceColors: string[];
  summary: string;
}

export function getSkinColorProfile(
  tone: SkinToneId,
  undertone: SkinUndertone
): ColorProfileRule {
  if (undertone === "cool") {
    return {
      seasonName:
        tone === "deep_espresso" || tone === "rich_caramel"
          ? "Deep Winter Luminous"
          : "Cool Atelier Winter",
      metal: "Polished Silver, White Gold & Soft Rose Gold",
      powerColors: [
        { name: "Mist Lavender", hex: "#D8CEF0" },
        { name: "Obsidian Black", hex: "#141418" },
        { name: "Deep Indigo", hex: "#202D46" },
        { name: "Plum Wine", hex: "#4B2635" },
      ],
      favoredKeywords: ["lavender", "black", "obsidian", "indigo", "plum", "midnight", "ivory"],
      balanceColors: ["Harsh Neon Orange", "Mustard Yellow"],
      summary:
        "Cool undertones shine in crisp contrast, jewel plums, obsidian black, deep indigo, and luminous mist lavender without washing out natural radiance.",
    };
  }

  if (undertone === "warm") {
    return {
      seasonName:
        tone === "deep_espresso" || tone === "rich_caramel"
          ? "Rich Burnished Autumn"
          : "Golden Atelier Warmth",
      metal: "Brushed Rose Gold, Warm Champagne Gold & Antique Zari",
      powerColors: [
        { name: "Rose Gold Blush", hex: "#CFA092" },
        { name: "Champagne Beige", hex: "#E6D8C5" },
        { name: "Warm Ivory", hex: "#F1E8DA" },
        { name: "Plum Zari", hex: "#4B2635" },
      ],
      favoredKeywords: ["beige", "ivory", "champagne", "rose", "gold", "plum", "black", "velvet"],
      balanceColors: ["Icy Stark Neon Blue", "Chalky Cool Grey"],
      summary:
        "Warm undertones glow in champagne satin, warm ivory Chanderi, cashmere beige, rose-gold zari, and deep velvet blacks that amplify golden warmth.",
    };
  }

  if (undertone === "olive") {
    return {
      seasonName: "Sculpted Mediterranean Olive",
      metal: "Brushed Rose Gold & Antique Soft Gold",
      powerColors: [
        { name: "Warm Ivory", hex: "#F1E8DA" },
        { name: "Plum Obsidian", hex: "#4B2635" },
        { name: "Rose Gold", hex: "#C89B8B" },
        { name: "Deep Indigo", hex: "#202D46" },
      ],
      favoredKeywords: ["ivory", "plum", "rose", "indigo", "obsidian", "black", "champagne", "lavender"],
      balanceColors: ["Muted Yellow-Green", "Muddy Brown"],
      summary:
        "Olive undertones look effortlessly editorial in rich berry-plums, crisp warm ivory, rose-gold blush, deep indigo, and tailored obsidian.",
    };
  }

  // Neutral undertone
  return {
    seasonName: "Balanced Atelier Neutral",
    metal: "Rose Gold, Mixed Champagne & Brushed Silver",
    powerColors: [
      { name: "Cashmere Beige", hex: "#DFD4C4" },
      { name: "Mist Lavender", hex: "#D8CEF0" },
      { name: "Obsidian Black", hex: "#151517" },
      { name: "Rose Gold", hex: "#C89B8B" },
    ],
    favoredKeywords: ["black", "beige", "lavender", "ivory", "rose", "indigo", "champagne", "plum"],
    balanceColors: ["Overly Saturated Fluorescent Tones"],
    summary:
      "Neutral undertones bridge both warm cashmere/ivory palettes and cool lavender/obsidian contrast cleanly—letting silhouette and occasion lead the look.",
  };
}

export interface ScoredCandidate {
  garment: TryOnGarment;
  colorScore: number;
  occasionScore: number;
  sizeScore: number;
  overallScore: number;
  estimatedSize: string;
  sizeNote: string;
}

export function scoreGarmentsForSpecs(
  specs: PerfectMatchSpecs,
  garments: TryOnGarment[],
  products: MarketplaceProduct[]
): ScoredCandidate[] {
  const colorProfile = getSkinColorProfile(specs.skinTone, specs.undertone);
  const occLow = specs.occasion.toLowerCase();
  const fabLow = specs.fabricPreference.toLowerCase();
  const silLow = specs.bodySilhouette.toLowerCase();

  return garments
    .map((g) => {
      const text = `${g.name} ${g.colorName} ${g.fabric} ${g.garmentType} ${g.categorySlug}`.toLowerCase();

      // 1. Skin tone & undertone color score
      let colorScore = 76;
      for (const kw of colorProfile.favoredKeywords) {
        if (text.includes(kw)) {
          colorScore += 14;
          break;
        }
      }
      // Deep & caramel skin tones get extra contrast brilliance from ivory, lavender, champagne, rose gold
      if (
        (specs.skinTone === "deep_espresso" || specs.skinTone === "rich_caramel") &&
        /ivory|lavender|champagne|rose|gold|beige/.test(text)
      ) {
        colorScore += 7;
      }
      // Fair & light ivory get crisp editorial framing from obsidian, plum, indigo, lavender
      if (
        (specs.skinTone === "fair_porcelain" || specs.skinTone === "light_ivory") &&
        /obsidian|black|indigo|plum|lavender|rose/.test(text)
      ) {
        colorScore += 7;
      }
      colorScore = Math.min(99, colorScore);

      // 2. Occasion + weather + fabric score
      let occasionScore = 74;
      if (/wedding|festive|traditional|sangeet/.test(occLow)) {
        if (/saree|kurta|traditional|bandhgala|velvet|zari|dress/.test(text)) {
          occasionScore += 22;
        }
      } else if (/farewell|cocktail|date/.test(occLow)) {
        if (/dress|saree|top|shirt|blazer|jacket|bandhgala|skirt|trousers/.test(text)) {
          occasionScore += 21;
        }
      } else if (/pitch|formal|business|office/.test(occLow)) {
        if (/shirt|blazer|jacket|trousers/.test(text)) {
          occasionScore += 23;
        }
      } else {
        if (/shirt|t-shirt|jeans|kurta|top|skirt|jacket/.test(text)) {
          occasionScore += 18;
        }
      }

      if (fabLow && fabLow !== "any" && text.includes(fabLow.split(" ")[0])) {
        occasionScore += 6;
      }
      occasionScore = Math.min(99, occasionScore);

      // 3. Size & silhouette alignment
      let sizeScore = 84;
      let estimatedSize = specs.preferredSize || "M";
      let sizeNote = `Aligned to your preferred size ${estimatedSize} and ${specs.bodySilhouette} silhouette.`;

      const linkedProd = products.find(
        (p) => p.id === g.id || p.garmentType === g.garmentType
      );
      if (linkedProd) {
        const rec = computeSizeRecommendation(specs.measurements, linkedProd);
        if (rec.recommendedSize) {
          estimatedSize = rec.recommendedSize;
          sizeNote = rec.fitNote;
          sizeScore = rec.confidence === "high" ? 96 : rec.confidence === "medium" ? 90 : 83;
        }
      }

      if (
        (/tailored|structured/.test(silLow) && /shirt|blazer|jacket|trousers|bandhgala/.test(text)) ||
        (/draped|fluid|a-line/.test(silLow) && /dress|saree|skirt|top|kurta/.test(text)) ||
        (/monochrome|elongating/.test(silLow) && /black|obsidian|dress|trousers/.test(text))
      ) {
        sizeScore = Math.min(99, sizeScore + 5);
      }

      // Bonus for customer's own uploaded folder clothes when wardrobe budget preferred
      if (
        specs.budget.includes("₹0") &&
        g.source === "wardrobe"
      ) {
        occasionScore = Math.min(99, occasionScore + 5);
      }

      const overallScore = Math.round(
        colorScore * 0.38 + occasionScore * 0.34 + sizeScore * 0.28
      );

      return {
        garment: g,
        colorScore,
        occasionScore,
        sizeScore,
        overallScore,
        estimatedSize,
        sizeNote,
      };
    })
    .sort((a, b) => b.overallScore - a.overallScore);
}

export function buildFallbackPerfectMatch(
  specs: PerfectMatchSpecs,
  garments: TryOnGarment[],
  products: MarketplaceProduct[]
): PerfectMatchResponse {
  const profile = getSkinColorProfile(specs.skinTone, specs.undertone);
  const toneMeta =
    SKIN_TONE_OPTIONS.find((t) => t.id === specs.skinTone) ??
    SKIN_TONE_OPTIONS[2];
  const ranked = scoreGarmentsForSpecs(specs, garments, products);

  const lowers = ranked.filter((r) => r.garment.zone === "lower");
  const heroes = ranked.filter((r) => r.garment.zone !== "lower").slice(0, 3);

  const matches: PerfectMatchOutfit[] = heroes.map((hero, idx) => {
    const needsBottom =
      hero.garment.zone === "upper" || hero.garment.zone === "outerwear";
    const partner = needsBottom ? lowers[idx % Math.max(1, lowers.length)] : undefined;

    const pieces = [
      {
        role: hero.garment.zone === "full" || hero.garment.zone === "traditional" ? "Signature Piece" : "Upper Anchor",
        name: hero.garment.name,
        color: hero.garment.colorName,
        fabric: hero.garment.fabric,
        garmentId: hero.garment.id,
        source: hero.garment.source,
      },
      ...(partner
        ? [
            {
              role: "Tailored Pairing",
              name: partner.garment.name,
              color: partner.garment.colorName,
              fabric: partner.garment.fabric,
              garmentId: partner.garment.id,
              source: partner.garment.source,
            },
          ]
        : []),
    ];

    const isEthnic =
      hero.garment.categorySlug === "sarees" ||
      hero.garment.categorySlug === "kurtas" ||
      hero.garment.categorySlug === "traditional";

    return {
      id: `pm-${idx + 1}-${Date.now()}`,
      rank: idx + 1,
      title: partner
        ? `${hero.garment.colorName} & ${partner.garment.colorName} Harmony`
        : `${hero.garment.name} Statement`,
      tagline: `Matched for ${toneMeta.label} (${specs.undertone} undertone) · ${specs.occasion}`,
      overallScore: hero.overallScore,
      colorHarmonyScore: hero.colorScore,
      occasionFitScore: hero.occasionScore,
      sizeFitScore: hero.sizeScore,
      recommendedSize: hero.estimatedSize,
      sizeNote: hero.sizeNote,
      matchedGarmentIds: pieces
        .map((p) => p.garmentId)
        .filter(Boolean) as string[],
      outfitPieces: pieces,
      whyItFlattersYou: `${hero.garment.colorName} complements your ${toneMeta.label.toLowerCase()} complexion and ${specs.undertone} undertone cleanly, while the ${hero.garment.fabric.toLowerCase()} cut supports a ${specs.bodySilhouette.toLowerCase()} profile suited to ${specs.occasion}.`,
      footwear: isEthnic
        ? "Handcrafted rose-gold silk juttis or sculpted metallic block heels."
        : "Polished obsidian calfskin loafers, minimalist slingbacks, or clean architectural boots.",
      accessories: [
        `${profile.metal.split("&")[0].trim()} minimalist statement piece`,
        "Structured evening clutch or slim leather watch",
      ],
      hairstyle: isEthnic
        ? "Soft sculpted low chignon or brushed glossy waves with clean parting."
        : "Modern textured sweep or sleek architectural low bun.",
      paletteSwatches: [
        { name: hero.garment.colorName, hex: hero.garment.colorHex },
        ...(partner
          ? [{ name: partner.garment.colorName, hex: partner.garment.colorHex }]
          : []),
        profile.powerColors[0],
      ],
    };
  });

  return {
    colorAnalysis: {
      seasonName: profile.seasonName,
      metalRecommendation: profile.metal,
      summary: profile.summary,
      powerColors: profile.powerColors,
      colorsToBalance: profile.balanceColors,
    },
    matches,
    engine: "WardrobeVerse Color & Fit Engine (Local Fallback)",
    transparencyNote:
      "Color and size recommendations are computed strictly from your voluntary selections and published garment charts — never inferred automatically from photos.",
  };
}
