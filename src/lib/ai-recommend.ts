import type { LibraryStatus, MediaItem, MediaType } from "@/types/media";

export const AI_RECS_START = "<<<SHIORI_RECS>>>";
export const AI_RECS_END = "<<<END_SHIORI_RECS>>>";

const AI_RECS_START_RE = /<{1,4}\s*SHIORI_RECS\s*>{0,4}/i;
const AI_RECS_END_RE = /<{1,4}\s*\/?\s*END_SHIORI_RECS\s*>{0,4}|<\/\s*SHIORI_RECS\s*>/i;

export type RequestedMedium =
  | "ANIME"
  | "MANHWA"
  | "MANHUA"
  | "MANGA"
  | "LIGHT_NOVEL"
  | "ANY";

export interface DetectedMediaIntent {
  medium: RequestedMedium;
  anilistType: MediaType | null;
  countryOfOrigin: "KR" | "CN" | "JP" | null;
  preferNovel: boolean;
  excludeNovels: boolean;
  genres: string[];
  tags: string[];
  wantsShort: boolean;
  combinedUserPrompt: string;
}

export interface GroundedCandidateSnippet {
  id: number;
  type: MediaType;
  countryOfOrigin?: string | null;
  title: string;
  altTitle?: string | null;
  averageScore: number | null;
  genres: string[];
  topTags: string[];
  synopsisSnippet: string;
}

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
  altTitle?: string;
  type?: MediaType;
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
 * Extracts canonical base-franchise keys from a title so recommending
 * Season 2, Part 2, Final Season, an OVA, or a Movie of an already-seen/dropped
 * franchise is caught reliably without false positives on unrelated works.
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

/**
 * Detects medium (manhwa/webtoon, manhua, manga, light novel, anime), genres,
 * and verified AniList tags across the conversation so follow-up messages
 * ("pas ça", "d'autres", "plus sombre") never lose track of the user's request.
 */
export function detectRequestedMediaIntent(
  messages: readonly { role: string; content: string }[],
  fallbackGenres: string[] = []
): DetectedMediaIntent {
  const userMsgs = messages
    .filter((m) => m.role === "user" && typeof m.content === "string" && m.content.trim().length > 0)
    .map((m) => m.content.trim());

  const recentUserMsgs = userMsgs.slice(-4);
  const combinedUserPrompt = recentUserMsgs.join(" \n ");

  const detectMediumInText = (text: string): RequestedMedium | null => {
    const norm = normalizeTitleKey(text);
    if (!norm) return null;
    if (/\b(manh?w(?:ha|a)s?|mah?w(?:ha|a)s?|manwahs?|web\s*toons?|coreen(?:s|ne|nes)?|korean\s*comic)\b/.test(norm)) {
      return "MANHWA";
    }
    if (/\b(manhuas?|mahuas?|manh?uas?)\b/.test(norm)) {
      return "MANHUA";
    }
    if (/\b(light\s*novels?|web\s*novels?|romans?\s*japonais|romans?\s*coreens?)\b/.test(norm)) {
      return "LIGHT_NOVEL";
    }
    if (/\b(mangas?|scans?)\b/.test(norm)) {
      return "MANGA";
    }
    if (/\b(animes?|oav|ova|donghuas?|films?\s*d\s*animation|series?\s*animees?)\b/.test(norm)) {
      return "ANIME";
    }
    return null;
  };

  // Walk from newest user turn backwards so explicit medium changes win while follow-ups inherit prior medium
  let medium: RequestedMedium = "ANY";
  for (let i = recentUserMsgs.length - 1; i >= 0; i--) {
    const found = detectMediumInText(recentUserMsgs[i]);
    if (found) {
      medium = found;
      break;
    }
  }

  let anilistType: MediaType | null = null;
  let countryOfOrigin: "KR" | "CN" | "JP" | null = null;
  let preferNovel = false;
  let excludeNovels = false;

  if (medium === "MANHWA") {
    anilistType = "MANGA";
    countryOfOrigin = "KR";
    excludeNovels = true;
  } else if (medium === "MANHUA") {
    anilistType = "MANGA";
    countryOfOrigin = "CN";
    excludeNovels = true;
  } else if (medium === "MANGA") {
    anilistType = "MANGA";
    excludeNovels = true;
  } else if (medium === "LIGHT_NOVEL") {
    anilistType = "MANGA";
    preferNovel = true;
  } else if (medium === "ANIME") {
    anilistType = "ANIME";
  }

  const genres = inferGenresFromPrompt(combinedUserPrompt, fallbackGenres);
  const tags = inferVerifiedAniListTagsFromPrompt(combinedUserPrompt);
  const wantsShort = /\b(court|courte|courts|short|12|13|rapide|binge|weekend|mini\s*serie)\b/i.test(
    normalizeTitleKey(combinedUserPrompt)
  );

  return {
    medium,
    anilistType,
    countryOfOrigin,
    preferNovel,
    excludeNovels,
    genres,
    tags,
    wantsShort,
    combinedUserPrompt,
  };
}

