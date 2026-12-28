const WAITS_SEC = [4, 10, 20, 30];
const CACHE = "shiori-anilist-1";
const KEEP_MS = 30 * 60 * 1000;
const MAX_KEPT = 60;

/**
 * AniList allows each visitor 30 lists a minute, and one page can ask for several: in the browser,
 * wait for the next minute instead of showing an error.
 */
export async function anilistFetch(url: string, init: RequestInit): Promise<Response> {
  let res = await fetch(url, init);
  if (typeof window === "undefined") return res;
  for (const wait of WAITS_SEC) {
    if (res.status !== 429) break;
    await new Promise((resolve) => setTimeout(resolve, wait * 1000));
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000) });
  }
  return res;
}

const keyOf = (id: string) => `/anilist-cache?q=${encodeURIComponent(id)}`;

/** Lists already read by this browser, so that reloading a page asks for nothing. */
export async function readKept(id: string, anyAge = false): Promise<unknown> {
  if (typeof window === "undefined" || !("caches" in window)) return null;
  try {
    const hit = await (await caches.open(CACHE)).match(keyOf(id));
    if (!hit) return null;
    const age = Date.now() - Number(hit.headers.get("x-kept-at"));
    return anyAge || age < KEEP_MS ? await hit.json() : null;
  } catch {
    return null;
  }
}

export async function keep(id: string, data: unknown): Promise<void> {
  if (typeof window === "undefined" || !("caches" in window)) return;
  try {
    const cache = await caches.open(CACHE);
    await cache.put(
      keyOf(id),
      new Response(JSON.stringify(data), { headers: { "x-kept-at": String(Date.now()) } })
    );
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, -MAX_KEPT).map((key) => cache.delete(key)));
  } catch {
    // Private browsing or full disk: the page works without it
  }
}

/** Same answer for half an hour, "nothing to show" included, without asking AniList again. */
export async function keptOr<T>(id: string, load: () => Promise<T>): Promise<T> {
  const kept = (await readKept(id)) as { value: T } | null;
  if (kept) return kept.value;
  const value = await load();
  void keep(id, { value });
  return value;
}
