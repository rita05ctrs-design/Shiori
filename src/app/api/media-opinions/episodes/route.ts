import { NextRequest, NextResponse } from "next/server";
import { cleanEpisodeSource } from "@/lib/first-episodes";
import { normalizeContentLanguage } from "@/lib/i18n";
import { loadFirstEpisodes } from "@/lib/server/media-opinions";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/server/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Sums up the reactions to the first episodes that the visitor's browser read on AniList. */
export async function POST(req: NextRequest) {
  const limit = checkRateLimit(`episodes-sent:${getClientIp(req)}`, 60, 10 * 60 * 1000);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec);

  const raw = await req.text();
  let body: { lang?: string; source?: unknown } | null = null;
  try {
    if (raw.length <= 100_000) body = JSON.parse(raw);
  } catch {}
  const source = cleanEpisodeSource(body?.source);
  if (!source) return NextResponse.json({ error: "Invalid source" }, { status: 400 });

  try {
    return NextResponse.json({ data: await loadFirstEpisodes(source, normalizeContentLanguage(body?.lang)) });
  } catch (err) {
    console.error("[first-episodes]", err instanceof Error ? err.message : err);
    return NextResponse.json({ data: null }, { status: 502 });
  }
}
