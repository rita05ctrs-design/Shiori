import type { LibraryEntry } from "../types/media.ts";

export interface PartialDate {
  year?: number | null;
  month?: number | null;
  day?: number | null;
}

export interface ReleaseInfo {
  status: string | null;
  episodes: number | null;
  nextAiringEpisode: { episode: number; airingAt: number } | null;
  /** Release dates of the announced sequels that are not out yet */
  sequels: PartialDate[];
}

/** Release dates of the anime sequels announced but not out. */
export function upcomingSequels(
  relations: { relationType: string; media: { type?: string; status?: string | null; startDate?: PartialDate | null } | null }[]
): PartialDate[] {
  return relations
    .filter((r) => r.relationType === "SEQUEL" && r.media?.type === "ANIME" && r.media.status === "NOT_YET_RELEASED")
    .map((r) => r.media?.startDate ?? {});
}

/** A weekly anime always has its next episode within 7 days: more than that is a break. */
const BREAK_MS = 7.5 * 24 * 60 * 60 * 1000;

/** When the anime is between two parts: what is known of its return (`{}` when nothing is). */
export function returnDate(info: ReleaseInfo, nowMs: number): PartialDate | null {
  if (info.status === "RELEASING") {
    const next = info.nextAiringEpisode;
    if (!next || next.episode <= 1 || next.airingAt * 1000 - nowMs <= BREAK_MS) return null;
    const at = new Date(next.airingAt * 1000);
    return { year: at.getFullYear(), month: at.getMonth() + 1, day: at.getDate() };
  }
  if (info.status === "HIATUS") return {};
  if (info.status !== "FINISHED" || info.sequels.length === 0) return null;
  const rank = (d: PartialDate) => (d.year ?? 9999) * 10_000 + (d.month ?? 99) * 100 + (d.day ?? 99);
  return [...info.sequels].sort((a, b) => rank(a) - rank(b))[0];
}

/** Everything released has been watched and more is coming: neither "watching" nor "completed". */
export function entryReturnDate(
  entry: Pick<LibraryEntry, "type" | "status" | "progress">,
  info: ReleaseInfo | undefined,
  nowMs: number
): PartialDate | null {
  if (!info || entry.type !== "ANIME") return null;
  const released = info.nextAiringEpisode ? info.nextAiringEpisode.episode - 1 : info.episodes;
  const caughtUp =
    entry.status === "COMPLETED" ||
    (entry.status === "WATCHING" && released !== null && released > 0 && entry.progress >= released);
  return caughtUp ? returnDate(info, nowMs) : null;
}

/** Everything released is watched and the anime is on a break: nothing to tick for now. */
export function isOnBreak(
  entry: Pick<LibraryEntry, "type" | "status" | "progress"> | undefined,
  nextAiringEpisode: ReleaseInfo["nextAiringEpisode"] | undefined,
  nowMs: number
): boolean {
  if (!entry || !nextAiringEpisode) return false;
  return entryReturnDate(entry, { status: "RELEASING", episodes: null, nextAiringEpisode, sequels: [] }, nowMs) !== null;
}

export function formatReturnDate({ year, month, day }: PartialDate, locale: string, nowMs: number): string {
  if (!year) return "";
  if (!month) return String(year);
  const sameYear = year === new Date(nowMs).getFullYear();
  return new Date(year, month - 1, day ?? 1).toLocaleDateString(locale, {
    day: day ? "numeric" : undefined,
    month: day ? "short" : "long",
    year: day && sameYear ? undefined : "numeric",
  });
}