/**
 * Extracts explicit genre hints from a natural French/English prompt (typo-tolerant).
 */
export function inferGenresFromPrompt(prompt: string, fallbackGenres: string[]): string[] {
  const p = normalizeTitleKey(prompt);
  const matched: string[] = [];

  const rules: [RegExp, string][] = [
    [
      /\b(romance|amour|romantique|shojo|shoujo|josei|romcom|love|lover|lovers|enemies?\s*to\s*lovers?|enemie\s*to\s*lover|couple|crush|mariage|fiancee?)\b/,
      "Romance",
    ],
    [
      /\b(action|baston|combat\w*|bagarre|guerre|bataille|epee|martial|murim|shonen|fight\w*|affront\w*|duel\w*|tuer|s\s*entretu\w*)\b/,
      "Action",
    ],
    [
      /\b(fantasy|fantaisie|magie|magique|isekai|medieval|royaume|dragon|donjon|dungeon|reincarn\w*|regress\w*|villainess|vilaine|duchesse|imperatrice|empereur|prince|sorcier\w*)\b/,
      "Fantasy",
    ],
    [/\b(drame|drama|triste|emouvant|emotion|pleurer|tragique|tragedie)\b/, "Drama"],
    [/\b(horreur|horror|peur|effrayant|gore|monstre|dark|sombre)\b/, "Horror"],
    [/\b(psychologique|psychological|seinen|mindfuck|cerebral|manipulation|manipulateur|obsess\w*)\b/, "Psychological"],
    [/\b(thriller|suspense|tension|angoisse)\b/, "Thriller"],
    [/\b(mystere|mystery|enquete|detective|policier|secret)\b/, "Mystery"],
    [/\b(aventure|adventure|voyage|quete|exploration)\b/, "Adventure"],
    [/\b(comedie|comedy|drole|humour|rire|marrant|parodie)\b/, "Comedy"],
    [/\b(sci\s*fi|science\s*fiction|sf|cyberpunk|espace|futuriste|mecha)\b/, "Sci-Fi"],
    [/\b(slice\s*of\s*life|tranche\s*de\s*vie|calme|chill|reposant|cozy|quotidien)\b/, "Slice of Life"],
    [/\b(sport|sports|foot|football|basket|volley|boxe|tennis)\b/, "Sports"],
    [/\b(surnaturel|supernatural|fantome|demon|yokai|vampire)\b/, "Supernatural"],
  ];

  for (const [regex, genre] of rules) {
    if (regex.test(p) && !matched.includes(genre)) {
      matched.push(genre);
    }
  }

  if (matched.length > 0) return matched.slice(0, 3);
  if (fallbackGenres.length > 0) return fallbackGenres.slice(0, 2);
  return ["Action", "Drama"];
}

/**
 * Extracts ONLY 100%-verified official AniList tag names matching the user's plot/tropes.
 */
