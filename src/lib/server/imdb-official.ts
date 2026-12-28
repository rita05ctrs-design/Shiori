import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { Readable } from "node:stream";
import type { ReadableStream as WebReadableStream } from "node:stream/web";

const IMDB_ID_RE = /^tt\d{5,12}$/i;
function normalizeImdbId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return IMDB_ID_RE.test(trimmed) ? trimmed.toLowerCase() : null;
}

export interface OfficialImdbEpisodeRating {
  imdbEpisodeId: string;
  season: number;
  episode: number;
  rating: number | null;
  votes: number | null;
}

export interface OfficialImdbShowData {
  imdbId: string;
  showRating: number | null;
  showVotes: number | null;
  episodes: OfficialImdbEpisodeRating[];
  datasetLastModified: string | null;
  fetchedAt: string;
}

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours (IMDb publishes datasets daily)
const MAX_MEM_ENTRIES = 250;
const IMDB_EPISODES_URL = "https://datasets.imdbws.com/title.episode.tsv.gz";
const IMDB_RATINGS_URL = "https://datasets.imdbws.com/title.ratings.tsv.gz";

interface CacheRecord {
  data: OfficialImdbShowData;
  expiresAt: number;
}

const g = globalThis as unknown as {
  __shioriImdbOfficialCache?: Map<string, CacheRecord>;
  __shioriImdbOfficialInFlight?: Map<string, Promise<OfficialImdbShowData | null>>;
};

function getMemCache(): Map<string, CacheRecord> {
  if (!g.__shioriImdbOfficialCache) {
    g.__shioriImdbOfficialCache = new Map();
  }
  return g.__shioriImdbOfficialCache;
}

function getInFlightMap(): Map<string, Promise<OfficialImdbShowData | null>> {
  if (!g.__shioriImdbOfficialInFlight) {
    g.__shioriImdbOfficialInFlight = new Map();
  }
  return g.__shioriImdbOfficialInFlight;
}

function getDiskCachePath(imdbId: string): string {
  const baseDir =
    process.env.VERCEL === "1"
      ? path.join(os.tmpdir(), "shiori-imdb-cache")
      : path.join(process.cwd(), ".shiori-data", "imdb-cache");
  return path.join(baseDir, `${imdbId}.json`);
}

