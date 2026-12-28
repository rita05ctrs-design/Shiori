import { NextRequest, NextResponse } from "next/server";
import { importList } from "@/lib/catalogue/import-list";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/server/rate-limit";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { syncAniListImportWithClient } from "@/lib/supabase/sync";
import type { AniListImportResponse } from "@/types/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const limit = checkRateLimit(`anilist:import:${getClientIp(request)}`, 10, 5 * 60_000);
  if (!limit.ok) return rateLimitResponse(limit.retryAfterSec);

  const { mode } = (await request.clone().json().catch(() => null)) ?? {};
  const res = await importList(request);
  if (!res.ok) return res;

  try {
    const payload = (await res.json()) as AniListImportResponse;
    const supabase = await getSupabaseServerClient();
    const user = supabase ? (await supabase.auth.getUser()).data.user : null;
    if (supabase && user) {
      const saved = await syncAniListImportWithClient(
        supabase,
        user,
        payload.entries,
        payload.statistics,
        mode === "replace" ? "replace" : "merge"
      );
      payload.supabaseSync = { authenticated: true, ...saved };
    }
    return NextResponse.json(payload);
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Échec de l'importation AniList." },
      { status: 500 }
    );
  }
}
