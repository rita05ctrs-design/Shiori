import type { AiringScheduleItem, MediaItem } from "@/types/media";

export interface CalendarMonthCell {
  dateKey: string; // YYYY-MM-DD
  dayOfMonth: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  airingCount: number;
  premiereCount: number;
}

const dateKeyFmtCache = new Map<string, Intl.DateTimeFormat>();
const airTimeFmtCache = new Map<string, Intl.DateTimeFormat>();

function getCachedDateKeyFormatter(timeZone?: string): Intl.DateTimeFormat {
  const key = timeZone || "__local__";
  let fmt = dateKeyFmtCache.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    dateKeyFmtCache.set(key, fmt);
  }
  return fmt;
}

function getCachedAirTimeFormatter(timeZone?: string): Intl.DateTimeFormat {
  const key = timeZone || "__local__";
  let fmt = airTimeFmtCache.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone,
    });
    airTimeFmtCache.set(key, fmt);
  }
  return fmt;
}

export function formatDateKeyInTimezone(date: Date, timeZone?: string): string {
  try {
    const parts = getCachedDateKeyFormatter(timeZone).formatToParts(date);
    const y = parts.find((p) => p.type === "year")?.value ?? String(date.getFullYear());
    const m = parts.find((p) => p.type === "month")?.value ?? String(date.getMonth() + 1).padStart(2, "0");
    const d = parts.find((p) => p.type === "day")?.value ?? String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  } catch {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
}

export function formatTimeInTimezone(unixSec: number, timeZone?: string): string {
  if (!Number.isFinite(unixSec) || unixSec <= 0) return "Heure inconnue";
  try {
    return new Date(unixSec * 1000).toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone,
    });
  } catch {
    return new Date(unixSec * 1000).toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }
}

export interface CalendarWeekDay {
  dateKey: string; // YYYY-MM-DD in active timezone
  dayOfWeekIndex: number; // 0 = Monday ... 6 = Sunday
  weekdayUpper: string; // e.g. "LUNDI"
  weekdayShort: string; // e.g. "Lun"
  shortDate: string; // e.g. "07/12"
  isToday: boolean;
  isPastDay: boolean;
}

function parseDateKeyParts(dateKey: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (!Number.isFinite(year) || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function formatUtcNoonKey(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Returns the exact YYYY-MM-DD key of the Monday for `date` in `timeZone`,
 * optionally shifted by `weekOffset` calendar weeks (zero DST drift).
 */
export function getMondayDateKey(
  date: Date,
  timeZone?: string,
  weekOffset = 0
): string {
  const todayKey = formatDateKeyInTimezone(date, timeZone);
  const parts = parseDateKeyParts(todayKey);
  if (!parts) return todayKey;
  const anchorUtc = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0));
  const monOffset = (anchorUtc.getUTCDay() + 6) % 7; // Mon=0 ... Sun=6
  const mondayUtc = new Date(
    Date.UTC(parts.year, parts.month - 1, parts.day - monOffset + weekOffset * 7, 12, 0, 0)
  );
  return formatUtcNoonKey(mondayUtc);
}

/**
 * Builds the authentic Monday -> Sunday 7-day calendar week for the given anchor date,
 * week offset, timezone, and UI locale.
 */
export function buildMondayToSundayWeek(options: {
  anchorDate: Date;
  weekOffset?: number;
  timeZone?: string;
  locale?: string;
}): {
  mondayKey: string;
  sundayKey: string;
  days: CalendarWeekDay[];
} {
  const { anchorDate, weekOffset = 0, timeZone, locale = "fr-FR" } = options;
  const todayKey = formatDateKeyInTimezone(anchorDate, timeZone);
  const mondayKey = getMondayDateKey(anchorDate, timeZone, weekOffset);
  const monParts = parseDateKeyParts(mondayKey) ?? {
    year: anchorDate.getUTCFullYear(),
    month: anchorDate.getUTCMonth() + 1,
    day: anchorDate.getUTCDate(),
  };

  const longDayFmt = new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" });
  const shortDayFmt = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  const shortDateFmt = new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
  });

  const days: CalendarWeekDay[] = Array.from({ length: 7 }, (_, i) => {
    const dayUtc = new Date(Date.UTC(monParts.year, monParts.month - 1, monParts.day + i, 12, 0, 0));
    const dateKey = formatUtcNoonKey(dayUtc);
    const weekdayUpper = longDayFmt.format(dayUtc).toUpperCase();
    const rawShort = shortDayFmt.format(dayUtc).replace(/\.$/, "");
    const weekdayShort = rawShort ? rawShort.charAt(0).toUpperCase() + rawShort.slice(1) : rawShort;
    const shortDate = shortDateFmt.format(dayUtc).replace(/\.$/, "");

    return {
      dateKey,
      dayOfWeekIndex: i,
      weekdayUpper,
      weekdayShort,
      shortDate,
      isToday: dateKey === todayKey,
      isPastDay: dateKey < todayKey,
    };
  });

  return {
    mondayKey: days[0].dateKey,
    sundayKey: days[6].dateKey,
    days,
  };
}

