import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createGeminiClient, GEMINI_TEXT_MODEL, withTimeout } from "@/lib/ai/gemini-server";
import type { StylistRecommendation } from "@/types/wardrobe";

const StylistSchema = z.object({
  prompt: z.string().max(600).default(""),
  occasion: z.string().default("College Farewell"),
  weather: z.string().default("Pleasant Evening"),
  colorPreference: z.string().default("Obsidian, Lavender & Rose Gold"),
  fashionStyle: z.string().default("Modern Luxury"),
  budget: z.string().default("Mid-Luxury (₹5,000 – ₹18,000)"),
  dressCode: z.string().default("Smart Cocktail / Festive"),
  personalPreferences: z.string().max(400).default(""),
  availableGarments: z
    .array(
      z.object({
        id: z.string(),
        source: z.enum(["wardrobe", "marketplace"]),
        name: z.string(),
        categorySlug: z.string(),
        garmentType: z.string(),
        colorName: z.string(),
        fabric: z.string(),
      })
    )
    .max(40)
    .default([]),
});

function buildFallbackRecommendations(
  input: z.infer<typeof StylistSchema>
): StylistRecommendation[] {
  const garments = input.availableGarments;
  const pick = (pred: (g: (typeof garments)[number]) => boolean) =>
    garments.find(pred);

  const dress = pick((g) => g.garmentType === "dress");
  const saree = pick((g) => g.garmentType === "saree");
  const kurta = pick((g) => g.garmentType === "kurta");
  const blazer = pick((g) => g.garmentType === "jacket");
  const blackShirt = pick(
    (g) =>
      g.garmentType === "shirt" ||
      g.name.toLowerCase().includes("shirt")
  );
  const trousers = pick((g) => g.garmentType === "trousers");
  const jeans = pick((g) => g.garmentType === "jeans");
  const bandhgala = pick((g) => g.categorySlug === "traditional");

  const isTraditional =
    /saree|kurta|wedding|festive|traditional|ethnic|diwali|sangeet|farewell/i.test(
      `${input.prompt} ${input.occasion} ${input.dressCode} ${input.fashionStyle}`
    );

  const looks: StylistRecommendation[] = [
    {
      id: `look-1-${Date.now()}`,
      title: isTraditional
        ? "Luminous Rose-Gold & Lavender Soirée"
        : "Architectural Monochrome Atelier",
      tagline: `Tailored for ${input.occasion} · ${input.weather}`,
      outfitItems: isTraditional
        ? [
            {
              role: "Hero Piece",
              name: dress?.name || "Mist-Lavender Satin Draped Midi Dress",
              color: dress?.colorName || "Mist Lavender",
              fabric: dress?.fabric || "Mulberry Silk Satin",
              matchedGarmentId: dress?.id,
              matchedSource: dress?.source,
            },
            {
              role: "Optional Layer",
              name: blazer?.name || "Cashmere Beige Structured Blazer",
              color: blazer?.colorName || "Soft Cashmere Beige",
              fabric: blazer?.fabric || "Cashmere Wool Blend",
              matchedGarmentId: blazer?.id,
              matchedSource: blazer?.source,
            },
          ]
        : [
            {
              role: "Upper Layer",
              name: blackShirt?.name || "Obsidian Tailored Silk-Cotton Shirt",
              color: blackShirt?.colorName || "Obsidian Black",
              fabric: blackShirt?.fabric || "Silk-Cotton Poplin",
              matchedGarmentId: blackShirt?.id,
              matchedSource: blackShirt?.source,
            },
            {
              role: "Bottom",
              name: trousers?.name || "Obsidian Pleated Wide-Leg Trousers",
              color: trousers?.colorName || "Obsidian Black",
              fabric: trousers?.fabric || "Tropical Merino Wool",
              matchedGarmentId: trousers?.id,
              matchedSource: trousers?.source,
            },
            ...(blazer
              ? [
                  {
                    role: "Statement Outerwear",
                    name: blazer.name,
                    color: blazer.colorName,
                    fabric: blazer.fabric,
                    matchedGarmentId: blazer.id,
                    matchedSource: blazer.source,
                  },
                ]
              : []),
          ],
      footwear: isTraditional
        ? "Strappy rose-gold metallic block heels or sculpted champagne satin slingbacks."
        : "Polished black calfskin penny loafers or sleek pointed-toe Chelsea boots.",
      accessories: [
        "Brushed rose-gold cuff bracelet",
        "Minimalist geometric drop earrings or slim dress watch",
        "Structured micro-box clutch in matte obsidian",
      ],
      hairstyle: isTraditional
        ? "Soft Hollywood brushed waves with a center part and subtle pearl/metallic pin."
        : "Clean textured sweep with natural matte volume or a sleek low atelier bun.",
      colorPalette: [
        { name: "Obsidian", hex: "#141414" },
        { name: "Mist Lavender", hex: "#D8CEF0" },
        { name: "Rose Gold", hex: "#C89B8B" },
        { name: "Cashmere Beige", hex: "#EAE2D6" },
      ],
      stylingRationale: `Balances ${input.fashionStyle} elegance with ${input.dressCode} poise. The fluid silk drape catches evening light cleanly while keeping movement effortless for ${input.occasion}.`,
      budgetEstimate: input.budget,
      weatherNote: `Breathable natural fibers suited to ${input.weather}; drape the structured layer over the shoulders if temperatures dip.`,
    },
    {
      id: `look-2-${Date.now()}`,
      title: "Heritage Couture Statement",
      tagline: "Modern Indian luxury with unmistakable runway presence",
      outfitItems: [
        {
          role: "Signature Drape",
          name: saree?.name || "Royal Banarasi Rose-Gold Zari Saree",
          color: saree?.colorName || "Plum Obsidian & Rose Gold",
          fabric: saree?.fabric || "Handwoven Banarasi Silk",
          matchedGarmentId: saree?.id,
          matchedSource: saree?.source,
        },
        ...(kurta
          ? [
              {
                role: "Alternate Heritage Option",
                name: kurta.name,
                color: kurta.colorName,
                fabric: kurta.fabric,
                matchedGarmentId: kurta.id,
                matchedSource: kurta.source,
              },
            ]
          : []),
      ],
      footwear: "Hand-embroidered rose-gold silk juttis or champagne metallic kitten heels.",
      accessories: [
        "Sculpted kundan & rose-gold chandbalis",
        "Zari-accented raw silk potli clutch",
        "Delicate metallic stackable bangles",
      ],
      hairstyle: "Low sleek chignon bun framed with soft face-framing tendrils.",
      colorPalette: [
        { name: "Plum Obsidian", hex: "#2A1824" },
        { name: "Zari Rose Gold", hex: "#C89B8B" },
        { name: "Ivory Chanderi", hex: "#F3ECE2" },
      ],
      stylingRationale:
        "Celebrates artisanal Indian weaving while remaining editorial and sharp — ideal for grand farewells, receptions, and festive evenings.",
      budgetEstimate: input.budget,
      weatherNote:
        "Pure silk breathes naturally indoors; pair with a tailored shawl if stepping into cool evening air.",
    },
    {
      id: `look-3-${Date.now()}`,
      title: "Effortless Smart-Sharp Contemporary",
      tagline: "High-craft evening tailoring with modern ease",
      outfitItems: [
        {
          role: "Structured Hero",
          name: bandhgala?.name || blazer?.name || "Midnight Velvet Bandhgala",
          color: bandhgala?.colorName || blazer?.colorName || "Midnight Obsidian",
          fabric: bandhgala?.fabric || blazer?.fabric || "Silk Velvet",
          matchedGarmentId: bandhgala?.id || blazer?.id,
          matchedSource: bandhgala?.source || blazer?.source,
        },
        {
          role: "Foundation Bottom",
          name: jeans?.name || trousers?.name || "Architectural Indigo Selvedge Jeans",
          color: jeans?.colorName || trousers?.colorName || "Deep Indigo",
          fabric: jeans?.fabric || trousers?.fabric || "Japanese Selvedge Cotton",
          matchedGarmentId: jeans?.id || trousers?.id,
          matchedSource: jeans?.source || trousers?.source,
        },
      ],
      footwear: "Black velvet horsebit loafers or polished derby dress shoes.",
      accessories: [
        "Rose-gold minimalist lapel pin",
        "Fine leather strap dress watch",
        "Crisp ivory silk pocket square",
      ],
      hairstyle: "Tailored side-swept polish or textured soft curls with luminous shine serum.",
      colorPalette: [
        { name: "Midnight", hex: "#12131A" },
        { name: "Deep Indigo", hex: "#1F2A44" },
        { name: "Warm Sand", hex: "#DDD3C5" },
      ],
      stylingRationale:
        "Delivers crisp shoulder geometry and instant confidence while transitioning effortlessly from formal photos to after-party comfort.",
      budgetEstimate: input.budget,
      weatherNote: `Comfortable layering profile tuned for ${input.weather}.`,
    },
  ];

  return looks;
}

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const parsed = StylistSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid stylist request.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const ai = createGeminiClient({ timeoutMs: 45_000 });

    if (!ai) {
      return NextResponse.json({
        recommendations: buildFallbackRecommendations(input),
        engine: "WardrobeVerse Stylist Rules Engine (Local Fallback)",
      });
    }

    const catalogContext = input.availableGarments
      .map(
        (g) =>
          `- id="${g.id}" source="${g.source}" name="${g.name}" type="${g.garmentType}" color="${g.colorName}" fabric="${g.fabric}"`
      )
      .join("\n");

    const prompt = `You are WARDROBEVERSE's Chief Luxury AI Fashion Stylist (combining Milanese tailoring sensibility and contemporary Indian couture).
Generate exactly 3 distinct, wearable, deeply stylish outfit combinations tailored to this brief:
- User Request: "${input.prompt || `Suggest a stylish outfit for ${input.occasion}`}"
- Occasion: ${input.occasion}
- Weather: ${input.weather}
- Color Preference: ${input.colorPreference}
- Fashion Style: ${input.fashionStyle}
- Budget: ${input.budget}
- Dress Code: ${input.dressCode}
- Personal Preferences: ${input.personalPreferences || "None specified"}

Available garments the user can virtually try on immediately (IMPORTANT: map matchedGarmentId and matchedSource directly from this list whenever a garment fits the look!):
${catalogContext}

Return strictly valid JSON matching the requested schema. Include thoughtful footwear, accessories, hairstyle suggestions, hex color palettes, and concise luxury styling rationale.`;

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
                recommendations: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      id: { type: "string" },
                      title: { type: "string" },
                      tagline: { type: "string" },
                      outfitItems: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            role: { type: "string" },
                            name: { type: "string" },
                            color: { type: "string" },
                            fabric: { type: "string" },
                            matchedGarmentId: { type: "string" },
                            matchedSource: {
                              type: "string",
                              enum: ["wardrobe", "marketplace"],
                            },
                          },
                          required: ["role", "name", "color", "fabric"],
                        },
                      },
                      footwear: { type: "string" },
                      accessories: { type: "array", items: { type: "string" } },
                      hairstyle: { type: "string" },
                      colorPalette: {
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
                      stylingRationale: { type: "string" },
                      budgetEstimate: { type: "string" },
                      weatherNote: { type: "string" },
                    },
                    required: [
                      "id",
                      "title",
                      "tagline",
                      "outfitItems",
                      "footwear",
                      "accessories",
                      "hairstyle",
                      "colorPalette",
                      "stylingRationale",
                      "budgetEstimate",
                      "weatherNote",
                    ],
                  },
                },
              },
              required: ["recommendations"],
            },
          },
        }),
        20_000,
        "Gemini Stylist"
      );

      const text = interaction.output_text;
      if (text) {
        const parsedJson = JSON.parse(text) as {
          recommendations?: StylistRecommendation[];
        };
        if (parsedJson.recommendations && parsedJson.recommendations.length > 0) {
          return NextResponse.json({
            recommendations: parsedJson.recommendations,
            engine: `Google Gemini (${GEMINI_TEXT_MODEL})`,
          });
        }
      }
    } catch (geminiErr) {
      console.warn("[WARDROBEVERSE stylist] Gemini fallback triggered:", geminiErr);
    }

    return NextResponse.json({
      recommendations: buildFallbackRecommendations(input),
      engine: "WardrobeVerse Stylist Rules Engine (Fallback)",
    });
  } catch (err) {
    console.error("[WARDROBEVERSE stylist] error:", err);
    return NextResponse.json(
      { error: "Unable to generate outfit suggestions right now." },
      { status: 500 }
    );
  }
}
