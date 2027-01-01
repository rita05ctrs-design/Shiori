import type {
  CustomCollection,
  LibraryEntry,
  LibraryStatus,
  MediaType,
} from "@/types/media";
import { matchesYearFilter } from "./year-eras.ts";

/** "WAITING": everything released is watched, more is coming (see waiting.ts) */
export type LibraryTab = "ALL" | "WAITING" | LibraryStatus;

export type ProgressFilter =
  | "ALL"
  | "STARTED"
  | "NOT_STARTED"
  | "ALMOST_DONE"
  | "COMPLETE";

export type ScoreFilter = "ALL" | "9" | "8" | "7" | "6" | "UNRATED";

export type LibrarySortKey =
  | "UPDATED"
  | "FAVORITE_RANK"
  | "SCORE"
  | "TITLE"
  | "PROGRESS"
  | "YEAR";

export interface LibraryFilterState {
  status: LibraryTab;
  mediaType: "ALL" | MediaType;
  genre: string; // "ALL" or genre name
  year: string; // "ALL" or YYYY
  season: string; // "ALL" | "WINTER" | "SPRING" | "SUMMER" | "FALL"
  studio: string; // "ALL" or studio name
  format: string; // "ALL" or format
  scoreFilter: ScoreFilter;
  progressFilter: ProgressFilter;
  favoritesOnly: boolean;
  collectionId: string; // "ALL" or collection.id
  search: string;
}

export const DEFAULT_LIBRARY_FILTERS: LibraryFilterState = {
  status: "ALL",
  mediaType: "ALL",
  genre: "ALL",
  year: "ALL",
  season: "ALL",
  studio: "ALL",
  format: "ALL",
  scoreFilter: "ALL",
  progressFilter: "ALL",
  favoritesOnly: false,
  collectionId: "ALL",
  search: "",
};

/**
 * Strictly clamps progress so it is always a safe non-negative integer
 * and never exceeds known episode/chapter limits (`totalUnits`).
 * When `totalUnits` is null/unknown (ongoing series or manga with unknown chapters),
 * allows unbounded non-negative progress cleanly.
 */
export function clampProgress(rawProgress: number, totalUnits: number | null): number {
  const safe = Number.isFinite(rawProgress) ? Math.floor(rawProgress) : 0;
  const nonNegative = Math.max(0, safe);
  if (typeof totalUnits === "number" && Number.isFinite(totalUnits) && totalUnits > 0) {
    return Math.min(Math.floor(totalUnits), nonNegative);
  }
  return nonNegative;
}

/**
 * Computes the next progress, status, and completion metadata when incrementing
 * or decrementing an entry's episode/chapter counter.
 */
export function computeProgressStep(
  entry: Pick<LibraryEntry, "progress" | "totalUnits" | "status" | "completedAt" | "startedAt">,
  delta: number,
  todayIso = new Date().toISOString().slice(0, 10)
): {
  changed: boolean;
  progress: number;
  status: LibraryStatus;
  reachedEnd: boolean;
  startedAt: string | null | undefined;
  completedAt: string | null | undefined;
} {
  const nextProgress = clampProgress(entry.progress + delta, entry.totalUnits);
  if (nextProgress === entry.progress) {
    return {
      changed: false,
      progress: entry.progress,
      status: entry.status,
      reachedEnd: false,
      startedAt: entry.startedAt,
      completedAt: entry.completedAt,
    };
  }

  const reachedEnd = Boolean(
    entry.totalUnits && entry.totalUnits > 0 && nextProgress >= entry.totalUnits
  );

  let nextStatus: LibraryStatus = entry.status;
  if (reachedEnd) {
    nextStatus = "COMPLETED";
  } else if (entry.status === "PLAN_TO_WATCH" && nextProgress > 0) {
    nextStatus = "WATCHING";
  } else if (entry.status === "COMPLETED" && delta < 0 && entry.totalUnits && nextProgress < entry.totalUnits) {
    nextStatus = "WATCHING";
  }

  const startedAt =
    entry.startedAt ?? (nextProgress > 0 && entry.progress === 0 ? todayIso : entry.startedAt);
  const completedAt = reachedEnd ? entry.completedAt ?? todayIso : entry.completedAt;

  return {
    changed: true,
    progress: nextProgress,
    status: nextStatus,
    reachedEnd,
    startedAt,
    completedAt,
  };
}

