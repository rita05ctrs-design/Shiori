import seedRaw from "@/data/anilist-seed.json";
import { upcomingSequels, type ReleaseInfo } from "./waiting.ts";
import { anilistFetch } from "@/lib/anilist-fetch";
import { normalizeStreamingLinks } from "@/lib/streaming";
import { resolveSearchAlias } from "@/lib/searchAliases";
import { buildTypoFallbackQueries, rankMediaByFuzzySearch } from "@/lib/fuzzy-search";
import {
  computeFocusedExcludedGenres,
  computeGenreIntensities,
  DEFAULT_STRICT_TAG_RANK,
  FALLBACK_STRICT_TAG_RANK,
  mediaMatchesFocusedDiscoverGenres,
  mediaMatchesStrictTags,
  normalizeGenreMinRanks,
  scoreTagRelevance,
} from "@/lib/genre-intensity";
import {
  buildSeasonChronology,
  type RawRelationMediaNode,
} from "@/lib/season-timeline";
import { enrichMediaWithMalScores } from "@/lib/community-ratings";
import { extractContentWarningFlags } from "@/lib/content-warnings";
import {
  matchesNovelReincarnation,
  VIRTUAL_NOVEL_REINC_TAG,
} from "@/lib/discover-taxonomy";
import {
  matchesYearFilter,
  parseYearFilter,
  toAniListFuzzyDateBounds,
} from "@/lib/year-eras";
import type {
  AiringScheduleItem,
  CharacterEdge,
  MediaDetail,
  MediaItem,
  MediaRelation,
  MediaType,
} from "@/types/media";

const ANILIST_ENDPOINT = "https://graphql.anilist.co";
const ANILIST_TIMEOUT_MS = 8500;
const ANILIST_MAX_CACHE_ENTRIES = 160;

interface CachedQueryEntry {
  data: unknown;
  expiresAt: number;
}

const anilistMemCache = new Map<string, CachedQueryEntry>();

function getCachedQuery<T>(key: string, allowStale = false): T | null {
  const entry = anilistMemCache.get(key);
  if (!entry) return null;
  if (allowStale || Date.now() < entry.expiresAt) {
    return entry.data as T;
  }
  return null;
}

