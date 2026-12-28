import { NextResponse } from "next/server";
import { consumeAiQuota } from "@/lib/server/ai-quota";
import { anilist } from "@/lib/opinion-source";
import { loadOpinions } from "@/lib/server/media-opinions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const TIME_BUDGET_MS = 260_000;

/**
 * Daily job (vercel.json): writes the summaries of the most seen anime before anyone opens them.
 * Needs no secret: it only fills the shared cache, and runs at most 6 times a day.
 * shortcut: French only, add languages when the site has enough readers in them.
 */
export async function GET() {
  if (!(await consumeAiQuota("opinions:prepare", 6))) {
    return NextResponse.json({ error: "Already done today" }, { status: 429 });
  }
  const start = Date.now();
  const list = (alias: string, sort: string, page: number) =>
    `${alias}: Page(page: ${page}, perPage: 50) {
      media(type: ANIME, sort: ${sort}, status_not: NOT_YET_RELEASED, isAdult: false) { id } }`;
  const data = await anilist(
    `{ ${list("a", "TRENDING_DESC", 1)} ${list("b", "POPULARITY_DESC", 1)}
       ${list("c", "POPULARITY_DESC", 2)} ${list("d", "SCORE_DESC", 1)} }`,
    {}
  );
  const ids = new Set<number>(
    ["a", "b", "c", "d"].flatMap((k) => (data?.[k]?.media ?? []).map((m: { id: number }) => m.id))
  );

  let ready = 0;
  let failed = 0;
  for (const id of ids) {
    if (Date.now() - start > TIME_BUDGET_MS || failed >= 8) break;
    const before = Date.now();
    try {
      await loadOpinions(id, "fr");
      ready++;
    } catch {
      failed++;
    }
    // A summary already kept answers at once; a new one costs AniList requests (30 a minute)
    const spent = Date.now() - before;
    if (spent > 600) await new Promise((r) => setTimeout(r, Math.max(0, 6000 - spent)));
  }
  return NextResponse.json({ total: ids.size, ready, failed });
}