/**
 * Computes safe percentage progress for display. Returns null when totalUnits is unknown
 * and the title is not yet marked COMPLETED.
 */
export function getProgressPercent(entry: Pick<LibraryEntry, "progress" | "totalUnits" | "status">): number | null {
  if (entry.totalUnits && entry.totalUnits > 0) {
    return Math.min(100, Math.round((entry.progress / entry.totalUnits) * 100));
  }
  if (entry.status === "COMPLETED") return 100;
  return null;
}

/**
 * Applies all combined Library filters & sorting deterministically.
 */
export function filterAndSortLibrary(
  library: LibraryEntry[],
  filters: LibraryFilterState,
  sortBy: LibrarySortKey,
  options?: {
    favoriteRankMap?: Map<number, number>;
    collections?: CustomCollection[];
    waiting?: Map<number, unknown>;
  }
): LibraryEntry[] {
  const q = filters.search.trim().toLowerCase();
  const activeCollection =
    filters.collectionId !== "ALL"
      ? options?.collections?.find((c) => c.id === filters.collectionId) ?? null
      : null;
  const collectionSet = activeCollection ? new Set(activeCollection.mediaIds) : null;
  const favMap = options?.favoriteRankMap ?? new Map<number, number>();

  return library
    .filter((e) => {
      if (filters.status === "ALL") return true;
      return (options?.waiting?.has(e.mediaId) ? "WAITING" : e.status) === filters.status;
    })
    .filter((e) => (filters.mediaType === "ALL" ? true : e.type === filters.mediaType))
    .filter((e) => (filters.favoritesOnly ? e.isFavorite : true))
    .filter((e) => (collectionSet ? collectionSet.has(e.mediaId) : true))
    .filter((e) => (filters.genre === "ALL" ? true : e.genres.includes(filters.genre)))
    .filter((e) => matchesYearFilter(e.seasonYear, filters.year))
    .filter((e) =>
      filters.season === "ALL"
        ? true
        : (e.season ?? "").toUpperCase() === filters.season.toUpperCase()
    )
    .filter((e) =>
      filters.studio === "ALL" ? true : (e.studio ?? "") === filters.studio
    )
    .filter((e) =>
      filters.format === "ALL" ? true : (e.format ?? "") === filters.format
    )
    .filter((e) => {
      if (filters.scoreFilter === "ALL") return true;
      if (filters.scoreFilter === "UNRATED") return e.score === null;
      const min = Number(filters.scoreFilter);
      return e.score !== null && e.score >= min;
    })
    .filter((e) => {
      if (filters.progressFilter === "ALL") return true;
      if (filters.progressFilter === "NOT_STARTED") return e.progress === 0;
      if (filters.progressFilter === "STARTED") return e.progress > 0;
      if (filters.progressFilter === "COMPLETE") {
        return (
          e.status === "COMPLETED" ||
          Boolean(e.totalUnits && e.totalUnits > 0 && e.progress >= e.totalUnits)
        );
      }
      if (filters.progressFilter === "ALMOST_DONE") {
        if (!e.totalUnits || e.totalUnits <= 0) return false;
        const ratio = e.progress / e.totalUnits;
        return ratio >= 0.75 && ratio < 1;
      }
      return true;
    })
    .filter((e) => {
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        (e.nativeTitle ?? "").toLowerCase().includes(q) ||
        (e.studio ?? "").toLowerCase().includes(q) ||
        (e.notes ?? "").toLowerCase().includes(q) ||
        e.genres.some((g) => g.toLowerCase().includes(q))
      );
    })
    .sort((a, b) => {
      if (sortBy === "FAVORITE_RANK") {
        const ra = favMap.get(a.mediaId) ?? Number.MAX_SAFE_INTEGER;
        const rb = favMap.get(b.mediaId) ?? Number.MAX_SAFE_INTEGER;
        if (ra !== rb) return ra - rb;
        return (b.score ?? -1) - (a.score ?? -1);
      }
      if (sortBy === "SCORE") return (b.score ?? -1) - (a.score ?? -1);
      if (sortBy === "TITLE") return a.title.localeCompare(b.title);
      if (sortBy === "PROGRESS") return b.progress - a.progress;
      if (sortBy === "YEAR") return (b.seasonYear ?? 0) - (a.seasonYear ?? 0);
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? "");
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Generates an RFC-4180 CSV export of the user's library.
 */
export function libraryToCsv(entries: LibraryEntry[]): string {
  const headers = [
    "mediaId",
    "type",
    "title",
    "status",
    "progress",
    "totalUnits",
    "score",
    "isFavorite",
    "format",
    "season",
    "seasonYear",
    "studio",
    "genres",
    "startedAt",
    "completedAt",
    "notes",
  ];
  const rows = entries.map((e) =>
    [
      e.mediaId,
      e.type,
      e.title,
      e.status,
      e.progress,
      e.totalUnits ?? "",
      e.score ?? "",
      e.isFavorite ? "true" : "false",
      e.format ?? "",
      e.season ?? "",
      e.seasonYear ?? "",
      e.studio ?? "",
      e.genres.join(" | "),
      e.startedAt ?? "",
      e.completedAt ?? "",
      e.notes ?? "",
    ]
      .map(escapeCsvCell)
      .join(",")
  );
  return [headers.join(","), ...rows].join("\n");
}

export type PendingLibraryMutation =
  | { type: "upsert"; entry: LibraryEntry; mutatedAt: number }
  | { type: "delete"; mediaId: number; mutatedAt: number };

/** Integer columns reject decimals (a MyAnimeList score gives 67.4) and one bad row fails the whole batch. */
export function toDbInteger(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.round(value)) : null;
}

