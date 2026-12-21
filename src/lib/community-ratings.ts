import type { MediaItem, MediaType } from "@/types/media";

const SHIKIMORI_GRAPHQL_ENDPOINT = "https://shikimori.one/api/graphql";
const VALID_SCORE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const UNRATED_SCORE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_CACHE_ENTRIES = 2500;
const CHUNK_SIZE = 50;
const FETCH_TIMEOUT_MS = 3500;

export interface MalCommunityScore {
  malId: number;
  type: MediaType;
  score: number;
}

interface CachedScoreRecord {
  value: MalCommunityScore | null;
  expiresAt: number;
}

const g = globalThis as unknown as {
  __shioriMalScoreCache?: Map<string, CachedScoreRecord>;
  __shioriMalScoreInFlight?: Map<string, Promise<Map<string, MalCommunityScore>>>;
};

function getCache(): Map<string, CachedScoreRecord> {
  if (!g.__shioriMalScoreCache) {
    g.__shioriMalScoreCache = new Map();
  }
  return g.__shioriMalScoreCache;
}

function getInFlight(): Map<string, Promise<Map<string, MalCommunityScore>>> {
  if (!g.__shioriMalScoreInFlight) {
    g.__shioriMalScoreInFlight = new Map();
  }
  return g.__shioriMalScoreInFlight;
}

function setCachedScore(key: string, value: MalCommunityScore | null, now = Date.now()): void {
  const cache = getCache();
  if (cache.has(key)) {
    cache.delete(key);
  } else if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, {
    value,
    expiresAt: now + (value ? VALID_SCORE_TTL_MS : UNRATED_SCORE_TTL_MS),
  });
}

/**
 * Builds a namespace-safe key separating Anime and Manga MyAnimeList IDs
 * (MAL ID 1 in Anime != MAL ID 1 in Manga).
 */
export function makeMalScoreKey(type: MediaType, malId: number): string {
  return `${type === "MANGA" ? "MANGA" : "ANIME"}:${Math.trunc(malId)}`;
}

/**
 * Builds a safe public MyAnimeList URL for an Anime or Manga entry.
 */
export function buildMyAnimeListUrl(
  type: MediaType,
  malId: number | null | undefined
): string | null {
  if (typeof malId !== "number" || !Number.isInteger(malId) || malId <= 0) {
    return null;
  }
  const segment = type === "MANGA" ? "manga" : "anime";
  return `https://myanimelist.net/${segment}/${malId}`;
}

export type ScoreEnrichableMedia = Pick<
  MediaItem,
  "type" | "idMal" | "averageScore" | "scoreSource" | "malScore" | "anilistScore"
>;

/**
 * Pure helper: overlays objective MyAnimeList community scores (0-10, 2 decimals)
 * onto media items while preserving the original AniList score for side-by-side display.
 * Unrated (0) or missing MAL entries safely retain the AniList fallback score.
 */
export function applyMalScoresToMedia<T extends ScoreEnrichableMedia>(
  items: readonly T[],
  malScoreMap: ReadonlyMap<string, MalCommunityScore>
): T[] {
  return items.map((item) => {
    const anilistScore = item.anilistScore ?? item.averageScore ?? null;
    const malId =
      typeof item.idMal === "number" && Number.isInteger(item.idMal) && item.idMal > 0
        ? item.idMal
        : null;

    if (malId !== null) {
      const hit = malScoreMap.get(makeMalScoreKey(item.type, malId));
      if (hit && Number.isFinite(hit.score) && hit.score >= 1 && hit.score <= 10) {
        const malScore = Math.round(hit.score * 100) / 100;
        const averageScore = Math.round(malScore * 100) / 10; // 0-100 scale compatible with formatScore/filters
        return {
          ...item,
          idMal: malId,
          anilistScore,
          malScore,
          averageScore,
          scoreSource: "MAL" as const,
        };
      }
    }

    return {
      ...item,
      idMal: malId,
      anilistScore,
      malScore: null,
      scoreSource: anilistScore !== null ? ("ANILIST" as const) : undefined,
    };
  });
}

