import { anilistFetch } from "@/lib/anilist-fetch";

const ANILIST_ENDPOINT = "https://graphql.anilist.co";

export interface WatchingAiringItem {
  mediaId: number;
  title: {
    romaji: string;
    english: string | null;
    native: string | null;
  };
  coverImage: {
    extraLarge: string;
    large: string;
    color: string | null;
  };
  bannerImage: string | null;
  episodes: number | null;
  averageScore: number | null;
  format: string | null;
  studio: string | null;
  genres: string[];
  latestAiredEpisode: number;
  latestAiredAt: number | null;
  nextAiringEpisode: {
    episode: number;
    airingAt: number;
    timeUntilAiring: number;
  } | null;
}

/**
 * Given a user's active Watching / Plan to Watch anime mediaIds (up to 50),
 * fetches live RELEASING airing status + latest aired episode timestamp in one
 * batched AniList GraphQL request so the 1-click Weekly Episode Tracker always
 * knows every show the user is following — even imported AniList shows!
 */
export async function watchingAiring(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const rawIds = Array.isArray(body?.ids) ? body.ids : [];
    const ids: number[] = Array.from(
      new Set<number>(
        rawIds
          .map((n: unknown) => Number(n))
          .filter((n: number) => Number.isInteger(n) && n > 0)
      )
    )
      .slice(0, 50)
      .sort((a, b) => a - b);

    if (ids.length === 0) {
      return Response.json({ items: [] });
    }

    const nowSec = Math.floor(Date.now() / 1000);
    // Rounded so that the same list gives the same request, which the cache can then answer
    const until = Math.ceil(nowSec / 600) * 600;
    const pastStart = until - 30 * 86400;

    const query = `
      query ($ids: [Int], $pastStart: Int, $now: Int) {
        releasing: Page(page: 1, perPage: 50) {
          media(id_in: $ids, type: ANIME, status: RELEASING) {
            id
            title { romaji english native }
            coverImage { extraLarge large color }
            bannerImage
            episodes
            averageScore
            format
            genres
            studios(isMain: true) { nodes { name } }
            nextAiringEpisode {
              episode
              airingAt
              timeUntilAiring
            }
          }
        }
        recentSchedules: Page(page: 1, perPage: 50) {
          airingSchedules(mediaId_in: $ids, airingAt_greater: $pastStart, airingAt_lesser: $now, sort: TIME_DESC) {
            mediaId
            episode
            airingAt
          }
        }
      }
    `;

    const res = await anilistFetch(ANILIST_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        query,
        variables: { ids, pastStart, now: until },
      }),
      next: { revalidate: 600 },
    }, `watching:${ids.join(",")}`);

    if (!res.ok) {
      return Response.json({ items: [] }, { status: 502 });
    }

    const json = await res.json().catch(() => ({}));
    const releasingMedia = json?.data?.releasing?.media ?? [];
    const recentSchedules = json?.data?.recentSchedules?.airingSchedules ?? [];

    // Map mediaId -> most recent aired schedule slot
    const latestSlotByMedia = new Map<number, { episode: number; airingAt: number }>();
    for (const s of recentSchedules) {
      if (!s?.mediaId || s.airingAt > nowSec) continue;
      const existing = latestSlotByMedia.get(s.mediaId);
      if (!existing || s.airingAt > existing.airingAt) {
        latestSlotByMedia.set(s.mediaId, {
          episode: Number(s.episode),
          airingAt: Number(s.airingAt),
        });
      }
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const items: WatchingAiringItem[] = releasingMedia.map((m: any) => {
      const slot = latestSlotByMedia.get(m.id);
      const nextEp = m.nextAiringEpisode
        ? {
            episode: Number(m.nextAiringEpisode.episode),
            airingAt: Number(m.nextAiringEpisode.airingAt),
            timeUntilAiring: Math.max(0, Number(m.nextAiringEpisode.airingAt) - nowSec),
          }
        : null;

      // Determine latest aired episode reliably
      // A kept answer can announce as next an episode that has aired since
      const nextAired = nextEp !== null && nextEp.airingAt <= nowSec;
      const latestFromNext = nextEp ? Math.max(0, nextEp.episode - (nextAired ? 0 : 1)) : 0;
      const latestAiredEpisode = Math.max(slot?.episode ?? 0, latestFromNext);

      return {
        mediaId: Number(m.id),
        title: {
          romaji: m.title?.romaji ?? "Sans titre",
          english: m.title?.english ?? null,
          native: m.title?.native ?? null,
        },
        coverImage: {
          extraLarge: m.coverImage?.extraLarge ?? m.coverImage?.large ?? "",
          large: m.coverImage?.large ?? m.coverImage?.extraLarge ?? "",
          color: m.coverImage?.color ?? null,
        },
        bannerImage: m.bannerImage ?? null,
        episodes: m.episodes ?? null,
        averageScore: m.averageScore ?? null,
        format: m.format ?? null,
        studio: m.studios?.nodes?.[0]?.name ?? null,
        genres: m.genres ?? [],
        latestAiredEpisode,
        latestAiredAt:
          (nextAired ? nextEp.airingAt : slot?.airingAt) ??
          (nextEp && nextEp.airingAt - 7 * 86400 <= nowSec
            ? nextEp.airingAt - 7 * 86400
            : null),
        nextAiringEpisode: nextAired ? null : nextEp,
      };
    });

    return Response.json({ items });
  } catch {
    return Response.json({ items: [] }, { status: 502 });
  }
}
