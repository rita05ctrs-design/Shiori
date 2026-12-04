import { NextRequest, NextResponse } from "next/server";
import { normalizeContentLanguage } from "@/lib/i18n";
import {
  buildImdbUrls,
  normalizeImdbId,
  type AnimeEpisodeGuidePayload,
  type EpisodeGuideItem,
  type ExternalEpisodeRatingSource,
} from "@/lib/episode-ratings";
import type { ContentLanguage } from "@/types/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const MAX_CACHE_ENTRIES = 250;

interface CacheEntry {
  data: AnimeEpisodeGuidePayload;
  expiresAt: number;
}

const guideCache = new Map<string, CacheEntry>();

function cleanHtml(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const cleaned = raw
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/`+/g, "'")
    .replace(/\nSource:\s*[^\n]+$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > 0 ? cleaned : null;
}

function cleanTitle(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/`+/g, "'").replace(/\s+/g, " ").trim();
  return cleaned.length > 0 ? cleaned : null;
}

function toRating(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "" || raw === "N/A") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0 || n > 10) return null;
  return Math.round(n * 10) / 10;
}

function toVotes(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "" || raw === "N/A") return null;
  const n = Number(String(raw).replace(/,/g, "").trim());
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n);
}

async function fetchJsonSafe<T>(url: string, timeoutMs = 5500): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "Shiori/1.0 (+https://shiori-lac.vercel.app)",
      },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

interface AniZipEpisode {
  seasonNumber?: number;
  episodeNumber?: number;
  absoluteEpisodeNumber?: number;
  episode?: string | number;
  title?: Record<string, string>;
  airDate?: string;
  airdate?: string;
  runtime?: number;
  length?: number;
  overview?: string;
  summary?: string;
  image?: string;
  rating?: string | number;
}

interface AniZipResponse {
  mappings?: {
    imdb_id?: string | null;
    mal_id?: number | null;
    themoviedb_id?: string | number | null;
    thetvdb_id?: number | null;
  };
  episodes?: Record<string, AniZipEpisode>;
}

interface CinemetaResponse {
  meta?: {
    imdb_id?: string;
    imdbRating?: string | number;
    videos?: Array<{
      name?: string;
      season?: number;
      number?: number;
      episode?: number;
      overview?: string;
      description?: string;
      firstAired?: string;
      released?: string;
      thumbnail?: string;
    }>;
  };
}

interface TvMazeShow {
  id?: number;
  rating?: { average?: number | null };
}

interface TvMazeEpisode {
  season?: number;
  number?: number;
  name?: string;
  airdate?: string;
  runtime?: number;
  rating?: { average?: number | null };
  summary?: string;
  image?: { original?: string; medium?: string };
}

interface OmdbSeasonResponse {
  Response?: string;
  Episodes?: Array<{
    Episode?: string;
    Title?: string;
    Released?: string;
    imdbRating?: string;
    imdbID?: string;
  }>;
}

interface OmdbTitleResponse {
  Response?: string;
  imdbRating?: string;
  imdbVotes?: string;
}

function pickLocalizedTitle(
  ep: AniZipEpisode,
  lang: ContentLanguage,
  fallbackNum: number
): {
  title: string;
  titleEn: string | null;
  titleFr: string | null;
  titleJa: string | null;
} {
  const t = ep.title ?? {};
  const titleFr = cleanTitle(t.fr);
  const titleEn = cleanTitle(t.en);
  const titleJa = cleanTitle(t.ja);
  const titleDe = cleanTitle(t.de);
  const titleEs = cleanTitle(t.es);
  const titleIt = cleanTitle(t.it);
  const titlePt = cleanTitle(t.pt);
  const titleRomaji = cleanTitle(t["x-jat"]);

  let chosen: string | null = null;
  if (lang === "fr") chosen = titleFr ?? titleEn ?? titleRomaji ?? titleJa;
  else if (lang === "ja") chosen = titleJa ?? titleEn ?? titleRomaji;
  else if (lang === "de") chosen = titleDe ?? titleEn ?? titleRomaji;
  else if (lang === "es") chosen = titleEs ?? titleEn ?? titleRomaji;
  else if (lang === "it") chosen = titleIt ?? titleEn ?? titleRomaji;
  else if (lang === "pt") chosen = titlePt ?? titleEn ?? titleRomaji;
  else chosen = titleEn ?? titleRomaji ?? titleJa;

  return {
    title: chosen ?? `Épisode ${fallbackNum}`,
    titleEn,
    titleFr,
    titleJa,
  };
}

