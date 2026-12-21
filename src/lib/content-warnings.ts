import type { MalContentRating, MediaType } from "@/types/media";

export type ContentWarningLevel = "POITRINE";

export interface ContentWarningFlags {
  /** AniList non-spoiler "Nudity" tag rank (0-100), if present */
  nudityRank: number | null;
  /** High-signal visual sexual-content tags (non-spoiler, excluding purely historical/thematic tags) */
  visualSexualTags: string[];
}

export interface ContentWarningInfo {
  level: ContentWarningLevel;
  /** Single crisp word for cards & pills */
  badgeKey: string;
  /** Short clear label for detail pages */
  labelKey: string;
  /** Short 1-line text for tooltips & detail banner */
  detailKey: string;
  /** Optional official MyAnimeList age rating chip (e.g. "MAL : R+") */
  malRatingBadge: string | null;
  isAdult: boolean;
  isHentai: boolean;
  isErotica: boolean;
  isEcchi: boolean;
  hasExplicitBreastsOrNudity: boolean;
  /** True ONLY for anime verified to have a separate censored TV/streaming cut without visible breasts */
  hasCensoredVersion: boolean;
  nudityRank: number | null;
  highlights: string[];
}

/**
 * Verified MyAnimeList anime IDs confirmed to have both an uncensored release (AT-X / Blu-ray)
 * AND a censored TV broadcast / streaming version (light beams, steam, fog, or cropping hiding breasts).
 * Uses MAL IDs so matches remain accurate regardless of AniList ID changes.
 * Intentionally curated — never guessed for unverified titles.
 */
const VERIFIED_CENSORED_VERSION_MAL_IDS = new Set<number>([
  // High School DxD (S1–S4)
  11617, 15451, 24703, 34281,
  // Prison School
  30240,
  // To LOVE-Ru Darkness (S1–S2)
  13663, 28979,
  // Highschool of the Dead
  8074,
  // Mato Seihei no Slave / Chained Soldier (S1–S2)
  50392, 58505,
  // Mahou Shoujo ni Akogarete / Gushing over Magical Girls
  54722,
  // Kaifuku Jutsushi no Yarinaoshi / Redo of Healer
  40750,
  // Ishuzoku Reviewers / Interspecies Reviewers
  40010,
  // Shinmai Maou no Testament (S1 & Burst)
  23233, 30363,
  // Shuumatsu no Harem / World's End Harem
  41946,
  // Isekai Meikyuu de Harem wo / Harem in the Labyrinth of Another World
  44524,
  // Futoku no Guild / Immoral Guild
  51212,
  // Peter Grill to Kenja no Jikan (S1 & Super Extra)
  40436, 50348,
  // Masou Gakuen HxH
  31845,
  // Valkyrie Drive: Mermaid
  30385,
  // Monster Musume no Iru Nichijou
  30307,
  // Yuragi-sou no Yuuna-san
  36726,
  // Dokyuu Hentai HxEros
  40623,
  // Ayakashi Triangle
  50606,
  // Seikon no Qwaser
  6500,
  // Kandagawa JET GIRLS
  40196,
  // Dakara Boku wa, H ga Dekinai.
  12549,
]);

interface RawTagLike {
  name?: unknown;
  rank?: unknown;
  category?: unknown;
  isMediaSpoiler?: unknown;
  isAdult?: unknown;
}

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
      return "MAL : Rx";
    case "r_plus":
      return "MAL : R+";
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
  idMal?: number | null;
  type?: MediaType;
  isAdult?: boolean;
  malRating?: MalContentRating | null;
  malSensitiveGenres?: string[];
  genres?: string[];
  tags?: { name: string; rank: number; category?: string }[];
  contentWarningFlags?: ContentWarningFlags;
}

export function hasVerifiedCensoredVersion(
  type: MediaType | undefined,
  idMal: number | null | undefined
): boolean {
  if (type === "MANGA") return false;
  if (typeof idMal !== "number" || !Number.isInteger(idMal) || idMal <= 0) return false;
  return VERIFIED_CENSORED_VERSION_MAL_IDS.has(idMal);
}

/**
 * Ultra-simple binary rule:
 * - Shows a single `"Poitrine"` badge ONLY when exposed breasts / explicit nudity are confirmed:
 *   - Hentai (`rx` or genre `Hentai`)
 *   - Erotica / adult (`Erotica` genre or AniList `isAdult: true`)
 *   - Anime rated MAL `R+` (Mild Nudity) WITH `Ecchi` or AniList `Nudity >= 50%`
 *     (pure gore `R+` anime like Baki Hanma are ignored)
 *   - Manga/Manhwa (no MAL age rating) with `Ecchi` + AniList `Nudity >= 60%`
 * - Everything else (including Ecchi PG-13 / R-17+ without R+ nudity) returns `null` (shows nothing!).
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

  const isConfirmedRPlusNudity =
    malRating === "r_plus" &&
    (isEcchi || (nudityRank !== null && nudityRank >= NUDITY_WITH_R_PLUS_RANK));

  const isMangaWithStrongNudity =
    subject.type === "MANGA" &&
    !malRating &&
    isEcchi &&
    nudityRank !== null &&
    nudityRank >= NUDITY_STRONG_RANK;

  if (isHentai || isErotica || isConfirmedRPlusNudity || isMangaWithStrongNudity) {
    return {
      level: "POITRINE",
      badgeKey: "Poitrine",
      labelKey: "Poitrine",
      detailKey: "Poitrine visible dans cet animé.",
      malRatingBadge: formatMalRatingBadge(malRating),
      isAdult: isHentai || isErotica,
      isHentai,
      isErotica,
      isEcchi,
      hasExplicitBreastsOrNudity: true,
      hasCensoredVersion: hasVerifiedCensoredVersion(subject.type, subject.idMal),
      nudityRank,
      highlights: visualSexualTags,
    };
  }

  return null;
}

/** Single consistent color palette for the Poitrine badge */
export function getContentWarningToneClasses(_level: ContentWarningLevel): {
  cardBadge: string;
  pill: string;
  banner: string;
  icon: string;
  tag: string;
} {
  void _level;
  return {
    cardBadge:
      "bg-[#2B0C14]/94 border-rose-500/65 text-rose-200 shadow-[0_2px_8px_rgba(0,0,0,0.5)]",
    pill: "bg-rose-500/18 border-rose-400/50 text-rose-200",
    banner: "bg-rose-500/[0.09] border-rose-400/35 text-rose-100",
    icon: "text-rose-400",
    tag: "bg-rose-500/15 border-rose-400/30 text-rose-200",
  };
}