/**
 * Deduplicates library entries by numeric `mediaId` (keeping the newest `updatedAt`)
 * and normalizes progress/mediaId types so lookups and updates never miss.
 */
export function sanitizeLibraryEntries(entries: readonly LibraryEntry[]): LibraryEntry[] {
  const byId = new Map<number, LibraryEntry>();
  for (const raw of entries) {
    if (!raw || typeof raw !== "object") continue;
    const mediaId = Number(raw.mediaId);
    if (!Number.isInteger(mediaId) || mediaId <= 0) continue;
    const normalized: LibraryEntry = {
      ...raw,
      mediaId,
      progress: clampProgress(Number(raw.progress ?? 0), raw.totalUnits ?? null),
    };
    const prev = byId.get(mediaId);
    if (!prev) {
      byId.set(mediaId, normalized);
    } else {
      const prevTs = Date.parse(prev.updatedAt || "") || 0;
      const nextTs = Date.parse(normalized.updatedAt || "") || 0;
      if (nextTs >= prevTs) {
        byId.set(mediaId, normalized);
      }
    }
  }
  return Array.from(byId.values());
}

/**
 * Merges a freshly fetched cloud library snapshot with any pending/in-flight local
 * mutations so background re-hydration can NEVER revert a recent `+1` episode click.
 */
export function mergeLibraryWithPendingMutations(
  cloudEntries: readonly LibraryEntry[],
  pendingMutations: ReadonlyMap<number, PendingLibraryMutation>,
  fetchStartedAt?: number
): LibraryEntry[] {
  const cleanCloud = sanitizeLibraryEntries(cloudEntries);
  if (pendingMutations.size === 0) return cleanCloud;

  const byId = new Map<number, LibraryEntry>(cleanCloud.map((e) => [e.mediaId, e]));

  for (const [mediaId, mut] of pendingMutations.entries()) {
    const cloudEntry = byId.get(mediaId);
    const cloudUpdatedMs = cloudEntry ? Date.parse(cloudEntry.updatedAt || "") || 0 : 0;
    const isFresherThanFetch =
      fetchStartedAt === undefined || mut.mutatedAt >= fetchStartedAt - 1500;
    const isFresherThanCloud = mut.mutatedAt >= cloudUpdatedMs;

    if (isFresherThanFetch || isFresherThanCloud) {
      if (mut.type === "delete") {
        byId.delete(mediaId);
      } else {
        byId.set(mediaId, mut.entry);
      }
    }
  }

  return Array.from(byId.values());
}

