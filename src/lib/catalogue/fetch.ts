const HANDLERS: Record<string, () => Promise<(request: Request) => Promise<Response>>> = {
  "/api/anilist": () => import("./discover").then((m) => m.discover),
  "/api/anilist/watching-airing": () => import("./watching-airing").then((m) => m.watchingAiring),
  "/api/anilist/staff": () => import("./staff").then((m) => m.staff),
  "/api/anilist/activity": () => import("./activity").then((m) => m.readActivity),
  "/api/anilist/import": () => import("./import-list").then((m) => m.importList),
  "/api/anilist/mal-import": () => import("./import-mal").then((m) => m.importMal),
  "/api/anilist/recommendations": () => import("./recommendations").then((m) => m.recommend),
};

/**
 * AniList refuses some servers (Render's among them), never the visitors: the same code as the
 * route runs in the browser, and the server only helps when that fails.
 */
export async function catalogueFetch(path: string, init?: RequestInit): Promise<Response> {
  const request = new Request(new URL(path, window.location.origin), init);
  let own: Response | undefined;
  try {
    const handler = await HANDLERS[new URL(request.url).pathname]();
    own = await handler(request);
    if (own.ok && !(await own.clone().json()).degraded) {
      init?.signal?.throwIfAborted();
      return own;
    }
  } catch {
    init?.signal?.throwIfAborted();
  }
  const res = await fetch(path, init);
  // Both failed: the browser's answer says why (unknown user, private list…)
  return res.ok || !own ? res : own;
}
