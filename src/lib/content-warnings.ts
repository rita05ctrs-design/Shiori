export type ContentWarningLevel = "ADULT" | "NUDITY" | "ECCHI";

export interface ContentWarningFlags {
  /** AniList non-spoiler "Nudity" tag rank (0-100), if present */
  nudityRank: number | null;
  /** High-signal visual sexual-content tags (non-spoiler, excluding purely historical/thematic tags) */
  visualSexualTags: string[];
}

export interface ContentWarningInfo {
  level: ContentWarningLevel;
  /** Very short label for posters & compact cards */
  badgeKey: string;
  /** Clear pill label for detail pages & hero banner */
  labelKey: string;
  /** Plain-language explanation key for tooltips & detail banner */
  detailKey: string;
  isAdult: boolean;
  isHentai: boolean;
  isEcchi: boolean;
  nudityRank: number | null;
  /** Up to 3 clean visual tags explaining the flag on detail pages */
  highlights: string[];
}

interface RawTagLike {
  name?: unknown;
  rank?: unknown;
  category?: unknown;
  isMediaSpoiler?: unknown;
  isAdult?: unknown;
}

/**
 * Explicit visual / fan-service tags that genuinely signal nudity or sexualized scenes.
 * Purely thematic / historical setting tags (e.g. "Prostitution" in The Apothecary Diaries,
 * "Human Trafficking", etc.) are intentionally excluded to avoid false positives.
 */
const VISUAL_SEXUAL_TAG_NAMES = new Set([
  "exhibitionism",
  "bondage",
  "sadism",
  "masochism",
  "tentacles",
  "hypersexuality",
  "fetish",
  "voyeurism",
  "femdom",
  "ahegao",
  "lactation",
  "large breasts",
  "flat chest",
  "handjob",
  "fellatio",
  "blowjob",
  "paizuri",
  "boobjob",
  "footjob",
  "threesome",
  "group sex",
  "orgasm",
  "masturbation",
  "public sex",
  "anal",
  "bdsm",
  "netorare",
  "cunnilingus",
  "squirting",
  "erotica",
  "hentai",
  "smut",
  "stripper",
  "wardrobe malfunction",
  "panty shot",
  "upskirt",
]);

const NUDITY_STRONG_RANK = 60;
const NUDITY_STANDALONE_RANK = 50;
const NUDITY_WITH_ECCHI_RANK = 40;
const VISUAL_SEXUAL_MIN_RANK = 55;

export function extractContentWarningFlags(
  rawTags: RawTagLike[] | undefined | null
): ContentWarningFlags | undefined {
  if (!Array.isArray(rawTags) || rawTags.length === 0) return undefined;

  let nudityRank: number | null = null;
  const visualSexualTags: { name: string; rank: number }[] = [];

  for (const tag of rawTags) {
    if (!tag || tag.isMediaSpoiler) continue;
    if (typeof tag.name !== "string") continue;

    const trimmed = tag.name.trim();
    const lower = trimmed.toLowerCase();
    const rank = typeof tag.rank === "number" && Number.isFinite(tag.rank) ? tag.rank : 0;

    if (lower === "nudity" || lower === "female nudity" || lower === "male nudity") {
      if (nudityRank === null || rank > nudityRank) {
        nudityRank = rank;
      }
      continue;
    }

    if (VISUAL_SEXUAL_TAG_NAMES.has(lower) && rank >= VISUAL_SEXUAL_MIN_RANK) {
      visualSexualTags.push({ name: trimmed, rank });
    }
  }

  // Sort strongest tags first & cap at 3 to keep payloads & UI crisp
  visualSexualTags.sort((a, b) => b.rank - a.rank);
  const topVisual = visualSexualTags.slice(0, 3).map((t) => t.name);

  if (nudityRank === null && topVisual.length === 0) return undefined;

  // Avoid carrying negligible nudity flags (< 40%) when there are no visual sexual tags
  if ((nudityRank === null || nudityRank < NUDITY_WITH_ECCHI_RANK) && topVisual.length === 0) {
    return undefined;
  }

  return {
    nudityRank: nudityRank !== null && nudityRank >= NUDITY_WITH_ECCHI_RANK ? nudityRank : null,
    visualSexualTags: topVisual,
  };
}

export interface ContentWarningSubject {
  isAdult?: boolean;
  genres?: string[];
  tags?: { name: string; rank: number; category?: string }[];
  contentWarningFlags?: ContentWarningFlags;
}

/**
 * Classifies an anime/manga/manhwa into a clear content warning badge without hiding it:
 * - ADULT: AniList `isAdult: true` or genre `Hentai`
 * - NUDITY: Strong `Nudity` tag (>= 60% with or without Ecchi, or >= 50% standalone)
 * - ECCHI: Genre `Ecchi` (with optional light nudity note if >= 40%)
 * - null: Clean / negligible fanservice (zero false positives on shows like Frieren, Apothecary Diaries, etc.)
 */