function chunkArray<T>(arr: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

/**
 * Fetches objective MyAnimeList community scores in a single batched GraphQL call
 * via Shikimori (mirrors live MAL ratings across anime & manga in ~150ms).
 * Completely non-fatal: returns cached/partial scores on timeout or upstream error.
 */
export async function fetchMalScoresBatch(
  targets: readonly { type: MediaType; idMal: number }[]
): Promise<Map<string, MalCommunityScore>> {
  const result = new Map<string, MalCommunityScore>();
  if (targets.length === 0) return result;

  const now = Date.now();
  const cache = getCache();
  const missingAnimeIds = new Set<number>();
  const missingMangaIds = new Set<number>();

  for (const target of targets) {
    const idMal = Number(target.idMal);
    if (!Number.isInteger(idMal) || idMal <= 0) continue;
    const type: MediaType = target.type === "MANGA" ? "MANGA" : "ANIME";
    const key = makeMalScoreKey(type, idMal);

    const cached = cache.get(key);
    if (cached && cached.expiresAt > now) {
      if (cached.value) result.set(key, cached.value);
      continue;
    }

    if (type === "MANGA") missingMangaIds.add(idMal);
    else missingAnimeIds.add(idMal);
  }

  const animeChunks = chunkArray(Array.from(missingAnimeIds).sort((a, b) => a - b), CHUNK_SIZE).slice(0, 3);
  const mangaChunks = chunkArray(Array.from(missingMangaIds).sort((a, b) => a - b), CHUNK_SIZE).slice(0, 2);

  if (animeChunks.length === 0 && mangaChunks.length === 0) {
    return result;
  }

  const batchKey = [
    ...animeChunks.map((c) => `a:${c.join(",")}`),
    ...mangaChunks.map((c) => `m:${c.join(",")}`),
  ].join("|");

  const inFlight = getInFlight();
  let fetchPromise = inFlight.get(batchKey);

  if (!fetchPromise) {
    fetchPromise = (async () => {
      const fetched = new Map<string, MalCommunityScore>();
      const fields: string[] = [];
      const queriedKeys: string[] = [];

      animeChunks.forEach((chunk, idx) => {
        fields.push(
          `a${idx}: animes(ids: "${chunk.join(",")}", limit: ${chunk.length}) { malId score }`
        );
        chunk.forEach((id) => queriedKeys.push(makeMalScoreKey("ANIME", id)));
      });

      mangaChunks.forEach((chunk, idx) => {
        fields.push(
          `m${idx}: mangas(ids: "${chunk.join(",")}", limit: ${chunk.length}) { malId score }`
        );
        chunk.forEach((id) => queriedKeys.push(makeMalScoreKey("MANGA", id)));
      });

      try {
        const res = await fetch(SHIKIMORI_GRAPHQL_ENDPOINT, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            "User-Agent": "ShioriApp/1.0",
          },
          body: JSON.stringify({ query: `{ ${fields.join(" ")} }` }),
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
          cache: "no-store",
        });

        if (!res.ok) {
          return fetched;
        }

        const json = await res.json().catch(() => null);
        const data = json?.data;
        if (!data || typeof data !== "object") {
          return fetched;
        }

        const writeTime = Date.now();
        const foundKeys = new Set<string>();

        const ingestList = (list: unknown, type: MediaType) => {
          if (!Array.isArray(list)) return;
          for (const row of list) {
            const malId = Number((row as { malId?: unknown })?.malId);
            const rawScore = Number((row as { score?: unknown })?.score);
            if (!Number.isInteger(malId) || malId <= 0) continue;
            const key = makeMalScoreKey(type, malId);
            foundKeys.add(key);

            if (Number.isFinite(rawScore) && rawScore >= 1 && rawScore <= 10) {
              const entry: MalCommunityScore = {
                malId,
                type,
                score: Math.round(rawScore * 100) / 100,
              };
              fetched.set(key, entry);
              setCachedScore(key, entry, writeTime);
            } else {
              // Unrated / upcoming entry (score === 0): cache negative result for 30 min
              setCachedScore(key, null, writeTime);
            }
          }
        };

        animeChunks.forEach((_, idx) => ingestList(data[`a${idx}`], "ANIME"));
        mangaChunks.forEach((_, idx) => ingestList(data[`m${idx}`], "MANGA"));

        // Mark IDs omitted by upstream as unrated for 30 min so we don't repeatedly query them
        for (const key of queriedKeys) {
          if (!foundKeys.has(key)) {
            setCachedScore(key, null, writeTime);
          }
        }
      } catch {
        // Non-fatal: gracefully fall back to AniList scores
      } finally {
        inFlight.delete(batchKey);
      }

      return fetched;
    })();

    inFlight.set(batchKey, fetchPromise);
  }

  const fresh = await fetchPromise;
  for (const [k, v] of fresh.entries()) {
    result.set(k, v);
  }
  return result;
}

/**
 * Enriches a list of media items with live MyAnimeList community scores in one
 * deduplicated batch call.
 */
export async function enrichMediaWithMalScores<T extends ScoreEnrichableMedia>(
  items: readonly T[]
): Promise<T[]> {
  if (items.length === 0) return [];
  const targets: { type: MediaType; idMal: number }[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    const idMal = Number(item.idMal);
    if (!Number.isInteger(idMal) || idMal <= 0) continue;
    const type: MediaType = item.type === "MANGA" ? "MANGA" : "ANIME";
    const key = makeMalScoreKey(type, idMal);
    if (seen.has(key)) continue;
    seen.add(key);
    targets.push({ type, idMal });
  }

  if (targets.length === 0) {
    return applyMalScoresToMedia(items, new Map());
  }

  const malMap = await fetchMalScoresBatch(targets);
  return applyMalScoresToMedia(items, malMap);
}
