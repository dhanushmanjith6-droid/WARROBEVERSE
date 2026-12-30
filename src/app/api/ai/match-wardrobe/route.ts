import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createGeminiClient, GEMINI_TEXT_MODEL, withTimeout } from "@/lib/ai/gemini-server";

const MatchRequestSchema = z.object({
  anchorItem: z.object({
    id: z.string(),
    name: z.string(),
    categorySlug: z.string(),
    garmentType: z.string(),
    primaryColor: z.string(),
    fabric: z.string(),
  }),
  wardrobe: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      categorySlug: z.string(),
      garmentType: z.string(),
      primaryColor: z.string(),
      fabric: z.string(),
      occasions: z.array(z.string()),
    })
  ),
});

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const parsed = MatchRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid match request." }, { status: 400 });
    }

    const ai = createGeminiClient({ timeoutMs: 30_000 });
    if (!ai) {
      return NextResponse.json({ enhanced: false });
    }

    const { anchorItem, wardrobe } = parsed.data;
    const candidates = wardrobe.filter((w) => w.id !== anchorItem.id);
    if (candidates.length === 0) {
      return NextResponse.json({ enhanced: false });
    }

    const prompt = `You are a luxury fashion stylist. The user selected this anchor item from their personal digital wardrobe:
- ${anchorItem.name} (${anchorItem.garmentType}, ${anchorItem.primaryColor}, ${anchorItem.fabric})

Recommend the best matching items STRICTLY from their own wardrobe below, plus tailored footwear and accessory advice:
${candidates
  .map(
    (c) =>
      `- id="${c.id}" name="${c.name}" type="${c.garmentType}" color="${c.primaryColor}" fabric="${c.fabric}"`
  )
  .join("\n")}

Return strict JSON with ranked item IDs, short editorial reasons, footwearTip, accessoriesTip, and colorHarmonyNote.`;

    const resp = await withTimeout(
      ai.interactions.create({
        model: GEMINI_TEXT_MODEL,
        input: prompt,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              matches: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    itemId: { type: "string" },
                    score: { type: "number" },
                    reason: { type: "string" },
                  },
                  required: ["itemId", "score", "reason"],
                },
              },
              footwearTip: { type: "string" },
              accessoriesTip: { type: "string" },
              colorHarmonyNote: { type: "string" },
            },
            required: ["matches", "footwearTip", "accessoriesTip", "colorHarmonyNote"],
          },
        },
      }),
      15_000,
      "Gemini Wardrobe Matcher"
    );

    if (!resp.output_text) {
      return NextResponse.json({ enhanced: false });
    }

    return NextResponse.json({
      enhanced: true,
      engine: `Google Gemini (${GEMINI_TEXT_MODEL})`,
      ...JSON.parse(resp.output_text),
    });
  } catch (err) {
    console.warn("[WARDROBEVERSE match-wardrobe] fallback:", err);
    return NextResponse.json({ enhanced: false });
  }
}
