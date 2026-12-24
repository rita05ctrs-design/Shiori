import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import {
  readAccountDb,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/server/auth-store";
import { getAniListConnection } from "@/lib/server/anilist-oauth";
import { refuseOverAiQuota } from "@/lib/server/ai-quota";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/server/rate-limit";
import { getSeedData } from "@/lib/anilist";
import { normalizeStreamingLinks } from "@/lib/streaming";
import {
  AI_RECS_END,
  AI_RECS_START,
  buildShioriSystemPrompt,
  buildUserTasteSummary,
  detectRequestedMediaIntent,
  extractAiRecommendationsBlock,
  extractFranchiseKeys,
  extractPreviouslySuggestedTitles,
  filterUnseenResolvedRecommendations,
  isMediaAlreadySeen,
  isRawTitleAlreadySeen,
  normalizeTitleKey,
  stripRecommendationsMarkerForDisplay,
  type AiRawRecommendation,
  type AiResolvedRecommendation,
  type DetectedMediaIntent,
  type GroundedCandidateSnippet,
  type RequestedMedium,
  type TasteLibraryEntry,
} from "@/lib/ai-recommend";
import type { LibraryStatus, MediaItem, MediaType } from "@/types/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ANILIST_ENDPOINT = "https://graphql.anilist.co";

interface GeminiModelCandidate {
  model: string;
  thinkingLevel?: "minimal" | "low";
  maxOutputTokens: number;
  timeoutMs: number;
}

const DEFAULT_GEMINI_CANDIDATES: readonly GeminiModelCandidate[] = [
  {
    model: "gemini-3-flash-preview",
    thinkingLevel: "low",
    maxOutputTokens: 4096,
    timeoutMs: 14000,
  },
  {
    model: "gemini-3-flash-preview",
    thinkingLevel: "minimal",
    maxOutputTokens: 2500,
    timeoutMs: 10000,
  },
  {
    model: "gemini-3.1-flash-lite",
    maxOutputTokens: 2048,
    timeoutMs: 10000,
  },
  {
    model: "gemini-flash-lite-latest",
    maxOutputTokens: 2048,
    timeoutMs: 10000,
  },
];

function getGeminiModelCandidates(): GeminiModelCandidate[] {
  const custom = process.env.GEMINI_MODEL?.trim();
  const ordered: GeminiModelCandidate[] = custom
    ? [
        { model: custom, maxOutputTokens: 3072, timeoutMs: 14000 },
        ...DEFAULT_GEMINI_CANDIDATES,
      ]
    : [...DEFAULT_GEMINI_CANDIDATES];

  const seen = new Set<string>();
  const out: GeminiModelCandidate[] = [];
  for (const c of ordered) {
    const key = `${c.model}::${c.thinkingLevel ?? "none"}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(c);
    }
  }
  return out;
}

function sanitizeApiKey(raw: string | undefined): string {
  return (raw ?? "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .trim();
}

function redactSecret(text: string, secret: string): string {
  if (!secret || !text) return text;
  return text.split(secret).join("[REDACTED]");
}

/**
 * Direct REST call to Gemini v1beta `generateContent`.
 * Explicitly supports Gemini 3 `thinkingConfig.thinkingLevel`, strips internal
 * `part.thought === true` tokens so raw thoughts never leak, and enforces strict
 * per-model timeouts so a sluggish model never stalls the route.
 */
async function callGeminiRest(params: {
  apiKey: string;
  candidate: GeminiModelCandidate;
  systemPrompt: string;
  contents: { role: "user" | "model"; parts: { text: string }[] }[];
  temperature?: number;
}): Promise<string> {
  const { apiKey, candidate, systemPrompt, contents, temperature = 0.72 } = params;
  const generationConfig: Record<string, unknown> = {
    temperature,
    maxOutputTokens: candidate.maxOutputTokens,
  };
  if (candidate.thinkingLevel) {
    generationConfig.thinkingConfig = {
      thinkingLevel: candidate.thinkingLevel,
    };
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    candidate.model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig,
    }),
    signal: AbortSignal.timeout(candidate.timeoutMs),
    cache: "no-store",
  });

  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const apiErrMsg =
      (typeof json?.error?.message === "string" && json.error.message.trim()) ||
      `HTTP ${res.status} ${res.statusText || ""}`.trim();
    const err = new Error(apiErrMsg) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  const parts: Array<{ text?: unknown; thought?: unknown }> = Array.isArray(
    json?.candidates?.[0]?.content?.parts
  )
    ? json.candidates[0].content.parts
    : [];

  const visibleText = parts
    .filter((p) => p?.thought !== true && typeof p?.text === "string")
    .map((p) => p.text as string)
    .join("")
    .trim();

  if (!visibleText) {
    throw new Error(`Réponse vide renvoyée par ${candidate.model}`);
  }
  return visibleText;
}

/**
 * Ensures multi-turn conversation history strictly satisfies Gemini's role rules:
 * - Never starts with a "model" turn
 * - Strictly alternates "user" / "model" (merging consecutive same-role messages)
 */
function buildNormalizedGeminiContents(
  messages: ChatHistoryMessage[]
): { role: "user" | "model"; parts: { text: string }[] }[] {
  const contents: { role: "user" | "model"; parts: { text: string }[] }[] = [];
  for (const m of messages) {
    const role: "user" | "model" = m.role === "assistant" ? "model" : "user";
    if (contents.length === 0 && role === "model") {
      continue;
    }
    const prev = contents[contents.length - 1];
    if (prev && prev.role === role) {
      prev.parts[0].text = `${prev.parts[0].text}\n\n${m.content}`;
    } else {
      contents.push({ role, parts: [{ text: m.content }] });
    }
  }
  return contents;
}

type GeminiDiagnostic = {
  status: number | null;
  shortReason: string;
  rawMessage: string;
  isFatalKeyError: boolean;
  priority: number;
};

function classifyGeminiError(
  err: unknown,
  apiKey: string,
  attemptedModels: string[]
): GeminiDiagnostic {
  const status =
    typeof (err as { status?: unknown })?.status === "number"
      ? (err as { status: number }).status
      : null;
  const raw = redactSecret(
    err instanceof Error ? err.message : String(err ?? "Erreur inconnue"),
    apiKey
  );
  const lower = raw.toLowerCase();

  if (
    status === 401 ||
    status === 403 ||
    /api_key_invalid|api key not valid|permission_denied|unauthenticated/i.test(lower)
  ) {
    return {
      status,
      shortReason:
        "Clé API Gemini invalide ou refusée (vérifiez `GEMINI_API_KEY` dans `.env.local` / Vercel)",
      rawMessage: raw,
      isFatalKeyError: true,
      priority: 100,
    };
  }

  if (status === 429 || /resource_exhausted|quota|rate limit/i.test(lower)) {
    return {
      status,
      shortReason: "Quota Gemini dépassé (limite de requêtes atteinte sur cette clé API)",
      rawMessage: raw,
      isFatalKeyError: false,
      priority: 80,
    };
  }

  if (status === 503 || /high demand|overloaded|service unavailable/i.test(lower)) {
    return {
      status,
      shortReason: "Serveurs Google Gemini momentanément surchargés (503)",
      rawMessage: raw,
      isFatalKeyError: false,
      priority: 70,
    };
  }

  if (
    status === 400 ||
    /failed_precondition|location is not supported|invalid_argument/i.test(lower)
  ) {
    const snippet = raw.replace(/^\[GoogleGenerativeAI Error\]:\s*/i, "").slice(0, 140);
    return {
      status,
      shortReason: `Requête refusée par Gemini (${snippet})`,
      rawMessage: raw,
      isFatalKeyError: false,
      priority: 60,
    };
  }

  if (/fetch failed|enotfound|econnrefused|etimedout|aborted|timeout|network/i.test(lower)) {
    return {
      status,
      shortReason: "Erreur réseau ou délai dépassé lors de la connexion à Google Gemini",
      rawMessage: raw,
      isFatalKeyError: false,
      priority: 50,
    };
  }

  if (status === 404 || /not_found|is not found|no longer available/i.test(lower)) {
    return {
      status,
      shortReason: `Modèle Gemini indisponible (${attemptedModels.join(", ")})`,
      rawMessage: raw,
      isFatalKeyError: false,
      priority: 20,
    };
  }

  const concise = raw.replace(/^\[GoogleGenerativeAI Error\]:\s*/i, "").slice(0, 140);
  return {
    status,
    shortReason: status
      ? `Erreur Gemini HTTP ${status} (${concise})`
      : `Erreur Gemini (${concise})`,
    rawMessage: raw,
    isFatalKeyError: false,
    priority: 40,
  };
}

function selectPrimaryDiagnostic(diagnostics: GeminiDiagnostic[]): GeminiDiagnostic {
  return [...diagnostics].sort((a, b) => b.priority - a.priority)[0];
}

const CHAT_MEDIA_FIELDS = `
  id
  type
  countryOfOrigin
  isAdult
  title { romaji english native }
  synonyms
  coverImage { extraLarge large color }
  bannerImage
  description(asHtml: false)
  format
  status
  episodes
  chapters
  volumes
  duration
  season
  seasonYear
  startDate { year month day }
  averageScore
  meanScore
  popularity
  favourites
  genres
  tags { name rank isMediaSpoiler }
  studios(isMain: true) { nodes { name } }
  trailer { id site }
  nextAiringEpisode { airingAt timeUntilAiring episode }
  externalLinks { id url site type icon color language notes isDisabled }
  relations {
    edges {
      relationType
      node {
        id
        type
      }
    }
  }
`;

const RAG_CANDIDATE_FIELDS = `
  id
  type
  countryOfOrigin
  isAdult
  format
  title { romaji english }
  synonyms
  description(asHtml: false)
  averageScore
  popularity
  genres
  tags { name rank isMediaSpoiler }
  relations {
    edges {
      relationType
      node {
        id
        type
      }
    }
  }
`;

interface ChatHistoryMessage {
  role: "user" | "assistant";
  content: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeAniListItem(raw: any): MediaItem {
  const tags = Array.isArray(raw.tags)
    ? raw.tags
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .filter((t: any) => t && typeof t.name === "string" && !t.isMediaSpoiler)
        .slice(0, 10)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .map((t: any) => ({ name: String(t.name), rank: Number(t.rank ?? 0) }))
    : undefined;

  return {
    id: Number(raw.id),
    type: (raw.type === "MANGA" ? "MANGA" : "ANIME") as MediaType,
    countryOfOrigin: typeof raw.countryOfOrigin === "string" ? raw.countryOfOrigin : null,
    title: {
      romaji: raw.title?.romaji ?? "Sans titre",
      english: raw.title?.english ?? null,
      native: raw.title?.native ?? null,
    },
    coverImage: {
      extraLarge: raw.coverImage?.extraLarge ?? raw.coverImage?.large ?? "",
      large: raw.coverImage?.large ?? raw.coverImage?.extraLarge ?? "",
      color: raw.coverImage?.color ?? null,
    },
    bannerImage: raw.bannerImage ?? null,
    description: raw.description ?? null,
    format: raw.format ?? null,
    status: raw.status ?? null,
    episodes: raw.episodes ?? null,
    chapters: raw.chapters ?? null,
    volumes: raw.volumes ?? null,
    duration: raw.duration ?? null,
    season: raw.season ?? null,
    seasonYear: raw.seasonYear ?? null,
    startYear: raw.startDate?.year ?? raw.seasonYear ?? null,
    startDate: raw.startDate ?? null,
    averageScore: raw.averageScore ?? null,
    meanScore: raw.meanScore ?? null,
    popularity: raw.popularity ?? null,
    favourites: raw.favourites ?? null,
    genres: Array.isArray(raw.genres) ? raw.genres : [],
    tags,
    studio: raw.studios?.nodes?.[0]?.name ?? null,
    trailer: raw.trailer ?? null,
    nextAiringEpisode: raw.nextAiringEpisode ?? null,
    streamingLinks: normalizeStreamingLinks(raw.externalLinks, undefined, {
      title: raw.title?.english || raw.title?.romaji || null,
    }),
  };
}

function cleanSynopsisSnippet(rawDesc: string | null | undefined, maxLen = 190): string {
  if (!rawDesc) return "";
  const cleaned = rawDesc
    .replace(/<[^>]+>/g, " ")
    .replace(/\(Source:[^)]+\)/gi, " ")
    .replace(/\[Written by[^\]]+\]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1).trimEnd()}…`;
}

function normalizeStatus(raw: unknown): LibraryStatus {
  const s = String(raw ?? "").toUpperCase();
  if (s === "WATCHING" || s === "CURRENT" || s === "REPEATING") return "WATCHING";
  if (s === "COMPLETED") return "COMPLETED";
  if (s === "ON_HOLD" || s === "PAUSED") return "ON_HOLD";
  if (s === "DROPPED") return "DROPPED";
  return "PLAN_TO_WATCH";
}

function sanitizeClientLibrary(raw: unknown): TasteLibraryEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: TasteLibraryEntry[] = [];
  for (const item of raw.slice(0, 2500)) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const mediaId = Number(obj.mediaId);
    const title = typeof obj.title === "string" ? obj.title.trim().slice(0, 140) : "";
    if (!Number.isInteger(mediaId) || mediaId <= 0 || !title) continue;

    const nativeTitle =
      typeof obj.nativeTitle === "string" && obj.nativeTitle.trim()
        ? obj.nativeTitle.trim().slice(0, 140)
        : null;
    const rawScore =
      typeof obj.score === "number" && Number.isFinite(obj.score)
        ? Math.max(0, Math.min(10, obj.score))
        : null;
    const genres = Array.isArray(obj.genres)
      ? obj.genres
          .filter((g): g is string => typeof g === "string" && g.trim().length > 0)
          .slice(0, 6)
      : [];

    out.push({
      mediaId,
      type: obj.type === "MANGA" ? "MANGA" : "ANIME",
      title,
      nativeTitle,
      status: normalizeStatus(obj.status),
      score: rawScore,
      isFavorite: Boolean(obj.isFavorite),
      genres,
    });
  }
  return out;
}

