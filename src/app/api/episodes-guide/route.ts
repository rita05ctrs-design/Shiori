import { NextRequest, NextResponse } from "next/server";
import { normalizeContentLanguage } from "@/lib/i18n";
import {
  buildImdbUrls,
  collectEpisodeThumbnails,
  extractSeasonNumberFromTitle,
  normalizeImdbId,
  type AnimeEpisodeGuidePayload,
  type EpisodeGuideItem,
  type ExternalEpisodeRatingSource,
} from "@/lib/episode-ratings";
import {
  getOfficialImdbRatings,
  type OfficialImdbEpisodeRating,
} from "@/lib/server/imdb-official";
import type { ContentLanguage } from "@/types/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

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
        "User-Agent": "Shiori/1.0 (+https://shiori-ba4a.onrender.com)",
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
    kitsu_id?: number | null;
    themoviedb_id?: string | number | null;
    thetvdb_id?: number | null;
  };
  episodes?: Record<string, AniZipEpisode>;
}

interface KitsuEpisodesResponse {
  data?: Array<{
    attributes?: {
      number?: number | null;
      relativeNumber?: number | null;
      thumbnail?: {
        original?: string | null;
        large?: string | null;
        medium?: string | null;
      } | null;
    };
  }>;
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
}

interface TvMazeEpisode {
  season?: number;
  number?: number;
  name?: string;
  airdate?: string;
  runtime?: number;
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

  const cacheKey = `epguide:v3:${mediaId}:${lang}`;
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

  const titleSeason = extractSeasonNumberFromTitle(title, romaji);
  const detectedSeason =
    rawAniZipEps.find((x) => typeof x.raw.seasonNumber === "number" && x.raw.seasonNumber > 0)
      ?.raw.seasonNumber ??
    titleSeason ??
    seasonHint ??
    1;

  // 2) Parallel official IMDb ratings (datasets.imdbws.com) + metadata enrichment (TVMaze / Cinemeta / Kitsu / optional OMDb)
  // NOTE: TVMaze, Cinemeta & Kitsu are used strictly for titles, thumbnails, air dates, runtime & synopses.
  // Per-episode ratings come EXCLUSIVELY from official IMDb data (never TVMaze or AniDB substitutions).
  const isMovie = format === "MOVIE";
  const omdbKey = process.env.OMDB_API_KEY?.trim() || "";
  const kitsuId =
    typeof aniZip?.mappings?.kitsu_id === "number" && aniZip.mappings.kitsu_id > 0
      ? aniZip.mappings.kitsu_id
      : null;
  const needsKitsuThumbnails =
    !isMovie &&
    kitsuId !== null &&
    (rawAniZipEps.length === 0 || rawAniZipEps.some((x) => !x.raw.image));

  const cleanSearchTitle = (title || romaji)
    .replace(/\s*[:\-–—]\s*(?:season|part|cour|final).*$/i, "")
    .replace(/\s+(?:season\s*\d+|\d+(?:st|nd|rd|th)\s+season|ii|iii|iv)$/i, "")
    .trim();

  const [officialImdb, cinemeta, tvmazeByImdb, kitsuEpsRes, omdbTitle, omdbSeason] =
    await Promise.all([
      imdbId ? getOfficialImdbRatings(imdbId, { isMovie }) : Promise.resolve(null),
      imdbId
        ? fetchJsonSafe<CinemetaResponse>(
            `https://v3-cinemeta.strem.io/meta/${isMovie ? "movie" : "series"}/${imdbId}.json`,
            4500
          )
        : Promise.resolve(null),
      imdbId && !isMovie
        ? fetchJsonSafe<TvMazeShow>(
            `https://api.tvmaze.com/lookup/shows?imdb=${imdbId}`,
            4500
          )
        : Promise.resolve(null),
      needsKitsuThumbnails && kitsuId
        ? fetchJsonSafe<KitsuEpisodesResponse>(
            `https://kitsu.io/api/edge/anime/${kitsuId}/episodes?page[limit]=20&page[offset]=0`,
            4000
          )
        : Promise.resolve(null),
      imdbId && omdbKey
        ? fetchJsonSafe<OmdbTitleResponse>(
            `https://www.omdbapi.com/?i=${imdbId}&apikey=${encodeURIComponent(omdbKey)}`,
            4000
          )
        : Promise.resolve(null),
      imdbId && omdbKey && !isMovie && detectedSeason > 0
        ? fetchJsonSafe<OmdbSeasonResponse>(
            `https://www.omdbapi.com/?i=${imdbId}&Season=${detectedSeason}&apikey=${encodeURIComponent(omdbKey)}`,
            4500
          )
        : Promise.resolve(null),
    ]);

  // Fallback TVMaze search by show title when IMDb lookup didn't match on TVMaze
  const tvmazeShow =
    tvmazeByImdb ??
    (!isMovie && cleanSearchTitle.length >= 2
      ? await fetchJsonSafe<TvMazeShow>(
          `https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(cleanSearchTitle)}`,
          3500
        )
      : null);

