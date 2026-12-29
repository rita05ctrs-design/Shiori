const WAITS_SEC = [4, 10, 20, 30];
const CACHE = "shiori-anilist-1";
const KEEP_MS = 30 * 60 * 1000;
const MAX_KEPT = 120;
const DAY_MS = 24 * 60 * 60 * 1000;
/** AniList allows 30 a minute: refreshing behind the page leaves the rest for what the visitor asks. */
const REFRESH_BELOW = 15;

let sentAt: number[] = [];
const loading = new Map<string, Promise<Response>>();

function send(url: string, init: RequestInit): Promise<Response> {
  const now = Date.now();
  sentAt = [...sentAt.filter((at) => now - at < 60_000), now];
  return fetch(url, init);
}

/**
 * AniList allows each visitor 30 lists a minute, and one page can ask for several: in the browser,
 * wait for the next minute instead of showing an error.
 */
async function patientFetch(url: string, init: RequestInit): Promise<Response> {
  let res = await send(url, init);
  for (const wait of WAITS_SEC) {
    if (res.status !== 429) break;
    await new Promise((resolve) => setTimeout(resolve, wait * 1000));
    res = await send(url, { ...init, signal: AbortSignal.timeout(10_000) });
  }
  return res;
}

/** Asks once for the same list at the same time, and keeps the good answers. */
async function load(url: string, init: RequestInit, id: string): Promise<Response> {
  let pending = loading.get(id);
  if (!pending) {
    pending = patientFetch(url, init)
      .then(async (res) => {
        const json = res.ok ? await res.clone().json().catch(() => null) : null;
        if (json?.data && !json.errors) await keep(id, json.data);
        return res;
      })
      .finally(() => loading.delete(id));
    loading.set(id, pending);
  }
  return (await pending).clone();
}

/**
 * With `keepAs`, the browser shows the list it already has (under a day old) and refreshes it
 * behind for the next time; an older one is shown when AniList is slow or refuses.
 */
export async function anilistFetch(url: string, init: RequestInit, keepAs?: string): Promise<Response> {
  if (typeof window === "undefined") return fetch(url, init);
  if (!keepAs) return patientFetch(url, init);
  const kept = await findKept(keepAs);
  if (!kept) return load(url, init, keepAs);
  const old = () => Response.json({ data: kept.data });
  if (kept.age < KEEP_MS) return old();
  if (kept.age < DAY_MS) {
    const lastMinute = sentAt.filter((at) => Date.now() - at < 60_000).length;
    if (lastMinute < REFRESH_BELOW) load(url, init, keepAs).catch(() => {});
    return old();
  }
  return Promise.race([
    load(url, init, keepAs).then((res) => (res.ok ? res : old()), old),
    new Promise<Response>((resolve) => setTimeout(() => resolve(old()), 3000)),
  ]);
}

const keyOf = (id: string) => `/anilist-cache?q=${encodeURIComponent(id)}`;

async function findKept(id: string): Promise<{ age: number; data: unknown } | null> {
  if (typeof window === "undefined" || !("caches" in window)) return null;
  try {
    const hit = await (await caches.open(CACHE)).match(keyOf(id));
    if (!hit) return null;
    return { age: Date.now() - Number(hit.headers.get("x-kept-at")), data: await hit.json() };
  } catch {
    return null;
  }
}

/** Lists already read by this browser, so that reloading a page asks for nothing. */
export async function readKept(id: string, anyAge = false): Promise<unknown> {
  const kept = await findKept(id);
  return kept && (anyAge || kept.age < KEEP_MS) ? kept.data : null;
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
