import type { MalContentRating, MediaItem, MediaType } from "@/types/media";

const SHIKIMORI_GRAPHQL_ENDPOINT = "https://shikimori.one/api/graphql";
const VALID_SCORE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const UNRATED_SCORE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_CACHE_ENTRIES = 2500;
const CHUNK_SIZE = 50;
const FETCH_TIMEOUT_MS = 3500;

const VALID_MAL_RATINGS = new Set<MalContentRating>([
  "g",
  "pg",
  "pg_13",
  "r",
  "r_plus",
  "rx",
]);
const SENSITIVE_MAL_GENRES = new Set(["hentai", "erotica", "ecchi"]);

export interface MalCommunityScore {
  malId: number;
  type: MediaType;
  score: number | null;
  rating?: MalContentRating | null;
  sensitiveGenres?: string[];
}

interface CachedScoreRecord {
  value: MalCommunityScore | null;
  expiresAt: number;
}

const g = globalThis as unknown as {
  __shioriMalMetaCacheV2?: Map<string, CachedScoreRecord>;
  __shioriMalMetaInFlightV2?: Map<string, Promise<Map<string, MalCommunityScore>>>;
};

function getCache(): Map<string, CachedScoreRecord> {
  if (!g.__shioriMalMetaCacheV2) {
    g.__shioriMalMetaCacheV2 = new Map();
  }
  return g.__shioriMalMetaCacheV2;
}

function getInFlight(): Map<string, Promise<Map<string, MalCommunityScore>>> {
  if (!g.__shioriMalMetaInFlightV2) {
    g.__shioriMalMetaInFlightV2 = new Map();
  }
  return g.__shioriMalMetaInFlightV2;
}

function normalizeMalRating(raw: unknown): MalContentRating | null {
  if (typeof raw !== "string") return null;
  const lower = raw.trim().toLowerCase() as MalContentRating;
  return VALID_MAL_RATINGS.has(lower) ? lower : null;
}

function extractSensitiveMalGenres(rawGenres: unknown): string[] | undefined {
  if (!Array.isArray(rawGenres)) return undefined;
  const out: string[] = [];
  for (const gItem of rawGenres) {
    const name = typeof (gItem as { name?: unknown })?.name === "string"
      ? (gItem as { name: string }).name.trim()
      : "";
    if (!name) continue;
    if (SENSITIVE_MAL_GENRES.has(name.toLowerCase()) && !out.includes(name)) {
      out.push(name);
    }
  }
  return out.length > 0 ? out : undefined;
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
  | "type"
  | "idMal"
  | "averageScore"
  | "scoreSource"
  | "malScore"
  | "anilistScore"
  | "malRating"
  | "malSensitiveGenres"
>;

/**
 * Pure helper: overlays objective MyAnimeList community scores (0-10, 2 decimals)
 * and real content rating metadata (`r_plus`, `rx`, `pg_13`, `r`, `Erotica`, `Ecchi`, `Hentai`)
 * onto media items while preserving the original AniList score for side-by-side display.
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
      if (hit) {
        const hasValidScore =
          typeof hit.score === "number" &&
          Number.isFinite(hit.score) &&
          hit.score >= 1 &&
          hit.score <= 10;
        const malRatingPatch = hit.rating ? { malRating: hit.rating } : {};
        const malGenresPatch =
          hit.sensitiveGenres && hit.sensitiveGenres.length > 0
            ? { malSensitiveGenres: hit.sensitiveGenres }
            : {};

        if (hasValidScore) {
          const malScore = Math.round((hit.score as number) * 100) / 100;
          const averageScore = Math.round(malScore * 100) / 10; // 0-100 scale compatible with formatScore/filters
          return {
            ...item,
            idMal: malId,
            anilistScore,
            malScore,
            averageScore,
            scoreSource: "MAL" as const,
            ...malRatingPatch,
            ...malGenresPatch,
          };
        }

        return {
          ...item,
          idMal: malId,
          anilistScore,
          malScore: null,
          scoreSource: anilistScore !== null ? ("ANILIST" as const) : undefined,
          ...malRatingPatch,
          ...malGenresPatch,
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
          `a${idx}: animes(ids: "${chunk.join(",")}", limit: ${chunk.length}) { malId score rating genres { name } }`
        );
        chunk.forEach((id) => queriedKeys.push(makeMalScoreKey("ANIME", id)));
      });

      mangaChunks.forEach((chunk, idx) => {
        fields.push(
          `m${idx}: mangas(ids: "${chunk.join(",")}", limit: ${chunk.length}) { malId score genres { name } }`
        );
        chunk.forEach((id) => queriedKeys.push(makeMalScoreKey("MANGA", id)));
      });

      try {
        if (typeof window !== "undefined") {
          const res = await fetch("/api/mal-scores", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ keys: queriedKeys }),
            signal: AbortSignal.timeout(FETCH_TIMEOUT_MS * 2),
          });
          if (!res.ok) return fetched;
          for (const entry of (await res.json()).scores as MalCommunityScore[]) {
            const key = makeMalScoreKey(entry.type, entry.malId);
            fetched.set(key, entry);
            setCachedScore(key, entry);
          }
          return fetched;
        }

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
            const rec = row as {
              malId?: unknown;
              score?: unknown;
              rating?: unknown;
              genres?: unknown;
            };
            const malId = Number(rec?.malId);
            const rawScore = Number(rec?.score);
            if (!Number.isInteger(malId) || malId <= 0) continue;
            const key = makeMalScoreKey(type, malId);
            foundKeys.add(key);

            const rating = type === "ANIME" ? normalizeMalRating(rec?.rating) : null;
            const sensitiveGenres = extractSensitiveMalGenres(rec?.genres);
            const hasValidScore = Number.isFinite(rawScore) && rawScore >= 1 && rawScore <= 10;

            if (hasValidScore || rating || sensitiveGenres) {
              const entry: MalCommunityScore = {
                malId,
                type,
                score: hasValidScore ? Math.round(rawScore * 100) / 100 : null,
                ...(rating ? { rating } : {}),
                ...(sensitiveGenres ? { sensitiveGenres } : {}),
              };
              fetched.set(key, entry);
              setCachedScore(key, entry, writeTime);
            } else {
              // Unrated / upcoming entry (score === 0) without rating metadata: cache negative result for 30 min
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

  // One batch reads at most 150 titles
  const maps = await Promise.all(chunkArray(targets, 100).map(fetchMalScoresBatch));
  return applyMalScoresToMedia(items, new Map(maps.flatMap((map) => [...map])));
}
