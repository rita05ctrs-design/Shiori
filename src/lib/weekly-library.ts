import type { LibraryEntry, MediaType } from "@/types/media";

export type LibrarySectionTab = "anime" | "manga";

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
  if (tabParam === "manga") return "manga";
  if (tabParam === "anime") return "anime";
  if (mediaType === "MANGA") return "manga";
  return "anime";
}