/**
 * Combines a guest library with the account's cloud library at sign-in, without losing either.
 * On conflict the cloud entry wins (score, notes, dates), unless the guest progressed further.
 * `toUpload` lists only the entries the cloud does not have yet.
 */
export function mergeGuestLibrary(
  cloudEntries: readonly LibraryEntry[],
  guestEntries: readonly LibraryEntry[]
): { library: LibraryEntry[]; toUpload: LibraryEntry[] } {
  const byId = new Map(sanitizeLibraryEntries(cloudEntries).map((e) => [e.mediaId, e]));
  const toUpload: LibraryEntry[] = [];

  for (const guest of sanitizeLibraryEntries(guestEntries)) {
    const cloud = byId.get(guest.mediaId);
    if (cloud && guest.progress <= cloud.progress) continue;
    const merged: LibraryEntry = cloud
      ? {
          ...cloud,
          progress: guest.progress,
          progressVolumes: Math.max(cloud.progressVolumes ?? 0, guest.progressVolumes ?? 0),
          status: guest.status,
          score: cloud.score ?? guest.score,
          notes: cloud.notes || guest.notes,
          completedAt: cloud.completedAt ?? guest.completedAt,
          updatedAt: guest.updatedAt,
        }
      : guest;
    byId.set(guest.mediaId, merged);
    toUpload.push(merged);
  }

  return { library: Array.from(byId.values()), toUpload };
}

/** Restores the pending cloud writes saved in localStorage, only for the account that made them. */
export function parsePendingMutations(
  raw: string | null,
  userId: string
): Map<number, PendingLibraryMutation> {
  const out = new Map<number, PendingLibraryMutation>();
  if (!raw) return out;
  try {
    const saved = JSON.parse(raw) as { userId?: string; items?: unknown };
    if (saved?.userId !== userId || !Array.isArray(saved.items)) return out;
    for (const item of saved.items as PendingLibraryMutation[]) {
      if (!item || !Number.isFinite(item.mutatedAt)) continue;
      const mediaId = Number(item.type === "upsert" ? item.entry?.mediaId : item.mediaId);
      if (Number.isInteger(mediaId) && mediaId > 0) out.set(mediaId, item);
    }
  } catch {
    // corrupted storage: nothing to restore
  }
  return out;
}

/** Server-owned `_shiori*` keys kept in `stats_summary`: a profile sync must never drop them. */
export function pickServerOwnedStats(summary: unknown): Record<string, unknown> {
  if (!summary || typeof summary !== "object" || Array.isArray(summary)) return {};
  return Object.fromEntries(
    Object.entries(summary as Record<string, unknown>).filter(([key]) => key.startsWith("_shiori"))
  );
}

export interface RealtimeEpisodeStatus {
  totalEpisodes: number | null;
  currentAiredEpisode: number | null;
  nextEpisode: number | null;
  nextAiringAt: number | null;
  isReleasing: boolean;
  isFinished: boolean;
  isUpcoming: boolean;
}

/**
 * Resolves an anime's explicit real-time aired episode and final episode count.
 * Hydration-safe: never calls `Date.now()` when `nowMs` is undefined.
 */
