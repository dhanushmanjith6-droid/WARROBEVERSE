import { NextResponse } from "next/server";
import { getServerCapabilities } from "@/lib/ai/gemini-server";

export async function GET() {
  return NextResponse.json(getServerCapabilities(), {
    headers: { "Cache-Control": "no-store" },
  });
}
