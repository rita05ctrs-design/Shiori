import type { LibraryStatus, MediaItem, MediaType } from "@/types/media";

export const AI_RECS_START = "<<<SHIORI_RECS>>>";
export const AI_RECS_END = "<<<END_SHIORI_RECS>>>";

const AI_RECS_START_RE = /<{1,4}\s*SHIORI_RECS\s*>{0,4}/i;
const AI_RECS_END_RE = /<{1,4}\s*\/?\s*END_SHIORI_RECS\s*>{0,4}|<\/\s*SHIORI_RECS\s*>/i;

export interface TasteLibraryEntry {
  mediaId: number;
  type: MediaType;
  title: string;
  nativeTitle?: string | null;
  altTitles?: string[];
  status: LibraryStatus;
  score: number | null;
  isFavorite: boolean;
  genres: string[];
}

export interface UserTasteSummary {
  favorites: { mediaId: number; title: string; score: number | null; genres: string[] }[];
  topRated: { mediaId: number; title: string; score: number; genres: string[] }[];
  watching: { mediaId: number; title: string }[];
  dropped: { mediaId: number; title: string; genres: string[] }[];
  lowRated: { mediaId: number; title: string; score: number }[];
  topGenres: string[];
  seenIds: Set<number>;
  seenTitles: string[];
  seenNormalizedTitles: Set<string>;
  seenFranchiseKeys: Set<string>;
  totalAnimeCount: number;
  completedCount: number;
  droppedCount: number;
}

export interface AiRawRecommendation {
  title: string;
  reason: string;
  matchTag?: string;
}

export interface AiResolvedRecommendation {
  media: MediaItem;
  reason: string;
  matchTag?: string;
}

