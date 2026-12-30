import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createGeminiClient,
  GEMINI_TEXT_MODEL,
  withTimeout,
} from "@/lib/ai/gemini-server";
import {
  buildFallbackPerfectMatch,
  getSkinColorProfile,
  scoreGarmentsForSpecs,
  SKIN_TONE_OPTIONS,
  type PerfectMatchResponse,
  type PerfectMatchSpecs,
} from "@/lib/perfect-match-engine";
import { MARKETPLACE_PRODUCTS } from "@/data/catalog";
import type { TryOnGarment } from "@/types/wardrobe";

const PerfectMatchRequestSchema = z.object({
  occasion: z.string().min(1),
  skinTone: z.enum([
    "fair_porcelain",
    "light_ivory",
    "warm_wheatish",
    "golden_olive",
    "rich_caramel",
    "deep_espresso",
  ]),
  undertone: z.enum(["cool", "neutral", "warm", "olive"]),
  preferredSize: z.string().default("M"),
  bodySilhouette: z.string().default("Tailored & Balanced"),
  weather: z.string().default("Pleasant Evening"),
  budget: z.string().default("₹5,000 – ₹18,000"),
  fabricPreference: z.string().default("Any"),
  styleVibe: z.string().default("Modern Luxury"),
  measurements: z
    .object({
      heightCm: z.number().nullable().optional(),
      shoulderCm: z.number().nullable().optional(),
      chestCm: z.number().nullable().optional(),
      waistCm: z.number().nullable().optional(),
      hipCm: z.number().nullable().optional(),
      inseamCm: z.number().nullable().optional(),
    })
    .default({}),
  extraNotes: z.string().max(400).default(""),
  availableGarments: z
    .array(
      z.object({
        id: z.string(),
        source: z.enum(["wardrobe", "marketplace"]),
        name: z.string(),
        brand: z.string().default(""),
        categorySlug: z.string(),
        garmentType: z.string(),
        zone: z.string(),
        colorName: z.string(),
        colorHex: z.string().default("#151517"),
        fabric: z.string(),
        imageUrl: z.string(),
        renderConfig: z
          .object({
            widthScale: z.number(),
            heightScale: z.number(),
            yOffset: z.number(),
            fabricSheen: z.number(),
            drapeFluidity: z.number(),
          })
          .optional(),
      })
    )
    .max(50)
    .default([]),
});

