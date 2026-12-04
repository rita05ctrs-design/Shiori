export type ExternalEpisodeRatingSource = "imdb" | "tvmaze" | "anidb";

export interface EpisodeGuideItem {
  /** Episode number within this AniList season entry (1..N) */
  number: number;
  /** IMDb / TVDB season number (if known) */
  seasonNumber: number | null;
  /** Episode number inside that IMDb / TVDB season */
  seasonEpisodeNumber: number | null;
  /** Absolute episode number for long-running series */
  absoluteNumber: number | null;
  title: string;
  titleEn: string | null;
  titleFr: string | null;
  titleJa: string | null;
  overview: string | null;
  airDate: string | null;
  runtime: number | null;
  thumbnail: string | null;
  /** External rating on a 0-10 scale */
  externalRating: number | null;
  externalRatingSource: ExternalEpisodeRatingSource | null;
  /** Vote count when provided (e.g. IMDb/OMDb) */
  externalVotes: number | null;
  /** Individual IMDb episode ID (ttXXXXXXX) when available */
  imdbEpisodeId: string | null;
  /** Direct IMDb URL for this episode (or season episodes page fallback) */
  imdbEpisodeUrl: string | null;
}

export interface AnimeEpisodeGuidePayload {
  mediaId: number;
  imdbId: string | null;
  imdbUrl: string | null;
  imdbSeasonUrl: string | null;
  imdbRating: number | null;
  imdbVotes: number | null;
  seasonNumber: number | null;
  totalEpisodes: number;
  ratingSource: ExternalEpisodeRatingSource | "mixed" | null;
  episodes: EpisodeGuideItem[];
}

export interface UserEpisodeRatingRecord {
  mediaId: number;
  episodeNumber: number;
  score: number;
  review: string;
  updatedAt: string;
  userId?: string | null;
  username?: string | null;
  displayName?: string;
  avatarUrl?: string | null;
}

export interface EpisodeCommunityReview {
  displayName: string;
  username: string | null;
  avatarUrl: string | null;
  score: number;
  review: string;
  updatedAt: string;
}

export interface EpisodeCommunitySummary {
  average: number;
  count: number;
  recentReviews: EpisodeCommunityReview[];
}

const IMDB_ID_RE = /^tt\d{5,12}$/i;

export function normalizeImdbId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return IMDB_ID_RE.test(trimmed) ? trimmed.toLowerCase() : null;
}

export function buildImdbUrls(
  imdbId: string | null,
  seasonNumber?: number | null,
  episodeImdbId?: string | null
): {
  imdbUrl: string | null;
  imdbSeasonUrl: string | null;
  imdbEpisodeUrl: string | null;
} {
  const validShow = normalizeImdbId(imdbId);
  const validEp = normalizeImdbId(episodeImdbId);
  const imdbUrl = validShow ? `https://www.imdb.com/title/${validShow}/` : null;
  const imdbSeasonUrl = validShow
    ? seasonNumber && seasonNumber > 0
      ? `https://www.imdb.com/title/${validShow}/episodes/?season=${Math.floor(seasonNumber)}`
      : `https://www.imdb.com/title/${validShow}/episodes/`
    : null;
  const imdbEpisodeUrl = validEp
    ? `https://www.imdb.com/title/${validEp}/`
    : imdbSeasonUrl;

  return { imdbUrl, imdbSeasonUrl, imdbEpisodeUrl };
}

export function getEpisodeScoreTier(score: number | null): {
  pillClass: string;
  cellClass: string;
  textClass: string;
  tier: "masterpiece" | "great" | "good" | "mixed" | "unrated";
} {
  if (score === null || !Number.isFinite(score) || score <= 0) {
    return {
      pillClass: "bg-white/[0.05] border-white/[0.1] text-[#8E93A6]",
      cellClass: "bg-white/[0.04] border-white/[0.08] text-[#8E93A6] hover:border-white/[0.2]",
      textClass: "text-[#8E93A6]",
      tier: "unrated",
    };
  }
  if (score >= 9.0) {
    return {
      pillClass: "bg-emerald-500/18 border-emerald-400/45 text-emerald-300",
      cellClass:
        "bg-emerald-500/20 border-emerald-400/45 text-emerald-200 hover:bg-emerald-500/30",
      textClass: "text-emerald-300",
      tier: "masterpiece",
    };
  }
  if (score >= 8.0) {
    return {
      pillClass: "bg-sky-500/16 border-sky-400/40 text-sky-200",
      cellClass: "bg-sky-500/18 border-sky-400/40 text-sky-200 hover:bg-sky-500/28",
      textClass: "text-sky-300",
      tier: "great",
    };
  }
  if (score >= 7.0) {
    return {
      pillClass: "bg-amber-500/16 border-amber-400/40 text-amber-200",
      cellClass: "bg-amber-500/16 border-amber-400/38 text-amber-200 hover:bg-amber-500/26",
      textClass: "text-amber-300",
      tier: "good",
    };
  }
  return {
    pillClass: "bg-rose-500/16 border-rose-400/40 text-rose-200",
    cellClass: "bg-rose-500/16 border-rose-400/38 text-rose-200 hover:bg-rose-500/26",
    textClass: "text-rose-300",
    tier: "mixed",
  };
}