const FRANCHISE_LINK_RELATIONS = new Set([
  "PREQUEL",
  "SEQUEL",
  "PARENT",
  "SUMMARY",
  "ALTERNATIVE",
  "SIDE_STORY",
]);

function isRawCandidateSeenOrRelated(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  raw: any,
  normalized: Pick<MediaItem, "id" | "type" | "title">,
  seenIds: Set<number>,
  seenNormalizedTitles: Set<string>,
  seenFranchiseKeys: Set<string>
): boolean {
  const synonyms: string[] = Array.isArray(raw?.synonyms)
    ? raw.synonyms.filter((s: unknown): s is string => typeof s === "string")
    : [];
  if (
    isMediaAlreadySeen(
      { ...normalized, synonyms },
      seenIds,
      seenNormalizedTitles,
      seenFranchiseKeys
    )
  ) {
    return true;
  }

  // Check AniList relation graph for same medium: if user already watched/read/dropped a
  // prequel, sequel, or parent entry, block it deterministically by exact AniList ID.
  const edges = raw?.relations?.edges;
  if (Array.isArray(edges)) {
    for (const edge of edges) {
      const relType = String(edge?.relationType ?? "").toUpperCase();
      const nodeId = Number(edge?.node?.id);
      const nodeType = String(edge?.node?.type ?? normalized.type).toUpperCase();
      if (
        nodeType === normalized.type &&
        FRANCHISE_LINK_RELATIONS.has(relType) &&
        Number.isInteger(nodeId) &&
        seenIds.has(nodeId)
      ) {
        return true;
      }
    }
  }
  return false;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function isSequelCandidate(raw: any, mediaType: MediaType): boolean {
  const edges = raw?.relations?.edges;
  if (!Array.isArray(edges)) return false;
  return edges.some(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (edge: any) =>
      String(edge?.relationType ?? "").toUpperCase() === "PREQUEL" &&
      String(edge?.node?.type ?? "").toUpperCase() === mediaType
  );
}

function isPreviouslySuggested(
  titles: (string | null | undefined)[],
  prevSuggestedKeys: Set<string>
): boolean {
  if (prevSuggestedKeys.size === 0) return false;
  for (const t of titles) {
    const norm = normalizeTitleKey(t);
    if (norm && prevSuggestedKeys.has(norm)) return true;
    for (const fk of extractFranchiseKeys(t)) {
      if (prevSuggestedKeys.has(fk)) return true;
    }
  }
  return false;
}

async function fetchServerUserLibraryContext(clientFallback: TasteLibraryEntry[]): Promise<{
  entries: TasteLibraryEntry[];
  displayName: string | null;
  source: "supabase" | "anilist" | "account" | "local" | "discovery";
}> {
  const merged = new Map<number, TasteLibraryEntry>();
  let displayName: string | null = null;
  let source: "supabase" | "anilist" | "account" | "local" | "discovery" = "discovery";

  // 1. Authenticated Supabase user library & profile
  try {
    const supabase = await getSupabaseServerClient();
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const [profileRes, libPage1] = await Promise.all([
          supabase
            .from("profiles")
            .select("display_name, username")
            .eq("id", user.id)
            .maybeSingle(),
          supabase
            .from("library_entries")
            .select("media_id, media_type, title, status, score, is_favorite, genres")
            .eq("user_id", user.id)
            .range(0, 999),
        ]);

        if (profileRes.data) {
          displayName = profileRes.data.display_name || profileRes.data.username || null;
        }

        const allCloudRows =
          !libPage1.error && Array.isArray(libPage1.data) ? [...libPage1.data] : [];
        if (allCloudRows.length === 1000) {
          const libPage2 = await supabase
            .from("library_entries")
            .select("media_id, media_type, title, status, score, is_favorite, genres")
            .eq("user_id", user.id)
            .range(1000, 1999);
          if (!libPage2.error && Array.isArray(libPage2.data)) {
            allCloudRows.push(...libPage2.data);
          }
        }

        if (allCloudRows.length > 0) {
          source = "supabase";
          for (const row of allCloudRows) {
            const mediaId = Number(row.media_id);
            if (!Number.isInteger(mediaId) || mediaId <= 0) continue;
            merged.set(mediaId, {
              mediaId,
              type: row.media_type === "MANGA" ? "MANGA" : "ANIME",
              title: String(row.title ?? "Sans titre"),
              status: normalizeStatus(row.status),
              score: typeof row.score === "number" ? row.score : null,
              isFavorite: Boolean(row.is_favorite),
              genres: Array.isArray(row.genres) ? row.genres.map(String) : [],
            });
          }
        }
      }
    }
  } catch {
    // non-fatal, continue checking server account / AniList
  }

  // 2. Built-in Shiori server account store
  if (merged.size === 0) {
    try {
      const cookieStore = await cookies();
      const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
      const uid = verifySessionToken(token);
      if (uid) {
        const db = readAccountDb();
        const acct = db.users.find((u) => u.id === uid);
        if (acct) {
          displayName = displayName || acct.displayName || acct.username;
          if (Array.isArray(acct.library) && acct.library.length > 0) {
            source = "account";
            for (const entry of acct.library.slice(0, 2500)) {
              merged.set(entry.mediaId, {
                mediaId: entry.mediaId,
                type: entry.type,
                title: entry.title,
                nativeTitle: entry.nativeTitle ?? null,
                status: entry.status,
                score: entry.score,
                isFavorite: entry.isFavorite,
                genres: entry.genres ?? [],
              });
            }
          }
        }
      }
    } catch {
      // non-fatal
    }
  }

  // 3. Connected AniList OAuth user — load BOTH Anime and Manga/Manhwa lists server-side
  try {
    const anilistConn = await getAniListConnection();
    if (anilistConn && anilistConn.userId > 0) {
      displayName = displayName || anilistConn.username;
      const query = `
        query ($userId: Int!) {
          animeList: MediaListCollection(userId: $userId, type: ANIME) {
            lists {
              entries {
                status
                score(format: POINT_10_DECIMAL)
                media {
                  id
                  title { romaji english native }
                  synonyms
                  genres
                }
              }
            }
          }
          mangaList: MediaListCollection(userId: $userId, type: MANGA) {
            lists {
              entries {
                status
                score(format: POINT_10_DECIMAL)
                media {
                  id
                  title { romaji english native }
                  synonyms
                  genres
                }
              }
            }
          }
          User(id: $userId) {
            favourites {
              anime(perPage: 25) {
                nodes { id }
              }
              manga(perPage: 25) {
                nodes { id }
              }
            }
          }
        }
      `;

      const res = await fetch(ANILIST_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Bearer ${anilistConn.accessToken}`,
        },
        body: JSON.stringify({ query, variables: { userId: anilistConn.userId } }),
        signal: AbortSignal.timeout(5500),
        cache: "no-store",
      });

      if (res.ok) {
        const json = await res.json().catch(() => ({}));
        const favIds = new Set<number>();
        for (const node of [
          ...(json?.data?.User?.favourites?.anime?.nodes ?? []),
          ...(json?.data?.User?.favourites?.manga?.nodes ?? []),
        ]) {
          if (node?.id) favIds.add(Number(node.id));
        }

        let addedFromAniList = 0;
        const listCollections: { lists: unknown[]; mediaType: MediaType }[] = [
          { lists: json?.data?.animeList?.lists ?? [], mediaType: "ANIME" },
          { lists: json?.data?.mangaList?.lists ?? [], mediaType: "MANGA" },
        ];

        for (const col of listCollections) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          for (const list of col.lists as any[]) {
            for (const entry of list?.entries ?? []) {
              const media = entry?.media;
              if (!media?.id) continue;
              const mediaId = Number(media.id);
              const title = media.title?.english || media.title?.romaji || "Sans titre";
              const altTitles = [
                media.title?.romaji,
                media.title?.english,
                media.title?.native,
                ...(Array.isArray(media.synonyms) ? media.synonyms.slice(0, 4) : []),
              ].filter((t): t is string => typeof t === "string" && t.trim().length > 0);
              const score =
                typeof entry.score === "number" && entry.score > 0 ? entry.score : null;
              const isFav = favIds.has(mediaId);
              const existing = merged.get(mediaId);
              if (!existing) {
                merged.set(mediaId, {
                  mediaId,
                  type: col.mediaType,
                  title,
                  nativeTitle: media.title?.native ?? null,
                  altTitles,
                  status: normalizeStatus(entry.status),
                  score,
                  isFavorite: isFav,
                  genres: Array.isArray(media.genres) ? media.genres : [],
                });
                addedFromAniList++;
              } else {
                existing.altTitles = Array.from(
                  new Set([...(existing.altTitles ?? []), ...altTitles])
                );
                if (isFav && !existing.isFavorite) {
                  existing.isFavorite = true;
                }
              }
            }
          }
        }

        if (addedFromAniList > 0 && source === "discovery") {
          source = "anilist";
        }
      }
    }
  } catch {
    // AniList OAuth fetch is best-effort
  }

  // 4. Always merge client library snapshot so fresh local edits are NEVER ignored
  if (clientFallback.length > 0) {
    if (merged.size === 0) {
      source = "local";
    }
    for (const item of clientFallback) {
      const existing = merged.get(item.mediaId);
      if (!existing) {
        merged.set(item.mediaId, item);
      } else {
        const combinedAlts = Array.from(
          new Set(
            [
              ...(existing.altTitles ?? []),
              existing.title,
              item.title,
              item.nativeTitle ?? "",
            ].filter(Boolean)
          )
        );
        merged.set(item.mediaId, {
          ...existing,
          status: item.status,
          score: item.score ?? existing.score,
          isFavorite: item.isFavorite,
          nativeTitle: item.nativeTitle ?? existing.nativeTitle ?? null,
          altTitles: combinedAlts,
        });
      }
    }
  }

  return {
    entries: Array.from(merged.values()),
    displayName,
    source,
  };
}

/**
 * Lightweight RAG pre-fetch (~250ms single GraphQL batch): pulls up to 16 real,
 * unseen, non-sequel AniList titles matching the detected medium, country of origin
 * (e.g. KR for manhwa), genres, and verified AniList tags so Gemini is grounded on
 * real synopses and never hallucinates plots.
 */
async function fetchGroundedAniListCandidates(
  intent: DetectedMediaIntent,
  seenIds: Set<number>,
  seenNormalizedTitles: Set<string>,
  seenFranchiseKeys: Set<string>,
  prevSuggestedKeys: Set<string>
): Promise<GroundedCandidateSnippet[]> {
  const targetType: MediaType = intent.anilistType ?? "ANIME";
  const formatClause = intent.preferNovel
    ? "format: NOVEL,"
    : intent.excludeNovels
      ? "format_not: NOVEL,"
      : "";
  const countryClause = intent.countryOfOrigin ? "countryOfOrigin: $country," : "";

  const varDefs: string[] = ["$type: MediaType"];
  const variables: Record<string, unknown> = { type: targetType };
  if (intent.countryOfOrigin) {
    varDefs.push("$country: CountryCode");
    variables.country = intent.countryOfOrigin;
  }

  const aliases: string[] = [];
  const primaryGenre = intent.genres[0];
  const topTwoGenres = intent.genres.slice(0, 2);

  if (intent.tags.length > 0) {
    varDefs.push("$tag0: [String]");
    variables.tag0 = [intent.tags[0]];

    if (topTwoGenres.length >= 2) {
      varDefs.push("$gPair: [String]");
      variables.gPair = topTwoGenres;
      aliases.push(`
        tagPair: Page(page: 1, perPage: 12) {
          media(type: $type, ${countryClause} ${formatClause} tag_in: $tag0, genre_in: $gPair, isAdult: false, sort: [POPULARITY_DESC, SCORE_DESC]) {
            ${RAG_CANDIDATE_FIELDS}
          }
        }
      `);
    }

    if (primaryGenre) {
      varDefs.push("$g0: [String]");
      variables.g0 = [primaryGenre];
      aliases.push(`
        tagPrimary: Page(page: 1, perPage: 14) {
          media(type: $type, ${countryClause} ${formatClause} tag_in: $tag0, genre_in: $g0, isAdult: false, sort: [POPULARITY_DESC, SCORE_DESC]) {
            ${RAG_CANDIDATE_FIELDS}
          }
        }
      `);
    }

    aliases.push(`
      tagOnly: Page(page: 1, perPage: 12) {
        media(type: $type, ${countryClause} ${formatClause} tag_in: $tag0, isAdult: false, sort: [SCORE_DESC, POPULARITY_DESC]) {
          ${RAG_CANDIDATE_FIELDS}
        }
      }
    `);
  }

  if (topTwoGenres.length > 0) {
    if (!variables.gPair) {
      varDefs.push("$gPair: [String]");
      variables.gPair = topTwoGenres;
    }
    aliases.push(`
      genrePair: Page(page: 1, perPage: 16) {
        media(type: $type, ${countryClause} ${formatClause} genre_in: $gPair, isAdult: false, sort: [SCORE_DESC, POPULARITY_DESC]) {
          ${RAG_CANDIDATE_FIELDS}
        }
      }
    `);
  }

  if (aliases.length === 0) return [];

  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        query: `query (${varDefs.join(", ")}) { ${aliases.join("\n")} }`,
        variables,
      }),
      signal: AbortSignal.timeout(3500),
      cache: "no-store",
    });

    if (!res.ok) return [];
    const json = await res.json().catch(() => ({}));
    const data = json?.data ?? {};

    const buckets = [
      ...(data.tagPair?.media ?? []),
      ...(data.tagPrimary?.media ?? []),
      ...(data.genrePair?.media ?? []),
      ...(data.tagOnly?.media ?? []),
    ];

    const wantGenres = new Set(intent.genres);
    const wantTags = new Set(intent.tags);
    const dedupIds = new Set<number>();
    const scored: { score: number; snippet: GroundedCandidateSnippet }[] = [];

    for (const raw of buckets) {
      const id = Number(raw?.id);
      if (!Number.isInteger(id) || id <= 0 || dedupIds.has(id) || raw?.isAdult) continue;
      dedupIds.add(id);

      const mediaType: MediaType = raw.type === "MANGA" ? "MANGA" : "ANIME";
      if (isSequelCandidate(raw, mediaType)) continue;

      const titleObj = {
        romaji: String(raw.title?.romaji ?? "Sans titre"),
        english: raw.title?.english ? String(raw.title.english) : null,
        native: null,
      };
      if (
        isRawCandidateSeenOrRelated(
          raw,
          { id, type: mediaType, title: titleObj },
          seenIds,
          seenNormalizedTitles,
          seenFranchiseKeys
        )
      ) {
        continue;
      }

      if (isPreviouslySuggested([titleObj.english, titleObj.romaji], prevSuggestedKeys)) {
        continue;
      }

      const genres: string[] = Array.isArray(raw.genres) ? raw.genres : [];
      const topTags: string[] = Array.isArray(raw.tags)
        ? raw.tags
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .filter((t: any) => t && !t.isMediaSpoiler && Number(t.rank ?? 0) >= 55)
            .slice(0, 6)
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .map((t: any) => String(t.name))
        : [];

      const matchedGenres = genres.filter((g) => wantGenres.has(g)).length;
      const matchedTags = topTags.filter((t) => wantTags.has(t)).length;
      const avg = typeof raw.averageScore === "number" ? raw.averageScore : 68;
      const rankScore = matchedTags * 35 + matchedGenres * 18 + avg * 0.4;

      const primaryTitle = titleObj.english || titleObj.romaji;
      scored.push({
        score: rankScore,
        snippet: {
          id,
          type: mediaType,
          countryOfOrigin: typeof raw.countryOfOrigin === "string" ? raw.countryOfOrigin : null,
          title: primaryTitle,
          altTitle:
            titleObj.english && titleObj.romaji && titleObj.english !== titleObj.romaji
              ? titleObj.romaji
              : null,
          averageScore: typeof raw.averageScore === "number" ? raw.averageScore : null,
          genres: genres.slice(0, 4),
          topTags: topTags.slice(0, 5),
          synopsisSnippet: cleanSynopsisSnippet(raw.description, 190),
        },
      });
    }

    return scored
      .sort((a, b) => b.score - a.score)
      .slice(0, 16)
      .map((item) => item.snippet);
  } catch {
    return [];
  }
}

/**
 * Selects the best non-adult AniList match from a `perPage: 5` search result,
 * respecting medium/countryOfOrigin/novel preferences and favoring real rated works
 * (fixes ambiguous titles like "Olgami" where index #3 is the 81-rated manhwa).
 */
function pickBestAniListMatch(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  candidates: any[],
  rec: AiRawRecommendation,
  intent: DetectedMediaIntent
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): any | null {
  const valid = candidates.filter((c) => c?.id && !c?.isAdult);
  if (valid.length === 0) return null;

  const targetKeys = new Set(
    [normalizeTitleKey(rec.title), normalizeTitleKey(rec.altTitle)].filter(Boolean)
  );

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let best: any = null;
  let bestScore = -Infinity;

  valid.forEach((c, idx) => {
    let score = (valid.length - idx) * 2;
    const allNames: string[] = [
      c.title?.english,
      c.title?.romaji,
      c.title?.native,
      ...(Array.isArray(c.synonyms) ? c.synonyms : []),
    ]
      .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
      .map((s) => normalizeTitleKey(s));

    let exactMatch = false;
    let partialMatch = false;
    for (const tk of targetKeys) {
      if (allNames.includes(tk)) {
        exactMatch = true;
        break;
      }
      if (allNames.some((n) => n.length >= 4 && (n.includes(tk) || tk.includes(n)))) {
        partialMatch = true;
      }
    }
    if (exactMatch) score += 55;
    else if (partialMatch) score += 22;

    if (intent.countryOfOrigin && c.countryOfOrigin === intent.countryOfOrigin) {
      score += 36;
    }

    const fmt = String(c.format ?? "").toUpperCase();
    if (intent.preferNovel) {
      score += fmt === "NOVEL" ? 28 : -15;
    } else if (intent.excludeNovels) {
      score += fmt === "NOVEL" ? -28 : 20;
    }

    if (typeof c.averageScore === "number" && c.averageScore > 0) {
      score += 15 + c.averageScore / 10;
    }
    if (typeof c.popularity === "number" && c.popularity > 0) {
      score += Math.min(18, Math.log10(c.popularity + 1) * 4);
    }

    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  });

  return best;
}

function buildDefaultMatchTag(media: MediaItem): string {
  const genre = media.genres[0];
  if (media.type === "MANGA") {
    const label =
      media.format === "NOVEL"
        ? "Light Novel"
        : media.countryOfOrigin === "KR"
          ? "Manhwa"
          : media.countryOfOrigin === "CN"
            ? "Manhua"
            : "Manga";
    return genre ? `${label} · ${genre}` : label;
  }
  return genre || "Anime";
}

/**
 * Resolves Gemini's recommended titles (Anime, Manga, Manhwa, Manhua, Light Novel)
 * into real clickable AniList MediaItems, strictly rejecting any title already seen,
 * dropped, or belonging to a franchise already in the user's library.
 */
async function resolveTitlesOnAniList(
  rawRecs: AiRawRecommendation[],
  intent: DetectedMediaIntent,
  seenIds: Set<number>,
  seenNormalizedTitles: Set<string>,
  seenFranchiseKeys: Set<string>
): Promise<{
  resolved: AiResolvedRecommendation[];
  rejectedTitles: string[];
}> {
  if (rawRecs.length === 0) return { resolved: [], rejectedTitles: [] };
  const subset = rawRecs.slice(0, 6);

  const rejectedTitles: string[] = [];
  const toQuery: AiRawRecommendation[] = [];

  for (const rec of subset) {
    if (
      isRawTitleAlreadySeen(rec.title, seenNormalizedTitles, seenFranchiseKeys) ||
      (rec.altTitle && isRawTitleAlreadySeen(rec.altTitle, seenNormalizedTitles, seenFranchiseKeys))
    ) {
      rejectedTitles.push(rec.title);
    } else {
      toQuery.push(rec);
    }
  }

  if (toQuery.length === 0) {
    return { resolved: [], rejectedTitles };
  }

  const runBatchSearch = async (
    items: { rec: AiRawRecommendation; searchQuery: string; targetType: MediaType | null }[]
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ): Promise<Record<string, any[]>> => {
    if (items.length === 0) return {};
    const varDefs = items.map((_, idx) => `$q${idx}: String`).join(", ");
    const aliases = items
      .map((entry, idx) => {
        const typeClause = entry.targetType ? `type: ${entry.targetType}, ` : "";
        return `
        r${idx}: Page(page: 1, perPage: 5) {
          media(search: $q${idx}, ${typeClause}isAdult: false, sort: [SEARCH_MATCH, POPULARITY_DESC]) {
            ${CHAT_MEDIA_FIELDS}
          }
        }`;
      })
      .join("\n");

    const variables: Record<string, string> = {};
    items.forEach((entry, idx) => {
      variables[`q${idx}`] = entry.searchQuery;
    });

    const res = await fetch(ANILIST_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        query: `query (${varDefs}) { ${aliases} }`,
        variables,
      }),
      signal: AbortSignal.timeout(7000),
      cache: "no-store",
    });

    if (!res.ok) return {};
    const json = await res.json().catch(() => ({}));
    const data = json?.data ?? {};
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const out: Record<string, any[]> = {};
    items.forEach((_, idx) => {
      out[`r${idx}`] = Array.isArray(data[`r${idx}`]?.media) ? data[`r${idx}`].media : [];
    });
    return out;
  };

  try {
    const pass1Spec = toQuery.map((rec) => ({
      rec,
      searchQuery: rec.title,
      targetType: rec.type ?? intent.anilistType,
    }));
    const pass1Data = await runBatchSearch(pass1Spec);

    const resolved: AiResolvedRecommendation[] = [];
    const unmatchedForPass2: {
      rec: AiRawRecommendation;
      searchQuery: string;
      targetType: MediaType | null;
    }[] = [];

    pass1Spec.forEach((entry, idx) => {
      const candidates = pass1Data[`r${idx}`] ?? [];
      const bestRaw = pickBestAniListMatch(candidates, entry.rec, intent);
      if (!bestRaw?.id) {
        if (entry.rec.altTitle && entry.rec.altTitle !== entry.rec.title) {
          unmatchedForPass2.push({
            rec: entry.rec,
            searchQuery: entry.rec.altTitle,
            targetType: entry.targetType,
          });
        } else if (entry.targetType !== null) {
          unmatchedForPass2.push({
            rec: entry.rec,
            searchQuery: entry.rec.title,
            targetType: null,
          });
        }
        return;
      }

      const bestNormalized = normalizeAniListItem(bestRaw);
      // CRITICAL: If the resolved title is ALREADY seen/dropped/related, REJECT it immediately —
      // NEVER substitute an OVA/spin-off!
      if (
        isRawCandidateSeenOrRelated(
          bestRaw,
          bestNormalized,
          seenIds,
          seenNormalizedTitles,
          seenFranchiseKeys
        )
      ) {
        rejectedTitles.push(entry.rec.title);
        return;
      }

      resolved.push({
        media: bestNormalized,
        reason: entry.rec.reason,
        matchTag: entry.rec.matchTag || buildDefaultMatchTag(bestNormalized),
      });
    });

    // Optional compact 2nd pass for alternate/romaji titles (helps niche Korean manhwas resolve!)
    if (unmatchedForPass2.length > 0) {
      const pass2Data = await runBatchSearch(unmatchedForPass2);
      unmatchedForPass2.forEach((entry, idx) => {
        const candidates = pass2Data[`r${idx}`] ?? [];
        const bestRaw = pickBestAniListMatch(candidates, entry.rec, intent);
        if (!bestRaw?.id) return;

        // If user explicitly demanded a non-anime medium (e.g. MANHWA), don't resolve into an ANIME card
        if (
          intent.anilistType === "MANGA" &&
          String(bestRaw.type ?? "").toUpperCase() !== "MANGA"
        ) {
          return;
        }

        const bestNormalized = normalizeAniListItem(bestRaw);
        if (
          isRawCandidateSeenOrRelated(
            bestRaw,
            bestNormalized,
            seenIds,
            seenNormalizedTitles,
            seenFranchiseKeys
          )
        ) {
          rejectedTitles.push(entry.rec.title);
          return;
        }

        resolved.push({
          media: bestNormalized,
          reason: entry.rec.reason,
          matchTag: entry.rec.matchTag || buildDefaultMatchTag(bestNormalized),
        });
      });
    }

    return {
      resolved: filterUnseenResolvedRecommendations(
        resolved,
        seenIds,
        seenNormalizedTitles,
        seenFranchiseKeys
      ),
      rejectedTitles,
    };
  } catch {
    return { resolved: [], rejectedTitles };
  }
}

const FALLBACK_MEDIUM_PLURAL_FR: Record<RequestedMedium, string> = {
  MANHWA: "manhwas",
  MANHUA: "manhuas",
  MANGA: "mangas",
  LIGHT_NOVEL: "light novels",
  ANIME: "animés",
  ANY: "animés",
};

/**
 * Medium-, trope-, and taste-aware unseen AniList discovery used cleanly when
 * GEMINI_API_KEY is not configured or Gemini is temporarily unavailable.
 * Respects MANHWA/MANHUA/MANGA/LIGHT_NOVEL/ANIME, skips sequels and previously suggested titles.
 */
async function fetchFallbackUnseenRecommendations(
  intent: DetectedMediaIntent,
  seenIds: Set<number>,
  seenNormalizedTitles: Set<string>,
  seenFranchiseKeys: Set<string>,
  prevSuggestedKeys: Set<string>
): Promise<{ genresUsed: string[]; items: AiResolvedRecommendation[] }> {
  const genresUsed = intent.genres;
  const targetType: MediaType = intent.anilistType ?? "ANIME";
  const formatClause = intent.preferNovel
    ? "format: NOVEL,"
    : intent.excludeNovels
      ? "format_not: NOVEL,"
      : "";
  const countryClause = intent.countryOfOrigin ? "countryOfOrigin: $country," : "";
  const maxEpClause = targetType === "ANIME" && intent.wantsShort ? "episodes_lesser: 15," : "";

  try {
    const varDefs: string[] = ["$type: MediaType", "$genres: [String]"];
    const variables: Record<string, unknown> = {
      type: targetType,
      genres: genresUsed.slice(0, 2),
    };
    if (intent.countryOfOrigin) {
      varDefs.push("$country: CountryCode");
      variables.country = intent.countryOfOrigin;
    }

    const aliases: string[] = [];
    if (intent.tags.length > 0) {
      varDefs.push("$tag0: [String]");
      variables.tag0 = [intent.tags[0]];
      aliases.push(`
        byTag: Page(page: 1, perPage: 25) {
          media(
            type: $type,
            ${countryClause}
            ${formatClause}
            ${maxEpClause}
            tag_in: $tag0,
            isAdult: false,
            sort: [POPULARITY_DESC, SCORE_DESC]
          ) {
            ${CHAT_MEDIA_FIELDS}
          }
        }
      `);
    }

    aliases.push(`
      byGenres: Page(page: 1, perPage: 35) {
        media(
          type: $type,
          ${countryClause}
          ${formatClause}
          ${maxEpClause}
          genre_in: $genres,
          isAdult: false,
          sort: [SCORE_DESC, POPULARITY_DESC]
        ) {
          ${CHAT_MEDIA_FIELDS}
        }
      }
    `);

    const res = await fetch(ANILIST_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        query: `query (${varDefs.join(", ")}) { ${aliases.join("\n")} }`,
        variables,
      }),
      signal: AbortSignal.timeout(7000),
      cache: "no-store",
    });

    const out: AiResolvedRecommendation[] = [];
    const seenBatchIds = new Set<number>();

    if (res.ok) {
      const json = await res.json().catch(() => ({}));
      const mediaList = [
        ...(json?.data?.byTag?.media ?? []),
        ...(json?.data?.byGenres?.media ?? []),
      ];

      for (const raw of mediaList) {
        if (out.length >= 4) break;
        const id = Number(raw?.id);
        if (!Number.isInteger(id) || seenBatchIds.has(id) || raw?.isAdult) continue;
        seenBatchIds.add(id);

        const media = normalizeAniListItem(raw);
        if (isSequelCandidate(raw, media.type)) continue;
        if (
          isRawCandidateSeenOrRelated(
            raw,
            media,
            seenIds,
            seenNormalizedTitles,
            seenFranchiseKeys
          )
        ) {
          continue;
        }
        if (
          isPreviouslySuggested([media.title.english, media.title.romaji], prevSuggestedKeys)
        ) {
          continue;
        }

        const shared = media.genres.filter((g) => genresUsed.includes(g));
        const tag = shared[0] || media.genres[0] || "Sélection";
        out.push({
          media,
          reason: `Correspond à votre demande (${tag}${media.averageScore ? ` · ${(media.averageScore / 10).toFixed(1)}/10` : ""}) et absent de votre liste.`,
          matchTag: buildDefaultMatchTag(media),
        });
      }
    }

    // Only use anime seed fallback when user wanted Anime / Any (NEVER dump anime for a Manhwa/Manga request!)
    if (out.length < 3 && (intent.medium === "ANIME" || intent.medium === "ANY")) {
      const seed = getSeedData();
      for (const media of [...seed.topAnime, ...seed.trending]) {
        if (out.length >= 4) break;
        if (isMediaAlreadySeen(media, seenIds, seenNormalizedTitles, seenFranchiseKeys)) continue;
        if (
          isPreviouslySuggested([media.title.english, media.title.romaji], prevSuggestedKeys)
        ) {
          continue;
        }
        if (out.some((x) => x.media.id === media.id)) continue;
        const tag = media.genres[0] || "Incontournable";
        out.push({
          media,
          reason: `Incontournable ${tag} qui ne figure pas encore dans votre liste.`,
          matchTag: tag,
        });
      }
    }

    return {
      genresUsed,
      items: filterUnseenResolvedRecommendations(
        out,
        seenIds,
        seenNormalizedTitles,
        seenFranchiseKeys
      ),
    };
  } catch {
    if (intent.medium !== "ANIME" && intent.medium !== "ANY") {
      return { genresUsed, items: [] };
    }
    const seed = getSeedData();
    const items = seed.topAnime
      .filter(
        (m) =>
          !isMediaAlreadySeen(m, seenIds, seenNormalizedTitles, seenFranchiseKeys) &&
          !isPreviouslySuggested([m.title.english, m.title.romaji], prevSuggestedKeys)
      )
      .slice(0, 4)
      .map((media) => ({
        media,
        reason: `Pépite ${media.genres[0] || "acclamée"} non encore vue.`,
        matchTag: media.genres[0] || "Sélection",
      }));
    return { genresUsed, items };
  }
}

function encodeSseEvent(event: string, data: unknown): Uint8Array {
  return new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`recommend-chat:${ip}`, 20, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSec);
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Corps JSON invalide." }, { status: 400 });
  }

  const rawMessages = Array.isArray(body.messages) ? body.messages : [];
  const messages: ChatHistoryMessage[] = rawMessages
    .filter(
      (m): m is ChatHistoryMessage =>
        Boolean(m) &&
        typeof m === "object" &&
        ((m as { role?: unknown }).role === "user" ||
          (m as { role?: unknown }).role === "assistant") &&
        typeof (m as { content?: unknown }).content === "string" &&
        (m as { content: string }).content.trim().length > 0
    )
    .slice(-12)
    .map((m) => ({
      role: m.role,
      content: m.content.trim().slice(0, 1400),
    }));

  const lastUserMsg = [...messages].reverse().find((m) => m.role === "user");
  if (!lastUserMsg) {
    return NextResponse.json(
      { ok: false, error: "Veuillez saisir une question ou une envie d'animé ou de manga." },
      { status: 400 }
    );
  }

  if (sanitizeApiKey(process.env.GEMINI_API_KEY)) {
    const refused = await refuseOverAiQuota(request, "chat");
    if (refused) return refused;
  }

  const clientLibrary = sanitizeClientLibrary(body.clientLibrary);
  const preferredLang =
    typeof body.language === "string" ? body.language.trim().toLowerCase() : "fr";
  const { entries, displayName, source } = await fetchServerUserLibraryContext(clientLibrary);
  const tasteSummary = buildUserTasteSummary(entries);
  const intent = detectRequestedMediaIntent(messages, tasteSummary.topGenres);
  const prevSuggestedKeys = extractPreviouslySuggestedTitles(messages);
  const geminiKey = sanitizeApiKey(process.env.GEMINI_API_KEY);
  const candidateModels = getGeminiModelCandidates();

  // Lightweight RAG grounding from AniList (~250ms) so Gemini gets real unseen synopses
  const groundedCandidates = geminiKey
    ? await fetchGroundedAniListCandidates(
        intent,
        tasteSummary.seenIds,
        tasteSummary.seenNormalizedTitles,
        tasteSummary.seenFranchiseKeys,
        prevSuggestedKeys
      )
    : [];

  const systemPrompt = buildShioriSystemPrompt(tasteSummary, displayName, preferredLang, {
    intent,
    groundedCandidates,
  });

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: string, payload: unknown) => {
        try {
          controller.enqueue(encodeSseEvent(event, payload));
        } catch {
          // stream closed by client
        }
      };

      send("meta", {
        source,
        totalSeen: tasteSummary.seenIds.size,
        favoritesCount: tasteSummary.favorites.length,
        topGenres: tasteSummary.topGenres.slice(0, 4),
        geminiConfigured: Boolean(geminiKey),
      });

      const streamTextSmoothly = async (text: string) => {
        const words = text.split(/(\s+)/);
        let acc = "";
        for (let i = 0; i < words.length; i++) {
          acc += words[i];
          if (i % 6 === 5 || i === words.length - 1) {
            send("delta", { text: acc });
            acc = "";
            await new Promise((r) => setTimeout(r, 10));
          }
        }
      };

      const runFallbackReply = async (notice?: string) => {
        const { genresUsed, items } = await fetchFallbackUnseenRecommendations(
          intent,
          tasteSummary.seenIds,
          tasteSummary.seenNormalizedTitles,
          tasteSummary.seenFranchiseKeys,
          prevSuggestedKeys
        );

        const mediumLabel = FALLBACK_MEDIUM_PLURAL_FR[intent.medium];
        const introParts: string[] = [];
        if (notice) {
          introParts.push(notice);
        }

        if (items.length === 0) {
          const emptyMsg = [
            ...introParts,
            `Je n'ai pas pu contacter Gemini et aucun résultat AniList inédit n'a été trouvé pour ces critères (${mediumLabel} · ${genresUsed.join(" · ")}). Essayez de reformuler ou réessayez dans quelques secondes.`,
          ].join("\n");
          await streamTextSmoothly(emptyMsg);
          send("done", { fallback: true });
          return;
        }

        const titlesList = items
          .map(
            (r, i) =>
              `${i + 1}. **${r.media.title.english || r.media.title.romaji}** — ${r.reason}`
          )
          .join("\n");

        const fallbackText = [
          ...introParts,
          `Voici ${items.length} ${mediumLabel} **inédits** sélectionnés sur AniList d'après votre demande (${[...intent.tags, ...genresUsed].slice(0, 3).join(" · ")}) :`,
          "",
          titlesList,
          "",
          "Cliquez sur une affiche ci-dessous pour ouvrir sa fiche complète ou l'ajouter en 1 clic à votre liste.",
        ].join("\n");

        await streamTextSmoothly(fallbackText);

        if (items.length > 0) {
          send("recommendations", { items });
        }
        send("done", { fallback: true });
      };

      if (!geminiKey) {
        await runFallbackReply(
          "💡 *Mode sélection intelligente AniList actif* — ajoutez `GEMINI_API_KEY` dans `.env.local` pour activer les réponses conversationnelles complètes de Google Gemini.\n"
        );
        controller.close();
        return;
      }

      try {
        const contents = buildNormalizedGeminiContents(messages);

        let fullRawText = "";
        let usedCandidate: GeminiModelCandidate | null = null;
        const attemptedModels: string[] = [];
        const diagnostics: GeminiDiagnostic[] = [];

        const tryCandidate = async (candidate: GeminiModelCandidate): Promise<boolean> => {
          const label = candidate.thinkingLevel
            ? `${candidate.model}(${candidate.thinkingLevel})`
            : candidate.model;
          attemptedModels.push(label);
          try {
            const text = await callGeminiRest({
              apiKey: geminiKey,
              candidate,
              systemPrompt,
              contents,
              temperature: 0.72,
            });
            fullRawText = text;
            usedCandidate = candidate;
            return true;
          } catch (err) {
            const diag = classifyGeminiError(err, geminiKey, attemptedModels);
            diagnostics.push(diag);
            console.error("[/api/recommend-chat] Échec appel Gemini :", {
              model: label,
              status: diag.status,
              reason: diag.shortReason,
              detail: diag.rawMessage,
            });
            return false;
          }
        };

        for (const candidate of candidateModels) {
          const ok = await tryCandidate(candidate);
          if (ok) break;
          if (diagnostics[diagnostics.length - 1]?.isFatalKeyError) {
            break;
          }
        }

        // Single brief retry on the primary candidate if failures were transient 503 spikes
        if (
          !fullRawText &&
          candidateModels.length > 0 &&
          diagnostics.some((d) => d.status === 503) &&
          !diagnostics.some((d) => d.isFatalKeyError)
        ) {
          await new Promise((r) => setTimeout(r, 600));
          await tryCandidate(candidateModels[0]);
        }

        if (!fullRawText) {
          const primaryDiag =
            diagnostics.length > 0
              ? selectPrimaryDiagnostic(diagnostics)
              : classifyGeminiError(new Error("Aucune réponse Gemini"), geminiKey, attemptedModels);
          await runFallbackReply(
            `⚠️ *Gemini indisponible — ${primaryDiag.shortReason}.* Voici tout de même des suggestions AniList correspondant à votre demande :\n`
          );
          controller.close();
          return;
        }

        let { cleanText, recommendations } = extractAiRecommendationsBlock(fullRawText);

        // Verify recommended titles against the user's FULL seen/dropped/franchise list BEFORE
        // streaming a single word — so Gemini never displays already-seen or dropped titles in prose!
        let { resolved, rejectedTitles } =
          recommendations.length > 0
            ? await resolveTitlesOnAniList(
                recommendations,
                intent,
                tasteSummary.seenIds,
                tasteSummary.seenNormalizedTitles,
                tasteSummary.seenFranchiseKeys
              )
            : { resolved: [] as AiResolvedRecommendation[], rejectedTitles: [] as string[] };

        // Self-correction pass: if Gemini suggested ANY already-seen or dropped title,
        // automatically ask it to replace them with 100% unseen picks before streaming.
        if (rejectedTitles.length > 0 && usedCandidate) {
          try {
            const correctionContents = [
              ...contents,
              { role: "model" as const, parts: [{ text: fullRawText }] },
              {
                role: "user" as const,
                parts: [
                  {
                    text: `CORRECTION OBLIGATOIRE : Les titres suivants sont DÉJÀ VUS, LUS, EN COURS ou ABANDONNÉS dans ma bibliothèque : ${rejectedTitles.join(", ")}. Réécris ta réponse complète en les remplaçant par des œuvres 100 % INÉDITES (sur le même support demandé) absentes de ma liste d'exclusion. Ne mentionne pas les titres rejetés et termine par le bloc ${AI_RECS_START}[...]${AI_RECS_END} mis à jour.`,
                  },
                ],
              },
            ];
            const retryRaw = await callGeminiRest({
              apiKey: geminiKey,
              candidate: usedCandidate,
              systemPrompt,
              contents: correctionContents,
              temperature: 0.68,
            });
            if (retryRaw && retryRaw.trim().length > 0) {
              const parsedRetry = extractAiRecommendationsBlock(retryRaw);
              const retryResolution =
                parsedRetry.recommendations.length > 0
                  ? await resolveTitlesOnAniList(
                      parsedRetry.recommendations,
                      intent,
                      tasteSummary.seenIds,
                      tasteSummary.seenNormalizedTitles,
                      tasteSummary.seenFranchiseKeys
                    )
                  : { resolved: [] as AiResolvedRecommendation[], rejectedTitles: [] as string[] };

              if (
                retryResolution.resolved.length >= resolved.length &&
                retryResolution.rejectedTitles.length < rejectedTitles.length
              ) {
                fullRawText = retryRaw;
                cleanText = parsedRetry.cleanText;
                recommendations = parsedRetry.recommendations;
                resolved = retryResolution.resolved;
                rejectedTitles = retryResolution.rejectedTitles;
              }
            }
          } catch {
            // Keep validated subset if self-correction times out
          }
        }

        // ONLY fall back if EVERY recommendation was actively rejected as already seen/dropped!
        // Never discard a valid unseen Gemini response just because a niche title wasn't indexed on AniList.
        if (
          recommendations.length > 0 &&
          resolved.length === 0 &&
          rejectedTitles.length >= recommendations.length
        ) {
          await runFallbackReply();
          controller.close();
          return;
        }

        const safeText = stripRecommendationsMarkerForDisplay(cleanText || fullRawText);
        await streamTextSmoothly(safeText);

        if (resolved.length > 0) {
          send("recommendations", { items: resolved });
        }

        const winningCandidate = usedCandidate as GeminiModelCandidate | null;
        send("done", { fallback: false, model: winningCandidate?.model ?? null });
        controller.close();
      } catch (err) {
        const diag = classifyGeminiError(
          err,
          geminiKey,
          candidateModels.map((c) => c.model)
        );
        console.error("[/api/recommend-chat] Erreur inattendue Gemini :", {
          status: diag.status,
          reason: diag.shortReason,
          detail: diag.rawMessage,
        });
        await runFallbackReply(
          `⚠️ *Gemini indisponible — ${diag.shortReason}.* Voici tout de même des recommandations non vues correspondant à votre demande :\n`
        );
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
