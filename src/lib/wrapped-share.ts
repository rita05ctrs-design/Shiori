import type { ShioriWrappedSummary } from "./stats.ts";

/** Short names used in links for the archetype titles of `resolveViewerArchetype`. */
export const ARCHETYPE_KEYS: Record<string, string> = {
  encre: "Bibliothécaire de l'Encre",
  marathon: "Chroniqueur Infatigable",
  esthete: "Esthète des Chefs-d'Œuvre",
  mondes: "Arpenteur d'Autres Mondes",
  detective: "Détective du Nocturne",
  poete: "Poète du Quotidien",
  epopees: "Stratège des Grandes Épopées",
  curateur: "Curateur Shiori",
};

export interface WrappedShare {
  year: number;
  episodes: number;
  chapters: number;
  days: number;
  meanScore: number | null;
  archetype: string;
  mediaIds: number[];
}

/** The whole recap fits in the link: totals and media ids only, never a name or free text. */
export function encodeWrappedShare(wrapped: ShioriWrappedSummary): string {
  const key =
    Object.keys(ARCHETYPE_KEYS).find((k) => ARCHETYPE_KEYS[k] === wrapped.archetype.title) ??
    "curateur";
  return [
    wrapped.year,
    wrapped.episodesWatched,
    wrapped.chaptersRead,
    Math.round(wrapped.estimatedDays),
    wrapped.meanScore === null ? "x" : Math.round(wrapped.meanScore * 10),
    key,
    wrapped.topTitles.map((entry) => entry.mediaId).join("."),
  ].join("-");
}

export function parseWrappedShare(raw: string): WrappedShare | null {
  const m =
    /^(20\d{2})-(\d{1,6})-(\d{1,6})-(\d{1,5})-(x|\d{1,3})-([a-z]{1,12})-((?:\d{1,8}(?:\.\d{1,8}){0,2})?)$/.exec(
      raw
    );
  if (!m || !Object.hasOwn(ARCHETYPE_KEYS, m[6])) return null;
  const meanScore = m[5] === "x" ? null : Number(m[5]) / 10;
  if (meanScore !== null && meanScore > 10) return null;
  return {
    year: Number(m[1]),
    episodes: Number(m[2]),
    chapters: Number(m[3]),
    days: Number(m[4]),
    meanScore,
    archetype: ARCHETYPE_KEYS[m[6]],
    mediaIds: m[7] ? m[7].split(".").map(Number) : [],
  };
}

export function describeWrappedShare(share: WrappedShare): string {
  const n = (value: number) => value.toLocaleString("fr-FR");
  return [
    share.episodes > 0 && `${n(share.episodes)} épisode${share.episodes > 1 ? "s" : ""}`,
    share.chapters > 0 && `${n(share.chapters)} chapitre${share.chapters > 1 ? "s" : ""}`,
    share.days > 0 && `${n(share.days)} jour${share.days > 1 ? "s" : ""} devant l'écran`,
    share.meanScore !== null && `${share.meanScore.toLocaleString("fr-FR")}/10 de moyenne`,
  ]
    .filter(Boolean)
    .join(", ");
}
