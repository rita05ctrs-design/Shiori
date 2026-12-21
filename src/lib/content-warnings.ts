import type { MalContentRating, MediaType } from "@/types/media";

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
  /** Optional official MyAnimeList age/content rating chip label (e.g. "MAL : R+") */
  malRatingBadge: string | null;
  isAdult: boolean;
  isHentai: boolean;
  isErotica: boolean;
  isEcchi: boolean;
  /** True ONLY when official MAL R+ / Erotica / Hentai confirms visible breasts / explicit nudity */
  hasExplicitBreastsOrNudity: boolean;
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
const NUDITY_WITH_R_PLUS_RANK = 50;
const NUDITY_WITH_ECCHI_RANK = 40;
const VISUAL_SEXUAL_MIN_RANK = 55;

export function formatMalRatingBadge(rating: MalContentRating | null | undefined): string | null {
  switch (rating) {
    case "rx":
      return "MAL : Rx · Hentai";
    case "r_plus":
      return "MAL : R+ · Nudité";
    case "r":
      return "MAL : R-17+";
    case "pg_13":
      return "MAL : PG-13";
    case "pg":
      return "MAL : PG";
    case "g":
      return "MAL : G";
    default:
      return null;
  }
}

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

  visualSexualTags.sort((a, b) => b.rank - a.rank);
  const topVisual = visualSexualTags.slice(0, 3).map((t) => t.name);

  if (nudityRank === null && topVisual.length === 0) return undefined;

  if ((nudityRank === null || nudityRank < NUDITY_WITH_ECCHI_RANK) && topVisual.length === 0) {
    return undefined;
  }

  return {
    nudityRank: nudityRank !== null && nudityRank >= NUDITY_WITH_ECCHI_RANK ? nudityRank : null,
    visualSexualTags: topVisual,
  };
}

export interface ContentWarningSubject {
  type?: MediaType;
  isAdult?: boolean;
  malRating?: MalContentRating | null;
  malSensitiveGenres?: string[];
  genres?: string[];
  tags?: { name: string; rank: number; category?: string }[];
  contentWarningFlags?: ContentWarningFlags;
}

/**
 * Classifies an anime/manga/manhwa using real MyAnimeList age/content ratings
 * (`rx`, `r_plus`, `r`, `pg_13`, `Erotica`, `Ecchi`, `Hentai`) plus AniList metadata:
 *
 * - Hentai (`rx` / genre `Hentai`): explicit pornography (18+).
 * - Erotica (`Erotica` / `isAdult: true`): explicit nudity (breasts/bare bodies) & erotic scenes.
 * - R+ Nudity (MAL `r_plus` + `Ecchi` OR AniList `Nudity >= 50%`): visibly exposed breasts / uncensored nudity.
 *   (Pure gore R+ anime like Baki Hanma are intentionally excluded.)
 * - Ecchi WITHOUT `r_plus`/`Erotica`/`Hentai` (e.g. Kill la Kill, KonoSuba, Food Wars, Mushoku Tensei,
 *   My Dress-Up Darling, No Game No Life): strictly labeled as Ecchi / fanservice — NEVER claims bare breasts!
 * - Clean / non-Ecchi shows (Frieren, Apothecary Diaries, Chainsaw Man, Black Clover): returns null.
 */