export function inferVerifiedAniListTagsFromPrompt(prompt: string): string[] {
  const p = normalizeTitleKey(prompt);
  const tags: string[] = [];

  const tagRules: [RegExp, string][] = [
    [/\b(reincarn\w*|vies?\s*anterieures?|renaissance|plusieurs\s*vies?|chaque\s*vie)\b/, "Reincarnation"],
    [/\b(regress\w*|remonte\s*le\s*temps|retour\s*dans\s*le\s*passe|boucle\s*temporelle|time\s*loop|time\s*travel)\b/, "Time Manipulation"],
    [/\b(isekai|autre\s*monde|transmigr\w*)\b/, "Isekai"],
    [/\b(vilaine|villainess|duchesse|imperatrice)\b/, "Villainess"],
    [/\b(vengeance|venger|revenge|trahison|trahi)\b/, "Revenge"],
    [/\b(murim|arts?\s*martiaux|martial\s*arts?|kung\s*fu)\b/, "Martial Arts"],
    [/\b(cultivation|cultivat\w*|xianxia|wuxia)\b/, "Cultivation"],
    [/\b(donjon|dungeon|chasseur|hunter|portail|gate|tour|leveling)\b/, "Dungeons"],
    [/\b(vampire|vampires)\b/, "Vampire"],
    [/\b(assassin|assassins|tueur|hitman)\b/, "Assassins"],
    [/\b(survie|survival|battle\s*royale|jeu\s*mortel)\b/, "Survival"],
    [/\b(jeu\s*video|mmorpg|gamer|video\s*game)\b/, "Video Games"],
    [/\b(ecole|lycee|scolaire|academie|school)\b/, "School"],
    [/\b(historique|historical|epoque|samourai|medieval)\b/, "Historical"],
    [/\b(anti\s*hero|anti\s*heros|impitoyable|cruel)\b/, "Anti-Hero"],
  ];

  for (const [regex, tag] of tagRules) {
    if (regex.test(p) && !tags.includes(tag)) {
      tags.push(tag);
    }
  }

  return tags.slice(0, 3);
}

/**
 * Extracts normalized titles already recommended by the assistant earlier in the
 * same conversation so follow-up replies never repeat the exact same titles.
 */
export function extractPreviouslySuggestedTitles(
  messages: readonly { role: string; content: string }[]
): Set<string> {
  const keys = new Set<string>();
  for (const m of messages) {
    if (m.role !== "assistant" || !m.content) continue;
    // Match bold titles like **Title** or numbered items "1. Title —"
    const boldRe = /\*\*([^*]{2,90})\*\*/g;
    let match: RegExpExecArray | null;
    while ((match = boldRe.exec(m.content)) !== null) {
      const candidate = match[1].trim();
      const norm = normalizeTitleKey(candidate);
      if (norm.length >= 4 && !/^(non vus?|manhwas?|mangas?|animes?|attention|note)$/.test(norm)) {
        keys.add(norm);
        for (const fk of extractFranchiseKeys(candidate)) keys.add(fk);
      }
    }
  }
  return keys;
}

