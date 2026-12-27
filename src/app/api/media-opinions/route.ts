import { NextRequest, NextResponse } from "next/server";
import { normalizeContentLanguage } from "@/lib/i18n";
import { loadOpinions } from "@/lib/server/media-opinions";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/server/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const limit = checkRateLimit(`opinions:${getClientIp(req)}`, 40, 10 * 60 * 1000);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec);

  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!Number.isSafeInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }
  try {
    const lang = normalizeContentLanguage(req.nextUrl.searchParams.get("lang"));
    return NextResponse.json({ data: await loadOpinions(id, lang) });
  } catch (err) {
    console.error("[media-opinions]", err instanceof Error ? err.message : err);
    return NextResponse.json({ data: null }, { status: 503 });
  }
}