export function resolveContentWarning(
  subject: ContentWarningSubject | null | undefined
): ContentWarningInfo | null {
  if (!subject) return null;

  const genres = Array.isArray(subject.genres) ? subject.genres : [];
  const malGenres = Array.isArray(subject.malSensitiveGenres) ? subject.malSensitiveGenres : [];
  const malRating = subject.malRating ?? null;

  const isHentai =
    malRating === "rx" ||
    genres.some((g) => g.toLowerCase() === "hentai") ||
    malGenres.some((g) => g.toLowerCase() === "hentai");

  const isErotica =
    !isHentai &&
    (malGenres.some((g) => g.toLowerCase() === "erotica") ||
      genres.some((g) => g.toLowerCase() === "erotica") ||
      Boolean(subject.isAdult));

  const isEcchi =
    genres.some((g) => g.toLowerCase() === "ecchi") ||
    malGenres.some((g) => g.toLowerCase() === "ecchi");

  const flags =
    subject.contentWarningFlags ??
    (subject.tags && subject.tags.length > 0
      ? extractContentWarningFlags(subject.tags)
      : undefined);

  const nudityRank = flags?.nudityRank ?? null;
  const visualSexualTags = flags?.visualSexualTags ?? [];
  const malRatingBadge = formatMalRatingBadge(malRating);

  // 1. Hentai (Rx)
  if (isHentai) {
    return {
      level: "ADULT",
      badgeKey: "18+ Hentai",
      labelKey: "18+ · Hentai",
      detailKey:
        "Classé Rx (Hentai) sur MyAnimeList : contenu pornographique explicite (nudité totale et scènes sexuelles).",
      malRatingBadge,
      isAdult: true,
      isHentai: true,
      isErotica: false,
      isEcchi,
      hasExplicitBreastsOrNudity: true,
      nudityRank,
      highlights: visualSexualTags,
    };
  }

  // 2. Erotica / AniList isAdult (e.g. Redo of Healer, Interspecies Reviewers, Dark Summoner, Kanojo no Tomodachi)
  if (isErotica) {
    return {
      level: "ADULT",
      badgeKey: "18+ Poitrine",
      labelKey: "18+ · Érotique (nudité explicite)",
      detailKey:
        "Classé Érotique (18+) : nudité explicite à l'écran (poitrine et corps nus visibles) et scènes très osées.",
      malRatingBadge,
      isAdult: true,
      isHentai: false,
      isErotica: true,
      isEcchi,
      hasExplicitBreastsOrNudity: true,
      nudityRank,
      highlights: visualSexualTags,
    };
  }

  // 3. Anime officially rated R+ (Mild Nudity) on MyAnimeList WITH Ecchi or strong AniList Nudity tag
  // (e.g. High School DxD, Prison School, To LOVE-Ru, Highschool of the Dead, Chained Soldier,
  //  Gushing over Magical Girls, Seitokai ni mo Ana wa Aru!, Elfen Lied).
  // Pure Gore R+ titles (e.g. Baki Hanma) have neither Ecchi nor Nudity >= 50 so they never false-positive!
  const isConfirmedRPlusNudity =
    malRating === "r_plus" &&
    (isEcchi || (nudityRank !== null && nudityRank >= NUDITY_WITH_R_PLUS_RANK));

  if (isConfirmedRPlusNudity) {
    return {
      level: "NUDITY",
      badgeKey: "Poitrine R+",
      labelKey: "Poitrine / Nudité visible (R+)",
      detailKey:
        "Classé R+ (Mild Nudity) sur MyAnimeList : nudité visible à l'écran (poitrine / haut du corps non censuré).",
      malRatingBadge,
      isAdult: false,
      isHentai: false,
      isErotica: false,
      isEcchi,
      hasExplicitBreastsOrNudity: true,
      nudityRank,
      highlights: visualSexualTags,
    };
  }

  // 4. Manga / Manhwa (no MAL age rating exists for manga): strong AniList Nudity + Ecchi
  const isMangaWithStrongNudity =
    subject.type === "MANGA" &&
    !malRating &&
    isEcchi &&
    nudityRank !== null &&
    nudityRank >= NUDITY_STRONG_RANK;

  if (isMangaWithStrongNudity) {
    return {
      level: "NUDITY",
      badgeKey: "Nudité",
      labelKey: "Nudité signalée (AniList)",
      detailKey:
        "Nudité signalée par la communauté AniList (vérifiez le contenu selon les chapitres).",
      malRatingBadge: null,
      isAdult: false,
      isHentai: false,
      isErotica: false,
      isEcchi: true,
      hasExplicitBreastsOrNudity: false,
      nudityRank,
      highlights: visualSexualTags,
    };
  }

  // 5. Ecchi WITHOUT R+ / Erotica / Hentai (e.g. Kill la Kill, KonoSuba, Food Wars, No Game No Life,
  //    My Dress-Up Darling, Mushoku Tensei, Magical Explorer).
  // Strictly avoids claiming bare breasts!
  if (isEcchi) {
    const isR17 = malRating === "r";
    const isPg13 = malRating === "pg_13" || malRating === "pg" || malRating === "g";
    return {
      level: "ECCHI",
      badgeKey: "Ecchi",
      labelKey: isR17
        ? "Ecchi · Fanservice (R-17+)"
        : isPg13
          ? "Ecchi · Sans nudité R+"
          : "Ecchi · Fanservice",
      detailKey: isR17
        ? "Fanservice et situations suggestives (classé R-17+ sur MyAnimeList — pas classé R+ / nudité explicite)."
        : isPg13
          ? "Fanservice, tenues osées ou blagues suggestives (classé PG-13 sur MyAnimeList — sans nudité explicite / poitrine non censurée)."
          : "Fanservice, tenues osées ou humour suggestif (sans classement R+ confirmant de la nudité explicite).",
      malRatingBadge,
      isAdult: false,
      isHentai: false,
      isErotica: false,
      isEcchi: true,
      hasExplicitBreastsOrNudity: false,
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