const TRANSPARENCY_NOTE =
  "All personal color, undertone, and size estimates are computed solely from the voluntary specifications you entered and published brand measurement charts — never silently inferred from your camera or photographs.";

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const parsed = PerfectMatchRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid Perfect Match specification payload.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const specs: PerfectMatchSpecs = {
      occasion: input.occasion,
      skinTone: input.skinTone,
      undertone: input.undertone,
      preferredSize: input.preferredSize,
      bodySilhouette: input.bodySilhouette,
      weather: input.weather,
      budget: input.budget,
      fabricPreference: input.fabricPreference,
      styleVibe: input.styleVibe,
      measurements: input.measurements,
      extraNotes: input.extraNotes,
    };

    const garments = input.availableGarments as unknown as TryOnGarment[];
    const fallback = buildFallbackPerfectMatch(
      specs,
      garments,
      MARKETPLACE_PRODUCTS
    );

    const ai = createGeminiClient({ timeoutMs: 22_000 });
    if (!ai) {
      return NextResponse.json(fallback);
    }

    const toneMeta =
      SKIN_TONE_OPTIONS.find((t) => t.id === specs.skinTone) ??
      SKIN_TONE_OPTIONS[2];
    const colorRule = getSkinColorProfile(specs.skinTone, specs.undertone);
    const preScored = scoreGarmentsForSpecs(
      specs,
      garments,
      MARKETPLACE_PRODUCTS
    ).slice(0, 14);

    const candidateSummary = preScored
      .map(
        (c) =>
          `- id="${c.garment.id}" source="${c.garment.source}" name="${c.garment.name}" type="${c.garment.garmentType}" zone="${c.garment.zone}" color="${c.garment.colorName}" (${c.garment.colorHex}) fabric="${c.garment.fabric}" estSize="${c.estimatedSize}" colorScore=${c.colorScore} occScore=${c.occasionScore} fitScore=${c.sizeScore}`
      )
      .join("\n");

    const measurementSummary = Object.entries(specs.measurements)
      .filter(([, v]) => typeof v === "number" && v > 0)
      .map(([k, v]) => `${k}=${v}cm`)
      .join(", ");

    const prompt = `You are WARDROBEVERSE's Master AI Color Analyst, Bespoke Tailor, and Luxury Stylist.
Find the TOP 3 PERFECT MATCH outfits for this customer using their voluntary specifications:
- Occasion: ${specs.occasion}
- Voluntary Skin Tone: ${toneMeta.label} (${toneMeta.swatchHex}) with ${specs.undertone} undertone (baseline palette guidance: ${colorRule.seasonName}, metals: ${colorRule.metal})
- Size Preference: ${specs.preferredSize} ${measurementSummary ? `| Voluntary Measurements: ${measurementSummary}` : ""}
- Body Silhouette / Fit Goal: ${specs.bodySilhouette}
- Weather: ${specs.weather}
- Budget: ${specs.budget}
- Fabric Preference: ${specs.fabricPreference}
- Style Aesthetic: ${specs.styleVibe}
- Additional Specs: ${specs.extraNotes || "None"}

Pre-scored available garments (wardrobe, customer folder uploads, and approved marketplace — MUST reference real garmentId values from this list in matchedGarmentIds and outfitPieces!):
${candidateSummary}

Return strictly valid JSON matching the schema:
1. A crisp personal color analysis explaining WHY the power colors and jewelry metals flatter their ${toneMeta.label} + ${specs.undertone} undertone.
2. Exactly 3 ranked outfits (rank 1 = Ultimate Perfect Match, rank 2 = Editorial Runner-Up, rank 3 = Versatile Alternative) combining upper + lower pieces when appropriate, with honest match scores (75–99), exact size recommendation, clear tailored rationale, footwear, accessories, hairstyle, and hex palette swatches.`;

    try {
      const interaction = await withTimeout(
        ai.interactions.create({
          model: GEMINI_TEXT_MODEL,
          input: prompt,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                colorAnalysis: {
                  type: "object",
                  properties: {
                    seasonName: { type: "string" },
                    metalRecommendation: { type: "string" },
                    summary: { type: "string" },
                    powerColors: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          name: { type: "string" },
                          hex: { type: "string" },
                        },
                        required: ["name", "hex"],
                      },
                    },
                    colorsToBalance: {
                      type: "array",
                      items: { type: "string" },
                    },
                  },
                  required: [
                    "seasonName",
                    "metalRecommendation",
                    "summary",
                    "powerColors",
                    "colorsToBalance",
                  ],
                },
                matches: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      id: { type: "string" },
                      rank: { type: "number" },
                      title: { type: "string" },
                      tagline: { type: "string" },
                      overallScore: { type: "number" },
                      colorHarmonyScore: { type: "number" },
                      occasionFitScore: { type: "number" },
                      sizeFitScore: { type: "number" },
                      recommendedSize: { type: "string" },
                      sizeNote: { type: "string" },
                      matchedGarmentIds: {
                        type: "array",
                        items: { type: "string" },
                      },
                      outfitPieces: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            role: { type: "string" },
                            name: { type: "string" },
                            color: { type: "string" },
                            fabric: { type: "string" },
                            garmentId: { type: "string" },
                            source: {
                              type: "string",
                              enum: ["wardrobe", "marketplace"],
                            },
                          },
                          required: ["role", "name", "color", "fabric"],
                        },
                      },
                      whyItFlattersYou: { type: "string" },
                      footwear: { type: "string" },
                      accessories: { type: "array", items: { type: "string" } },
                      hairstyle: { type: "string" },
                      paletteSwatches: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            name: { type: "string" },
                            hex: { type: "string" },
                          },
                          required: ["name", "hex"],
                        },
                      },
                    },
                    required: [
                      "id",
                      "rank",
                      "title",
                      "tagline",
                      "overallScore",
                      "colorHarmonyScore",
                      "occasionFitScore",
                      "sizeFitScore",
                      "recommendedSize",
                      "sizeNote",
                      "matchedGarmentIds",
                      "outfitPieces",
                      "whyItFlattersYou",
                      "footwear",
                      "accessories",
                      "hairstyle",
                      "paletteSwatches",
                    ],
                  },
                },
              },
              required: ["colorAnalysis", "matches"],
            },
          },
        }),
        18_000,
        "Gemini Perfect Match"
      );

      if (interaction.output_text) {
        const parsedAi = JSON.parse(interaction.output_text) as Pick<
          PerfectMatchResponse,
          "colorAnalysis" | "matches"
        >;
        if (parsedAi.matches && parsedAi.matches.length > 0) {
          return NextResponse.json({
            colorAnalysis: parsedAi.colorAnalysis,
            matches: parsedAi.matches,
            engine: `Google Gemini (${GEMINI_TEXT_MODEL})`,
            transparencyNote: TRANSPARENCY_NOTE,
          } satisfies PerfectMatchResponse);
        }
      }
    } catch (geminiErr) {
      console.warn("[WARDROBEVERSE perfect-match] Gemini fallback:", geminiErr);
    }

    return NextResponse.json(fallback);
  } catch (err) {
    console.error("[WARDROBEVERSE perfect-match] error:", err);
    return NextResponse.json(
      { error: "Unable to compute your AI Perfect Match right now." },
      { status: 500 }
    );
  }
}