export function resolveRealtimeEpisodeStatus(options: {
  type?: MediaType | null;
  episodes?: number | null;
  status?: string | null;
  nextAiringEpisode?: { episode: number; airingAt?: number | null } | null;
  latestAiredEpisodeOverride?: number | null;
  nowMs?: number;
}): RealtimeEpisodeStatus {
  if (options.type === "MANGA") {
    return {
      totalEpisodes: null,
      currentAiredEpisode: null,
      nextEpisode: null,
      nextAiringAt: null,
      isReleasing: false,
      isFinished: false,
      isUpcoming: false,
    };
  }

  const totalEpisodes =
    typeof options.episodes === "number" &&
    Number.isFinite(options.episodes) &&
    options.episodes > 0
      ? Math.trunc(options.episodes)
      : null;

  const status = (options.status ?? "").toUpperCase();
  const nextEpObj =
    options.nextAiringEpisode &&
    typeof options.nextAiringEpisode.episode === "number" &&
    Number.isFinite(options.nextAiringEpisode.episode) &&
    options.nextAiringEpisode.episode > 0
      ? options.nextAiringEpisode
      : null;

  const nextEpisode = nextEpObj ? Math.trunc(nextEpObj.episode) : null;
  const nextAiringAt =
    nextEpObj &&
    typeof nextEpObj.airingAt === "number" &&
    Number.isFinite(nextEpObj.airingAt) &&
    nextEpObj.airingAt > 0
      ? Math.trunc(nextEpObj.airingAt)
      : null;

  const nowMs =
    typeof options.nowMs === "number" && Number.isFinite(options.nowMs)
      ? options.nowMs
      : undefined;

  let airedFromNext: number | null = null;
  if (nextEpisode !== null) {
    const hasAlreadyAired =
      nextAiringAt !== null && nowMs !== undefined && nextAiringAt * 1000 <= nowMs;
    airedFromNext = hasAlreadyAired ? nextEpisode : Math.max(0, nextEpisode - 1);
  }

  const overrideAired =
    typeof options.latestAiredEpisodeOverride === "number" &&
    Number.isFinite(options.latestAiredEpisodeOverride) &&
    options.latestAiredEpisodeOverride >= 0
      ? Math.trunc(options.latestAiredEpisodeOverride)
      : null;

  let aired: number | null = null;
  if (airedFromNext !== null && overrideAired !== null) {
    aired = Math.max(airedFromNext, overrideAired);
  } else if (airedFromNext !== null) {
    aired = airedFromNext;
  } else if (overrideAired !== null) {
    aired = overrideAired;
  }

  if (aired !== null && totalEpisodes !== null) {
    aired = Math.min(aired, totalEpisodes);
  }

  if (status === "FINISHED") {
    return {
      totalEpisodes,
      currentAiredEpisode: totalEpisodes ?? aired,
      nextEpisode: null,
      nextAiringAt: null,
      isReleasing: false,
      isFinished: true,
      isUpcoming: false,
    };
  }

  if (status === "NOT_YET_RELEASED") {
    return {
      totalEpisodes,
      currentAiredEpisode: 0,
      nextEpisode,
      nextAiringAt,
      isReleasing: false,
      isFinished: false,
      isUpcoming: true,
    };
  }

  if (status === "RELEASING" || nextEpObj !== null) {
    const nextIsStrictlyFuture =
      nextAiringAt !== null && nowMs !== undefined && nextAiringAt * 1000 > nowMs;
    if (
      totalEpisodes !== null &&
      aired !== null &&
      aired >= totalEpisodes &&
      !nextIsStrictlyFuture
    ) {
      return {
        totalEpisodes,
        currentAiredEpisode: totalEpisodes,
        nextEpisode: null,
        nextAiringAt: null,
        isReleasing: false,
        isFinished: true,
        isUpcoming: false,
      };
    }

    return {
      totalEpisodes,
      currentAiredEpisode: aired,
      nextEpisode,
      nextAiringAt,
      isReleasing: true,
      isFinished: false,
      isUpcoming: false,
    };
  }

  return {
    totalEpisodes,
    currentAiredEpisode: totalEpisodes ?? aired,
    nextEpisode,
    nextAiringAt,
    isReleasing: false,
    isFinished: false,
    isUpcoming: false,
  };
}

export const QUICK_PROGRESS_PAGE_SIZE = 36;

export interface QuickProgressRange {
  index: number;
  start: number;
  end: number;
  label: string;
}

