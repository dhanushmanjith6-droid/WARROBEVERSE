import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createGeminiClient,
  GEMINI_TRYON_IMAGE_MODEL,
  resolveImageInput,
  withTimeout,
} from "@/lib/ai/gemini-server";

const GarmentRefSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.string(),
  color: z.string().optional(),
  fabric: z.string().optional(),
  imageUrl: z.string(),
});

const PhotoTryOnRequestSchema = z.object({
  personImage: z.string().min(8),
  garments: z.array(GarmentRefSchema).min(1).max(4),
  variationCount: z.number().int().min(1).max(2).default(2),
  lightingPreference: z
    .enum(["preserve_original", "atelier_editorial", "natural_daylight"])
    .default("preserve_original"),
  stylingNotes: z.string().max(300).optional(),
});

const HONEST_FIT_DISCLAIMER =
  "AI Photo Try-On synthesizes a photorealistic visual styling preview using generative vision models. It illustrates color, silhouette, and aesthetic harmony — not exact physical garment tailoring, stretch, or real-world size fit.";

interface TryOnPreviewOutput {
  id: string;
  label: string;
  imageDataUrl: string;
  provider: string;
  model: string;
}

async function callFashnVton(
  personDataUrl: string,
  garmentDataUrl: string,
  category: string
): Promise<string | null> {
  const apiKey = process.env.FASHN_API_KEY?.trim();
  if (!apiKey) return null;

  const fashnCategory = ["bottoms", "trousers", "jeans", "skirts", "skirt"].includes(
    category.toLowerCase()
  )
    ? "bottoms"
    : ["dresses", "dress", "sarees", "saree", "traditional"].includes(
        category.toLowerCase()
      )
    ? "one-pieces"
    : "tops";

  const runRes = await fetch("https://api.fashn.ai/v1/run", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model_name: "tryon-v1.6",
      inputs: {
        model_image: personDataUrl,
        garment_image: garmentDataUrl,
        category: fashnCategory,
        mode: "balanced",
      },
    }),
  });

  if (!runRes.ok) return null;
  const runJson = (await runRes.json()) as { id?: string };
  if (!runJson.id) return null;

  for (let attempt = 0; attempt < 20; attempt++) {
    await new Promise((r) => setTimeout(r, 2000));
    const statusRes = await fetch(`https://api.fashn.ai/v1/status/${runJson.id}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!statusRes.ok) continue;
    const statusJson = (await statusRes.json()) as {
      status?: string;
      output?: string[];
    };
    if (statusJson.status === "completed" && statusJson.output?.[0]) {
      return statusJson.output[0];
    }
    if (statusJson.status === "failed") return null;
  }
  return null;
}

async function callReplicateIdmVton(
  personDataUrl: string,
  garmentDataUrl: string,
  garmentDesc: string,
  category: string
): Promise<string | null> {
  const token = process.env.REPLICATE_API_TOKEN?.trim();
  if (!token) return null;

  const repCategory = ["bottoms", "trousers", "jeans", "skirts", "skirt"].includes(
    category.toLowerCase()
  )
    ? "lower_body"
    : ["dresses", "dress", "sarees", "saree"].includes(category.toLowerCase())
    ? "dresses"
    : "upper_body";

  const createRes = await fetch("https://api.replicate.com/v1/predictions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      version:
        "c871bb9b046607b680449ecbae55fd8c6d945e0a1948644bf2361b3d021d3ff4",
      input: {
        human_img: personDataUrl,
        garm_img: garmentDataUrl,
        garment_des: garmentDesc,
        category: repCategory,
      },
    }),
  });

  if (!createRes.ok) return null;
  const created = (await createRes.json()) as { id?: string; urls?: { get?: string } };
  const pollUrl = created.urls?.get;
  if (!pollUrl) return null;

  for (let attempt = 0; attempt < 25; attempt++) {
    await new Promise((r) => setTimeout(r, 2000));
    const pollRes = await fetch(pollUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!pollRes.ok) continue;
    const pollJson = (await pollRes.json()) as {
      status?: string;
      output?: string | string[];
    };
    if (pollJson.status === "succeeded" && pollJson.output) {
      return Array.isArray(pollJson.output)
        ? pollJson.output[0]
        : pollJson.output;
    }
    if (pollJson.status === "failed" || pollJson.status === "canceled") {
      return null;
    }
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = PhotoTryOnRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid virtual try-on request payload.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const { personImage, garments, variationCount, lightingPreference, stylingNotes } =
      parsed.data;

    const personPayload = resolveImageInput(personImage);
    if (!personPayload) {
      return NextResponse.json(
        { error: "Please upload a valid PNG, JPEG, or WebP full-body photograph." },
        { status: 400 }
      );
    }

    const garmentPayloads = garments
      .map((g) => ({
        meta: g,
        payload: resolveImageInput(g.imageUrl),
      }))
      .filter((entry) => entry.payload !== null);

    if (garmentPayloads.length === 0) {
      return NextResponse.json(
        { error: "Selected garment reference image could not be loaded on server." },
        { status: 400 }
      );
    }

    const previews: TryOnPreviewOutput[] = [];
    const personDataUrl = `data:${personPayload.mimeType};base64,${personPayload.base64}`;

    // 1. Optional dedicated FASHN VTON GPU provider
    if (
      process.env.FASHN_API_KEY?.trim() &&
      process.env.VTON_PROVIDER !== "gemini" &&
      garmentPayloads.length === 1
    ) {
      const first = garmentPayloads[0];
      const garmentDataUrl = `data:${first.payload!.mimeType};base64,${first.payload!.base64}`;
      const fashnUrl = await callFashnVton(
        personDataUrl,
        garmentDataUrl,
        first.meta.category
      );
      if (fashnUrl) {
        previews.push({
          id: `fashn-${Date.now()}`,
          label: "Dedicated VTON Fit Preview",
          imageDataUrl: fashnUrl,
          provider: "FASHN AI",
          model: "tryon-v1.6",
        });
      }
    }

    // 2. Optional Replicate IDM-VTON GPU provider
    if (
      previews.length === 0 &&
      process.env.REPLICATE_API_TOKEN?.trim() &&
      process.env.VTON_PROVIDER !== "gemini" &&
      garmentPayloads.length === 1
    ) {
      const first = garmentPayloads[0];
      const garmentDataUrl = `data:${first.payload!.mimeType};base64,${first.payload!.base64}`;
      const repUrl = await callReplicateIdmVton(
        personDataUrl,
        garmentDataUrl,
        `${first.meta.name} (${first.meta.fabric || first.meta.category})`,
        first.meta.category
      );
      if (repUrl) {
        previews.push({
          id: `replicate-${Date.now()}`,
          label: "IDM-VTON GPU Preview",
          imageDataUrl: repUrl,
          provider: "Replicate GPU",
          model: "IDM-VTON",
        });
      }
    }

    // 3. Google Gemini Nano Banana 2.1 (v1beta multimodal image synthesis)
    const ai = createGeminiClient({ beta: true, timeoutMs: 45_000 });
    if (!ai && previews.length === 0) {
      return NextResponse.json(
        {
          error:
            "No AI Photo Try-On engine is configured on the server. Set a Paid-tier GEMINI_API_KEY, FASHN_API_KEY, or REPLICATE_API_TOKEN in .env.local and restart the server.",
          requiresExternalModel: true,
        },
        { status: 503 }
      );
    }

    let quotaOrBillingError: string | null = null;

    if (ai && previews.length < variationCount) {
      const garmentSummary = garmentPayloads
        .map(
          (g, idx) =>
            `Reference Image ${idx + 2}: ${g.meta.name} (${g.meta.category}${
              g.meta.color ? `, ${g.meta.color}` : ""
            }${g.meta.fabric ? `, ${g.meta.fabric}` : ""})`
        )
        .join("; ");

      const lightingDirections =
        lightingPreference === "atelier_editorial"
          ? "Enhance softly with warm luxury Milanese atelier studio key lighting while keeping the person's exact face and background recognizable."
          : lightingPreference === "natural_daylight"
          ? "Use crisp, balanced natural window daylight across the fabric folds so texture and color remain true-to-life."
          : "Match the original photograph's exact ambient lighting, shadows, white balance, and background scene seamlessly.";

      const variationsToRun = [
        {
          label: "True-to-Photo Styling Preview",
          angleDirective:
            "Preserve the person's exact pose, camera framing, background, facial identity, hairstyle, skin tone, hands, and body proportions from Reference Image 1.",
        },
        {
          label: "Atelier Studio Editorial Look",
          angleDirective:
            "Preserve the person's exact facial identity, hairstyle, skin tone, and natural body proportions from Reference Image 1, rendered in clean luxury lookbook lighting with crisp fabric drape and realistic contact shadows.",
        },
      ].slice(0, Math.max(1, variationCount - previews.length));

      const results = await Promise.allSettled(
        variationsToRun.map(async (variant, idx) => {
          const prompt = [
            "Perform a photorealistic virtual clothing try-on edit.",
            "Reference Image 1 is the person.",
            `Dress the person from Reference Image 1 naturally in the exact garment(s) shown in the subsequent reference image(s): ${garmentSummary}.`,
            variant.angleDirective,
            lightingDirections,
            "Strict fidelity rules: keep the person's identity, face, hair, skin tone, body shape, and natural proportions unchanged. Replace only the corresponding clothing zone(s) cleanly with realistic cloth folds, natural collar/shoulder/waist alignment, accurate fabric texture, and realistic occlusion where arms or hair overlap the garment. Do not add text, watermarks, or extra limbs.",
            stylingNotes ? `Additional styling note: ${stylingNotes}` : "",
          ]
            .filter(Boolean)
            .join(" ");

          const inputParts: Array<
            | { type: "text"; text: string }
            | { type: "image"; mime_type: string; data: string }
          > = [
            { type: "text", text: prompt },
            {
              type: "image",
              mime_type: personPayload.mimeType,
              data: personPayload.base64,
            },
            ...garmentPayloads.map((g) => ({
              type: "image" as const,
              mime_type: g.payload!.mimeType,
              data: g.payload!.base64,
            })),
          ];

          const interaction = await withTimeout(
            ai.interactions.create({
              model: GEMINI_TRYON_IMAGE_MODEL,
              input: inputParts as never,
              response_modalities: ["image"],
              response_format: {
                type: "image",
                aspect_ratio: "3:4",
                image_size: "1K",
              },
            } as never),
            35_000,
            "Gemini Photo Try-On"
          );

          const outputImg = interaction.output_image;
          if (!outputImg?.data) {
            throw new Error("Model did not return an output image.");
          }

          const outMime = outputImg.mime_type || "image/png";
          return {
            id: `gemini-${Date.now()}-${idx}`,
            label: variant.label,
            imageDataUrl: `data:${outMime};base64,${outputImg.data}`,
            provider: "Google Gemini API",
            model: GEMINI_TRYON_IMAGE_MODEL,
          } satisfies TryOnPreviewOutput;
        })
      );

      for (const r of results) {
        if (r.status === "fulfilled") {
          previews.push(r.value);
        } else {
          const msg =
            r.reason instanceof Error ? r.reason.message : String(r.reason);
          console.warn("[WARDROBEVERSE photo-tryon] variant error:", msg);
          if (/429|rate limit|free tier|quota|billing/i.test(msg)) {
            quotaOrBillingError =
              "AI Photo Try-On requires external GPU image-generation quota. Your current GEMINI_API_KEY is on the Free Tier (image synthesis limit = 0). Enable Paid Tier billing on Google AI Studio or configure FASHN_API_KEY / REPLICATE_API_TOKEN in .env.local to activate Mode B synthesis. Mode A Live Camera Try-On runs locally on-device with no API quota needed.";
          }
        }
      }
    }

    if (previews.length === 0) {
      if (quotaOrBillingError) {
        return NextResponse.json(
          {
            error: quotaOrBillingError,
            requiresPaidOrExternalGpu: true,
          },
          { status: 429 }
        );
      }

      return NextResponse.json(
        {
          error:
            "Virtual try-on image generation did not return a preview. Check your server AI key quota (Paid Gemini tier, FASHN_API_KEY, or REPLICATE_API_TOKEN) and ensure the uploaded photo clearly shows the person front-facing.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      previews,
      disclaimer: HONEST_FIT_DISCLAIMER,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[WARDROBEVERSE photo-tryon] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Unexpected server error while generating AI photo try-on.",
      },
      { status: 500 }
    );
  }
}