export function sanitizeEpisodeRatingInput(input: {
  mediaId?: unknown;
  episodeNumber?: unknown;
  score?: unknown;
  review?: unknown;
}):
  | { ok: true; mediaId: number; episodeNumber: number; score: number; review: string }
  | { ok: false; error: string } {
  const mediaId = Number(input.mediaId);
  const episodeNumber = Number(input.episodeNumber);
  const rawScore = Number(input.score);

  if (!Number.isInteger(mediaId) || mediaId <= 0) {
    return { ok: false, error: "Identifiant d'animé invalide." };
  }
  if (!Number.isInteger(episodeNumber) || episodeNumber <= 0 || episodeNumber > 5000) {
    return { ok: false, error: "Numéro d'épisode invalide." };
  }
  if (!Number.isFinite(rawScore) || rawScore < 1 || rawScore > 10) {
    return { ok: false, error: "La note doit être comprise entre 1 et 10." };
  }

  // Round to nearest 0.5
  const score = Math.round(rawScore * 2) / 2;
  const review =
    typeof input.review === "string"
      ? input.review.replace(/\r\n/g, "\n").trim().slice(0, 400)
      : "";

  return { ok: true, mediaId, episodeNumber, score, review };
}

export function sanitizeStoredEpisodeRating(raw: unknown): UserEpisodeRatingRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const check = sanitizeEpisodeRatingInput({
    mediaId: r.mediaId,
    episodeNumber: r.episodeNumber,
    score: r.score,
    review: r.review,
  });
  if (!check.ok) return null;

  return {
    mediaId: check.mediaId,
    episodeNumber: check.episodeNumber,
    score: check.score,
    review: check.review,
    updatedAt:
      typeof r.updatedAt === "string" && !Number.isNaN(Date.parse(r.updatedAt))
        ? r.updatedAt
        : new Date().toISOString(),
    userId: typeof r.userId === "string" ? r.userId.slice(0, 80) : null,
    username: typeof r.username === "string" ? r.username.slice(0, 60) : null,
    displayName:
      typeof r.displayName === "string" && r.displayName.trim()
        ? r.displayName.trim().slice(0, 60)
        : "Membre Shiori",
    avatarUrl: typeof r.avatarUrl === "string" ? r.avatarUrl.slice(0, 500) : null,
  };
}

/**
 * Aggregates community episode ratings for a single anime mediaId, deduplicating
 * by (userId/username, episodeNumber) so each member counts once per episode.
 */
export function computeEpisodeCommunityMap(
  records: readonly UserEpisodeRatingRecord[],
  mediaId: number
): Record<number, EpisodeCommunitySummary> {
  const byEpUser = new Map<number, Map<string, UserEpisodeRatingRecord>>();

  for (const rec of records) {
    if (rec.mediaId !== mediaId) continue;
    const actorKey = (rec.userId || rec.username || rec.displayName || "anon").toLowerCase();
    let userMap = byEpUser.get(rec.episodeNumber);
    if (!userMap) {
      userMap = new Map();
      byEpUser.set(rec.episodeNumber, userMap);
    }
    const existing = userMap.get(actorKey);
    if (!existing || new Date(rec.updatedAt).getTime() >= new Date(existing.updatedAt).getTime()) {
      userMap.set(actorKey, rec);
    }
  }

  const out: Record<number, EpisodeCommunitySummary> = {};
  for (const [epNum, userMap] of byEpUser.entries()) {
    const list = Array.from(userMap.values());
    if (list.length === 0) continue;
    const sum = list.reduce((acc, item) => acc + item.score, 0);
    const average = Math.round((sum / list.length) * 10) / 10;
    const recentReviews = list
      .filter((item) => item.review.trim().length > 0)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, 6)
      .map((item) => ({
        displayName: item.displayName || item.username || "Membre Shiori",
        username: item.username ?? null,
        avatarUrl: item.avatarUrl ?? null,
        score: item.score,
        review: item.review,
        updatedAt: item.updatedAt,
      }));
    out[epNum] = { average, count: list.length, recentReviews };
  }

  return out;
}
