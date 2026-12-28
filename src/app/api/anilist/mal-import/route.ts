import { NextRequest } from "next/server";
import { importMal } from "@/lib/catalogue/import-mal";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/server/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const limit = checkRateLimit(`mal-import:${getClientIp(request)}`, 10, 60_000);
  if (!limit.ok) return rateLimitResponse(limit.retryAfterSec);
  return importMal(request);
}
