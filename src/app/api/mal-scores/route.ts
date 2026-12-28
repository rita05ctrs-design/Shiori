import { NextRequest, NextResponse } from "next/server";
import { fetchMalScoresBatch } from "@/lib/community-ratings";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/server/rate-limit";

/** Ratings and age ratings for the browser: their source only answers servers. */
export async function POST(req: NextRequest) {
  const limit = checkRateLimit(`mal-scores:${getClientIp(req)}`, 200, 10 * 60 * 1000);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec);

  const body = await req.json().catch(() => null);
  const keys: unknown[] = Array.isArray(body?.keys) ? body.keys.slice(0, 250) : [];
  const targets = keys.flatMap((key) => {
    const match = /^(ANIME|MANGA):(\d{1,8})$/.exec(String(key));
    return match ? [{ type: match[1] as "ANIME" | "MANGA", idMal: Number(match[2]) }] : [];
  });
  return NextResponse.json({ scores: [...(await fetchMalScoresBatch(targets)).values()] });
}