export function resolveContentWarning(
  subject: ContentWarningSubject | null | undefined
): ContentWarningInfo | null {
  if (!subject) return null;

  const genres = Array.isArray(subject.genres) ? subject.genres : [];
  const isHentai = genres.some((g) => g.toLowerCase() === "hentai");
  const isEcchi = genres.some((g) => g.toLowerCase() === "ecchi");
  const isAdult = Boolean(subject.isAdult) || isHentai;

  const flags =
    subject.contentWarningFlags ??
    (subject.tags && subject.tags.length > 0
      ? extractContentWarningFlags(subject.tags)
      : undefined);

  const nudityRank = flags?.nudityRank ?? null;
  const visualSexualTags = flags?.visualSexualTags ?? [];

  if (isAdult) {
    return {
      level: "ADULT",
      badgeKey: isHentai ? "18+ Hentai" : "18+",
      labelKey: isHentai ? "18+ · Hentai" : "18+ · Contenu adulte",
      detailKey: isHentai
        ? "Contenu pornographique explicite (Hentai) réservé aux adultes (18+)."
        : "Classé 18+ sur AniList : nudité explicite ou scènes réservées aux adultes.",
      isAdult: true,
      isHentai,
      isEcchi,
      nudityRank,
      highlights: visualSexualTags,
    };
  }

  if (nudityRank !== null && (nudityRank >= NUDITY_STRONG_RANK || (!isEcchi && nudityRank >= NUDITY_STANDALONE_RANK))) {
    return {
      level: "NUDITY",
      badgeKey: "Nudité",
      labelKey: isEcchi ? "Nudité & Ecchi" : "Nudité présente",
      detailKey: isEcchi
        ? "Contient de la nudité ou des scènes très suggestives (poitrine visible, tenues osées, fanservice prononcé)."
        : "Contient des scènes avec nudité ou contenu suggestif.",
      isAdult: false,
      isHentai: false,
      isEcchi,
      nudityRank,
      highlights: visualSexualTags,
    };
  }

  if (isEcchi) {
    const hasLightNudity = nudityRank !== null && nudityRank >= NUDITY_WITH_ECCHI_RANK;
    return {
      level: "ECCHI",
      badgeKey: "Ecchi",
      labelKey: hasLightNudity ? "Ecchi · Nudité légère" : "Ecchi · Fanservice",
      detailKey: hasLightNudity
        ? "Fanservice et nudité partielle présents (scènes suggestives ou poitrine visible)."
        : "Contient du fanservice, des blagues osées ou des tenues suggestives (Ecchi).",
      isAdult: false,
      isHentai: false,
      isEcchi: true,
      nudityRank,
      highlights: visualSexualTags,
    };
  }

  if (visualSexualTags.length >= 2) {
    return {
      level: "NUDITY",
      badgeKey: "Suggestif",
      labelKey: "Contenu suggestif",
      detailKey: "Contient des scènes ou thèmes visuellement osés / suggestifs.",
      isAdult: false,
      isHentai: false,
      isEcchi: false,
      nudityRank,
      highlights: visualSexualTags,
    };
  }

  return null;
}

/** Tasteful color tokens matching Shiori's dark cinema aesthetic */
export function getContentWarningToneClasses(level: ContentWarningLevel): {
  cardBadge: string;
  pill: string;
  banner: string;
  icon: string;
  tag: string;
} {
  if (level === "ADULT") {
    return {
      cardBadge:
        "bg-[#2B0C14]/94 border-rose-500/65 text-rose-200 shadow-[0_2px_8px_rgba(0,0,0,0.5)]",
      pill: "bg-rose-500/18 border-rose-400/50 text-rose-200",
      banner: "bg-rose-500/[0.09] border-rose-400/35 text-rose-100",
      icon: "text-rose-400",
      tag: "bg-rose-500/15 border-rose-400/30 text-rose-200",
    };
  }
  if (level === "NUDITY") {
    return {
      cardBadge:
        "bg-[#2A170B]/94 border-amber-500/60 text-amber-200 shadow-[0_2px_8px_rgba(0,0,0,0.5)]",
      pill: "bg-amber-500/16 border-amber-400/45 text-amber-200",
      banner: "bg-amber-500/[0.08] border-amber-400/32 text-amber-100",
      icon: "text-amber-400",
      tag: "bg-amber-500/14 border-amber-400/28 text-amber-200",
    };
  }
  return {
    cardBadge:
      "bg-[#221A0E]/92 border-amber-300/45 text-amber-100 shadow-[0_2px_8px_rgba(0,0,0,0.45)]",
    pill: "bg-amber-400/12 border-amber-300/38 text-amber-200",
    banner: "bg-amber-400/[0.06] border-amber-300/26 text-amber-100/95",
    icon: "text-amber-300",
    tag: "bg-amber-400/12 border-amber-300/25 text-amber-100",
  };
}
