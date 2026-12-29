import { NextRequest, NextResponse } from "next/server";
import { normalizeContentLanguage } from "@/lib/i18n";
import { cleanOpinionSource } from "@/lib/media-opinions";
import { loadOpinions, loadSentOpinions, preparedOpinions } from "@/lib/server/media-opinions";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/server/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const limit = checkRateLimit(`opinions:${getClientIp(req)}`, 200, 10 * 60 * 1000);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec);

  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!Number.isSafeInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }
  try {
    const lang = normalizeContentLanguage(req.nextUrl.searchParams.get("lang"));
    const ready = preparedOpinions(id, lang);
    if (ready) return NextResponse.json({ data: ready });
    // AniList refuses Render's servers: the visitor's browser takes over without waiting
    if (process.env.RENDER) return NextResponse.json({ data: null }, { status: 503 });
    return NextResponse.json({ data: await loadOpinions(id, lang) });
  } catch (err) {
    console.error("[media-opinions]", err instanceof Error ? err.message : err);
    return NextResponse.json({ data: null }, { status: 503 });
  }
}

/** For when AniList refuses this server: the browser sends the reviews it read. */
export async function POST(req: NextRequest) {
  const limit = checkRateLimit(`opinions-sent:${getClientIp(req)}`, 60, 10 * 60 * 1000);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec);

  const raw = await req.text();
  let body: { lang?: string; source?: unknown } | null = null;
  try {
    if (raw.length <= 150_000) body = JSON.parse(raw);
  } catch {}
  const source = cleanOpinionSource(body?.source);
  if (!source) return NextResponse.json({ error: "Invalid source" }, { status: 400 });

  try {
    const { stats } = source;
    // The number of votes moves all day: left out of the cache key
    const data = await loadSentOpinions(
      { ...source, stats: stats && { ...stats, votes: 0 } },
      normalizeContentLanguage(body?.lang)
    );
    return NextResponse.json({ data: data && { ...data, stats } });
  } catch (err) {
    console.error("[media-opinions]", err instanceof Error ? err.message : err);
    return NextResponse.json({ data: null }, { status: 502 });
  }
}