function setCachedQuery(key: string, data: unknown, ttlSec: number) {
  if (anilistMemCache.size >= ANILIST_MAX_CACHE_ENTRIES) {
    const oldest = anilistMemCache.keys().next().value;
    if (oldest) anilistMemCache.delete(oldest);
  }
  anilistMemCache.set(key, {
    data,
    expiresAt: Date.now() + Math.max(30, ttlSec) * 1000,
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeMediaCore(raw: any, includeTags: boolean): MediaItem {
  const studioNode = raw?.studios?.nodes?.[0]?.name ?? null;
  const staffAuthor = raw?.staff?.edges?.[0]?.node?.name?.full ?? null;
  const contentWarningFlags = extractContentWarningFlags(raw?.tags);
  const isAdult = Boolean(raw?.isAdult);

  return {
    id: Number(raw.id),
    idMal: typeof raw?.idMal === "number" && raw.idMal > 0 ? raw.idMal : null,
    type: (raw.type === "MANGA" ? "MANGA" : "ANIME") as MediaType,
    title: {
      romaji: raw?.title?.romaji || raw?.title?.english || "Untitled",
      english: raw?.title?.english ?? null,
      native: raw?.title?.native ?? null,
    },
    synonyms: Array.isArray(raw?.synonyms)
      ? raw.synonyms.filter((s: unknown): s is string => typeof s === "string" && s.trim().length > 0)
      : [],
    coverImage: {
      extraLarge:
        raw?.coverImage?.extraLarge ||
        raw?.coverImage?.large ||
        "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/default.jpg",
      large:
        raw?.coverImage?.large ||
        raw?.coverImage?.extraLarge ||
        "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/default.jpg",
      color: raw?.coverImage?.color ?? null,
    },
    bannerImage: raw?.bannerImage ?? null,
    description: raw?.description ?? null,
    format: raw?.format ?? null,
    status: raw?.status ?? null,
    episodes: raw?.episodes ?? null,
    chapters: raw?.chapters ?? null,
    volumes: raw?.volumes ?? null,
    duration: raw?.duration ?? (raw?.type === "MANGA" ? null : 24),
    season: raw?.season ?? null,
    seasonYear: raw?.seasonYear ?? raw?.startDate?.year ?? null,
    startYear: raw?.startDate?.year ?? raw?.seasonYear ?? null,
    startDate: raw?.startDate
      ? {
          year: raw.startDate.year ?? null,
          month: raw.startDate.month ?? null,
          day: raw.startDate.day ?? null,
        }
      : null,
    averageScore: raw?.averageScore ?? null,
    meanScore: raw?.meanScore ?? null,
    anilistScore: raw?.averageScore ?? null,
    scoreSource: raw?.averageScore ? "ANILIST" : undefined,
    popularity: raw?.popularity ?? null,
    favourites: raw?.favourites ?? null,
    genres: Array.isArray(raw?.genres) ? raw.genres : [],
    ...(isAdult ? { isAdult: true } : {}),
    ...(contentWarningFlags ? { contentWarningFlags } : {}),
    tags:
      includeTags && Array.isArray(raw?.tags)
        ? raw.tags
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .filter((t: any) => t && !t.isMediaSpoiler && !t.isAdult && typeof t.name === "string")
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .map((t: any) => ({
              name: String(t.name),
              rank: typeof t.rank === "number" ? t.rank : 50,
              category: typeof t.category === "string" ? t.category : undefined,
            }))
        : undefined,
    studio: studioNode || staffAuthor || null,
    trailer:
      raw?.trailer?.id && raw?.trailer?.site === "youtube"
        ? { id: raw.trailer.id, site: raw.trailer.site }
        : null,
    nextAiringEpisode: raw?.nextAiringEpisode
      ? {
          airingAt: raw.nextAiringEpisode.airingAt,
          timeUntilAiring: raw.nextAiringEpisode.timeUntilAiring,
          episode: raw.nextAiringEpisode.episode,
        }
      : null,
    streamingLinks: normalizeStreamingLinks(raw?.externalLinks, raw?.streamingEpisodes, {
      title: raw?.title?.english || raw?.title?.romaji || null,
    }),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeMedia(raw: any): MediaItem {
  return normalizeMediaCore(raw, false);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeMediaDetail(raw: any): MediaDetail {
  const base = normalizeMediaCore(raw, true);

  const characters: CharacterEdge[] = (raw?.characters?.edges ?? []).map(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (edge: any) => {
      const va = edge?.voiceActors?.[0];
      return {
        id: edge?.node?.id ?? Math.random(),
        role: edge?.role ?? "SUPPORTING",
        name: edge?.node?.name?.full ?? "Inconnu",
        image:
          edge?.node?.image?.large ||
          "https://s4.anilist.co/file/anilistcdn/character/large/default.jpg",
        voiceActor: va
          ? {
              name: va?.name?.full ?? "Inconnu",
              image:
                va?.image?.large ||
                "https://s4.anilist.co/file/anilistcdn/staff/large/default.jpg",
              language: va?.languageV2 ?? "Japanese",
            }
          : null,
      };
    }
  );

  const rawRelations = (raw?.relations?.edges ?? [])
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .filter((edge: any) => edge?.node && !edge.node.isAdult);

  // Ensure SOURCE / ADAPTATION manga/manhwa relations are never truncated on large franchises
  const prioritizedRelations = [
    ...rawRelations.filter(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (e: any) => e.relationType === "SOURCE" || (e.relationType === "ADAPTATION" && e.node?.type === "MANGA")
    ),
    ...rawRelations.filter(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (e: any) => !(e.relationType === "SOURCE" || (e.relationType === "ADAPTATION" && e.node?.type === "MANGA"))
    ),
  ];

  const relations: MediaRelation[] = prioritizedRelations
    .slice(0, 12)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .map((edge: any) => ({
      relationType: edge.relationType ?? "OTHER",
      media: {
        id: Number(edge.node.id),
        type: edge.node.type === "MANGA" ? "MANGA" : "ANIME",
        title: edge.node.title?.english || edge.node.title?.romaji || "Sans titre",
        coverImage:
          edge.node.coverImage?.large ||
          edge.node.coverImage?.medium ||
          base.coverImage.large,
        format: edge.node.format ?? null,
        averageScore: edge.node.averageScore ?? null,
        countryOfOrigin: edge.node.countryOfOrigin ?? null,
        chapters: typeof edge.node.chapters === "number" ? edge.node.chapters : null,
        volumes: typeof edge.node.volumes === "number" ? edge.node.volumes : null,
        status: typeof edge.node.status === "string" ? edge.node.status : null,
        startDate: edge.node.startDate ?? null,
      },
    }));

  const recommendations: MediaItem[] = (raw?.recommendations?.nodes ?? [])
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .map((n: any) => n?.mediaRecommendation)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .filter((m: any) => m && !m.isAdult)
    .slice(0, 8)
    .map(normalizeMedia);

  const studios: string[] = (raw?.allStudios?.nodes ?? raw?.studios?.nodes ?? [])
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .map((s: any) => s?.name)
    .filter(Boolean);

  const allCleanTags = (raw?.tags ?? [])
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .filter((t: any) => t && !t.isMediaSpoiler && !t.isAdult && typeof t.name === "string")
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .map((t: any) => ({
      name: String(t.name),
      rank: typeof t.rank === "number" ? t.rank : 50,
      category: typeof t.category === "string" ? t.category : undefined,
    }));

  const genreIntensities = computeGenreIntensities(base.genres, allCleanTags);

  return {
    ...base,
    source: raw?.source ?? null,
    countryOfOrigin: raw?.countryOfOrigin ?? "JP",
    hashtag: raw?.hashtag ?? null,
    siteUrl: raw?.siteUrl ?? null,
    studios,
    tags: allCleanTags.slice(0, 12),
    genreIntensities,
    characters,
    relations,
    recommendations,
    scoreDistribution: (raw?.stats?.scoreDistribution ?? []).map(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (s: any) => ({
        score: Number(s.score),
        amount: Number(s.amount),
      })
    ),
    streamingEpisodes: (raw?.streamingEpisodes ?? []).slice(0, 12),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function queryAniList<T = any>(
  query: string,
  variables: Record<string, unknown> = {},
  revalidate = 300,
  /** Name of the browser's copy, for requests whose dates change every time */
  keepAs = `${query}::${JSON.stringify(variables)}`
): Promise<T> {
  const cacheKey = `${query.slice(0, 120)}::${JSON.stringify(variables)}`;
  const fresh = getCachedQuery<T>(cacheKey);
  if (fresh) return fresh;

  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await anilistFetch(ANILIST_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(ANILIST_TIMEOUT_MS),
        next: { revalidate },
      }, keepAs);

      if (res.status === 429 && attempt === 0) {
        const retryAfterSec = Math.min(2, Math.max(0.5, Number(res.headers.get("retry-after") ?? 1)));
        await new Promise((r) => setTimeout(r, retryAfterSec * 1000));
        continue;
      }

      if (!res.ok) {
        throw new Error(`AniList HTTP ${res.status}`);
      }

      const json = await res.json();
      if (json.errors) {
        throw new Error(json.errors[0]?.message || "AniList GraphQL error");
      }
      setCachedQuery(cacheKey, json.data, revalidate);
      return json.data as T;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error("AniList request failed");
      // AniList refuses this server altogether: asking again only makes the visitor wait
      if (typeof window === "undefined" && lastError.message === "AniList HTTP 403") break;
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 250));
      }
    }
  }

  // Serve stale cache cleanly during temporary upstream outages before falling back to seed
  const stale = getCachedQuery<T>(cacheKey, true);
  if (stale) return stale;

  throw lastError ?? new Error("AniList unavailable");
}

const MEDIA_FRAGMENT = `
  id
  idMal
  type
  title { romaji english native }
  synonyms
  coverImage { extraLarge large color }
  bannerImage
  description(asHtml: false)
  format
  status
  episodes
  chapters
  volumes
  duration
  season
  seasonYear
  startDate { year month day }
  averageScore
  meanScore
  popularity
  favourites
  genres
  isAdult
  tags { name rank category isMediaSpoiler isAdult }
  studios(isMain: true) { nodes { name } }
  staff(perPage: 1) { edges { role node { name { full } } } }
  trailer { id site }
  nextAiringEpisode { airingAt timeUntilAiring episode }
  externalLinks { id url site type icon color language notes isDisabled }
`;

export function getSeedData() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = seedRaw as any;
  const trending: MediaItem[] = (data.trending?.media ?? []).map(normalizeMedia);
  const popular: MediaItem[] = (data.popular?.media ?? []).map(normalizeMedia);
  const topAnime: MediaItem[] = (data.topAnime?.media ?? []).map(normalizeMedia);
  const manga: MediaItem[] = (data.manga?.media ?? []).map(normalizeMedia);

  const now = Math.floor(Date.now() / 1000);
  // Preserve authentic recorded AniList timestamps without ever fabricating unknown air times
  const airing: AiringScheduleItem[] = (data.airing?.airingSchedules ?? [])
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .filter((s: any) => typeof s?.airingAt === "number" && s.airingAt > 0 && s?.media)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .map((s: any) => ({
      id: s.id,
      airingAt: s.airingAt,
      episode: s.episode,
      timeUntilAiring: s.airingAt - now,
      media: normalizeMedia(s.media),
    }));

  // Deduplicated pool for local fallback search / detail
  const map = new Map<number, MediaItem>();
  for (const item of [...topAnime, ...trending, ...popular, ...manga, ...airing.map((a) => a.media)]) {
    if (!map.has(item.id)) map.set(item.id, item);
  }

  return {
    trending,
    popular,
    topAnime,
    manga,
    airing,
    all: Array.from(map.values()),
  };
}

export interface HomeData {
  hero: MediaItem[];
  trending: MediaItem[];
  popular: MediaItem[];
  topAnime: MediaItem[];
  manga: MediaItem[];
  airingToday: AiringScheduleItem[];
  movies: MediaItem[];
  upcoming: MediaItem[];
  hiddenGems: MediaItem[];
  shortBinge: MediaItem[];
}

/** `strict` throws instead of falling back to the small built-in catalog. */
export async function fetchHomeData(strict = false): Promise<HomeData> {
  const seed = getSeedData();
  try {
    const now = Math.floor(Date.now() / 1000);
    // Split into 2 compact parallel GraphQL queries so complexity stays well below AniList's 500 cap
    const coreQuery = `
      query ($dayStart: Int, $dayEnd: Int) {
        trending: Page(page: 1, perPage: 12) {
          media(sort: TRENDING_DESC, type: ANIME, isAdult: false) { ${MEDIA_FRAGMENT} }
        }
        popular: Page(page: 1, perPage: 12) {
          media(sort: POPULARITY_DESC, type: ANIME, isAdult: false) { ${MEDIA_FRAGMENT} }
        }
        topAnime: Page(page: 1, perPage: 10) {
          media(sort: SCORE_DESC, type: ANIME, isAdult: false) { ${MEDIA_FRAGMENT} }
        }
        manga: Page(page: 1, perPage: 12) {
          media(sort: SCORE_DESC, type: MANGA, isAdult: false) { ${MEDIA_FRAGMENT} }
        }
        airing: Page(page: 1, perPage: 24) {
          airingSchedules(airingAt_greater: $dayStart, airingAt_lesser: $dayEnd, sort: TIME) {
            id airingAt episode timeUntilAiring
            media { ${MEDIA_FRAGMENT} }
          }
        }
      }
    `;

    const curatedQuery = `
      query {
        movies: Page(page: 1, perPage: 12) {
          media(sort: SCORE_DESC, type: ANIME, format: MOVIE, popularity_greater: 45000, isAdult: false) { ${MEDIA_FRAGMENT} }
        }
        upcoming: Page(page: 1, perPage: 12) {
          media(sort: POPULARITY_DESC, type: ANIME, status: NOT_YET_RELEASED, isAdult: false) { ${MEDIA_FRAGMENT} }
        }
        hiddenGems: Page(page: 1, perPage: 12) {
          media(sort: SCORE_DESC, type: ANIME, averageScore_greater: 81, popularity_lesser: 110000, popularity_greater: 15000, isAdult: false) { ${MEDIA_FRAGMENT} }
        }
        shortBinge: Page(page: 1, perPage: 12) {
          media(sort: POPULARITY_DESC, type: ANIME, format: TV, episodes_lesser: 14, episodes_greater: 5, averageScore_greater: 80, isAdult: false) { ${MEDIA_FRAGMENT} }
        }
      }
    `;

    const [coreData, curatedRes] = await Promise.all([
      queryAniList(
        coreQuery,
        { dayStart: now - 86400 * 3, dayEnd: now + 86400 * 4 },
        300,
        "home"
      ),
      queryAniList(curatedQuery, {}, 300).catch(() => ({})),
    ]);

    const data = { ...coreData, ...curatedRes };

    const rawTrending: MediaItem[] = (data.trending?.media ?? []).map(normalizeMedia);
    const rawPopular: MediaItem[] = (data.popular?.media ?? []).map(normalizeMedia);
    const rawTopAnime: MediaItem[] = (data.topAnime?.media ?? []).map(normalizeMedia);
    const rawManga: MediaItem[] = (data.manga?.media ?? []).map(normalizeMedia);
    const rawMovies: MediaItem[] = (data.movies?.media ?? []).map(normalizeMedia);
    const rawUpcoming: MediaItem[] = (data.upcoming?.media ?? []).map(normalizeMedia);
    const rawHiddenGems: MediaItem[] = (data.hiddenGems?.media ?? []).map(normalizeMedia);
    const rawShortBinge: MediaItem[] = (data.shortBinge?.media ?? []).map(normalizeMedia);
    const rawAiringToday: AiringScheduleItem[] = (data.airing?.airingSchedules ?? [])
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .filter((s: any) => s.media && !s.media.isAdult && (s.media.popularity ?? 0) > 1500)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((s: any) => ({
        id: s.id,
        airingAt: s.airingAt,
        episode: s.episode,
        timeUntilAiring: s.timeUntilAiring,
        media: normalizeMedia(s.media),
      }));

    // Single deduplicated batch enrichment with objective MyAnimeList community scores
    const combinedHomeMedia: MediaItem[] = [
      ...rawTrending,
      ...rawPopular,
      ...rawTopAnime,
      ...rawManga,
      ...rawMovies,
      ...rawUpcoming,
      ...rawHiddenGems,
      ...rawShortBinge,
      ...rawAiringToday.map((s) => s.media),
    ];
    const enrichedHomeMedia = await enrichMediaWithMalScores(combinedHomeMedia);
    let cursor = 0;
    const takeSlice = (len: number) => {
      const slice = enrichedHomeMedia.slice(cursor, cursor + len);
      cursor += len;
      return slice;
    };
    const byObjScore = (a: MediaItem, b: MediaItem) =>
      (b.averageScore ?? 0) - (a.averageScore ?? 0);

    const trending = takeSlice(rawTrending.length);
    const popular = takeSlice(rawPopular.length);
    const topAnime = takeSlice(rawTopAnime.length).sort(byObjScore);
    const manga = takeSlice(rawManga.length).sort(byObjScore);
    const movies = takeSlice(rawMovies.length).sort(byObjScore);
    const upcoming = takeSlice(rawUpcoming.length);
    const hiddenGems = takeSlice(rawHiddenGems.length).sort(byObjScore);
    const shortBinge = takeSlice(rawShortBinge.length);
    const airingMedia = takeSlice(rawAiringToday.length);
    const airingToday: AiringScheduleItem[] = rawAiringToday.map((slot, idx) => ({
      ...slot,
      media: airingMedia[idx] ?? slot.media,
    }));

    // Curate cinematic hero slides prioritizing high-score iconic titles with wide banners
    const heroCandidates = [
      ...topAnime.filter((m) => m.bannerImage && (m.averageScore ?? 0) >= 88).slice(0, 3),
      ...trending.filter((m) => m.bannerImage && (m.averageScore ?? 0) >= 82).slice(0, 2),
      ...popular.filter((m) => m.bannerImage).slice(0, 2),
    ];
    const seenHero = new Set<number>();
    const hero: MediaItem[] = [];
    for (const m of heroCandidates) {
      if (!seenHero.has(m.id)) {
        seenHero.add(m.id);
        hero.push(m);
      }
      if (hero.length >= 5) break;
    }

    return {
      hero: hero.length ? hero : seed.topAnime.filter((m) => m.bannerImage).slice(0, 5),
      trending: trending.length ? trending : seed.trending,
      popular: popular.length ? popular : seed.popular,
      topAnime: topAnime.length ? topAnime : seed.topAnime,
      manga: manga.length ? manga : seed.manga,
      airingToday: airingToday.length ? airingToday : seed.airing.slice(0, 8),
      movies: movies.length ? movies : seed.topAnime.filter((m) => m.format === "MOVIE"),
      upcoming: upcoming.length ? upcoming : seed.trending.slice(0, 8),
      hiddenGems: hiddenGems.length ? hiddenGems : seed.topAnime.slice(0, 8),
      shortBinge: shortBinge.length
        ? shortBinge
        : seed.popular.filter((m) => (m.episodes ?? 24) <= 13),
    };
  } catch (err) {
    if (strict) throw err;
    const hero = [
      ...seed.topAnime.filter((m) => m.bannerImage).slice(0, 3),
      ...seed.trending.filter((m) => m.bannerImage && (m.averageScore ?? 0) >= 80).slice(0, 2),
    ];
    return {
      hero,
      trending: seed.trending,
      popular: seed.popular,
      topAnime: seed.topAnime,
      manga: seed.manga,
      airingToday: seed.airing.slice(0, 8),
      movies: seed.topAnime.filter((m) => m.format === "MOVIE").slice(0, 10),
      upcoming: seed.trending.slice(0, 10),
      hiddenGems: seed.topAnime.slice(0, 10),
      shortBinge: seed.popular.filter((m) => (m.episodes ?? 24) <= 13).slice(0, 10),
    };
  }
}

export interface DiscoverParams {
  search?: string;
  type?: MediaType;
  genre?: string;
  genres?: string[];
  minGenreRank?: number;
  genreMinRanks?: Record<string, number>;
  tags?: string[];
  minScore?: number;
  maxScore?: number;
  minEpisodes?: number;
  maxEpisodes?: number;
  minChapters?: number;
  maxChapters?: number;
  season?: string;
  year?: number | string;
  minYear?: number;
  maxYear?: number;
  format?: string;
  status?: string;
  sort?: string;
  page?: number;
  perPage?: number;
}

export interface DiscoverResult {
  /** AniList did not answer: the items come from the small built-in catalog. */
  degraded?: boolean;
  items: MediaItem[];
  hasNextPage: boolean;
  total: number;
  page: number;
  fromCache?: boolean;
  resolvedSearch?: string;
  matchedAlias?: string;
  canonicalLabel?: string;
}

export async function fetchDiscover(params: DiscoverParams): Promise<DiscoverResult> {
  const {
    search,
    type = "ANIME",
    genre,
    genres,
    minGenreRank,
    genreMinRanks,
    tags,
    minScore,
    maxScore,
    minEpisodes,
    maxEpisodes,
    minChapters,
    maxChapters,
    season,
    year,
    minYear,
    maxYear,
    format,
    status,
    sort = "TRENDING_DESC",
    page = 1,
    perPage = 24,
  } = params;

  const parsedYearFilter =
    minYear || maxYear
      ? {
          minYear: minYear && Number.isFinite(minYear) ? Math.trunc(minYear) : undefined,
          maxYear: maxYear && Number.isFinite(maxYear) ? Math.trunc(maxYear) : undefined,
        }
      : parseYearFilter(year);

  const genreList = Array.from(
    new Set([
      ...(genres ?? []).filter((g) => g && g !== "ALL"),
      ...(genre && genre !== "ALL" ? [genre] : []),
    ])
  );
  const rawTagList = Array.from(new Set((tags ?? []).filter((t) => t && t !== "ALL")));
  const wantsNovelReinc = rawTagList.includes(VIRTUAL_NOVEL_REINC_TAG);
  const tagList = rawTagList.filter((t) => t !== VIRTUAL_NOVEL_REINC_TAG);
  const legacyRank =
    typeof minGenreRank === "number" && Number.isFinite(minGenreRank) && minGenreRank > 0
      ? Math.min(100, Math.max(0, Math.round(minGenreRank)))
      : 0;
  const effectiveGenreRanks = normalizeGenreMinRanks(
    genreMinRanks ??
      (legacyRank > 0
        ? Object.fromEntries(genreList.map((g) => [g, legacyRank]))
        : undefined),
    genreList
  );
  const needsGenreIntensityFilter =
    genreList.length > 0 && genreList.some((g) => (effectiveGenreRanks[g] ?? 0) > 0);
  const needsStrictTagFilter = tagList.length > 0;
  const includeTagsForFilter = needsGenreIntensityFilter || needsStrictTagFilter;
  const excludedFocusGenres = computeFocusedExcludedGenres(genreList, effectiveGenreRanks);

  // Enrich search via multilingual alias dictionary (snk, jjk, L'Attaque des Titans, etc.)
  const aliasInfo = search?.trim() ? resolveSearchAlias(search) : null;
  const effectiveSearch = aliasInfo?.resolvedQuery || search?.trim() || "";
  const rawSearch = search?.trim() || "";

  try {
    const query = `
      query (
        $page: Int,
        $perPage: Int,
        $search: String,
        $type: MediaType,
        $genres: [String],
        $excludedGenres: [String],
        $tags: [String],
        $minimumTagRank: Int,
        $minScore: Int,
        $maxScore: Int,
        $episodesGreater: Int,
        $episodesLesser: Int,
        $chaptersGreater: Int,
        $chaptersLesser: Int,
        $season: MediaSeason,
        $seasonYear: Int,
        $startDateGreater: FuzzyDateInt,
        $startDateLesser: FuzzyDateInt,
        $format: MediaFormat,
        $status: MediaStatus,
        $sort: [MediaSort]
      ) {
        Page(page: $page, perPage: $perPage) {
          pageInfo { total currentPage hasNextPage }
          media(
            search: $search,
            type: $type,
            genre_in: $genres,
            genre_not_in: $excludedGenres,
            tag_in: $tags,
            minimumTagRank: $minimumTagRank,
            averageScore_greater: $minScore,
            averageScore_lesser: $maxScore,
            episodes_greater: $episodesGreater,
            episodes_lesser: $episodesLesser,
            chapters_greater: $chaptersGreater,
            chapters_lesser: $chaptersLesser,
            season: $season,
            seasonYear: $seasonYear,
            startDate_greater: $startDateGreater,
            startDate_lesser: $startDateLesser,
            format: $format,
            status: $status,
            sort: $sort,
            isAdult: false
          ) {
            ${MEDIA_FRAGMENT}
          }
        }
      }
    `;

    // Fetch slightly wider window when filtering by genre intensity, strict tag rank, or fuzzy re-ranking
    const fetchPerPage = includeTagsForFilter
      ? Math.min(48, Math.max(perPage, 40))
      : effectiveSearch
        ? Math.min(36, Math.max(perPage, 16))
        : perPage;

    const variables: Record<string, unknown> = {
      page,
      perPage: fetchPerPage,
      type,
      sort: [effectiveSearch && sort === "TRENDING_DESC" ? "SEARCH_MATCH" : sort],
    };
    if (effectiveSearch) variables.search = effectiveSearch;
    if (genreList.length > 0) variables.genres = genreList;
    if (excludedFocusGenres.length > 0) variables.excludedGenres = excludedFocusGenres;
    if (tagList.length > 0) {
      variables.tags = tagList;
      variables.minimumTagRank = DEFAULT_STRICT_TAG_RANK;
    }
    // AniList *_greater and *_lesser are strict (> and <), so shift by 1 to make bounds inclusive
    if (minScore && minScore > 0) variables.minScore = Math.max(0, Math.trunc(minScore) - 1);
    if (maxScore && maxScore > 0) variables.maxScore = Math.min(101, Math.trunc(maxScore) + 1);

    if (type === "ANIME") {
      if (minEpisodes && minEpisodes > 0) {
        variables.episodesGreater = Math.max(0, Math.trunc(minEpisodes) - 1);
      }
      if (maxEpisodes && maxEpisodes > 0) {
        variables.episodesLesser = Math.trunc(maxEpisodes) + 1;
        if (!minEpisodes || minEpisodes <= 0) {
          variables.episodesGreater = 0; // Ensure known episode count (>= 1)
        }
      }
    } else if (type === "MANGA") {
      if (minChapters && minChapters > 0) {
        variables.chaptersGreater = Math.max(0, Math.trunc(minChapters) - 1);
      }
      if (maxChapters && maxChapters > 0) {
        variables.chaptersLesser = Math.trunc(maxChapters) + 1;
        if (!minChapters || minChapters <= 0) {
          variables.chaptersGreater = 0;
        }
      }
    }

    if (season && season !== "ALL" && type === "ANIME") variables.season = season;
    if (parsedYearFilter) {
      if (parsedYearFilter.exactYear !== undefined && type === "ANIME") {
        variables.seasonYear = parsedYearFilter.exactYear;
      } else {
        const fuzzy = toAniListFuzzyDateBounds(parsedYearFilter);
        if (fuzzy.startDateGreater !== undefined) {
          variables.startDateGreater = fuzzy.startDateGreater;
        }
        if (fuzzy.startDateLesser !== undefined) {
          variables.startDateLesser = fuzzy.startDateLesser;
        }
      }
    }
    if (format && format !== "ALL") variables.format = format;
    if (status && status !== "ALL") variables.status = status;

    // Dedicated multi-source handler for "Réincarné dans un roman" (eliminates meta-joke false positives
    // like "Reborn as a Vending Machine" or "Uncle from Another World" strictly via synopsis verification).
    if (wantsNovelReinc) {
      const sortEnum = effectiveSearch && sort === "TRENDING_DESC" ? "SEARCH_MATCH" : sort;
      const novelVars: Record<string, unknown> = {
        type,
        sort: [sortEnum],
        page,
        // The longest list by far: two pages of it at a time
        oddPage: page * 2 - 1,
        evenPage: page * 2,
      };
      if (effectiveSearch) novelVars.search = effectiveSearch;
      if (genreList.length > 0) novelVars.genres = genreList;
      if (excludedFocusGenres.length > 0) novelVars.excludedGenres = excludedFocusGenres;
      if (minScore && minScore > 0) novelVars.minScore = Math.max(0, Math.trunc(minScore) - 1);
      if (maxScore && maxScore > 0) novelVars.maxScore = Math.min(101, Math.trunc(maxScore) + 1);
      if (season && season !== "ALL" && type === "ANIME") novelVars.season = season;
      if (parsedYearFilter) {
        if (parsedYearFilter.exactYear !== undefined && type === "ANIME") {
          novelVars.seasonYear = parsedYearFilter.exactYear;
        } else {
          const fuzzy = toAniListFuzzyDateBounds(parsedYearFilter);
          if (fuzzy.startDateGreater !== undefined) novelVars.startDateGreater = fuzzy.startDateGreater;
          if (fuzzy.startDateLesser !== undefined) novelVars.startDateLesser = fuzzy.startDateLesser;
        }
      }
      if (format && format !== "ALL") novelVars.format = format;
      if (status && status !== "ALL") novelVars.status = status;

      const novelQuery = `
        query (
          $page: Int,
          $oddPage: Int,
          $evenPage: Int,
          $search: String,
          $type: MediaType,
          $genres: [String],
          $excludedGenres: [String],
          $minScore: Int,
          $maxScore: Int,
          $season: MediaSeason,
          $seasonYear: Int,
          $startDateGreater: FuzzyDateInt,
          $startDateLesser: FuzzyDateInt,
          $format: MediaFormat,
          $status: MediaStatus,
          $sort: [MediaSort]
        ) {
          villainess: Page(page: $page, perPage: 45) {
            pageInfo { hasNextPage }
            media(
              search: $search, type: $type, genre_in: $genres, genre_not_in: $excludedGenres,
              tag_in: ["Isekai", "Villainess"], minimumTagRank: 40,
              averageScore_greater: $minScore, averageScore_lesser: $maxScore,
              season: $season, seasonYear: $seasonYear,
              startDate_greater: $startDateGreater, startDate_lesser: $startDateLesser,
              format: $format, status: $status, sort: $sort, isAdult: false
            ) { ${MEDIA_FRAGMENT} }
          }
          metaIsekai: Page(page: $page, perPage: 45) {
            pageInfo { hasNextPage }
            media(
              search: $search, type: $type, genre_in: $genres, genre_not_in: $excludedGenres,
              tag_in: ["Isekai", "Meta"], minimumTagRank: 40,
              averageScore_greater: $minScore, averageScore_lesser: $maxScore,
              season: $season, seasonYear: $seasonYear,
              startDate_greater: $startDateGreater, startDate_lesser: $startDateLesser,
              format: $format, status: $status, sort: $sort, isAdult: false
            ) { ${MEDIA_FRAGMENT} }
          }
          reincarnation: Page(page: $oddPage, perPage: 45) {
            pageInfo { hasNextPage }
            media(
              search: $search, type: $type, genre_in: $genres, genre_not_in: $excludedGenres,
              tag_in: ["Isekai", "Reincarnation"], minimumTagRank: 40,
              averageScore_greater: $minScore, averageScore_lesser: $maxScore,
              season: $season, seasonYear: $seasonYear,
              startDate_greater: $startDateGreater, startDate_lesser: $startDateLesser,
              format: $format, status: $status, sort: $sort, isAdult: false
            ) { ${MEDIA_FRAGMENT} }
          }
          reincarnationNext: Page(page: $evenPage, perPage: 45) {
            pageInfo { hasNextPage }
            media(
              search: $search, type: $type, genre_in: $genres, genre_not_in: $excludedGenres,
              tag_in: ["Isekai", "Reincarnation"], minimumTagRank: 40,
              averageScore_greater: $minScore, averageScore_lesser: $maxScore,
              season: $season, seasonYear: $seasonYear,
              startDate_greater: $startDateGreater, startDate_lesser: $startDateLesser,
              format: $format, status: $status, sort: $sort, isAdult: false
            ) { ${MEDIA_FRAGMENT} }
          }
        }
      `;

      const novelData = await queryAniList(novelQuery, novelVars, 180);
      const seenNovel = new Set<number>();
      let mergedNovel: MediaItem[] = [];
      for (const bucket of [
        novelData?.villainess?.media ?? [],
        novelData?.metaIsekai?.media ?? [],
        novelData?.reincarnation?.media ?? [],
        novelData?.reincarnationNext?.media ?? [],
      ]) {
        for (const raw of bucket) {
          const norm = normalizeMediaCore(raw, includeTagsForFilter);
          if (seenNovel.has(norm.id)) continue;
          if (!matchesNovelReincarnation(norm)) continue;
          if (tagList.length > 0 && !mediaMatchesStrictTags(norm, tagList, 45)) continue;
          seenNovel.add(norm.id);
          mergedNovel.push(norm);
        }
      }

      if (needsGenreIntensityFilter) {
        mergedNovel = mergedNovel.filter((m) =>
          mediaMatchesFocusedDiscoverGenres(m, genreList, effectiveGenreRanks)
        );
      }

      if (sort === "POPULARITY_DESC") {
        mergedNovel.sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
      } else if (sort === "SCORE_DESC") {
        mergedNovel.sort((a, b) => (b.averageScore ?? 0) - (a.averageScore ?? 0));
      }

      const novelHasNext = Boolean(
        novelData?.villainess?.pageInfo?.hasNextPage ||
          novelData?.metaIsekai?.pageInfo?.hasNextPage ||
          novelData?.reincarnationNext?.pageInfo?.hasNextPage
      );
      let enrichedNovel = await enrichMediaWithMalScores(mergedNovel.slice(0, perPage));
      if (includeTagsForFilter) {
        enrichedNovel = enrichedNovel.map(({ tags: _drop, ...rest }) => {
          void _drop;
          return rest as MediaItem;
        });
      }
      return {
        items: enrichedNovel,
        hasNextPage: novelHasNext && mergedNovel.length > 0,
        total: mergedNovel.length,
        page,
        resolvedSearch: aliasInfo?.didExpand ? aliasInfo.resolvedQuery : undefined,
        matchedAlias: aliasInfo?.didExpand ? aliasInfo.matchedAlias ?? undefined : undefined,
        canonicalLabel: aliasInfo?.didExpand ? aliasInfo.canonicalLabel ?? undefined : undefined,
      };
    }

    let activeMinTagRank = DEFAULT_STRICT_TAG_RANK;
    let data = await queryAniList(query, variables, 180);
    let items: MediaItem[] = (data.Page?.media ?? []).map((raw: unknown) =>
      normalizeMediaCore(raw, includeTagsForFilter)
    );

    // If a strict 55% tag filter returns too few hits on page 1 (< 6),
    // gracefully relax once to 45% (still >2x stricter than AniList's noisy 20% default)
    // and keep the higher-ranked matches first.
    if (needsStrictTagFilter && items.length < 6 && page === 1) {
      activeMinTagRank = FALLBACK_STRICT_TAG_RANK;
      const relaxedData = await queryAniList(
        query,
        { ...variables, minimumTagRank: FALLBACK_STRICT_TAG_RANK },
        180
      );
      const relaxedItems: MediaItem[] = (relaxedData.Page?.media ?? []).map((raw: unknown) =>
        normalizeMediaCore(raw, includeTagsForFilter)
      );
      if (relaxedItems.length >= items.length) {
        data = relaxedData;
        items = relaxedItems;
      }
    }

    // Typo-tolerance fallback: if AniList returned 0 hits for a typo'd query (e.g. "frierne"),
    // retry with trimmed prefix / strong token candidates and fuzzy-rank against the user's input.
    if (effectiveSearch && items.length === 0 && page === 1) {
      const fallbacks = buildTypoFallbackQueries(effectiveSearch);
      const seenIds = new Set<number>();
      const recovered: MediaItem[] = [];
      for (const fbQuery of fallbacks) {
        try {
          const fbData = await queryAniList(
            query,
            { ...variables, search: fbQuery, perPage: 20 },
            180
          );
          for (const raw of fbData?.Page?.media ?? []) {
            const norm = normalizeMediaCore(raw, includeTagsForFilter);
            if (!seenIds.has(norm.id)) {
              seenIds.add(norm.id);
              recovered.push(norm);
            }
          }
          if (recovered.length >= 6) break;
        } catch {
          // continue trying next candidate
        }
      }
      if (recovered.length > 0) {
        items = rankMediaByFuzzySearch(recovered, rawSearch, effectiveSearch, 0.42);
      }
    } else if (effectiveSearch && items.length > 1) {
      items = rankMediaByFuzzySearch(items, rawSearch, effectiveSearch);
    }

    if (needsStrictTagFilter) {
      items = items.filter((m) => mediaMatchesStrictTags(m, tagList, activeMinTagRank));
      // Tie-break default Trending/Popularity feeds slightly by real tag relevance when scores are close
      if (!rawSearch && sort === "TRENDING_DESC" && items.length > 1) {
        items = [...items].sort(
          (a, b) => scoreTagRelevance(b, tagList) - scoreTagRelevance(a, tagList)
        );
      }
    }

    if (needsGenreIntensityFilter) {
      const preFiltered = items;
      const strictlyFocused = items.filter((m) =>
        mediaMatchesFocusedDiscoverGenres(m, genreList, effectiveGenreRanks)
      );
      // Keep strict tag-verified results; if an ultra-niche query yields 0 after tag check
      // despite already passing AniList's `genre_not_in` purity filter, preserve those clean results.
      items =
        strictlyFocused.length > 0
          ? strictlyFocused
          : excludedFocusGenres.length > 0
            ? preFiltered
            : [];
    }

    const rawHasNext = Boolean(data.Page?.pageInfo?.hasNextPage);
    let slicedItems = await enrichMediaWithMalScores(items.slice(0, perPage));
    // Strip heavy tag arrays before sending the JSON response down to Discover client cards
    if (includeTagsForFilter) {
      slicedItems = slicedItems.map(({ tags: _drop, ...rest }) => {
        void _drop;
        return rest as MediaItem;
      });
    }
    if (!rawSearch && sort === "SCORE_DESC") {
      slicedItems = [...slicedItems].sort(
        (a, b) => (b.averageScore ?? 0) - (a.averageScore ?? 0)
      );
    }
    const rawTotal = Number(data.Page?.pageInfo?.total ?? slicedItems.length);
    return {
      items: slicedItems,
      hasNextPage: rawHasNext,
      total:
        !rawHasNext && page === 1
          ? slicedItems.length
          : needsGenreIntensityFilter && excludedFocusGenres.length === 0
            ? items.length
            : rawTotal === 5000 && needsStrictTagFilter
              ? slicedItems.length
              : rawTotal,
      page: Number(data.Page?.pageInfo?.currentPage ?? page),
      resolvedSearch: aliasInfo?.didExpand ? aliasInfo.resolvedQuery : undefined,
      matchedAlias: aliasInfo?.didExpand ? aliasInfo.matchedAlias ?? undefined : undefined,
      canonicalLabel: aliasInfo?.didExpand ? aliasInfo.canonicalLabel ?? undefined : undefined,
    };
  } catch {
    // Graceful local filtering over seed catalog with multilingual fuzzy search
    const seed = getSeedData();
    // The built-in titles do not say their themes: better none than unrelated ones
    let filtered = rawTagList.length > 0 || needsGenreIntensityFilter ? [] : seed.all.filter((m) => m.type === type);
    if (rawSearch) {
      filtered = rankMediaByFuzzySearch(filtered, rawSearch, effectiveSearch, 0.45);
    }
    if (genreList.length > 0) {
      filtered = filtered.filter((m) =>
        genreList.every((g) => m.genres.includes(g))
      );
    }
    if (minScore && minScore > 0) {
      filtered = filtered.filter((m) => (m.averageScore ?? 0) >= minScore);
    }
    if (maxScore && maxScore > 0) {
      filtered = filtered.filter(
        (m) => m.averageScore !== null && m.averageScore <= maxScore
      );
    }
    if (type === "ANIME") {
      if (minEpisodes && minEpisodes > 0) {
        filtered = filtered.filter((m) => (m.episodes ?? 0) >= minEpisodes);
      }
      if (maxEpisodes && maxEpisodes > 0) {
        filtered = filtered.filter(
          (m) => m.episodes !== null && m.episodes > 0 && m.episodes <= maxEpisodes
        );
      }
    } else {
      if (minChapters && minChapters > 0) {
        filtered = filtered.filter((m) => (m.chapters ?? 0) >= minChapters);
      }
      if (maxChapters && maxChapters > 0) {
        filtered = filtered.filter(
          (m) => m.chapters !== null && m.chapters > 0 && m.chapters <= maxChapters
        );
      }
    }
    if (season && season !== "ALL" && type === "ANIME") {
      filtered = filtered.filter((m) => m.season === season);
    }
    if (format && format !== "ALL") {
      filtered = filtered.filter((m) => m.format === format);
    }
    if (status && status !== "ALL") {
      filtered = filtered.filter((m) => m.status === status);
    }
    if (parsedYearFilter) {
      const yearExpr =
        parsedYearFilter.exactYear !== undefined
          ? String(parsedYearFilter.exactYear)
          : `${parsedYearFilter.minYear ?? ""}-${parsedYearFilter.maxYear ?? ""}`;
      filtered = filtered.filter((m) =>
        matchesYearFilter(m.seasonYear ?? m.startYear, yearExpr)
      );
    }
    if (!rawSearch) {
      if (sort === "SCORE_DESC") {
        filtered.sort((a, b) => (b.averageScore ?? 0) - (a.averageScore ?? 0));
      } else if (sort === "POPULARITY_DESC") {
        filtered.sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
      }
    }
    return {
      items: filtered.slice(0, perPage),
      degraded: true,
      hasNextPage: false,
      total: filtered.length,
      page: 1,
      fromCache: true,
      resolvedSearch: aliasInfo?.didExpand ? aliasInfo.resolvedQuery : undefined,
      matchedAlias: aliasInfo?.didExpand ? aliasInfo.matchedAlias ?? undefined : undefined,
      canonicalLabel: aliasInfo?.didExpand ? aliasInfo.canonicalLabel ?? undefined : undefined,
    };
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function rawMediaToTimelineNode(raw: any): RawRelationMediaNode {
  return {
    id: Number(raw.id),
    type: (raw.type === "MANGA" ? "MANGA" : "ANIME") as MediaType,
    title: {
      romaji: raw?.title?.romaji || raw?.title?.english || "Sans titre",
      english: raw?.title?.english ?? null,
    },
    coverImage:
      raw?.coverImage?.large ||
      raw?.coverImage?.medium ||
      "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/default.jpg",
    format: raw?.format ?? null,
    episodes: raw?.episodes ?? null,
    chapters: raw?.chapters ?? null,
    seasonYear: raw?.seasonYear ?? raw?.startDate?.year ?? null,
    startDate: raw?.startDate
      ? {
          year: raw.startDate.year ?? null,
          month: raw.startDate.month ?? null,
          day: raw.startDate.day ?? null,
        }
      : null,
    averageScore: raw?.averageScore ?? null,
    relations: (raw?.relations?.edges ?? [])
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .filter((e: any) => e?.node && !e.node.isAdult)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((e: any) => ({
        relationType: String(e.relationType ?? "OTHER"),
        node: {
          id: Number(e.node.id),
          type: (e.node.type === "MANGA" ? "MANGA" : "ANIME") as MediaType,
          isAdult: Boolean(e.node.isAdult),
          title: {
            romaji: e.node.title?.romaji || e.node.title?.english || "Sans titre",
            english: e.node.title?.english ?? null,
          },
          coverImage:
            e.node.coverImage?.large ||
            e.node.coverImage?.medium ||
            "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/default.jpg",
          format: e.node.format ?? null,
          episodes: e.node.episodes ?? null,
          chapters: e.node.chapters ?? null,
          seasonYear: e.node.seasonYear ?? e.node.startDate?.year ?? null,
          startDate: e.node.startDate
            ? {
                year: e.node.startDate.year ?? null,
                month: e.node.startDate.month ?? null,
                day: e.node.startDate.day ?? null,
              }
            : null,
          averageScore: e.node.averageScore ?? null,
        },
      })),
  };
}

/**
 * Traverses PREQUEL & SEQUEL edges up to 3 compact batched GraphQL hops so any
 * season (e.g. Attack on Titan S3) reconstructs the full chronological franchise timeline.
 */
async function expandSeasonTimelineGraph(
  rootNode: RawRelationMediaNode
): Promise<Map<number, RawRelationMediaNode>> {
  const nodesById = new Map<number, RawRelationMediaNode>();
  nodesById.set(rootNode.id, rootNode);

  const chainQuery = `
    query ($ids: [Int]) {
      Page(page: 1, perPage: 20) {
        media(id_in: $ids, isAdult: false) {
          id
          type
          title { romaji english }
          coverImage { large medium }
          format
          episodes
          chapters
          seasonYear
          startDate { year month day }
          averageScore
          relations {
            edges {
              relationType
              node {
                id
                type
                isAdult
                title { romaji english }
                coverImage { large medium }
                format
                episodes
                chapters
                seasonYear
                startDate { year month day }
                averageScore
              }
            }
          }
        }
      }
    }
  `;

  let frontier = new Set<number>();
  for (const edge of rootNode.relations) {
    if (
      edge.node &&
      !edge.node.isAdult &&
      edge.node.type === rootNode.type &&
      (edge.relationType === "PREQUEL" || edge.relationType === "SEQUEL") &&
      !nodesById.has(edge.node.id)
    ) {
      frontier.add(edge.node.id);
    }
  }

  // Up to 3 compact batched hops (handles franchises up to 7+ seasons cleanly)
  for (let hop = 0; hop < 3 && frontier.size > 0 && nodesById.size < 16; hop++) {
    const batchIds = Array.from(frontier).slice(0, 10);
    frontier = new Set<number>();

    try {
      const hopData = await queryAniList(chainQuery, { ids: batchIds }, 600);
      const mediaArr = hopData?.Page?.media ?? [];
      for (const raw of mediaArr) {
        if (!raw?.id) continue;
        const parsed = rawMediaToTimelineNode(raw);
        nodesById.set(parsed.id, parsed);
        for (const edge of parsed.relations) {
          if (
            edge.node &&
            !edge.node.isAdult &&
            edge.node.type === rootNode.type &&
            (edge.relationType === "PREQUEL" || edge.relationType === "SEQUEL") &&
            !nodesById.has(edge.node.id)
          ) {
            frontier.add(edge.node.id);
          }
        }
      }
    } catch {
      break;
    }
  }

  return nodesById;
}

/** `demoFallback: false` throws during an outage, so that a kept page is never replaced by demo data. */
export async function fetchMediaDetail(
  id: number,
  { demoFallback = true, onFirst }: { demoFallback?: boolean; onFirst?: (media: MediaDetail) => void } = {}
): Promise<MediaDetail | null> {
  try {
    const query = `
      query ($id: Int) {
        Media(id: $id) {
          ${MEDIA_FRAGMENT}
          source
          countryOfOrigin
          hashtag
          siteUrl
          allStudios: studios { nodes { name } }
          characters(sort: [ROLE, RELEVANCE], perPage: 10) {
            edges {
              role
              node { id name { full } image { large } }
              voiceActors(language: JAPANESE, sort: [RELEVANCE]) {
                name { full }
                image { large }
                languageV2
              }
            }
          }
          relations {
            edges {
              relationType
              node {
                id type isAdult
                title { romaji english }
                coverImage { large medium }
                format averageScore
                countryOfOrigin status
                episodes chapters volumes seasonYear
                startDate { year month day }
              }
            }
          }
          recommendations(sort: [RATING_DESC], perPage: 8) {
            nodes {
              mediaRecommendation {
                ${MEDIA_FRAGMENT}
              }
            }
          }
          stats {
            scoreDistribution { score amount }
          }
          streamingEpisodes { title thumbnail url site }
        }
      }
    `;

    const data = await queryAniList(query, { id }, 300);
    if (!data?.Media) return null;
    const rawDetail = normalizeMediaDetail(data.Media);
    // Scores and the season chain take several more requests: the page can already open
    onFirst?.(rawDetail);
    const enrichedDetailBatch = await enrichMediaWithMalScores<MediaItem>([
      rawDetail,
      ...rawDetail.recommendations,
    ]);
    const detail: MediaDetail = {
      ...rawDetail,
      ...enrichedDetailBatch[0],
      recommendations: enrichedDetailBatch.slice(1),
    };

    // Reconstruct full chronological seasons & sequels chain (Saison 1 -> Saison N + canon movies)
    try {
      const rootNode = rawMediaToTimelineNode(data.Media);
      const graph = await expandSeasonTimelineGraph(rootNode);
      const chronology = buildSeasonChronology(detail.id, graph);
      detail.seasonTimeline = chronology.timeline;
      detail.prevSeason = chronology.prevSeason;
      detail.nextSeason = chronology.nextSeason;
    } catch {
      detail.seasonTimeline = [];
      detail.prevSeason = null;
      detail.nextSeason = null;
    }

    return detail;
  } catch (err) {
    if (err instanceof Error && err.message === "AniList HTTP 404") return null;
    if (!demoFallback) throw err;
    const seed = getSeedData();
    const match = seed.all.find((m) => m.id === id);
    // An AniList outage must not look like a missing title (a 404 would unindex the page)
    if (!match) throw err;
    return {
      ...match,
      source: "MANGA",
      countryOfOrigin: "JP",
      hashtag: null,
      siteUrl: `https://anilist.co/${match.type.toLowerCase()}/${match.id}`,
      studios: match.studio ? [match.studio] : [],
      tags: match.genres.map((g, i) => ({ name: g, rank: 90 - i * 8 })),
      characters: [],
      relations: [],
      recommendations: seed.all
        .filter((m) => m.id !== id && m.type === match.type)
        .slice(0, 6),
      scoreDistribution: [
        { score: 50, amount: 120 },
        { score: 60, amount: 340 },
        { score: 70, amount: 1120 },
        { score: 80, amount: 3840 },
        { score: 90, amount: 6420 },
        { score: 100, amount: 4210 },
      ],
      streamingEpisodes: [],
    };
  }
}

/** Breaks and announced sequels, 50 titles at a time: each answer is given as soon as it arrives. */
export async function fetchReleaseInfo(
  ids: number[],
  onPart: (part: Map<number, ReleaseInfo>) => void
): Promise<void> {
  const query = `
    query ($ids: [Int]) {
      Page(perPage: 50) {
        media(id_in: $ids, type: ANIME) {
          id status episodes
          nextAiringEpisode { episode airingAt }
          relations { edges { relationType node { type status startDate { year month day } } } }
        }
      }
    }
  `;
  for (let i = 0; i < ids.length; i += 50) {
    const data = await queryAniList(query, { ids: ids.slice(i, i + 50) }, 3600);
    onPart(
      new Map(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (data?.Page?.media ?? []).map((m: any) => [
          m.id,
          {
            status: m.status ?? null,
            episodes: m.episodes ?? null,
            nextAiringEpisode: m.nextAiringEpisode ?? null,
            sequels: upcomingSequels(
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (m.relations?.edges ?? []).map((e: any) => ({ relationType: e.relationType, media: e.node }))
            ),
          },
        ])
      )
    );
  }
}

export interface FetchWeeklyScheduleOptions {
  /** Throws when AniList does not answer, instead of an empty week. */
  strict?: boolean;
  /** Calendar week offset from the current week (clamped to -4..+4). */
  weekOffset?: number;
  /** Optional explicit Monday date key (YYYY-MM-DD) in the viewer's local timezone. */
  mondayKey?: string;
}

/**
 * Fetches the authentic Monday -> Sunday weekly anime release schedule directly
 * from AniList `airingSchedules` (with a ±24h UTC buffer so every browser timezone
 * from UTC-12 to UTC+14 has complete local Monday..Sunday coverage).
 *
 * Strictly returns ONLY real AniList scheduled episodes — never falls back to
 * fabricated or stale demo seed dates.
 */
export async function fetchWeeklySchedule(
  options?: FetchWeeklyScheduleOptions
): Promise<AiringScheduleItem[]> {
  try {
    const clampedOffset = Math.max(
      -4,
      Math.min(4, Math.trunc(options?.weekOffset ?? 0))
    );

    let mondayUtcMs: number;
    const explicitMonday = options?.mondayKey
      ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(options.mondayKey.trim())
      : null;

    if (explicitMonday) {
      const y = Number(explicitMonday[1]);
      const m = Number(explicitMonday[2]);
      const d = Number(explicitMonday[3]);
      const parsed = Date.UTC(y, m - 1, d, 0, 0, 0);
      const nowMs = Date.now();
      // Guard against absurd dates (> 45 days away from today)
      if (Number.isFinite(parsed) && Math.abs(parsed - nowMs) <= 45 * 86400 * 1000) {
        mondayUtcMs = parsed;
      } else {
        const now = new Date();
        const utcDayMon0 = (now.getUTCDay() + 6) % 7;
        mondayUtcMs =
          Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - utcDayMon0) +
          clampedOffset * 7 * 86400 * 1000;
      }
    } else {
      const now = new Date();
      const utcDayMon0 = (now.getUTCDay() + 6) % 7; // Mon=0..Sun=6
      mondayUtcMs =
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - utcDayMon0) +
        clampedOffset * 7 * 86400 * 1000;
    }

    // ±24h buffer around Monday 00:00 UTC .. Sunday 23:59 UTC so any viewer timezone gets full 7 days
    const startSec = Math.floor(mondayUtcMs / 1000) - 86400;
    const endSec = Math.floor(mondayUtcMs / 1000) + 8 * 86400;

    const query = `
      query ($start: Int, $end: Int) {
        page1: Page(page: 1, perPage: 50) {
          airingSchedules(airingAt_greater: $start, airingAt_lesser: $end, sort: TIME) {
            id airingAt episode timeUntilAiring
            media { ${MEDIA_FRAGMENT} }
          }
        }
        page2: Page(page: 2, perPage: 50) {
          airingSchedules(airingAt_greater: $start, airingAt_lesser: $end, sort: TIME) {
            id airingAt episode timeUntilAiring
            media { ${MEDIA_FRAGMENT} }
          }
        }
        page3: Page(page: 3, perPage: 50) {
          airingSchedules(airingAt_greater: $start, airingAt_lesser: $end, sort: TIME) {
            id airingAt episode timeUntilAiring
            media { ${MEDIA_FRAGMENT} }
          }
        }
        page4: Page(page: 4, perPage: 50) {
          airingSchedules(airingAt_greater: $start, airingAt_lesser: $end, sort: TIME) {
            id airingAt episode timeUntilAiring
            media { ${MEDIA_FRAGMENT} }
          }
        }
      }
    `;

    const data = await queryAniList(query, { start: startSec, end: endSec }, 180);
    const combined = [
      ...(data.page1?.airingSchedules ?? []),
      ...(data.page2?.airingSchedules ?? []),
      ...(data.page3?.airingSchedules ?? []),
      ...(data.page4?.airingSchedules ?? []),
    ];

    const seen = new Set<string>();
    const filtered: AiringScheduleItem[] = [];
    for (const s of combined) {
      if (
        !s?.media ||
        s.media.isAdult ||
        s.media.format === "MUSIC" ||
        typeof s.airingAt !== "number" ||
        s.airingAt <= 0 ||
        typeof s.episode !== "number" ||
        s.episode <= 0
      ) {
        continue;
      }
      const dedupeKey = `${s.media.id}-${s.episode}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      filtered.push({
        id: s.id,
        airingAt: s.airingAt,
        episode: s.episode,
        timeUntilAiring: s.timeUntilAiring,
        media: normalizeMedia(s.media),
      });
    }

    const enrichedScheduleMedia = await enrichMediaWithMalScores(
      filtered.map((s) => s.media)
    );
    const enrichedSchedule = filtered.map((slot, idx) => ({
      ...slot,
      media: enrichedScheduleMedia[idx] ?? slot.media,
    }));

    enrichedSchedule.sort((a, b) => a.airingAt - b.airingAt);
    return enrichedSchedule;
  } catch (err) {
    if (options?.strict) throw err;
    return [];
  }
}

/**
 * Dedicated 1-click Weekly Episode Tracker feed:
 * Fetches BOTH episodes already aired in the last 7 days (most recent first)
 * AND upcoming episodes in the next 7 days (soonest first) in one GraphQL batch.
 */
export async function fetchWeeklyEpisodeTrackerSchedule(strict = false): Promise<AiringScheduleItem[]> {
  const seed = getSeedData();
  try {
    // Same question for ten minutes, so that the answer can be kept
    const nowSec = Math.floor(Date.now() / 600_000) * 600;
    const pastStart = nowSec - 7 * 86400;
    const futureEnd = nowSec + 7 * 86400;

    const query = `
      query ($pastStart: Int, $now: Int, $futureEnd: Int) {
        recent1: Page(page: 1, perPage: 50) {
          airingSchedules(airingAt_greater: $pastStart, airingAt_lesser: $now, sort: TIME_DESC) {
            id airingAt episode timeUntilAiring
            media { ${MEDIA_FRAGMENT} }
          }
        }
        recent2: Page(page: 2, perPage: 50) {
          airingSchedules(airingAt_greater: $pastStart, airingAt_lesser: $now, sort: TIME_DESC) {
            id airingAt episode timeUntilAiring
            media { ${MEDIA_FRAGMENT} }
          }
        }
        recent3: Page(page: 3, perPage: 50) {
          airingSchedules(airingAt_greater: $pastStart, airingAt_lesser: $now, sort: TIME_DESC) {
            id airingAt episode timeUntilAiring
            media { ${MEDIA_FRAGMENT} }
          }
        }
        upcoming1: Page(page: 1, perPage: 50) {
          airingSchedules(airingAt_greater: $now, airingAt_lesser: $futureEnd, sort: TIME) {
            id airingAt episode timeUntilAiring
            media { ${MEDIA_FRAGMENT} }
          }
        }
        upcoming2: Page(page: 2, perPage: 50) {
          airingSchedules(airingAt_greater: $now, airingAt_lesser: $futureEnd, sort: TIME) {
            id airingAt episode timeUntilAiring
            media { ${MEDIA_FRAGMENT} }
          }
        }
        upcoming3: Page(page: 3, perPage: 50) {
          airingSchedules(airingAt_greater: $now, airingAt_lesser: $futureEnd, sort: TIME) {
            id airingAt episode timeUntilAiring
            media { ${MEDIA_FRAGMENT} }
          }
        }
      }
    `;

    const data = await queryAniList(
      query,
      { pastStart, now: nowSec, futureEnd },
      180,
      "episodes"
    );

    const combined = [
      ...(data.recent1?.airingSchedules ?? []),
      ...(data.recent2?.airingSchedules ?? []),
      ...(data.recent3?.airingSchedules ?? []),
      ...(data.upcoming1?.airingSchedules ?? []),
      ...(data.upcoming2?.airingSchedules ?? []),
      ...(data.upcoming3?.airingSchedules ?? []),
    ];

    const seen = new Set<number>();
    const filtered: AiringScheduleItem[] = [];
    for (const s of combined) {
      if (!s?.media || s.media.isAdult || s.media.format === "MUSIC") continue;
      if (seen.has(s.id)) continue;
      seen.add(s.id);
      filtered.push({
        id: s.id,
        airingAt: s.airingAt,
        episode: s.episode,
        timeUntilAiring: s.timeUntilAiring,
        media: normalizeMedia(s.media),
      });
    }

    if (filtered.length > 0) {
      const enrichedTrackerMedia = await enrichMediaWithMalScores(
        filtered.map((s) => s.media)
      );
      return filtered.map((slot, idx) => ({
        ...slot,
        media: enrichedTrackerMedia[idx] ?? slot.media,
      }));
    }
    return seed.airing;
  } catch (err) {
    if (strict) throw err;
    return seed.airing;
  }
}

export interface SeasonalBucket {
  id: string;
  label: string;
  sublabel: string;
  isCurrent?: boolean;
  isNext?: boolean;
  items: MediaItem[];
}

const SEASON_ORDER = ["WINTER", "SPRING", "SUMMER", "FALL"] as const;
const SEASON_FR_MAP: Record<string, string> = {
  WINTER: "Hiver",
  SPRING: "Printemps",
  SUMMER: "Été",
  FALL: "Automne",
};

function getCurrentSeasonIndex(month0: number): number {
  if (month0 <= 2) return 0; // WINTER
  if (month0 <= 5) return 1; // SPRING
  if (month0 <= 8) return 2; // SUMMER
  return 3; // FALL
}

export async function fetchSeasonalCalendarData(strict = false): Promise<SeasonalBucket[]> {
  const now = new Date();
  const baseYear = now.getFullYear();
  const baseIdx = getCurrentSeasonIndex(now.getMonth());

  // Compute Current season + next 4 upcoming seasons dynamically
  const targets = Array.from({ length: 5 }, (_, offset) => {
    const total = baseIdx + offset;
    const season = SEASON_ORDER[total % 4];
    const year = baseYear + Math.floor(total / 4);
    return {
      key: `s${offset}`,
      id: `${season}_${year}`,
      season,
      year,
      label: `${SEASON_FR_MAP[season]} ${year}`,
      sublabel:
        offset === 0
          ? "Saison en cours"
          : offset === 1
            ? "Prochaine saison"
            : "À venir",
      isCurrent: offset === 0,
      isNext: offset === 1,
    };
  });

  try {
    const seasonPages = (seasons: { key: string; season: string; year: number; page: number }[]) =>
        seasons.map(
            (t) => `
          ${t.key}_${t.page}: Page(page: ${t.page}, perPage: 50) {
            media(
              type: ANIME
              season: ${t.season}
              seasonYear: ${t.year}
              sort: POPULARITY_DESC
              isAdult: false
            ) {
              ${MEDIA_FRAGMENT}
            }
          }`
          )
          .join("\n");
    // The current and next seasons hold more than one page. Two questions: AniList limits the size of each
    const [near, far] = await Promise.all([
      queryAniList(
        `query { ${seasonPages(targets.slice(0, 2).flatMap((t) => [1, 2].map((page) => ({ ...t, page }))))} }`,
        {},
        600
      ),
      queryAniList(
        `query { ${seasonPages(targets.slice(2).map((t) => ({ ...t, page: 1 })))}
        tba: Page(page: 1, perPage: 50) {
          media(
            type: ANIME
            status: NOT_YET_RELEASED
            sort: POPULARITY_DESC
            isAdult: false
          ) {
            ${MEDIA_FRAGMENT}
          }
        }
        }`,
        {},
        600
      ),
    ]);
    const data = { ...near, ...far };

    const buckets: SeasonalBucket[] = targets.map((t) => ({
      id: t.id,
      label: t.label,
      sublabel: t.sublabel,
      isCurrent: t.isCurrent,
      isNext: t.isNext,
      items: [1, 2].flatMap((page) => data?.[`${t.key}_${page}`]?.media ?? []).map(normalizeMedia),
    }));

    // Announced TBA (unreleased anime without an exact upcoming season, or top anticipated)
    const tbaRaw: MediaItem[] = (data?.tba?.media ?? []).map(normalizeMedia);
    const tbaOnly = tbaRaw.filter((m) => !m.season || !m.seasonYear);
    buckets.push({
      id: "ANNOUNCED",
      label: "Annoncés",
      sublabel: "Prochainement (TBA)",
      items: tbaOnly.length >= 6 ? tbaOnly : tbaRaw,
    });

    // Enrich all seasonal buckets in one single deduplicated MAL batch
    const flatSeasonMedia = buckets.flatMap((b) => b.items);
    const enrichedSeasonMedia = await enrichMediaWithMalScores(flatSeasonMedia);
    let sCursor = 0;
    const enrichedBuckets = buckets.map((b) => {
      const slice = enrichedSeasonMedia.slice(sCursor, sCursor + b.items.length);
      sCursor += b.items.length;
      return { ...b, items: slice };
    });

    return enrichedBuckets;
  } catch (err) {
    if (strict) throw err;
    return [];
  }
}
