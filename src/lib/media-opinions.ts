export interface RawReview {
  /** Out of 10 */
  score: number;
  text: string;
}

export interface OpinionSummary {
  verdict: string;
  liked: string[];
  disliked: string[];
  /** Completes "Made for you if you like…" */
  forYou: string;
  spoiler: string | null;
}

export interface MediaOpinions extends OpinionSummary {
  /** Everyone's rating, out of 10 */
  average: number | null;
  idMal: number | null;
  malCount: number;
  anilistCount: number;
  commentCount: number;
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
      // The AI sometimes repeats the label shown on the page
      forYou: str(data?.forYou).replace(/^(fait pour toi si tu aimes|made for you if you like)[\s:…]*/i, ""),
      spoiler: str(data?.spoiler).replace(/^null$/i, "") || null,
    };
    return summary.verdict && summary.liked.length ? summary : null;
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
