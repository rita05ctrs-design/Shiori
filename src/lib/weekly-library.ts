import type { WatchingAiringItem } from "@/app/api/anilist/watching-airing/route";
import type { LibraryEntry, MediaType } from "@/types/media";

export type LibrarySectionTab = "anime" | "weekly" | "manga";

export interface WeeklyLiveMetrics {
  latestAiredEpisode: number;
  behindCount: number;
  isCaughtUp: boolean;
  totalKnown: number | null;
  watchedPct: number;
  airedPct: number | null;
  nextEpisode: number | null;
  timeUntilNextSec: number | null;
}

export interface WeeklyLibraryRow {
  entry: LibraryEntry;
  airing: WatchingAiringItem;
  metrics: WeeklyLiveMetrics;
  /** 0 = Monday .. 6 = Sunday in local timezone, or null if no schedule timestamp exists */
  dayIndex: number | null;
  /** Broadcast timestamp in seconds used for day/time display */
  referenceAiringAt: number | null;
  isToday: boolean;
  isUnwatched: boolean;
  isCaughtUp: boolean;
  isUpcomingOnly: boolean;
}

export interface WeeklyDayBucket {
  /** 0..6 (Mon..Sun) or -1 for unknown day */
  dayIndex: number;
  isToday: boolean;
  rows: WeeklyLibraryRow[];
  unwatchedCount: number;
  watchedCount: number;
}

/**
 * Strict filter for all weekly episode schedules, checklists & "Ma liste" weekly views:
 * ONLY anime currently marked WATCHING ("En cours").
 * Never includes DROPPED, PLAN_TO_WATCH, ON_HOLD, COMPLETED, or MANGA.
 */
export function isWeeklyTrackedEntry(
  entry: Pick<LibraryEntry, "type" | "status"> | null | undefined
): boolean {
  return Boolean(entry && entry.type === "ANIME" && entry.status === "WATCHING");
}

/**
 * Filter for upcoming-season discovery lists ("Ma liste" in Seasonal Browser):
 * includes WATCHING and PLAN_TO_WATCH, strictly excluding DROPPED/ON_HOLD/COMPLETED.
 */
export function isSeasonalWatchlistEntry(
  entry: Pick<LibraryEntry, "status"> | null | undefined
): boolean {
  return Boolean(
    entry && (entry.status === "WATCHING" || entry.status === "PLAN_TO_WATCH")
  );
}

/**
 * Resolves the active top-level Library space tab without ever mixing Anime and Manga/Manhwa.
 */
export function resolveLibrarySectionTab(
  tabParam: string | null | undefined,
  mediaType?: "ALL" | MediaType | null
): LibrarySectionTab {
  if (tabParam === "weekly") return "weekly";
  if (tabParam === "manga") return "manga";
  if (tabParam === "anime") return "anime";
  if (mediaType === "MANGA") return "manga";
  return "anime";
}

/**
 * Converts a JS Date's weekday to ISO Monday-first index (0 = Mon .. 6 = Sun).
 */
export function getMondayFirstDayIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

/**
 * Resolves Monday-first day index (0 = Mon .. 6 = Sun) from an AniList unix timestamp (seconds).
 */
export function resolveBroadcastDayIndex(unixSec: number | null | undefined): number | null {
  if (typeof unixSec !== "number" || !Number.isFinite(unixSec) || unixSec <= 0) {
    return null;
  }
  return getMondayFirstDayIndex(new Date(unixSec * 1000));
}

function computeMetrics(
  entry: Pick<LibraryEntry, "progress" | "totalUnits" | "type" | "status">,
  airing: WatchingAiringItem
): WeeklyLiveMetrics | null {
  if (entry.type !== "ANIME") return null;
  const latestAired = Math.max(0, airing.latestAiredEpisode || 0);
  const nextEp = airing.nextAiringEpisode?.episode ?? null;
  const timeUntilNextSec = airing.nextAiringEpisode?.timeUntilAiring ?? null;

  if (latestAired <= 0 && !nextEp) return null;

  const behindCount = Math.max(0, latestAired - entry.progress);
  const isCaughtUp = latestAired > 0 && entry.progress >= latestAired;
  const totalKnown = entry.totalUnits ?? airing.episodes ?? null;

  const denominator = Math.max(
    totalKnown ?? 0,
    latestAired,
    entry.progress,
    nextEp ?? 1,
    1
  );

  const watchedPct = Math.min(100, Math.max(0, Math.round((entry.progress / denominator) * 100)));
  const airedPct =
    latestAired > 0
      ? Math.min(100, Math.max(watchedPct, Math.round((latestAired / denominator) * 100)))
      : null;

  return {
    latestAiredEpisode: latestAired,
    behindCount,
    isCaughtUp,
    totalKnown,
    watchedPct,
    airedPct,
    nextEpisode: nextEp,
    timeUntilNextSec,
  };
}