function readDiskCache(imdbId: string): OfficialImdbShowData | null {
  try {
    const filePath = getDiskCachePath(imdbId);
    if (!fs.existsSync(filePath)) return null;
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as CacheRecord;
    if (!parsed?.data || typeof parsed.expiresAt !== "number") return null;
    if (parsed.expiresAt <= Date.now()) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function writeDiskCache(imdbId: string, record: CacheRecord): void {
  try {
    const filePath = getDiskCachePath(imdbId);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(record), "utf8");
  } catch {
    // Non-fatal on read-only filesystems
  }
}

function setCaches(imdbId: string, data: OfficialImdbShowData): void {
  const mem = getMemCache();
  if (mem.size >= MAX_MEM_ENTRIES) {
    const oldest = mem.keys().next().value;
    if (oldest) mem.delete(oldest);
  }
  const record: CacheRecord = {
    data,
    expiresAt: Date.now() + CACHE_TTL_MS,
  };
  mem.set(imdbId, record);
  writeDiskCache(imdbId, record);
}

function roundRating(val: number): number | null {
  if (!Number.isFinite(val) || val <= 0 || val > 10) return null;
  return Math.round(val * 10) / 10;
}

function cleanVotes(val: number): number | null {
  if (!Number.isFinite(val) || val <= 0) return null;
  return Math.round(val);
}

/**
 * Pure parser helper: extracts matching episode rows for a target parent IMDb ID
 * from a decompressed TSV chunk (exported for unit tests).
 */
export function extractImdbEpisodesFromChunk(
  chunk: Buffer,
  parentId: string
): Array<{ imdbEpisodeId: string; season: number; episode: number }> {
  const needle = Buffer.from(`\t${parentId}\t`, "utf8");
  const found: Array<{ imdbEpisodeId: string; season: number; episode: number }> = [];
  let pos = 0;

  while ((pos = chunk.indexOf(needle, pos)) !== -1) {
    const lineStart = chunk.lastIndexOf(10, pos) + 1;
    let lineEnd = chunk.indexOf(10, pos);
    if (lineEnd === -1) lineEnd = chunk.length;

    const line = chunk.subarray(lineStart, lineEnd).toString("utf8").trim();
    const parts = line.split("\t");
    if (parts.length >= 4 && parts[1] === parentId) {
      const epId = normalizeImdbId(parts[0]);
      const season = parts[2] === "\\N" ? NaN : Number(parts[2]);
      const episode = parts[3] === "\\N" ? NaN : Number(parts[3]);
      if (
        epId &&
        Number.isInteger(season) &&
        season > 0 &&
        Number.isInteger(episode) &&
        episode > 0
      ) {
        found.push({ imdbEpisodeId: epId, season, episode });
      }
    }
    pos = lineEnd + 1;
  }

  return found;
}

/**
 * Streams IMDb's official first-party public TSV.GZ datasets (`datasets.imdbws.com`)
 * with zero WAF, zero scraping, and minimal memory (< 5 MB RAM) to retrieve exact
 * official IMDb show & per-episode ratings, vote counts, and individual `tt...` IDs.
 */
async function fetchOfficialImdbShowUncached(
  imdbId: string,
  includeEpisodes: boolean
): Promise<OfficialImdbShowData | null> {
  const episodeMetaById = new Map<string, { season: number; episode: number }>();
  let datasetLastModified: string | null = null;

  // Step 1: For TV series/ONA/OVA, stream title.episode.tsv.gz to collect exact episode ttIDs
  if (includeEpisodes) {
    const epRes = await fetch(IMDB_EPISODES_URL, {
      headers: { "User-Agent": "Shiori/1.0 (+https://shiori-ba4a.onrender.com)" },
      signal: AbortSignal.timeout(18_000),
      cache: "no-store",
    });
    if (!epRes.ok || !epRes.body) return null;
    datasetLastModified = epRes.headers.get("last-modified");

    const epStream = Readable.fromWeb(epRes.body as unknown as WebReadableStream).pipe(
      zlib.createGunzip()
    );

    let leftover = Buffer.alloc(0);
    for await (const rawChunk of epStream) {
      const chunkBuf = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk);
      const buf = leftover.length > 0 ? Buffer.concat([leftover, chunkBuf]) : chunkBuf;
      const lastNl = buf.lastIndexOf(10);
      const work = lastNl >= 0 ? buf.subarray(0, lastNl + 1) : Buffer.alloc(0);
      leftover = lastNl >= 0 ? Buffer.from(buf.subarray(lastNl + 1)) : buf;

      if (work.length === 0) continue;
      for (const hit of extractImdbEpisodesFromChunk(work, imdbId)) {
        episodeMetaById.set(hit.imdbEpisodeId, {
          season: hit.season,
          episode: hit.episode,
        });
      }
    }

    if (leftover.length > 0) {
      for (const hit of extractImdbEpisodesFromChunk(leftover, imdbId)) {
        episodeMetaById.set(hit.imdbEpisodeId, {
          season: hit.season,
          episode: hit.episode,
        });
      }
    }
  }

  // Step 2: Stream title.ratings.tsv.gz (~8.8 MB) to attach exact official IMDb rating & vote count
  const wantedIds = new Set<string>([imdbId, ...episodeMetaById.keys()]);
  const ratRes = await fetch(IMDB_RATINGS_URL, {
    headers: { "User-Agent": "Shiori/1.0 (+https://shiori-ba4a.onrender.com)" },
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!ratRes.ok || !ratRes.body) return null;
  if (!datasetLastModified) {
    datasetLastModified = ratRes.headers.get("last-modified");
  }

  const ratStream = Readable.fromWeb(ratRes.body as unknown as WebReadableStream).pipe(
    zlib.createGunzip()
  );

  let showRating: number | null = null;
  let showVotes: number | null = null;
  const ratingByEpId = new Map<string, { rating: number | null; votes: number | null }>();
  let rLeft = "";

  for await (const rawChunk of ratStream) {
    const chunkStr = Buffer.isBuffer(rawChunk)
      ? rawChunk.toString("utf8")
      : String(rawChunk);
    const lines = (rLeft + chunkStr).split("\n");
    rLeft = lines.pop() ?? "";

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const tab1 = line.indexOf("\t");
      if (tab1 <= 0) continue;
      const id = line.slice(0, tab1);
      if (!wantedIds.has(id)) continue;

      const tab2 = line.indexOf("\t", tab1 + 1);
      if (tab2 <= tab1) continue;
      const rating = roundRating(Number(line.slice(tab1 + 1, tab2)));
      const votes = cleanVotes(Number(line.slice(tab2 + 1).trim()));

      if (id === imdbId) {
        showRating = rating;
        showVotes = votes;
      } else {
        ratingByEpId.set(id, { rating, votes });
      }
    }
  }

  if (rLeft.length > 0) {
    const tab1 = rLeft.indexOf("\t");
    if (tab1 > 0) {
      const id = rLeft.slice(0, tab1);
      if (wantedIds.has(id)) {
        const tab2 = rLeft.indexOf("\t", tab1 + 1);
        if (tab2 > tab1) {
          const rating = roundRating(Number(rLeft.slice(tab1 + 1, tab2)));
          const votes = cleanVotes(Number(rLeft.slice(tab2 + 1).trim()));
          if (id === imdbId) {
            showRating = rating;
            showVotes = votes;
          } else {
            ratingByEpId.set(id, { rating, votes });
          }
        }
      }
    }
  }

  const episodes: OfficialImdbEpisodeRating[] = [];
  for (const [epId, meta] of episodeMetaById.entries()) {
    const stats = ratingByEpId.get(epId);
    episodes.push({
      imdbEpisodeId: epId,
      season: meta.season,
      episode: meta.episode,
      rating: stats?.rating ?? null,
      votes: stats?.votes ?? null,
    });
  }
  episodes.sort((a, b) => a.season - b.season || a.episode - b.episode);

  return {
    imdbId,
    showRating,
    showVotes,
    episodes,
    datasetLastModified,
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Fetches exact official IMDb ratings & vote counts (show + all episodes) with
 * multi-tier memory + disk caching and concurrent request deduplication.
 */
export async function getOfficialImdbRatings(
  rawImdbId: string | null,
  options?: { isMovie?: boolean; bypassCache?: boolean }
): Promise<OfficialImdbShowData | null> {
  const imdbId = normalizeImdbId(rawImdbId);
  if (!imdbId) return null;

  const includeEpisodes = !options?.isMovie;
  const cacheKey = `${imdbId}:${includeEpisodes ? "tv" : "movie"}`;

  if (!options?.bypassCache) {
    const memHit = getMemCache().get(cacheKey);
    if (memHit && memHit.expiresAt > Date.now()) {
      return memHit.data;
    }

    const diskHit = readDiskCache(cacheKey.replace(":", "_"));
    if (diskHit) {
      getMemCache().set(cacheKey, {
        data: diskHit,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });
      return diskHit;
    }
  }

  const inFlight = getInFlightMap();
  let task = inFlight.get(cacheKey);
  if (!task) {
    task = fetchOfficialImdbShowUncached(imdbId, includeEpisodes)
      .then((res) => {
        if (res) {
          setCaches(cacheKey.replace(":", "_"), res);
          getMemCache().set(cacheKey, {
            data: res,
            expiresAt: Date.now() + CACHE_TTL_MS,
          });
        }
        return res;
      })
      .catch(() => null)
      .finally(() => {
        inFlight.delete(cacheKey);
      });
    inFlight.set(cacheKey, task);
  }

  return task;
}