/**
 * Formats an authentic Unix timestamp as compact local release time:
 * "13h50" in French, "13:50" in other locales. Never fabricates unknown times.
 */
export function formatCompactAirTime(
  unixSec: number,
  timeZone?: string,
  lang = "fr"
): string {
  if (!Number.isFinite(unixSec) || unixSec <= 0) return "--:--";
  try {
    const parts = getCachedAirTimeFormatter(timeZone).formatToParts(new Date(unixSec * 1000));
    let hour = parts.find((p) => p.type === "hour")?.value ?? "00";
    const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
    if (hour === "24") hour = "00";
    return lang === "fr" ? `${hour}h${minute}` : `${hour}:${minute}`;
  } catch {
    const d = new Date(unixSec * 1000);
    const hour = String(d.getHours()).padStart(2, "0");
    const minute = String(d.getMinutes()).padStart(2, "0");
    return lang === "fr" ? `${hour}h${minute}` : `${hour}:${minute}`;
  }
}

/**
 * Extracts an authentic season + episode label strictly when the official title
 * explicitly states a season number (never invents "Saison 1" for unnumbered sequels).
 */
export function formatAuthenticEpisodeLabel(
  titles: Array<string | null | undefined>,
  episode: number,
  labels: { seasonLabel: string; episodeLabel: string; epShortLabel: string },
  totalEpisodes?: number | null
): string {
  const epCount =
    typeof totalEpisodes === "number" && Number.isFinite(totalEpisodes) && totalEpisodes > 0
      ? `${episode}/${Math.trunc(totalEpisodes)}`
      : `${episode}`;
  for (const raw of titles) {
    if (!raw) continue;
    const explicit =
      /(?:season|saison)\s*(\d{1,2})\b/i.exec(raw) ??
      /\b(\d{1,2})(?:nd|rd|th)\s+season\b/i.exec(raw);
    if (explicit) {
      const seasonNum = Number(explicit[1]);
      if (Number.isFinite(seasonNum) && seasonNum >= 1 && seasonNum <= 30) {
        return `${labels.seasonLabel} ${seasonNum} · ${labels.epShortLabel} ${epCount}`;
      }
    }
  }
  return `${labels.episodeLabel} ${epCount}`;
}

/**
 * Computes a super-compact, high-impact relative countdown label for an upcoming
 * release timestamp ("Bientôt", "Dans 45m", "Dans 2h15", "Demain", "Dans 3j", or null if past).
 */