/**
 * Builds the dedicated weekly airing anime rows strictly from the user's library
 * (ONLY WATCHING anime that are currently RELEASING — never DROPPED, PLAN_TO_WATCH, or ON_HOLD).
 */
export function buildWeeklyLibraryRows(
  library: readonly LibraryEntry[],
  airingMap: ReadonlyMap<number, WatchingAiringItem>,
  nowMs = Date.now()
): WeeklyLibraryRow[] {
  const todayIndex = getMondayFirstDayIndex(new Date(nowMs));
  const rows: WeeklyLibraryRow[] = [];

  for (const entry of library) {
    if (!isWeeklyTrackedEntry(entry)) continue;

    const airing = airingMap.get(entry.mediaId);
    if (!airing) continue;

    const metrics = computeMetrics(entry, airing);
    if (!metrics) continue;

    const referenceAiringAt =
      airing.latestAiredAt ?? airing.nextAiringEpisode?.airingAt ?? null;
    const dayIndex = resolveBroadcastDayIndex(referenceAiringAt);
    const isToday = dayIndex !== null && dayIndex === todayIndex;
    const isUnwatched = metrics.latestAiredEpisode > 0 && metrics.behindCount > 0;
    const isCaughtUp = metrics.isCaughtUp;
    const isUpcomingOnly = metrics.latestAiredEpisode === 0 && metrics.nextEpisode !== null;

    rows.push({
      entry,
      airing,
      metrics,
      dayIndex,
      referenceAiringAt,
      isToday,
      isUnwatched,
      isCaughtUp,
      isUpcomingOnly,
    });
  }

  return rows.sort((a, b) => {
    // Unwatched aired shows first, then WATCHING before PLAN_TO_WATCH, then most behind, then newest update
    if (a.isUnwatched !== b.isUnwatched) return a.isUnwatched ? -1 : 1;
    if (a.entry.status !== b.entry.status) {
      return a.entry.status === "WATCHING" ? -1 : 1;
    }
    if (a.metrics.behindCount !== b.metrics.behindCount) {
      return b.metrics.behindCount - a.metrics.behindCount;
    }
    return (Date.parse(b.entry.updatedAt) || 0) - (Date.parse(a.entry.updatedAt) || 0);
  });
}

/**
 * Groups weekly anime rows by broadcast day starting from Today, then the rest of the week.
 */
export function groupWeeklyLibraryByDay(
  rows: readonly WeeklyLibraryRow[],
  todayIndex: number
): WeeklyDayBucket[] {
  const map = new Map<number, WeeklyLibraryRow[]>();
  for (const row of rows) {
    const key = row.dayIndex ?? -1;
    const list = map.get(key);
    if (list) list.push(row);
    else map.set(key, [row]);
  }

  // Order: Today first, then yesterday & recent days or Monday->Sunday starting from today
  const orderedDayKeys: number[] = [];
  for (let offset = 0; offset < 7; offset++) {
    const idx = (todayIndex + offset) % 7;
    if (map.has(idx)) orderedDayKeys.push(idx);
  }
  if (map.has(-1)) orderedDayKeys.push(-1);

  return orderedDayKeys.map((dayIndex) => {
    const list = map.get(dayIndex) ?? [];
    const sorted = [...list].sort((a, b) => {
      if (a.isUnwatched !== b.isUnwatched) return a.isUnwatched ? -1 : 1;
      if (a.metrics.behindCount !== b.metrics.behindCount) {
        return b.metrics.behindCount - a.metrics.behindCount;
      }
      return a.entry.title.localeCompare(b.entry.title);
    });
    const unwatchedCount = sorted.filter((r) => r.isUnwatched).length;
    const watchedCount = sorted.filter((r) => r.isCaughtUp).length;
    return {
      dayIndex,
      isToday: dayIndex === todayIndex,
      rows: sorted,
      unwatchedCount,
      watchedCount,
    };
  });
}
