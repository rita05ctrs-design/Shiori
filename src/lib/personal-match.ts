import type { LibraryEntry } from "@/types/media";

export interface PersonalMatch {
  /** 0 to 100 */
  percent: number;
  lovedGenres: string[];
  weakGenres: string[];
  /** Title of the library this one is close to, and that the user loved */
  closeTo: string | null;
}

/** What the user's own library says about a title, out of 10; null when it says nothing. */
function taste(entry: LibraryEntry): number | null {
  if (entry.isFavorite) return 10;
  if (entry.score) return entry.score;
  if (entry.status === "DROPPED") return 3;
  return entry.status === "COMPLETED" ? 7 : null;
}

/** Verdict shown next to a percentage; the texts are translated by the caller. */
export function matchLabel(percent: number): { text: string; color: string } {
  if (percent >= 80) return { text: "Tu vas sûrement adorer", color: "text-emerald-400" };
  if (percent >= 68) return { text: "Tu devrais aimer", color: "text-emerald-400" };
  if (percent >= 55) return { text: "Ça peut te plaire", color: "text-amber-300" };
  return { text: "Pas trop ton style", color: "text-rose-400" };
}

export const MIN_TASTES = 5;

/** Would this user like the title? Computed from the library alone; null under MIN_TASTES rated titles. */
export function computePersonalMatch(
  library: LibraryEntry[],
  media: { id: number; genres: string[]; closeIds: number[]; communityScore: number | null }
): PersonalMatch | null {
  const tastes = library.flatMap((entry) => {
    const value = entry.mediaId === media.id ? null : taste(entry);
    return value === null ? [] : [{ entry, value }];
  });
  if (tastes.length < MIN_TASTES || !media.genres.length) return null;

  // Three neutral votes at 6 keep one lone title from deciding for a whole genre
  const genres = media.genres.map((name) => {
    const values = tastes.filter((x) => x.entry.genres.includes(name)).map((x) => x.value);
    return { name, count: values.length, score: (values.reduce((a, b) => a + b, 18)) / (values.length + 3) };
  });
  const genreScore = genres.reduce((sum, g) => sum + g.score, 0) / genres.length;
  const close = tastes
    .filter((x) => media.closeIds.includes(x.entry.mediaId))
    .sort((a, b) => b.value - a.value);
  const community = media.communityScore ?? 7;
  const outOfTen = close.length
    ? genreScore * 0.45 + (close.reduce((sum, x) => sum + x.value, 0) / close.length) * 0.3 + community * 0.25
    : genreScore * 0.65 + community * 0.35;

  const known = genres.filter((g) => g.count >= 2).sort((a, b) => b.score - a.score);
  return {
    percent: Math.round(Math.min(98, Math.max(5, outOfTen * 10))),
    lovedGenres: known.filter((g) => g.score >= 7).slice(0, 2).map((g) => g.name),
    weakGenres: known.filter((g) => g.score < 6).slice(-1).map((g) => g.name),
    closeTo: close[0]?.value >= 8 ? close[0].entry.title : null,
  };
}
