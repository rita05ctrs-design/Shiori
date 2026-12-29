import { communityStats, pickComments, pickReviews, type OpinionSource, type RawReview } from "@/lib/media-opinions";
import { anilistFetch } from "@/lib/anilist-fetch";

/** Below this, episode discussions complete the reviews (recent anime have few reviews). */
export const ENOUGH_REVIEWS = 8;

export async function anilist(
  query: string,
  variables: Record<string, unknown>,
  retry = true
): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const res = await anilistFetch("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables }),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 429 && retry) {
    // Too many requests at once: one more try after a short wait
    const wait = Math.min(Number(res.headers.get("retry-after")) || 4, 15);
    await new Promise((resolve) => setTimeout(resolve, wait * 1000));
    return anilist(query, variables, false);
  }
  if (!res.ok) throw new Error(`AniList ${res.status}`);
  return (await res.json())?.data;
}

/** Comments from the busiest episode discussions; announcements hold hopes, not opinions. */
async function fetchEpisodeComments(id: number): Promise<string[]> {
  const found = await anilist(
    `query ($id: Int) { Page(perPage: 15) {
      threads(mediaCategoryId: $id, sort: REPLY_COUNT_DESC) { id title } } }`,
    { id }
  );
  const threads = ((found?.Page?.threads ?? []) as { id: number; title: string }[])
    .filter((thread) => /episode/i.test(thread.title))
    .slice(0, 5);
  if (!threads.length) return [];
  const pages = await anilist(
    `{ ${threads
      .map((t) => `t${t.id}: Page(perPage: 25) { threadComments(threadId: ${t.id}) { comment } }`)
      .join("\n")} }`,
    {}
  );
  return Object.values((pages ?? {}) as Record<string, { threadComments?: { comment?: string }[] }>)
    .flatMap((page) => page?.threadComments ?? [])
    .map((c) => String(c.comment ?? ""));
}

async function fetchAniListReviews(id: number) {
  const nodes = "nodes { score summary body siteUrl user { name } }";
  const data = await anilist(
    `query ($id: Int) { Media(id: $id, type: ANIME) { idMal averageScore stats { scoreDistribution { score amount } statusDistribution { status amount } } description(asHtml: false) title { romaji }
        top: reviews(sort: RATING_DESC, perPage: 14) { ${nodes} }
        low: reviews(sort: SCORE, perPage: 6) { ${nodes} } } }`,
    { id }
  );
  const media = data?.Media;
  const reviews: RawReview[] = [...(media?.top?.nodes ?? []), ...(media?.low?.nodes ?? [])].map(
    (r) => ({ score: Number(r.score) / 10, text: `${r.summary ?? ""}\n${r.body ?? ""}` })
  );
  // One-line reviews written by viewers, short enough to be shown as they are
  const seen = new Set<string>();
  const headlines = [...(media?.top?.nodes ?? []), ...(media?.low?.nodes ?? [])]
    .map((r) => ({
      text: String(r.summary ?? "").replace(/\s+/g, " ").trim(),
      score: Number(r.score) / 10,
      author: String(r.user?.name ?? ""),
      url: String(r.siteUrl ?? ""),
    }))
    .filter((h) => {
      const usable = h.text.length >= 25 && h.author && h.url.startsWith("https://anilist.co/");
      if (!usable || seen.has(h.url)) return false;
      seen.add(h.url);
      return true;
    });
  const average = Number(media?.averageScore) / 10;
  return {
    idMal: media?.idMal as number | null,
    title: String(media?.title?.romaji ?? ""),
    synopsis: String(media?.description ?? "").slice(0, 1500),
    average,
    stats: communityStats(media?.stats?.scoreDistribution ?? [], media?.stats?.statusDistribution ?? []),
    // An extreme score would speak for almost nobody
    headlines: average ? headlines.filter((h) => Math.abs(h.score - average) <= 4) : headlines,
    reviews,
  };
}

/** What viewers wrote on AniList. Runs on the server, or in the visitor's browser when AniList refuses the server. */
export async function fetchOpinionSource(id: number): Promise<OpinionSource> {
  const { reviews: raw, ...rest } = await fetchAniListReviews(id);
  const reviews = pickReviews(raw, 20);
  const comments = reviews.length < ENOUGH_REVIEWS ? pickComments(await fetchEpisodeComments(id), 60) : [];
  return { ...rest, reviews, comments };
}