async function resolveImdbIdFallback(
  mediaId: number,
  title: string,
  romaji: string
): Promise<{ imdbId: string | null; seasonHint: number | null }> {
  // 1) ARM AniList -> IMDb + Season mapping
  const arm = await fetchJsonSafe<{
    imdb?: string | null;
    "themoviedb-season"?: number | null;
    "thetvdb-season"?: number | null;
  }>(`https://arm.haglund.dev/api/v2/ids?source=anilist&id=${mediaId}`, 4000);

  const armImdb = normalizeImdbId(arm?.imdb);
  const armSeason =
    typeof arm?.["themoviedb-season"] === "number" && arm["themoviedb-season"] > 0
      ? arm["themoviedb-season"]
      : typeof arm?.["thetvdb-season"] === "number" && arm["thetvdb-season"] > 0
        ? arm["thetvdb-season"]
        : null;

  if (armImdb) {
    return { imdbId: armImdb, seasonHint: armSeason };
  }

  // 2) IMDb official public suggestion JSON API
  const cleanQ = (title || romaji)
    .replace(/\s*[:\-–—]\s*(?:season|part|cour|final).*$/i, "")
    .replace(/\s+(?:season\s*\d+|\d+(?:st|nd|rd|th)\s+season|ii|iii|iv)$/i, "")
    .trim();
  const slug = cleanQ
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

  if (slug.length >= 2) {
    const firstChar = slug[0];
    const sug = await fetchJsonSafe<{
      d?: Array<{ id?: string; qid?: string }>;
    }>(
      `https://v3.sg.media-imdb.com/suggestion/${encodeURIComponent(firstChar)}/${encodeURIComponent(slug.slice(0, 40))}.json`,
      4000
    );
    const match = (sug?.d ?? []).find(
      (item) =>
        normalizeImdbId(item.id) !== null &&
        (!item.qid ||
          ["tvSeries", "tvMiniSeries", "movie", "tvMovie", "tvSpecial"].includes(item.qid))
    );
    const sugImdb = normalizeImdbId(match?.id);
    if (sugImdb) {
      return { imdbId: sugImdb, seasonHint: armSeason };
    }
  }

  return { imdbId: null, seasonHint: armSeason };
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const mediaId = Number(searchParams.get("mediaId"));
  const title = (searchParams.get("title") ?? "").trim().slice(0, 160);
  const romaji = (searchParams.get("romaji") ?? "").trim().slice(0, 160);
  const format = (searchParams.get("format") ?? "TV").trim().toUpperCase();
  const lang = normalizeContentLanguage(searchParams.get("lang"));

  if (!Number.isInteger(mediaId) || mediaId <= 0) {
    return NextResponse.json({ error: "mediaId invalide." }, { status: 400 });
  }

  const cacheKey = `epguide:v1:${mediaId}:${lang}`;
  const cached = guideCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(cached.data, {
      headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600" },
    });
  }

  // 1) Primary AniList-aligned episode catalog via ani.zip
  const aniZip = await fetchJsonSafe<AniZipResponse>(
    `https://api.ani.zip/mappings?anilist_id=${mediaId}`,
    6000
  );

  let imdbId = normalizeImdbId(aniZip?.mappings?.imdb_id);
  let seasonHint: number | null = null;

  if (!imdbId) {
    const fb = await resolveImdbIdFallback(mediaId, title, romaji);
    imdbId = fb.imdbId;
    seasonHint = fb.seasonHint;
  }

  // Extract regular numbered episodes from ani.zip (exclude specials S1/OP1/C1)
  const rawAniZipEps: Array<{ epNum: number; raw: AniZipEpisode }> = [];
  if (aniZip?.episodes && typeof aniZip.episodes === "object") {
    for (const [key, ep] of Object.entries(aniZip.episodes)) {
      if (!/^\d+$/.test(key)) continue;
      const num = Number(key);
      if (!Number.isInteger(num) || num <= 0) continue;
      rawAniZipEps.push({ epNum: num, raw: ep });
    }
    rawAniZipEps.sort((a, b) => a.epNum - b.epNum);
  }

  const detectedSeason =
    rawAniZipEps.find((x) => typeof x.raw.seasonNumber === "number" && x.raw.seasonNumber > 0)
      ?.raw.seasonNumber ??
    seasonHint ??
    1;

  // 2) Parallel IMDb rating + episode ratings enrichment (Cinemeta + TVMaze + optional OMDb)
  const isMovie = format === "MOVIE";
  const omdbKey = process.env.OMDB_API_KEY?.trim() || "";

  const [cinemeta, tvmazeShow, omdbTitle, omdbSeason] = imdbId
    ? await Promise.all([
        fetchJsonSafe<CinemetaResponse>(
          `https://v3-cinemeta.strem.io/meta/${isMovie ? "movie" : "series"}/${imdbId}.json`,
          4500
        ),
        !isMovie
          ? fetchJsonSafe<TvMazeShow>(
              `https://api.tvmaze.com/lookup/shows?imdb=${imdbId}`,
              4500
            )
          : Promise.resolve(null),
        omdbKey
          ? fetchJsonSafe<OmdbTitleResponse>(
              `https://www.omdbapi.com/?i=${imdbId}&apikey=${encodeURIComponent(omdbKey)}`,
              4000
            )
          : Promise.resolve(null),
        omdbKey && !isMovie && detectedSeason > 0
          ? fetchJsonSafe<OmdbSeasonResponse>(
              `https://www.omdbapi.com/?i=${imdbId}&Season=${detectedSeason}&apikey=${encodeURIComponent(omdbKey)}`,
              4500
            )
          : Promise.resolve(null),
      ])
    : [null, null, null, null];

  const tvmazeEpisodes =
    tvmazeShow?.id && !isMovie
      ? (await fetchJsonSafe<TvMazeEpisode[]>(
          `https://api.tvmaze.com/shows/${tvmazeShow.id}/episodes`,
          5000
        )) ?? []
      : [];

  // Index TVMaze episodes by (season:number), airdate, and sequential order (handles One Piece year-seasons!)
  const tvBySeasonEp = new Map<string, TvMazeEpisode>();
  const tvByAirdate = new Map<string, TvMazeEpisode>();
  const tvOrdered = tvmazeEpisodes.filter((e) => typeof e.number === "number" && e.number > 0);
  for (const ep of tvOrdered) {
    if (ep.season && ep.number) {
      tvBySeasonEp.set(`${ep.season}:${ep.number}`, ep);
    }
    if (ep.airdate) {
      tvByAirdate.set(ep.airdate, ep);
    }
  }

  // Index Cinemeta videos by (season:number)
  const cmVideos = (cinemeta?.meta?.videos ?? []).filter(
    (v) => typeof v.season === "number" && v.season > 0 && (v.number || v.episode)
  );
  const cmBySeasonEp = new Map<string, (typeof cmVideos)[number]>();
  for (const v of cmVideos) {
    const epN = v.number ?? v.episode;
    if (v.season && epN) {
      cmBySeasonEp.set(`${v.season}:${epN}`, v);
    }
  }

  // Index optional OMDb IMDb season episodes by episode number
  const omdbByEp = new Map<
    number,
    { rating: number | null; imdbId: string | null; title: string | null; released: string | null }
  >();
  if (omdbSeason?.Response === "True" && Array.isArray(omdbSeason.Episodes)) {
    for (const oe of omdbSeason.Episodes) {
      const n = Number(oe.Episode);
      if (!Number.isInteger(n) || n <= 0) continue;
      omdbByEp.set(n, {
        rating: toRating(oe.imdbRating),
        imdbId: normalizeImdbId(oe.imdbID),
        title: cleanTitle(oe.Title),
        released: oe.Released && oe.Released !== "N/A" ? oe.Released : null,
      });
    }
  }

  const usedSources = new Set<ExternalEpisodeRatingSource>();
  const episodes: EpisodeGuideItem[] = [];

  if (rawAniZipEps.length > 0) {
    for (const { epNum, raw } of rawAniZipEps) {
      const sNum =
        typeof raw.seasonNumber === "number" && raw.seasonNumber > 0
          ? raw.seasonNumber
          : detectedSeason;
      const sEpNum =
        typeof raw.episodeNumber === "number" && raw.episodeNumber > 0
          ? raw.episodeNumber
          : epNum;
      const absNum =
        typeof raw.absoluteEpisodeNumber === "number" && raw.absoluteEpisodeNumber > 0
          ? raw.absoluteEpisodeNumber
          : epNum;

      const airDate = raw.airDate || raw.airdate || null;
      const tvMatch =
        tvBySeasonEp.get(`${sNum}:${sEpNum}`) ??
        (airDate ? tvByAirdate.get(airDate) : undefined) ??
        (rawAniZipEps.length > 60 && tvOrdered[absNum - 1] ? tvOrdered[absNum - 1] : undefined);
      const cmMatch = cmBySeasonEp.get(`${sNum}:${sEpNum}`);
      const omdbMatch = sNum === detectedSeason ? omdbByEp.get(sEpNum) : undefined;

      const localized = pickLocalizedTitle(raw, lang, epNum);
      const overview =
        cleanHtml(raw.overview) ??
        cleanHtml(raw.summary) ??
        cleanHtml(cmMatch?.overview ?? cmMatch?.description) ??
        cleanHtml(tvMatch?.summary);

      const thumbnail =
        raw.image ||
        cmMatch?.thumbnail ||
        tvMatch?.image?.original ||
        tvMatch?.image?.medium ||
        null;

      const runtime =
        typeof raw.runtime === "number" && raw.runtime > 0
          ? raw.runtime
          : typeof raw.length === "number" && raw.length > 0
            ? raw.length
            : typeof tvMatch?.runtime === "number" && tvMatch.runtime > 0
              ? tvMatch.runtime
              : null;

      // Priority: exact IMDb (OMDb) -> TVMaze (/10) -> AniDB (ani.zip)
      let externalRating: number | null = null;
      let externalRatingSource: ExternalEpisodeRatingSource | null = null;
      if (omdbMatch?.rating !== null && omdbMatch?.rating !== undefined) {
        externalRating = omdbMatch.rating;
        externalRatingSource = "imdb";
      } else if (toRating(tvMatch?.rating?.average) !== null) {
        externalRating = toRating(tvMatch?.rating?.average);
        externalRatingSource = "tvmaze";
      } else if (toRating(raw.rating) !== null) {
        externalRating = toRating(raw.rating);
        externalRatingSource = "anidb";
      }
      if (externalRatingSource) usedSources.add(externalRatingSource);

      const urls = buildImdbUrls(imdbId, sNum, omdbMatch?.imdbId ?? null);

      episodes.push({
        number: epNum,
        seasonNumber: sNum,
        seasonEpisodeNumber: sEpNum,
        absoluteNumber: absNum,
        title: localized.title,
        titleEn: localized.titleEn ?? cleanTitle(cmMatch?.name) ?? cleanTitle(tvMatch?.name),
        titleFr: localized.titleFr,
        titleJa: localized.titleJa,
        overview,
        airDate,
        runtime,
        thumbnail,
        externalRating,
        externalRatingSource,
        externalVotes: null,
        imdbEpisodeId: omdbMatch?.imdbId ?? null,
        imdbEpisodeUrl: urls.imdbEpisodeUrl,
      });
    }
  } else if (cmVideos.length > 0 && !isMovie) {
    // Fallback when ani.zip has no episode map yet: use Cinemeta + TVMaze for detectedSeason
    const seasonEps = cmVideos
      .filter((v) => v.season === detectedSeason)
      .sort((a, b) => (a.number ?? a.episode ?? 0) - (b.number ?? b.episode ?? 0));

    for (const v of seasonEps) {
      const epNum = Number(v.number ?? v.episode ?? 0);
      if (!epNum) continue;
      const tvMatch = tvBySeasonEp.get(`${detectedSeason}:${epNum}`);
      const omdbMatch = omdbByEp.get(epNum);

      let externalRating: number | null = null;
      let externalRatingSource: ExternalEpisodeRatingSource | null = null;
      if (omdbMatch?.rating !== null && omdbMatch?.rating !== undefined) {
        externalRating = omdbMatch.rating;
        externalRatingSource = "imdb";
      } else if (toRating(tvMatch?.rating?.average) !== null) {
        externalRating = toRating(tvMatch?.rating?.average);
        externalRatingSource = "tvmaze";
      }
      if (externalRatingSource) usedSources.add(externalRatingSource);

      const urls = buildImdbUrls(imdbId, detectedSeason, omdbMatch?.imdbId ?? null);

      episodes.push({
        number: epNum,
        seasonNumber: detectedSeason,
        seasonEpisodeNumber: epNum,
        absoluteNumber: epNum,
        title: cleanTitle(v.name) ?? cleanTitle(tvMatch?.name) ?? `Épisode ${epNum}`,
        titleEn: cleanTitle(v.name) ?? cleanTitle(tvMatch?.name),
        titleFr: null,
        titleJa: null,
        overview: cleanHtml(v.overview ?? v.description) ?? cleanHtml(tvMatch?.summary),
        airDate: (v.firstAired ?? v.released ?? tvMatch?.airdate ?? null)?.slice(0, 10) ?? null,
        runtime: tvMatch?.runtime ?? null,
        thumbnail: v.thumbnail ?? tvMatch?.image?.original ?? null,
        externalRating,
        externalRatingSource,
        externalVotes: null,
        imdbEpisodeId: omdbMatch?.imdbId ?? null,
        imdbEpisodeUrl: urls.imdbEpisodeUrl,
      });
    }
  }

  const showUrls = buildImdbUrls(imdbId, detectedSeason, null);
  const imdbRating =
    toRating(omdbTitle?.imdbRating) ??
    toRating(cinemeta?.meta?.imdbRating) ??
    toRating(tvmazeShow?.rating?.average);
  const imdbVotes = toVotes(omdbTitle?.imdbVotes);

  const ratingSource: AnimeEpisodeGuidePayload["ratingSource"] =
    usedSources.size === 0
      ? null
      : usedSources.size === 1
        ? Array.from(usedSources)[0]
        : "mixed";

  const payload: AnimeEpisodeGuidePayload = {
    mediaId,
    imdbId,
    imdbUrl: showUrls.imdbUrl,
    imdbSeasonUrl: showUrls.imdbSeasonUrl,
    imdbRating,
    imdbVotes,
    seasonNumber: detectedSeason,
    totalEpisodes: episodes.length,
    ratingSource,
    episodes,
  };

  if (guideCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = guideCache.keys().next().value;
    if (oldest) guideCache.delete(oldest);
  }
  guideCache.set(cacheKey, {
    data: payload,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });

  return NextResponse.json(payload, {
    headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600" },
  });
}
