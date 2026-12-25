/** Days on which an episode or chapter was ticked: local dates (YYYY-MM-DD), oldest first. */
const MAX_DAYS = 800;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function localDay(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function previousDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return localDay(new Date(y, m - 1, d - 1));
}

/** Merges lists coming from the browser or the cloud, keeping only real dates. */
export function mergeActiveDays(...lists: unknown[]): string[] {
  const days = lists
    .flatMap((list) => (Array.isArray(list) ? list : []))
    .filter((d): d is string => typeof d === "string" && DAY_RE.test(d));
  return [...new Set(days)].sort().slice(-MAX_DAYS);
}

export function withActiveDay(days: string[], day = localDay()): string[] {
  return days.includes(day) ? days : mergeActiveDays(days, [day]);
}

/** The streak still holds today until midnight, even before today's first episode. */
export function computeStreak(activeDays: string[], today = localDay()) {
  const days = new Set(activeDays);
  const doneToday = days.has(today);
  let current = 0;
  for (let day = doneToday ? today : previousDay(today); days.has(day); day = previousDay(day)) {
    current += 1;
  }
  let best = 0;
  let run = 0;
  let last = "";
  for (const day of [...days].sort()) {
    run = last && previousDay(day) === last ? run + 1 : 1;
    best = Math.max(best, run);
    last = day;
  }
  return { current, best, doneToday };
}
