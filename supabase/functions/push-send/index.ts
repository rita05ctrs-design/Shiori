// Announces new episodes, even when the site is closed. Runs at Supabase, where the database keys
// already are: nothing to copy to the site's host. Called every 10 minutes by the database.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const SITE_URL = "https://shiori-ba4a.onrender.com";
/** Wide enough for a few missed runs; the database never announces an episode twice. */
const WINDOW_SEC = 3 * 3600;

const OUT_NOW: Record<string, string> = {
  fr: "L'épisode {n} vient de sortir",
  en: "Episode {n} is out now",
  es: "El episodio {n} ya está disponible",
  de: "Folge {n} ist jetzt da",
  it: "L'episodio {n} è appena uscito",
  pt: "O episódio {n} acabou de sair",
  ja: "第{n}話が公開されました",
};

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

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

async function sameSecret(given: string, expected: string): Promise<boolean> {
  const hash = async (text: string) =>
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  const [a, b] = await Promise.all([hash(given), hash(expected)]);
  return a.reduce((diff, byte, i) => diff | (byte ^ b[i]), 0) === 0;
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
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`AniList HTTP ${res.status}`);
  return (await res.json())?.data?.Page?.airingSchedules ?? [];
}

Deno.serve(async (request) => {
  const { data: config } = await db
    .from("push_config")
    .select("vapid_public, vapid_private, cron_secret")
    .maybeSingle();
  if (!config?.vapid_public) return Response.json({ error: "Push indisponible." }, { status: 503 });

  // The public key, which browsers need to subscribe
  if (request.method === "GET") return Response.json({ key: config.vapid_public });

  const given = request.headers.get("authorization") ?? "";
  if (!(await sameSecret(given, `Bearer ${config.cron_secret}`))) {
    return Response.json({ error: "Accès refusé." }, { status: 401 });
  }

  try {
    const aired = await fetchAired();
    if (aired.length === 0) return Response.json({ aired: 0, sent: 0 });
    const { data, error } = await db.rpc("claim_episode_alerts", { p_aired: aired });
    if (error) throw new Error(`claim_episode_alerts ${error.code}`);

    const vapidDetails = {
      subject: SITE_URL,
      publicKey: config.vapid_public,
      privateKey: config.vapid_private,
    };
    const alerts = (data ?? []) as Alert[];
    const gone: string[] = [];
    let sent = 0;
    // shortcut: batches of 50 within one call, move to a queue past a few thousand alerts per run
    for (let i = 0; i < alerts.length; i += 50) {
      await Promise.all(
        alerts.slice(i, i + 50).map(async (a) => {
          try {
            await webpush.sendNotification(
              { endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } },
              JSON.stringify({
                title: a.title,
                body: (OUT_NOW[a.lang] ?? OUT_NOW.fr).replace("{n}", String(a.episode)),
                url: `${SITE_URL}/media/${a.media_id}`,
                tag: `aired:${a.media_id}:${a.episode}`,
                icon: a.cover_image,
              }),
              { vapidDetails, TTL: 12 * 3600, timeout: 8000 }
            );
            sent += 1;
          } catch (err) {
            const status = (err as { statusCode?: number }).statusCode;
            // The browser was uninstalled or notifications were turned off there
            if (status === 404 || status === 410) gone.push(a.subscription_id);
            else console.error("[push] send failed", status ?? "network");
          }
        })
      );
    }
    if (gone.length) await db.from("push_subscriptions").delete().in("id", gone);
    return Response.json({ aired: aired.length, sent });
  } catch (err) {
    const reason = err instanceof Error ? err.message : "unknown";
    console.error("[push] run failed", reason);
    return Response.json({ error: "Envoi impossible.", reason }, { status: 502 });
  }
});
