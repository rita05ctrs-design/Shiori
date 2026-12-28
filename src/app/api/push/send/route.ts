import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import webpush, { WebPushError } from "web-push";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { getPushConfig } from "@/lib/server/push";
import { normalizeContentLanguage } from "@/lib/i18n";
import { translatePhrase } from "@/lib/ui-phrases";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SITE_URL = process.env.RENDER_EXTERNAL_URL ?? "https://shiori-ba4a.onrender.com";
/** Wide enough for a few missed runs; the database never announces an episode twice. */
const WINDOW_SEC = 3 * 3600;

interface Alert {
  subscription_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  lang: string;
  media_id: number;
  episode: number;
  title: string;
  cover_image: string | null;
}

async function fetchAired(): Promise<{ mediaId: number; episode: number }[]> {
  const now = Math.floor(Date.now() / 1000);
  const res = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      query: `query ($from: Int, $to: Int) {
        Page(perPage: 50) {
          airingSchedules(airingAt_greater: $from, airingAt_lesser: $to, sort: TIME_DESC) { mediaId episode }
        }
      }`,
      variables: { from: now - WINDOW_SEC, to: now },
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`AniList HTTP ${res.status}`);
  const json = await res.json();
  return json?.data?.Page?.airingSchedules ?? [];
}

/** Called every 10 minutes by the database (see the push migration). */
export async function POST(request: NextRequest) {
  const db = getSupabaseAdminClient();
  const config = db && (await getPushConfig(db));
  if (!config) return NextResponse.json({ error: "Push indisponible." }, { status: 503 });

  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${config.cron_secret}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return NextResponse.json({ error: "Accès refusé." }, { status: 401 });
  }

  try {
    const aired = await fetchAired();
    if (aired.length === 0) return NextResponse.json({ sent: 0 });
    const { data, error } = await db.rpc("claim_episode_alerts", { p_aired: aired });
    if (error) throw new Error(`claim_episode_alerts ${error.code}`);

    const vapidDetails = {
      subject: SITE_URL,
      publicKey: config.vapid_public,
      privateKey: config.vapid_private,
    };
    const gone: string[] = [];
    let sent = 0;
    const alerts = (data ?? []) as Alert[];
    // shortcut: batches of 50 within one 60 s call, move to a queue past a few thousand alerts per run
    for (let i = 0; i < alerts.length; i += 50) {
      await Promise.all(
        alerts.slice(i, i + 50).map(async (a) => {
          const lang = normalizeContentLanguage(a.lang);
          try {
            await webpush.sendNotification(
              { endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } },
              JSON.stringify({
                title: a.title,
                body: translatePhrase(lang, "L'épisode {n} vient de sortir", { n: a.episode }),
                url: `/media/${a.media_id}`,
                tag: `aired:${a.media_id}:${a.episode}`,
                icon: a.cover_image,
              }),
              { vapidDetails, TTL: 12 * 3600, timeout: 8000 }
            );
            sent += 1;
          } catch (err) {
            // The browser was uninstalled or notifications were turned off there
            if (err instanceof WebPushError && [404, 410].includes(err.statusCode)) {
              gone.push(a.subscription_id);
            } else {
              console.error("[push] send failed", err instanceof WebPushError ? err.statusCode : "network");
            }
          }
        })
      );
    }
    if (gone.length) await db.from("push_subscriptions").delete().in("id", gone);
    return NextResponse.json({ sent });
  } catch (err) {
    console.error("[push] run failed", err instanceof Error ? err.message : "unknown");
    return NextResponse.json({ error: "Envoi impossible." }, { status: 502 });
  }
}
