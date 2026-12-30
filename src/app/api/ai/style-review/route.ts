import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createGeminiClient,
  GEMINI_TEXT_MODEL,
  withTimeout,
} from "@/lib/ai/gemini-server";

const StyleReviewSchema = z.object({
  garments: z
    .array(
      z.object({
        name: z.string(),
        category: z.string(),
        color: z.string().optional(),
        fabric: z.string().optional(),
      })
    )
    .min(1)
    .max(4),
  lightingPreference: z.string().optional(),
  stylingNotes: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const parsed = StyleReviewSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid style review payload." }, { status: 400 });
    }

    const { garments, lightingPreference, stylingNotes } = parsed.data;
    const summary = garments
      .map((g) => `${g.name} (${g.category}, ${g.color || "neutral"}, ${g.fabric || "luxury weave"})`)
      .join(" + ");

    const fallback = {
      headline: "Balanced Atelier Silhouette",
      harmonyScore: 92,
      verdict: `Pairing ${summary} creates a crisp editorial line with strong visual presence. Balance the focal fabric texture with understated rose-gold hardware and structured footwear.`,
      footwearTip: "Polished obsidian leather loafers, sleek heels, or artisanal rose-gold juttis depending on occasion.",
      accessoriesTip: "Slim rose-gold cuff or minimalist metallic drop earrings plus a structured clutch.",
      engine: "WardrobeVerse Stylist Rules Engine",
    };

    const ai = createGeminiClient({ timeoutMs: 12_000 });
    if (!ai) {
      return NextResponse.json(fallback);
    }

    try {
      const resp = await withTimeout(
        ai.interactions.create({
          model: GEMINI_TEXT_MODEL,
          input: `You are WARDROBEVERSE's Chief Luxury AI Stylist. Write a crisp, helpful styling review for a user trying on: ${summary}. Scene lighting: ${lightingPreference || "natural"}. Notes: ${stylingNotes || "none"}. Return strict JSON with headline, harmonyScore (75-99), verdict (2 concise sentences), footwearTip, and accessoriesTip.`,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                headline: { type: "string" },
                harmonyScore: { type: "number" },
                verdict: { type: "string" },
                footwearTip: { type: "string" },
                accessoriesTip: { type: "string" },
              },
              required: [
                "headline",
                "harmonyScore",
                "verdict",
                "footwearTip",
                "accessoriesTip",
              ],
            },
          },
        }),
        12_000,
        "Gemini Style Review"
      );

      if (resp.output_text) {
        return NextResponse.json({
          ...JSON.parse(resp.output_text),
          engine: `Google Gemini (${GEMINI_TEXT_MODEL})`,
        });
      }
    } catch (e) {
      console.warn("[WARDROBEVERSE style-review] fallback:", e);
    }

    return NextResponse.json(fallback);
  } catch {
    return NextResponse.json({ error: "Could not generate style review." }, { status: 500 });
  }
}
