import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/server/rate-limit";
import { getSupabaseAdminClient, getSupabaseServerClient } from "@/lib/supabase/server";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Gemini calls allowed per day. `allGuests` caps everyone without an account together. */
const DAILY_LIMITS = {
  // Assistant questions and voice dictation, asked by the visitor
  chat: { guest: 10, member: 60, allGuests: 300 },
  // Automatic lookup on some anime pages
  lookup: { guest: 20, member: 60, allGuests: 200 },
} as const;

/** One atomic counter shared by every server; falls back to this server's memory if unreachable. */
async function consume(bucket: string, limit: number): Promise<boolean> {
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin.rpc("consume_ai_quota", {
      p_bucket: bucket,
      p_limit: limit,
    });
    if (!error) return data === true;
    console.error("[ai-quota] compteur partagé indisponible :", error.message);
  }
  return checkRateLimit(`ai-day:${bucket}`, limit, DAY_MS).allowed;
}

/** Counts one AI request. Returns null when allowed, or the refusal to send back. */
export async function refuseOverAiQuota(
  request: { headers: Headers },
  kind: keyof typeof DAILY_LIMITS
): Promise<NextResponse | null> {
  const limits = DAILY_LIMITS[kind];
  const supabase = await getSupabaseServerClient();
  const userId = (await supabase?.auth.getUser())?.data.user?.id;

  if (userId) {
    if (await consume(`${kind}:user:${userId}`, limits.member)) return null;
    return refusal("Vous avez atteint la limite de l'assistant pour aujourd'hui. Revenez demain.");
  }

  // Keyed hash: the stored value can't be turned back into an IP address
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "local";
  const ipHash = createHmac("sha256", secret).update(getClientIp(request)).digest("hex").slice(0, 32);
  if (!(await consume(`${kind}:guest:${ipHash}`, limits.guest))) {
    return refusal(
      "Vous avez utilisé vos questions gratuites du jour. Créez un compte gratuit pour continuer, ou revenez demain."
    );
  }
  if (!(await consume(`${kind}:guests`, limits.allGuests))) {
    return refusal(
      "L'assistant est très demandé aujourd'hui. Connectez-vous pour continuer, ou revenez demain."
    );
  }
  return null;
}

function refusal(error: string) {
  return NextResponse.json({ ok: false, error }, { status: 429 });
}