export function formatCompactCountdown(
  airingAtSec: number,
  nowMs: number,
  labels: {
    soon: string;
    tomorrow: string;
    inMinutes: (m: number) => string;
    inHours: (h: number) => string;
    inHoursMinutes: (h: number, m: string) => string;
    inDays: (d: number) => string;
  }
): string | null {
  if (!Number.isFinite(airingAtSec) || !Number.isFinite(nowMs)) return null;
  const diffSec = Math.floor(airingAtSec - nowMs / 1000);
  if (diffSec <= 0) return null;
  if (diffSec < 60) return labels.soon;
  const totalMin = Math.floor(diffSec / 60);
  if (totalMin < 60) return labels.inMinutes(totalMin);
  const totalHours = Math.floor(totalMin / 60);
  const remMin = totalMin % 60;
  if (totalHours < 24) {
    if (remMin === 0) return labels.inHours(totalHours);
    return labels.inHoursMinutes(totalHours, String(remMin).padStart(2, "0"));
  }
  const days = Math.floor(totalHours / 24);
  if (days === 1) return labels.tomorrow;
  return labels.inDays(days);
}

/**
 * Builds a Monday-first 6-week (or 5-week) month grid populated strictly from authentic
 * AniList airing timestamps and recorded seasonal premiere `startDate`s (zero invented times).
 */
export function buildMonthCalendarGrid(
  year: number,
  month0Based: number,
  airingItems: AiringScheduleItem[],
  seasonalItems: MediaItem[],
  options?: { timeZone?: string; today?: Date }
): {
  cells: CalendarMonthCell[];
  airingByDate: Record<string, AiringScheduleItem[]>;
  premieresByDate: Record<string, MediaItem[]>;
} {
  const tz = options?.timeZone;
  const todayKey = formatDateKeyInTimezone(options?.today ?? new Date(), tz);

  const airingByDate: Record<string, AiringScheduleItem[]> = {};
  for (const slot of airingItems) {
    if (!slot.airingAt || slot.airingAt <= 0) continue;
    const key = formatDateKeyInTimezone(new Date(slot.airingAt * 1000), tz);
    (airingByDate[key] ??= []).push(slot);
  }
  for (const k of Object.keys(airingByDate)) {
    airingByDate[k].sort((a, b) => a.airingAt - b.airingAt);
  }

  const premieresByDate: Record<string, MediaItem[]> = {};
  const seenPremiere = new Set<string>();
  for (const m of seasonalItems) {
    const sd = m.startDate;
    if (!sd?.year || !sd?.month || !sd?.day) continue;
    const key = `${sd.year}-${String(sd.month).padStart(2, "0")}-${String(sd.day).padStart(2, "0")}`;
    const dedupe = `${key}:${m.id}`;
    if (seenPremiere.has(dedupe)) continue;
    seenPremiere.add(dedupe);
    (premieresByDate[key] ??= []).push(m);
  }

  const firstOfMonth = new Date(year, month0Based, 1);
  // Monday = 0 ... Sunday = 6
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month0Based + 1, 0).getDate();
  const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

  const cells: CalendarMonthCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const d = new Date(year, month0Based, 1 - startOffset + i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    cells.push({
      dateKey: key,
      dayOfMonth: d.getDate(),
      inCurrentMonth: d.getMonth() === month0Based && d.getFullYear() === year,
      isToday: key === todayKey,
      airingCount: airingByDate[key]?.length ?? 0,
      premiereCount: premieresByDate[key]?.length ?? 0,
    });
  }

  return { cells, airingByDate, premieresByDate };
}

/** Titles by month of release ("2027-01"), the earliest month first; those without a month come last, under "tba". */
export function groupByMonth<T extends Pick<MediaItem, "startDate">>(items: T[]): { key: string; items: T[] }[] {
  const months = new Map<string, T[]>();
  for (const item of items) {
    const { year, month } = item.startDate ?? {};
    const key = year && month ? `${year}-${String(month).padStart(2, "0")}` : "tba";
    months.set(key, [...(months.get(key) ?? []), item]);
  }
  // Digits sort before letters, so "tba" ends up last
  return [...months].sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, list]) => ({ key, items: list }));
}
