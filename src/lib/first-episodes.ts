import { pickComments } from "./media-opinions.ts";

export type EpisodeMood = "loved" | "mixed" | "cold";

export interface FirstEpisodes {
  verdict: string;
  episodes: { number: number; mood: EpisodeMood; text: string; count: number }[];
}

/** What viewers wrote after each of the first episodes, before the AI sums it up. */
export interface EpisodeSource {
  title: string;
  episodes: { number: number; comments: string[] }[];
}

const EPISODES = 3;
/** Fewer reactions would not speak for the community. */
const MIN_COMMENTS = 3;
const NEW_FOR_DAYS = 120;

/** An anime, or a new season, that started less than four months ago. */
export function isNewAnime(
  start: { year?: number | null; month?: number | null; day?: number | null } | null | undefined,
  now = Date.now()
): boolean {
  if (!start?.year || !start.month) return false;
  const age = now - Date.UTC(start.year, start.month - 1, start.day ?? 1);
  return age >= 0 && age <= NEW_FOR_DAYS * 86_400_000;
}

/** The busiest discussion of each of the first episodes. A new season may start at episode 13. */
export function firstEpisodeThreads(threads: { id: number; title: string; replyCount?: number | null }[]) {
  const byEpisode = new Map<number, { id: number; number: number; replies: number }>();
  for (const thread of threads) {
    const number = Number(/episode\s*(\d+)\s*discussion/i.exec(thread.title)?.[1]);
    const replies = thread.replyCount ?? 0;
    if (!number || replies < (byEpisode.get(number)?.replies ?? 1)) continue;
    byEpisode.set(number, { id: thread.id, number, replies });
  }
  return [...byEpisode.values()].sort((a, b) => a.number - b.number).slice(0, EPISODES);
}

/** Checks what a browser sent, and leaves out the episodes with too few reactions. */
export function cleanEpisodeSource(raw: unknown): EpisodeSource | null {
  const data = (raw ?? {}) as { title?: unknown; episodes?: unknown };
  const title = typeof data.title === "string" ? data.title.trim().slice(0, 200) : "";
  const episodes = (Array.isArray(data.episodes) ? data.episodes.slice(0, EPISODES) : [])
    .map((e: { number?: unknown; comments?: unknown } | null) => ({
      number: Number(e?.number),
      comments: pickComments(
        (Array.isArray(e?.comments) ? e.comments.slice(0, 25) : [])
          .filter((c): c is string => typeof c === "string")
          .map((c) => c.slice(0, 4000).replace(/~![\s\S]*?!~/g, " ")),
        25
      ),
    }))
    .filter((e) => Number.isSafeInteger(e.number) && e.number > 0 && e.comments.length >= MIN_COMMENTS);
  return title && episodes.length ? { title, episodes } : null;
}

/** Reads the AI's answer; null when it is unusable. */
export function parseFirstEpisodes(raw: string, source: EpisodeSource): FirstEpisodes | null {
  try {
    const data = JSON.parse(raw.replace(/^\s*```(?:json)?|```\s*$/gi, ""));
    const verdict = typeof data?.verdict === "string" ? data.verdict.trim().slice(0, 300) : "";
    const rows = (Array.isArray(data?.episodes) ? data.episodes : []) as Record<string, unknown>[];
    const episodes = source.episodes.flatMap(({ number, comments }) => {
      const row = rows.find((r) => Number(r?.number) === number);
      const text = typeof row?.text === "string" ? row.text.trim().slice(0, 300) : "";
      const mood = row?.mood as EpisodeMood;
      return text && ["loved", "mixed", "cold"].includes(mood)
        ? [{ number, mood, text, count: comments.length }]
        : [];
    });
    return verdict && episodes.length === source.episodes.length ? { verdict, episodes } : null;
  } catch {
    return null;
  }
}

const pending = new Map<string, Promise<FirstEpisodes | null>>();

/** Browser side: AniList refuses the server, so the visitor's browser reads the discussions. */
export function requestFirstEpisodes(id: number, title: string, lang: string): Promise<FirstEpisodes | null> {
  const key = `${id}:${lang}`;
  let request = pending.get(key);
  if (!request) {
    const load = async () => {
      const { anilist } = await import("@/lib/opinion-source");
      const found = await anilist(
        `query ($id: Int) { Page(perPage: 50) {
          threads(mediaCategoryId: $id, sort: ID) { id title replyCount } } }`,
        { id }
      );
      const threads = firstEpisodeThreads(found?.Page?.threads ?? []);
      if (!threads.length) return null;
      const pages = await anilist(
        `{ ${threads
          .map((t) => `t${t.id}: Page(perPage: 25) { threadComments(threadId: ${t.id}) { comment } }`)
          .join("\n")} }`,
        {}
      );
      const source = cleanEpisodeSource({
        title,
        episodes: threads.map((t) => ({
          number: t.number,
          comments: (pages?.[`t${t.id}`]?.threadComments ?? []).map((c: { comment?: string }) => c.comment),
        })),
      });
      if (!source) return null;
      const res = await fetch("/api/media-opinions/episodes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lang, source }),
      });
      if (!res.ok) throw new Error(String(res.status));
      return ((await res.json())?.data ?? null) as FirstEpisodes | null;
    };
    request = import("@/lib/anilist-fetch").then(({ keptOr }) => keptOr(`first-episodes-v3:${key}`, load));
    request.catch(() => pending.delete(key));
    pending.set(key, request);
  }
  return request;
}