  // Index Kitsu episode thumbnails by episode number (200 OK on media.kitsu.app)
  const kitsuThumbByEp = new Map<number, string>();
  for (const item of kitsuEpsRes?.data ?? []) {
    const attrs = item.attributes;
    const epN = attrs?.relativeNumber ?? attrs?.number;
    const img = attrs?.thumbnail?.original || attrs?.thumbnail?.large || attrs?.thumbnail?.medium;
    if (typeof epN === "number" && epN > 0 && img) {
      kitsuThumbByEp.set(epN, img);
    }
  }

  // Fetch TVMaze episode metadata (runtime/fallback thumbnails/overviews only — never ratings)
  const tvmazeEpisodes =
    tvmazeShow?.id && !isMovie
      ? (await fetchJsonSafe<TvMazeEpisode[]>(
          `https://api.tvmaze.com/shows/${tvmazeShow.id}/episodes`,
          5000
        )) ?? []
      : [];

  // Index official IMDb episodes by (season:episode) & detect single-season continuous numbering (e.g. One Piece)
  const imdbBySeasonEp = new Map<string, OfficialImdbEpisodeRating>();
  const imdbSeasons = new Set<number>();
  for (const ep of officialImdb?.episodes ?? []) {
    imdbSeasons.add(ep.season);
    imdbBySeasonEp.set(`${ep.season}:${ep.episode}`, ep);
  }
  const imdbOnlySeason1 = imdbSeasons.size === 1 && imdbSeasons.has(1);

  function findOfficialImdbEpisode(
    sNum: number,
    sEpNum: number,
    absNum: number
  ): OfficialImdbEpisodeRating | undefined {
    const direct = imdbBySeasonEp.get(`${sNum}:${sEpNum}`);
    if (direct) return direct;
    // Long-running anime (e.g. One Piece) store all episodes sequentially under Season 1 on IMDb
    if (imdbOnlySeason1) {
      return imdbBySeasonEp.get(`1:${absNum}`);
    }
    return undefined;
  }

  // Index TVMaze metadata by (season:number) and airdate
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

  // Index optional OMDb IMDb season episodes (also official IMDb data)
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
      const imdbMatch = findOfficialImdbEpisode(sNum, sEpNum, absNum);
      const omdbMatch = sNum === detectedSeason ? omdbByEp.get(sEpNum) : undefined;

      const localized = pickLocalizedTitle(raw, lang, epNum);
      const overview =
        cleanHtml(raw.overview) ??
        cleanHtml(raw.summary) ??
        cleanHtml(cmMatch?.overview ?? cmMatch?.description) ??
        cleanHtml(tvMatch?.summary);

      const { thumbnail, thumbnailFallbacks } = collectEpisodeThumbnails([
        raw.image,
        tvMatch?.image?.medium,
        tvMatch?.image?.original,
        kitsuThumbByEp.get(epNum),
        kitsuThumbByEp.get(sEpNum),
        cmMatch?.thumbnail,
      ]);

      const runtime =
        typeof raw.runtime === "number" && raw.runtime > 0
          ? raw.runtime
          : typeof raw.length === "number" && raw.length > 0
            ? raw.length
            : typeof tvMatch?.runtime === "number" && tvMatch.runtime > 0
              ? tvMatch.runtime
              : null;

      // STRICTLY official IMDb ratings only (official IMDb dataset primary, optional OMDb IMDb secondary)
      let externalRating: number | null = null;
      let externalRatingSource: ExternalEpisodeRatingSource | null = null;
      let externalVotes: number | null = null;

      if (imdbMatch?.rating !== null && imdbMatch?.rating !== undefined) {
        externalRating = imdbMatch.rating;
        externalRatingSource = "imdb";
        externalVotes = imdbMatch.votes ?? null;
      } else if (omdbMatch?.rating !== null && omdbMatch?.rating !== undefined) {
        externalRating = omdbMatch.rating;
        externalRatingSource = "imdb";
      }
      if (externalRatingSource) usedSources.add(externalRatingSource);

