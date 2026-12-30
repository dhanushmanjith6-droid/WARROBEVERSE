import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createGeminiClient,
  GEMINI_CUTOUT_IMAGE_MODEL,
  GEMINI_TEXT_MODEL,
  resolveImageInput,
  withTimeout,
} from "@/lib/ai/gemini-server";

const ClassifyRequestSchema = z.object({
  image: z.string().min(20),
  extractCutout: z.boolean().default(false),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = ClassifyRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please provide a valid garment image." },
        { status: 400 }
      );
    }

    const payload = resolveImageInput(parsed.data.image);
    if (!payload) {
      return NextResponse.json(
        { error: "Unsupported image format. Upload PNG, JPEG, or WebP." },
        { status: 400 }
      );
    }

    const ai = createGeminiClient({ timeoutMs: 45_000 });
    if (!ai) {
      return NextResponse.json({
        classification: {
          name: "Uploaded Wardrobe Garment",
          categorySlug: "tops",
          garmentType: "shirt",
          zone: "upper",
          primaryColor: "Obsidian Black",
          colorHex: "#1C1C1C",
          fabric: "Cotton Blend",
          pattern: "Solid",
          seasons: ["All-Season"],
          occasions: ["Casual", "Smart Casual"],
          brandHint: "",
          confidence: 0.5,
        },
        cutoutImageUrl: null,
        engine: "Heuristic Fallback (Set GEMINI_API_KEY for AI vision analysis)",
      });
    }

    let classification = {
      name: "Tailored Garment",
      categorySlug: "tops",
      garmentType: "shirt",
      zone: "upper",
      primaryColor: "Neutral",
      colorHex: "#242424",
      fabric: "Cotton Silk",
      pattern: "Solid",
      seasons: ["All-Season"],
      occasions: ["Everyday"],
      brandHint: "",
      confidence: 0.85,
    };

    try {
      const visionResp = await withTimeout(
        ai.interactions.create({
          model: GEMINI_TEXT_MODEL,
          input: [
            {
              type: "text",
              text: `Analyze this clothing item image for a luxury digital wardrobe app.
Classify accurately into:
- categorySlug: one of ["tops","bottoms","dresses","sarees","kurtas","jackets","traditional","footwear","accessories"]
- garmentType: one of ["shirt","t-shirt","top","dress","saree","kurta","jacket","trousers","jeans","skirt","traditional","footwear","accessory"]
- zone: one of ["upper","lower","full","outerwear","traditional","footwear","accessory"]
Return crisp editorial garment name, primaryColor, accurate colorHex, fabric, pattern, seasons, occasions, brandHint (empty string if unseen), and confidence (0 to 1).`,
            },
            {
              type: "image",
              mime_type: payload.mimeType,
              data: payload.base64,
            },
          ] as never,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                name: { type: "string" },
                categorySlug: {
                  type: "string",
                  enum: [
                    "tops",
                    "bottoms",
                    "dresses",
                    "sarees",
                    "kurtas",
                    "jackets",
                    "traditional",
                    "footwear",
                    "accessories",
                  ],
                },
                garmentType: {
                  type: "string",
                  enum: [
                    "shirt",
                    "t-shirt",
                    "top",
                    "dress",
                    "saree",
                    "kurta",
                    "jacket",
                    "trousers",
                    "jeans",
                    "skirt",
                    "traditional",
                    "footwear",
                    "accessory",
                  ],
                },
                zone: {
                  type: "string",
                  enum: [
                    "upper",
                    "lower",
                    "full",
                    "outerwear",
                    "traditional",
                    "footwear",
                    "accessory",
                  ],
                },
                primaryColor: { type: "string" },
                colorHex: { type: "string" },
                fabric: { type: "string" },
                pattern: { type: "string" },
                seasons: { type: "array", items: { type: "string" } },
                occasions: { type: "array", items: { type: "string" } },
                brandHint: { type: "string" },
                confidence: { type: "number" },
              },
              required: [
                "name",
                "categorySlug",
                "garmentType",
                "zone",
                "primaryColor",
                "colorHex",
                "fabric",
                "pattern",
                "seasons",
                "occasions",
              ],
            },
          },
        }),
        12_000,
        "Gemini Vision Classifier"
      );

      if (visionResp.output_text) {
        classification = {
          ...classification,
          ...JSON.parse(visionResp.output_text),
        };
      }
    } catch (e) {
      console.warn("[WARDROBEVERSE classify] vision classification fallback:", e);
    }

    let cutoutImageUrl: string | null = null;
    if (parsed.data.extractCutout) {
      try {
        const betaAi = createGeminiClient({ beta: true, timeoutMs: 120_000 });
        if (betaAi) {
          const cutoutResp = await betaAi.interactions.create({
            model: GEMINI_CUTOUT_IMAGE_MODEL,
            input: [
              {
                type: "text",
                text: "Extract ONLY the main garment from this photograph as a crisp front-facing studio product cutout with clean edges, preserving exact fabric color, folds, and pattern, on a completely transparent background.",
              },
              {
                type: "image",
                mime_type: payload.mimeType,
                data: payload.base64,
              },
            ] as never,
            response_modalities: ["image"],
            response_format: {
              type: "image",
              background: "transparent",
              mime_type: "image/png",
              aspect_ratio: "3:4",
              image_size: "1K",
            } as never,
          });
          if (cutoutResp.output_image?.data) {
            cutoutImageUrl = `data:image/png;base64,${cutoutResp.output_image.data}`;
          }
        }
      } catch (cutoutErr) {
        console.warn("[WARDROBEVERSE classify] AI cutout unavailable, client fallback will apply:", cutoutErr);
      }
    }

    return NextResponse.json({
      classification,
      cutoutImageUrl,
      engine: `Google Gemini (${GEMINI_TEXT_MODEL})`,
    });
  } catch (err) {
    console.error("[WARDROBEVERSE classify] error:", err);
    return NextResponse.json(
      { error: "Could not analyze garment image." },
      { status: 500 }
    );
  }
}