export function normalizeTitleKey(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const SEASON_OR_EDITION_SUFFIX_RE =
  /\s*(?:(?:the\s+)?final\s+season(?:\s+part\s*\d+)?|season\s*\d+(?:\s+part\s*\d+)?|\d+(?:st|nd|rd|th)\s+season(?:\s+part\s*\d+)?|saison\s*\d+|part\s*\d+|cour\s*\d+|the\s+movie(?:\s*\d+)?|movie\s*\d*|ova\s*\d*|specials?|relight|recap|s\d{1,2})\s*$/i;

const TRAILING_NUMERAL_RE = /\s+(?:ii|iii|iv|v|vi|[2-9])$/i;

const SEQUEL_SUBTITLE_RE =
  /\b(?:season|saison|part|cour|final|arc|movie|film|ova|special|hen|relight|shippuden|brotherhood|zero|arise|shibuya|hidden\s+inventory|entertainment\s+district|swordsmith|hashira|infinity|thousand\s+year|tybw|climax|after\s+story|next\s+generations)\b/i;

/**
 * Extracts canonical base-franchise keys from an anime title so recommending
 * Season 2, Part 2, Final Season, an OVA, or a Movie of an already-seen/dropped
 * franchise is caught reliably without false positives on unrelated shows.
 */
export function extractFranchiseKeys(value: string | null | undefined): string[] {
  if (!value) return [];
  const keys = new Set<string>();

  const stripSuffixes = (raw: string): string => {
    let cur = normalizeTitleKey(raw);
    for (let i = 0; i < 4; i++) {
      const next = cur.replace(SEASON_OR_EDITION_SUFFIX_RE, "").trim();
      if (next === cur || next.length < 4) break;
      cur = next;
    }
    const noNumeral = cur.replace(TRAILING_NUMERAL_RE, "").trim();
    if (noNumeral.length >= 5) cur = noNumeral;
    return cur;
  };

  const fullStripped = stripSuffixes(value);
  if (fullStripped.length >= 4) keys.add(fullStripped);

  // If title has "Main Title: Season/Arc Subtitle", also record the main franchise root
  const colonIdx = value.indexOf(":");
  if (colonIdx > 0) {
    const head = value.slice(0, colonIdx).trim();
    const tail = value.slice(colonIdx + 1).trim();
    const headKey = stripSuffixes(head);
    if (headKey.length >= 6 && SEQUEL_SUBTITLE_RE.test(tail)) {
      keys.add(headKey);
    }
  }

  return Array.from(keys);
}

export function buildUserTasteSummary(entries: TasteLibraryEntry[]): UserTasteSummary {
  const animeEntries = entries.filter((e) => e.type === "ANIME");
  const pool = animeEntries.length > 0 ? animeEntries : entries;

  const seenIds = new Set<number>();
  const seenNormalizedTitles = new Set<string>();
  const seenFranchiseKeys = new Set<string>();

  // Prioritize active/seen/dropped statuses first for the prompt exclusion list so
  // even huge libraries (1,000+ titles) never drop COMPLETED or DROPPED shows.
  const statusPriority: Record<LibraryStatus, number> = {
    DROPPED: 0,
    COMPLETED: 1,
    WATCHING: 2,
    ON_HOLD: 3,
    PLAN_TO_WATCH: 4,
  };
  const prioritized = [...entries].sort(
    (a, b) => (statusPriority[a.status] ?? 5) - (statusPriority[b.status] ?? 5)
  );

  const seenTitles: string[] = [];
  const promptFranchiseSeen = new Set<string>();

  const registerTitleVariant = (raw: string | null | undefined) => {
    const clean = raw?.trim();
    if (!clean) return;
    const norm = normalizeTitleKey(clean);
    if (norm) seenNormalizedTitles.add(norm);
    for (const fk of extractFranchiseKeys(clean)) {
      seenFranchiseKeys.add(fk);
    }
  };

  for (const e of prioritized) {
    if (Number.isInteger(e.mediaId) && e.mediaId > 0) {
      seenIds.add(e.mediaId);
    }

    const cleanTitle = e.title?.trim();
    if (cleanTitle) {
      const norm = normalizeTitleKey(cleanTitle);
      const isNewNorm = Boolean(norm && !seenNormalizedTitles.has(norm));
      registerTitleVariant(cleanTitle);
      registerTitleVariant(e.nativeTitle);
      for (const alt of e.altTitles ?? []) {
        registerTitleVariant(alt);
      }

      // Compactly deduplicate prompt list by primary franchise key so 5 seasons of the
      // same show don't waste prompt slots, while keeping every distinct series visible.
      const fKeys = extractFranchiseKeys(cleanTitle);
      const primaryKey = fKeys[fKeys.length - 1] ?? norm;
      if (isNewNorm && primaryKey && !promptFranchiseSeen.has(primaryKey)) {
        promptFranchiseSeen.add(primaryKey);
        seenTitles.push(cleanTitle);
      }
    } else {
      registerTitleVariant(e.nativeTitle);
      for (const alt of e.altTitles ?? []) {
        registerTitleVariant(alt);
      }
    }
  }

  const favorites = pool
    .filter((e) => e.isFavorite && e.status !== "DROPPED")
    .sort((a, b) => (b.score ?? 8) - (a.score ?? 8))
    .slice(0, 15)
    .map((e) => ({
      mediaId: e.mediaId,
      title: e.title,
      score: e.score,
      genres: e.genres.slice(0, 3),
    }));

  const topRated = pool
    .filter((e) => e.status !== "DROPPED" && typeof e.score === "number" && e.score >= 8)
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
    .slice(0, 20)
    .map((e) => ({
      mediaId: e.mediaId,
      title: e.title,
      score: e.score as number,
      genres: e.genres.slice(0, 3),
    }));

  const watching = pool
    .filter((e) => e.status === "WATCHING")
    .slice(0, 15)
    .map((e) => ({ mediaId: e.mediaId, title: e.title }));

  const dropped = pool
    .filter((e) => e.status === "DROPPED")
    .slice(0, 80)
    .map((e) => ({
      mediaId: e.mediaId,
      title: e.title,
      genres: e.genres.slice(0, 3),
    }));

  const lowRated = pool
    .filter((e) => e.status !== "DROPPED" && typeof e.score === "number" && e.score > 0 && e.score <= 5)
    .sort((a, b) => (a.score ?? 5) - (b.score ?? 5))
    .slice(0, 20)
    .map((e) => ({
      mediaId: e.mediaId,
      title: e.title,
      score: e.score as number,
    }));

  const genreWeights = new Map<string, number>();
  for (const e of pool) {
    if (e.status === "DROPPED") {
      for (const g of e.genres) {
        const genre = g.trim();
        if (!genre) continue;
        genreWeights.set(genre, (genreWeights.get(genre) ?? 0) - 2.5);
      }
      continue;
    }
    if (e.status === "PLAN_TO_WATCH") continue;
    const weight = (e.score ?? 7.2) + (e.isFavorite ? 3 : 0);
    for (const g of e.genres) {
      const genre = g.trim();
      if (!genre) continue;
      genreWeights.set(genre, (genreWeights.get(genre) ?? 0) + weight);
    }
  }

  const topGenres = Array.from(genreWeights.entries())
    .filter(([, weight]) => weight > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([g]) => g);

  const completedCount = animeEntries.filter((e) => e.status === "COMPLETED").length;
  const droppedCount = animeEntries.filter((e) => e.status === "DROPPED").length;

  return {
    favorites,
    topRated,
    watching,
    dropped,
    lowRated,
    topGenres,
    seenIds,
    seenTitles: seenTitles.slice(0, 1200),
    seenNormalizedTitles,
    seenFranchiseKeys,
    totalAnimeCount: animeEntries.length,
    completedCount,
    droppedCount,
  };
}

const AI_LANGUAGE_LABEL: Record<string, string> = {
  fr: "français",
  en: "English",
  es: "español",
  de: "Deutsch",
  it: "italiano",
  pt: "português",
  ja: "日本語 (Japanese)",
};

export function buildShioriSystemPrompt(
  summary: UserTasteSummary,
  displayName?: string | null,
  preferredLanguage?: string | null
): string {
  const userLabel = displayName?.trim() ? displayName.trim() : "l'utilisateur";
  const replyLang =
    AI_LANGUAGE_LABEL[(preferredLanguage ?? "fr").trim().toLowerCase()] ?? "français";

  const favLine =
    summary.favorites.length > 0
      ? summary.favorites
          .map((f) => `${f.title}${f.score !== null ? ` (${f.score}/10)` : ""}`)
          .join(", ")
      : "Aucun favori renseigné pour le moment";

  const topLine =
    summary.topRated.length > 0
      ? summary.topRated
          .map((t) => `${t.title} (${t.score}/10)`)
          .join(", ")
      : "Aucune note élevée enregistrée";

  const watchingLine =
    summary.watching.length > 0
      ? summary.watching.map((w) => w.title).join(", ")
      : "Aucun anime en cours";

  const genresLine =
    summary.topGenres.length > 0
      ? summary.topGenres.join(", ")
      : "Pas encore de genres dominants";

  const droppedLine =
    summary.dropped.length > 0
      ? summary.dropped.map((d) => d.title).join(" | ")
      : "Aucun animé abandonné";

  const lowRatedLine =
    summary.lowRated.length > 0
      ? summary.lowRated.map((l) => `${l.title} (${l.score}/10)`).join(", ")
      : "";

  const excludeList =
    summary.seenTitles.length > 0
      ? summary.seenTitles.join(" | ")
      : "Aucun titre déjà vu enregistré";

  return [
    `Tu es Shiori IA, l'assistant personnel d'anime de ${userLabel} dans l'application Shiori.`,
    `Ton style est naturel, passionné, précis et concis. Réponds en ${replyLang} (sauf si l'utilisateur écrit explicitement dans une autre langue).`,
    ``,
    `## Profil de goûts de ${userLabel}`,
    `- Favoris : ${favLine}`,
    `- Mieux notés : ${topLine}`,
    `- En cours de visionnage : ${watchingLine}`,
    `- Genres dominants : ${genresLine}`,
    ``,
    `## ANIMÉS ABANDONNÉS / PEU AIMÉS (À NE JAMAIS RECOMMANDER)`,
    `L'utilisateur a ABANDONNÉ les animés suivants (il ne les a pas aimés — ne les recommande JAMAIS, ni leurs suites/saisons, et évite les clones trop proches de leur style) :`,
    droppedLine,
    ...(lowRatedLine ? [`- Animés mal notés : ${lowRatedLine}`] : []),
    ``,
    `## RÈGLE ABSOLUE D'EXCLUSION (TOUS LES TITRES DÉJÀ VUS, EN COURS, ABANDONNÉS OU EN LISTE)`,
    `INTERDICTION STRICTE : ne recommande JAMAIS aucun titre déjà présent ci-dessous, ni sous son titre anglais, ni sous son titre japonais/romaji, ni une autre saison, suite, film ou OAV de la même franchise (${summary.seenIds.size} œuvres au total dans sa bibliothèque) :`,
    excludeList,
    ``,
    `## Format de réponse`,
    `1. Vérifie mentalement CHAQUE titre avant de le proposer pour garantir qu'il est 100 % ABSENT de la liste d'exclusion et des animés abandonnés.`,
    `2. Réponds de manière fluide et conversationnelle à la demande (3 à 4 titres 100 % inédits idéalement, sauf si l'utilisateur en demande un nombre précis).`,
    `3. Explique brièvement en quoi chaque anime correspond aux goûts de ${userLabel} et à sa demande, sans spoiler.`,
    `4. À la toute fin de ta réponse, lorsque tu recommandes des animés, ajoute OBLIGATOIREMENT le bloc JSON structuré suivant sur une ligne dédiée, entouré des balises exactes :`,
    `${AI_RECS_START}[{"title":"Titre exact AniList/Romaji ou Anglais","reason":"Raison concise en 1 phrase","matchTag":"Genre ou ambiance"}]${AI_RECS_END}`,
    `N'écris rien après ${AI_RECS_END}. N'ajoute pas de bloc markdown \`\`\` autour du JSON.`,
  ].join("\n");
}

/**
 * Strips any complete, malformed, or in-progress <<<SHIORI_RECS>>> block so text
 * displayed to the user stays 100% clean natural language with zero JSON leakage.
 */
export function stripRecommendationsMarkerForDisplay(rawText: string): string {
  const startMatch = AI_RECS_START_RE.exec(rawText);
  if (startMatch) {
    return rawText
      .slice(0, startMatch.index)
      .replace(/(?:```(?:json)?\s*)$/i, "")
      .trimEnd();
  }

  // Guard against partial marker arriving at the tail of a stream chunk (e.g. "<<<SHIOR")
  for (let len = Math.min(AI_RECS_START.length - 1, rawText.length); len >= 3; len--) {
    if (rawText.endsWith(AI_RECS_START.slice(0, len))) {
      return rawText.slice(0, rawText.length - len);
    }
  }

  return rawText;
}

/**
 * Extracts natural-language reply text and parsed structured recommendations from
 * the completed model output (tolerant to minor delimiter typos like `<<<SHIORI_RECS>`).
 */
export function extractAiRecommendationsBlock(fullText: string): {
  cleanText: string;
  recommendations: AiRawRecommendation[];
} {
  const startMatch = AI_RECS_START_RE.exec(fullText);
  if (!startMatch) {
    return { cleanText: fullText.trim(), recommendations: [] };
  }

  const cleanText = fullText
    .slice(0, startMatch.index)
    .replace(/(?:```(?:json)?\s*)$/i, "")
    .trim();
  const afterStart = fullText.slice(startMatch.index + startMatch[0].length);
  const endMatch = AI_RECS_END_RE.exec(afterStart);
  let jsonSlice = (endMatch ? afterStart.slice(0, endMatch.index) : afterStart)
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim();

  const firstBracket = jsonSlice.indexOf("[");
  const lastBracket = jsonSlice.lastIndexOf("]");
  if (firstBracket !== -1 && lastBracket > firstBracket) {
    jsonSlice = jsonSlice.slice(firstBracket, lastBracket + 1);
  }

  if (!jsonSlice) {
    return { cleanText, recommendations: [] };
  }

  try {
    const parsed = JSON.parse(jsonSlice);
    if (!Array.isArray(parsed)) {
      return { cleanText, recommendations: [] };
    }

    const recommendations: AiRawRecommendation[] = [];
    const seenTitleKeys = new Set<string>();

    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const title =
        typeof (item as { title?: unknown }).title === "string"
          ? (item as { title: string }).title.trim()
          : "";
      if (!title || title.length > 140) continue;

      const norm = normalizeTitleKey(title);
      if (!norm || seenTitleKeys.has(norm)) continue;
      seenTitleKeys.add(norm);

      const reason =
        typeof (item as { reason?: unknown }).reason === "string"
          ? (item as { reason: string }).reason.trim().slice(0, 220)
          : "Recommandé selon vos goûts";
      const matchTag =
        typeof (item as { matchTag?: unknown }).matchTag === "string"
          ? (item as { matchTag: string }).matchTag.trim().slice(0, 40)
          : undefined;

      recommendations.push({ title, reason, matchTag });
      if (recommendations.length >= 6) break;
    }

    return { cleanText, recommendations };
  } catch {
    return { cleanText, recommendations: [] };
  }
}

export function isRawTitleAlreadySeen(
  rawTitle: string | null | undefined,
  seenNormalizedTitles: Set<string>,
  seenFranchiseKeys?: Set<string>
): boolean {
  const norm = normalizeTitleKey(rawTitle);
  if (norm && seenNormalizedTitles.has(norm)) return true;
  if (seenFranchiseKeys && seenFranchiseKeys.size > 0) {
    for (const fk of extractFranchiseKeys(rawTitle)) {
      if (seenFranchiseKeys.has(fk)) return true;
    }
  }
  return false;
}

export function isMediaAlreadySeen(
  media: Pick<MediaItem, "id" | "title"> & { synonyms?: string[] | null },
  seenIds: Set<number>,
  seenNormalizedTitles: Set<string>,
  seenFranchiseKeys?: Set<string>
): boolean {
  if (seenIds.has(media.id)) return true;
  const candidates = [
    media.title.romaji,
    media.title.english,
    media.title.native,
    ...(media.synonyms ?? []),
  ];
  for (const t of candidates) {
    if (isRawTitleAlreadySeen(t, seenNormalizedTitles, seenFranchiseKeys)) {
      return true;
    }
  }
  return false;
}

export function filterUnseenResolvedRecommendations(
  items: AiResolvedRecommendation[],
  seenIds: Set<number>,
  seenNormalizedTitles: Set<string>,
  seenFranchiseKeys?: Set<string>
): AiResolvedRecommendation[] {
  const out: AiResolvedRecommendation[] = [];
  const emittedIds = new Set<number>();
  const emittedFranchises = new Set<string>();

  for (const item of items) {
    if (emittedIds.has(item.media.id)) continue;
    if (isMediaAlreadySeen(item.media, seenIds, seenNormalizedTitles, seenFranchiseKeys)) continue;

    // Also prevent recommending two seasons of the same unseen franchise in the same reply
    const mediaFranchises = [
      ...extractFranchiseKeys(item.media.title.english),
      ...extractFranchiseKeys(item.media.title.romaji),
    ];
    if (mediaFranchises.some((fk) => emittedFranchises.has(fk))) continue;

    emittedIds.add(item.media.id);
    for (const fk of mediaFranchises) emittedFranchises.add(fk);
    out.push(item);
  }

  return out;
}

/**
 * Extracts explicit genre hints from a natural French/English prompt so fallback
 * AniList discovery matches what the user actually asked for.
 */
export function inferGenresFromPrompt(prompt: string, fallbackGenres: string[]): string[] {
  const p = normalizeTitleKey(prompt);
  const matched: string[] = [];

  const rules: [RegExp, string][] = [
    [/\b(action|baston|combat|shonen|shonen|shonen|shonen)\b/, "Action"],
    [/\b(aventure|adventure|voyage|quete)\b/, "Adventure"],
    [/\b(comedie|comedy|drole|humour|rire|marrant)\b/, "Comedy"],
    [/\b(drame|drama|triste|emouvant|emotion|pleurer)\b/, "Drama"],
    [/\b(fantasy|fantaisie|magie|isekai|medieval)\b/, "Fantasy"],
    [/\b(horreur|horror|peur|effrayant|gore|sombre)\b/, "Horror"],
    [/\b(mystere|mystery|enquete|detective|policier)\b/, "Mystery"],
    [/\b(psychologique|psychological|seinen|sombre|mindfuck|cerebral)\b/, "Psychological"],
    [/\b(romance|amour|romantique|shojo)\b/, "Romance"],
    [/\b(sci fi|science fiction|sf|cyberpunk|espace|futuriste|mecha)\b/, "Sci-Fi"],
    [/\b(slice of life|tranche de vie|calme|chill|reposant|cozy)\b/, "Slice of Life"],
    [/\b(sport|sports|foot|basket|volley|boxe)\b/, "Sports"],
    [/\b(surnaturel|supernatural|fantome|demon|yokai)\b/, "Supernatural"],
    [/\b(thriller|suspense|tension)\b/, "Thriller"],
  ];

  for (const [regex, genre] of rules) {
    if (regex.test(p) && !matched.includes(genre)) {
      matched.push(genre);
    }
  }

  if (matched.length > 0) return matched.slice(0, 2);
  if (fallbackGenres.length > 0) return fallbackGenres.slice(0, 2);
  return ["Action", "Drama"];
}
