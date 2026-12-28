const HANDLERS: Record<string, () => Promise<(request: Request) => Promise<Response>>> = {
  "/api/anilist": () => import("./discover").then((m) => m.discover),
  "/api/anilist/watching-airing": () => import("./watching-airing").then((m) => m.watchingAiring),
  "/api/anilist/recommendations": () => import("./recommendations").then((m) => m.recommend),
};

/**
 * AniList refuses some servers (Render's among them), never the visitors: the same code as the
 * route runs in the browser, and the server only helps when that fails.
 */
export async function catalogueFetch(path: string, init?: RequestInit): Promise<Response> {
  const request = new Request(new URL(path, window.location.origin), init);
  try {
    const handler = await HANDLERS[new URL(request.url).pathname]();
    const res = await handler(request);
    if (res.ok && !(await res.clone().json()).degraded) {
      init?.signal?.throwIfAborted();
      return res;
    }
  } catch {
    init?.signal?.throwIfAborted();
  }
  return fetch(path, init);
}
