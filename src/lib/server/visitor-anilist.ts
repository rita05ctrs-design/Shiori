import { randomUUID } from "node:crypto";

export type AskAniList = (
  query: string,
  variables: Record<string, unknown>,
  timeoutMs: number
) => Promise<Response>;

const g = globalThis as unknown as { __shioriAniListAsks?: Map<string, (data: unknown) => void> };
const waiting = (g.__shioriAniListAsks ??= new Map());

/**
 * AniList refuses some servers: the question then goes to the visitor's browser through the open
 * reply stream, and its answer comes back by POST.
 * shortcut: answers wait in memory, so one server only; share them when there are several.
 */
export function visitorAniList(send: (event: string, payload: unknown) => void): AskAniList {
  return async (query, variables, timeoutMs) => {
    const direct = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    }).catch(() => null);
    if (direct && direct.status !== 403) return direct;

    const id = randomUUID();
    try {
      return Response.json({
        data: await new Promise((resolve, reject) => {
          waiting.set(id, resolve);
          setTimeout(() => reject(new Error("No answer from the visitor")), timeoutMs);
          send("anilist", { id, query, variables });
        }),
      });
    } finally {
      waiting.delete(id);
    }
  };
}

export function answerAniList(id: string, data: unknown): boolean {
  const resolve = waiting.get(id);
  resolve?.(data);
  return Boolean(resolve);
}