export function buildUserTasteSummary(entries: TasteLibraryEntry[]): UserTasteSummary {
  const animeEntries = entries.filter((e) => e.type === "ANIME");
  const pool = entries.length > 0 ? entries : animeEntries;

  const seenIds = new Set<number>();
  const seenNormalizedTitles = new Set<string>();
  const seenFranchiseKeys = new Set<string>();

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

const MEDIUM_DIRECTIVE: Record<RequestedMedium, string> = {
  MANHWA:
    "SUPPORT EXIGÉ : MANHWA CORÉEN / WEBTOON UNIQUEMENT (`type: \"MANGA\"`). Ne propose AUCUN animé japonais et aucun manga japonais ; uniquement de vrais manhwas/webtoons coréens.",
  MANHUA:
    "SUPPORT EXIGÉ : MANHUA CHINOIS UNIQUEMENT (`type: \"MANGA\"`). Ne propose AUCUN animé ; uniquement de vrais manhuas.",
  MANGA:
    "SUPPORT EXIGÉ : MANGA UNIQUEMENT (`type: \"MANGA\"`). Ne propose AUCUN animé.",
  LIGHT_NOVEL:
    "SUPPORT EXIGÉ : LIGHT NOVEL / WEB NOVEL UNIQUEMENT (`type: \"MANGA\"`).",
  ANIME:
    "SUPPORT EXIGÉ : ANIMÉ UNIQUEMENT (`type: \"ANIME\"`). Ne propose pas de manga/manhwa sauf si l'utilisateur le demande.",
  ANY:
    "Adapte le support (`\"ANIME\"` ou `\"MANGA\"`) à ce que demande l'utilisateur (animés par défaut s'il ne précise pas).",
};

export function buildShioriSystemPrompt(
  summary: UserTasteSummary,
  displayName?: string | null,
  preferredLanguage?: string | null,
  options?: {
    intent?: DetectedMediaIntent;
    groundedCandidates?: GroundedCandidateSnippet[];
  }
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
      : "Aucun titre en cours";

  const genresLine =
    summary.topGenres.length > 0
      ? summary.topGenres.join(", ")
      : "Pas encore de genres dominants";

  const droppedLine =
    summary.dropped.length > 0
      ? summary.dropped.map((d) => d.title).join(" | ")
      : "Aucun titre abandonné";

  const lowRatedLine =
    summary.lowRated.length > 0
      ? summary.lowRated.map((l) => `${l.title} (${l.score}/10)`).join(", ")
      : "";

  const excludeList =
    summary.seenTitles.length > 0
      ? summary.seenTitles.join(" | ")
      : "Aucun titre déjà vu enregistré";

  const mediumRule = MEDIUM_DIRECTIVE[options?.intent?.medium ?? "ANY"];

  const groundedSection: string[] = [];
  if (options?.groundedCandidates && options.groundedCandidates.length > 0) {
    groundedSection.push(
      ``,
      `## Catalogue AniList vérifié (œuvres réelles NON présentes dans sa bibliothèque — utilise-les en priorité si elles collent au scénario demandé, ou propose d'autres œuvres réelles dont tu es 100 % certain du synopsis)`,
      ...options.groundedCandidates.slice(0, 16).map((c) => {
        const origin = c.countryOfOrigin ? `/${c.countryOfOrigin}` : "";
        const score = c.averageScore ? ` · ${(c.averageScore / 10).toFixed(1)}/10` : "";
        const tags = c.topTags.length > 0 ? ` · Tags: ${c.topTags.join(", ")}` : "";
        const syn = c.synopsisSnippet ? ` — ${c.synopsisSnippet}` : "";
        return `- [${c.type}${origin}] ${c.title}${score} (${c.genres.slice(0, 3).join(", ")}${tags})${syn}`;
      })
    );
  }

  return [
    `Tu es Shiori IA, l'assistant expert en **animés, mangas, manhwas (webtoons coréens), manhuas et light novels** de ${userLabel} dans l'application Shiori.`,
    `Ton style est naturel, passionné, honnête, précis et concis. Réponds en ${replyLang} (sauf si l'utilisateur écrit explicitement dans une autre langue). En français, tutoie toujours l'utilisateur.`,
    ``,
    `## RÈGLES D'OR D'INTELLIGENCE ET DE PERTINENCE`,
    `1. **LA DEMANDE PRÉCISE PRIME TOUJOURS SUR LE PROFIL** : Si ${userLabel} demande un scénario, un trope ou un support précis (ex. un manhwa de réincarnation + combats + enemies-to-lovers), réponds 100 % sur cette demande exacte, même si son profil habituel a d'autres genres.`,
    `2. **${mediumRule}**`,
    `3. **ZÉRO HALLUCINATION DE SYNOPSIS** : Ne déforme JAMAIS le synopsis d'une œuvre pour faire croire qu'elle correspond (par exemple, ne prétends jamais qu'un titre sans réincarnation parle de réincarnation). Si un trope combiné est très rare, dis-le honnêtement en 1 phrase et explique clairement ce qui colle exactement dans chaque œuvre choisie.`,
    `4. **TOUJOURS LE POINT D'ENTRÉE (SAISON 1)** : Ne recommande jamais une Saison 2, Saison 3 ou un film suite d'une série que ${userLabel} n'a pas vue.`,
    `5. **VRAIE CONVERSATION** : Tiens compte de tout l'historique du chat. Si l'utilisateur corrige, précise ou refuse tes choix précédents, reconnais-le naturellement et propose de NOUVEAUX titres jamais cités plus tôt. S'il pose une simple question (sans demander de nouvelles recommandations), réponds directement sans forcer de liste.`,
    ``,
    `## Profil de goûts de ${userLabel} (contexte secondaire si la demande est déjà précise)`,
    `- Favoris : ${favLine}`,
    `- Mieux notés : ${topLine}`,
    `- En cours : ${watchingLine}`,
    `- Genres dominants : ${genresLine}`,
    ``,
    `## ŒUVRES & ANIMÉS ABANDONNÉS / PEU AIMÉS (À NE JAMAIS RECOMMANDER)`,
    droppedLine,
    ...(lowRatedLine ? [`- Mal notés : ${lowRatedLine}`] : []),
    ``,
    `## RÈGLE ABSOLUE D'EXCLUSION (DÉJÀ VUS / LUS / EN COURS / ABANDONNÉS / EN LISTE)`,
    `INTERDICTION STRICTE : ne recommande JAMAIS aucun titre ci-dessous, ni sous son titre anglais/romaji/coréen, ni une autre saison, suite ou adaptation de la même franchise (${summary.seenIds.size} œuvres dans sa bibliothèque) :`,
    excludeList,
    ...groundedSection,
    ``,
    `## Format de réponse`,
    `1. Vérifie mentalement CHAQUE titre avant de le citer : (a) bon support (manhwa vs manga vs animé), (b) vrai synopsis véridique qui colle à la demande, (c) 100 % ABSENT de la liste d'exclusion.`,
    `2. Propose idéalement 3 à 4 titres précis (sauf si l'utilisateur demande un autre nombre ou pose une simple question).`,
    `3. Explique concrètement en 1-2 phrases sans spoiler pourquoi chaque titre correspond à sa demande.`,
    `4. À la toute fin de ta réponse, lorsque tu recommandes des œuvres, ajoute OBLIGATOIREMENT le bloc JSON structuré suivant sur une ligne dédiée, entouré des balises exactes :`,
    `${AI_RECS_START}[{"title":"Titre exact AniList/Anglais","altTitle":"Titre alternatif/Romaji si utile","type":"ANIME ou MANGA","reason":"Raison concise et véridique en 1 phrase","matchTag":"Support · Trope"}]${AI_RECS_END}`,
    `IMPORTANT : mets \`"type":"MANGA"\` pour tout manga, manhwa, webtoon, manhua ou light novel, et \`"type":"ANIME"\` uniquement pour un animé. N'écris rien après ${AI_RECS_END} et n'ajoute pas de bloc markdown \`\`\` autour du JSON.`,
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
      const obj = item as Record<string, unknown>;
      const title = typeof obj.title === "string" ? obj.title.trim() : "";
      if (!title || title.length > 140) continue;

      const norm = normalizeTitleKey(title);
      if (!norm || seenTitleKeys.has(norm)) continue;
      seenTitleKeys.add(norm);

      const altTitle =
        typeof obj.altTitle === "string" && obj.altTitle.trim()
          ? obj.altTitle.trim().slice(0, 140)
          : undefined;

      const rawType = typeof obj.type === "string" ? obj.type.trim().toUpperCase() : "";
      let type: MediaType | undefined;
      if (rawType === "ANIME") {
        type = "ANIME";
      } else if (
        rawType === "MANGA" ||
        rawType === "MANHWA" ||
        rawType === "MANHUA" ||
        rawType === "WEBTOON" ||
        rawType === "NOVEL" ||
        rawType === "LIGHT_NOVEL"
      ) {
        type = "MANGA";
      }

      const reason =
        typeof obj.reason === "string" && obj.reason.trim()
          ? obj.reason.trim().slice(0, 220)
          : "Recommandé selon ta demande";
      const matchTag =
        typeof obj.matchTag === "string" && obj.matchTag.trim()
          ? obj.matchTag.trim().slice(0, 44)
          : undefined;

      recommendations.push({ title, altTitle, type, reason, matchTag });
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