      const episodeImdbId = imdbMatch?.imdbEpisodeId ?? omdbMatch?.imdbId ?? null;
      const urls = buildImdbUrls(imdbId, sNum, episodeImdbId);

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
        ...(thumbnailFallbacks.length > 0 ? { thumbnailFallbacks } : {}),
        externalRating,
        externalRatingSource,
        externalVotes,
        imdbEpisodeId: episodeImdbId,
        imdbEpisodeUrl: urls.imdbEpisodeUrl,
      });
    }
  } else if (cmVideos.length > 0 && !isMovie) {
    // Fallback metadata when ani.zip has no episode map yet: Cinemeta metadata + official IMDb ratings
    const seasonEps = cmVideos
      .filter((v) => v.season === detectedSeason)
      .sort((a, b) => (a.number ?? a.episode ?? 0) - (b.number ?? b.episode ?? 0));

    for (const v of seasonEps) {
      const epNum = Number(v.number ?? v.episode ?? 0);
      if (!epNum) continue;
      const tvMatch = tvBySeasonEp.get(`${detectedSeason}:${epNum}`);
      const imdbMatch = findOfficialImdbEpisode(detectedSeason, epNum, epNum);
      const omdbMatch = omdbByEp.get(epNum);

      let externalRating: number | null = null;
      let externalRatingSource: ExternalEpisodeRatingSource | null = null;
      let externalVotes: number | null = null;

      if (imdbMatch?.rating !== null && imdbMatch?.rating !== undefined) {
        externalRating = imdbMatch.rating;
        externalRatingSource = "imdb";
        externalVotes = imdbMatch.votes ?? null;
      } else if (omdbMatch?.rating !== null && omdbMatch?.rating !== undefined) {
        externalRating = omdbMatch.rating;
        externalRatingSource = "imdb";
      }
      if (externalRatingSource) usedSources.add(externalRatingSource);

      const episodeImdbId = imdbMatch?.imdbEpisodeId ?? omdbMatch?.imdbId ?? null;
      const urls = buildImdbUrls(imdbId, detectedSeason, episodeImdbId);

      const airDate = tvMatch?.airdate ?? (v.firstAired ?? v.released ?? null)?.slice(0, 10) ?? null;
      const tvByDate = !tvMatch && airDate ? tvByAirdate.get(airDate) : undefined;
      const resolvedTv = tvMatch ?? tvByDate;
      const { thumbnail, thumbnailFallbacks } = collectEpisodeThumbnails([
        resolvedTv?.image?.medium,
        resolvedTv?.image?.original,
        kitsuThumbByEp.get(epNum),
        v.thumbnail,
      ]);

      episodes.push({
        number: epNum,
        seasonNumber: detectedSeason,
        seasonEpisodeNumber: epNum,
        absoluteNumber: epNum,
        title: cleanTitle(v.name) ?? cleanTitle(resolvedTv?.name) ?? `Épisode ${epNum}`,
        titleEn: cleanTitle(v.name) ?? cleanTitle(resolvedTv?.name),
        titleFr: null,
        titleJa: null,
        overview: cleanHtml(v.overview ?? v.description) ?? cleanHtml(resolvedTv?.summary),
        airDate,
        runtime: resolvedTv?.runtime ?? null,
        thumbnail,
        ...(thumbnailFallbacks.length > 0 ? { thumbnailFallbacks } : {}),
        externalRating,
        externalRatingSource,
        externalVotes,
        imdbEpisodeId: episodeImdbId,
        imdbEpisodeUrl: urls.imdbEpisodeUrl,
      });
    }
  } else if (!isMovie && (officialImdb?.episodes.length ?? 0) > 0) {
    // Final fallback when neither ani.zip nor Cinemeta indexed metadata yet: still expose exact official IMDb episodes
    const seasonImdbEps = (officialImdb?.episodes ?? [])
      .filter((e) => e.season === detectedSeason)
      .sort((a, b) => a.episode - b.episode);

    for (const ie of seasonImdbEps) {
      const tvMatch = tvBySeasonEp.get(`${ie.season}:${ie.episode}`);
      const externalRating = ie.rating;
      const externalRatingSource: ExternalEpisodeRatingSource | null =
        externalRating !== null ? "imdb" : null;
      if (externalRatingSource) usedSources.add(externalRatingSource);

      const urls = buildImdbUrls(imdbId, ie.season, ie.imdbEpisodeId);
      const cmMatch = cmBySeasonEp.get(`${ie.season}:${ie.episode}`);
      const { thumbnail, thumbnailFallbacks } = collectEpisodeThumbnails([
        tvMatch?.image?.medium,
        tvMatch?.image?.original,
        kitsuThumbByEp.get(ie.episode),
        cmMatch?.thumbnail,
      ]);

      episodes.push({
        number: ie.episode,
        seasonNumber: ie.season,
        seasonEpisodeNumber: ie.episode,
        absoluteNumber: ie.episode,
        title: cleanTitle(tvMatch?.name) ?? cleanTitle(cmMatch?.name) ?? `Épisode ${ie.episode}`,
        titleEn: cleanTitle(tvMatch?.name) ?? cleanTitle(cmMatch?.name),
        titleFr: null,
        titleJa: null,
        overview: cleanHtml(tvMatch?.summary) ?? cleanHtml(cmMatch?.overview ?? cmMatch?.description),
        airDate: tvMatch?.airdate ?? (cmMatch?.firstAired ?? cmMatch?.released ?? null)?.slice(0, 10) ?? null,
        runtime: tvMatch?.runtime ?? null,
        thumbnail,
        ...(thumbnailFallbacks.length > 0 ? { thumbnailFallbacks } : {}),
        externalRating,
        externalRatingSource,
        externalVotes: ie.votes,
        imdbEpisodeId: ie.imdbEpisodeId,
        imdbEpisodeUrl: urls.imdbEpisodeUrl,
      });
    }
  }

  const showUrls = buildImdbUrls(imdbId, detectedSeason, null);
  // STRICTLY real IMDb show rating & votes (official IMDb dataset -> optional OMDb -> Cinemeta IMDb field)
  const imdbRating =
    officialImdb?.showRating ??
    toRating(omdbTitle?.imdbRating) ??
    toRating(cinemeta?.meta?.imdbRating);
  const imdbVotes = officialImdb?.showVotes ?? toVotes(omdbTitle?.imdbVotes);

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
