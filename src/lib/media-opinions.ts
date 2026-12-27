export interface RawReview {
  /** Out of 10 */
  score: number;
  text: string;
}

export interface OpinionSummary {
  verdict: string;
  liked: string[];
  disliked: string[];
  spoiler: string | null;
}

/** A real sentence written by a viewer; only the translation comes from the AI. */
export interface ViewerQuote {
  text: string;
  /** Out of 10 */
  score: number;
  author: string;
  url: string;
}

export interface CommunityStats {
  votes: number;
  /** Percentages of the votes: 7/10 and more, 5 or 6, 4 and less */
  liked: number;
  mixed: number;
  notLiked: number;
  /** Percentage of the people who started it and gave up */
  dropped: number;
}

export interface MediaOpinions extends OpinionSummary {
  stats: CommunityStats | null;
  quotes: ViewerQuote[];
  /** Everyone's rating, out of 10 */
  average: number | null;
  idMal: number | null;
  malCount: number;
  anilistCount: number;
  commentCount: number;
}

type Amount = { amount: number };

/** Real figures from AniList; null under 50 votes, where a percentage means little. */
export function communityStats(
  scores: (Amount & { score: number })[],
  statuses: (Amount & { status: string })[]
): CommunityStats | null {
  const sum = (rows: Amount[]) => rows.reduce((total, row) => total + row.amount, 0);
  const votes = sum(scores);
  if (votes < 50) return null;
  const liked = Math.round((sum(scores.filter((s) => s.score >= 70)) / votes) * 100);
  const notLiked = Math.round((sum(scores.filter((s) => s.score <= 40)) / votes) * 100);
  const started = sum(statuses.filter((s) => s.status !== "PLANNING"));
  const dropped = sum(statuses.filter((s) => s.status === "DROPPED"));
  return {
    votes,
    liked,
    notLiked,
    mixed: Math.max(0, 100 - liked - notLiked),
    dropped: started ? Math.round((dropped / started) * 100) : 0,
  };
}

/** Drops duplicates and near-empty reviews, and keeps the start and the conclusion of long ones. */
export function pickReviews(reviews: RawReview[], max: number): RawReview[] {
  const seen = new Set<string>();
  const kept: RawReview[] = [];
  for (const review of reviews) {
    const text = review.text.replace(/<[^>]+>|https?:\/\/\S+/g, " ").replace(/\s+/g, " ").trim();
    if (text.length < 120 || !Number.isFinite(review.score) || seen.has(text)) continue;
    seen.add(text);
    kept.push({
      score: review.score,
      text: text.length > 1700 ? `${text.slice(0, 800)} […] ${text.slice(-900)}` : text,
    });
    if (kept.length === max) break;
  }
  return kept;
}

/** Keeps comments long enough to hold an opinion, without AniList markup, pictures and links. */
export function pickComments(comments: string[], max: number): string[] {
  const clean = comments
    .map((c) =>
      c
        .replace(/(?:img|webm|youtube)\d*%?\([^)]*\)|<[^>]+>|https?:\/\/\S+|~~~|~!|!~|[_*#>`]/gi, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 400)
    )
    .filter((c) => c.length >= 40);
  return [...new Set(clean)].slice(0, max);
}

const str = (value: unknown) => (typeof value === "string" ? value.trim().slice(0, 1200) : "");
const list = (value: unknown) =>
  (Array.isArray(value) ? value : []).map(str).filter(Boolean).slice(0, 4);

/** Reads the AI's answer; null when it is unusable. */
export function parseOpinions(raw: string): OpinionSummary | null {
  try {
    const data = JSON.parse(raw.replace(/^\s*```(?:json)?|```\s*$/gi, ""));
    const summary = {
      verdict: str(data?.verdict),
      liked: list(data?.liked),
      disliked: list(data?.disliked),
      spoiler: str(data?.spoiler).replace(/^null$/i, "") || null,
    };
    return summary.verdict && summary.liked.length ? summary : null;
  } catch {
    return null;
  }
}

/** Reads the viewers' sentences chosen and translated by the AI: which one (from 1) and its translation. */
export function parseQuotes(raw: string): { n: number; text: string }[] | null {
  try {
    const data = JSON.parse(raw.replace(/^\s*```(?:json)?|```\s*$/gi, ""));
    if (!Array.isArray(data?.quotes)) return null;
    return (data.quotes as ({ n?: unknown; text?: unknown } | null)[])
      .map((q) => ({ n: Number(q?.n), text: str(q?.text) }))
      .filter((q) => Number.isInteger(q.n) && q.text)
      .slice(0, 2);
  } catch {
    return null;
  }
}

const pending = new Map<string, Promise<MediaOpinions | null>>();

/** Browser side: one request per anime and language, started as soon as a poster is pressed. */
export function requestOpinions(mediaId: number, lang: string): Promise<MediaOpinions | null> {
  const key = `${mediaId}:${lang}`;
  let request = pending.get(key);
  if (!request) {
    request = fetch(`/api/media-opinions?id=${mediaId}&lang=${lang}`).then(async (res) => {
      if (!res.ok) throw new Error(String(res.status));
      return (await res.json())?.data ?? null;
    });
    request.catch(() => pending.delete(key));
    pending.set(key, request);
  }
  return request;
}