/**
 * Splits a media's real-time available episode/chapter list into compact 36-unit range tabs
 * (e.g. 1–36, 37–64, 73–108...) stopping strictly at the real end of the anime or
 * at the latest episode aired right now (never adding infinite or unaired episodes).
 */
export function buildQuickProgressRanges(options: {
  totalUnits: number | null;
  status?: string | null;
  currentProgress?: number;
  nextAiringEpisode?: { episode: number; airingAt?: number | null } | null;
  nowMs?: number;
  pageSize?: number;
}): {
  ranges: QuickProgressRange[];
  effectiveTotal: number;
  isAiringCapped: boolean;
} {
  const pageSize = Math.max(1, Math.trunc(options.pageSize ?? QUICK_PROGRESS_PAGE_SIZE));
  const progress = Math.max(0, Math.trunc(options.currentProgress ?? 0));
  const knownTotal =
    typeof options.totalUnits === "number" && options.totalUnits > 0
      ? Math.trunc(options.totalUnits)
      : null;

  const status = (options.status ?? "").toUpperCase();

  // Compute exact real-time aired episode count when AniList provides nextAiringEpisode
  let airedCount: number | null = null;
  if (
    options.nextAiringEpisode &&
    typeof options.nextAiringEpisode.episode === "number" &&
    options.nextAiringEpisode.episode > 0
  ) {
    const nextEp = Math.trunc(options.nextAiringEpisode.episode);
    const airingAt = options.nextAiringEpisode.airingAt;
    const nowMs = options.nowMs;
    const hasAlreadyAired =
      typeof airingAt === "number" &&
      airingAt > 0 &&
      typeof nowMs === "number" &&
      airingAt * 1000 <= nowMs;
    airedCount = hasAlreadyAired ? nextEp : Math.max(0, nextEp - 1);
  }

  let effectiveTotal = 0;
  let isAiringCapped = false;

  if (status === "NOT_YET_RELEASED") {
    effectiveTotal = progress > 0 ? progress : 0;
    isAiringCapped = true;
  } else if (status === "RELEASING" && airedCount !== null) {
    // Strictly stop at the latest real-time aired episode (never show unaired episodes)
    const clampedAired = knownTotal !== null ? Math.min(airedCount, knownTotal) : airedCount;
    effectiveTotal =
      knownTotal !== null
        ? Math.min(knownTotal, Math.max(clampedAired, progress))
        : Math.max(clampedAired, progress);
    isAiringCapped = knownTotal === null || effectiveTotal < knownTotal;
  } else if (knownTotal !== null) {
    // Finished / known total: strictly stop at the exact end of the anime/manga
    effectiveTotal = knownTotal;
  } else if (airedCount !== null) {
    // Ongoing without known total, but real-time nextAiringEpisode is known (e.g. Detective Conan)
    effectiveTotal = Math.max(airedCount, progress);
    isAiringCapped = true;
  } else {
    // Unknown total and no airing schedule (e.g. ongoing manga): never fabricate extra units
    effectiveTotal = progress;
  }

  effectiveTotal = Math.min(Math.max(0, effectiveTotal), 5000);

  if (effectiveTotal === 0) {
    return { ranges: [], effectiveTotal: 0, isAiringCapped };
  }

  const pageCount = Math.ceil(effectiveTotal / pageSize);
  const ranges: QuickProgressRange[] = Array.from({ length: pageCount }, (_, index) => {
    const start = index * pageSize + 1;
    const end = Math.min((index + 1) * pageSize, effectiveTotal);
    return {
      index,
      start,
      end,
      label: start === end ? `${start}` : `${start}–${end}`,
    };
  });

  return { ranges, effectiveTotal, isAiringCapped };
}

export function getDefaultQuickProgressRangeIndex(
  ranges: readonly QuickProgressRange[],
  currentProgress: number
): number {
  if (ranges.length <= 1) return 0;
  const safeProgress = Math.max(0, Math.trunc(currentProgress));
  if (safeProgress <= 0) return 0;
  const match = ranges.findIndex((r) => safeProgress >= r.start && safeProgress <= r.end);
  if (match !== -1) return match;
  return ranges.length - 1;
}
