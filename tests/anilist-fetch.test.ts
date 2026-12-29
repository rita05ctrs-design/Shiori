import test from "node:test";
import assert from "node:assert/strict";
import { anilistFetch } from "../src/lib/anilist-fetch.ts";

const MINUTE = 60_000;
const store = new Map<string, Response>();
const cache = {
  match: async (key: string) => store.get(key)?.clone(),
  put: async (key: string, res: Response) => void store.set(key, res),
  keys: async () => [...store.keys()],
  delete: async (key: string) => store.delete(key),
};
Object.assign(globalThis, { window: globalThis, caches: { open: async () => cache } });

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const putOld = (id: string, ageMs: number) =>
  store.set(
    `/anilist-cache?q=${id}`,
    new Response('{"from":"kept"}', { headers: { "x-kept-at": String(Date.now() - ageMs) } })
  );
let calls = 0;
const answer = (make: () => Response | Promise<Response>) => {
  calls = 0;
  globalThis.fetch = (async () => (calls++, make())) as typeof fetch;
};
const fresh = () => Response.json({ data: { from: "anilist" } });
const read = async (id: string) => (await (await anilistFetch("https://x", {}, id)).json()).data?.from;

test("a list read earlier today shows at once and is refreshed for the next time", async () => {
  putOld("a", 60 * MINUTE);
  answer(fresh);
  assert.equal(await read("a"), "kept");
  await settle();
  assert.equal(calls, 1);
  assert.equal(await read("a"), "anilist");
  assert.equal(calls, 1);
});

test("an old list gives way to a new one, and stands in when AniList refuses", async () => {
  putOld("b", 48 * 60 * MINUTE);
  answer(fresh);
  assert.equal(await read("b"), "anilist");
  putOld("c", 48 * 60 * MINUTE);
  answer(() => new Response("", { status: 403 }));
  assert.equal(await read("c"), "kept");
  putOld("d", 48 * 60 * MINUTE);
  answer(() => Promise.reject(new Error("offline")));
  assert.equal(await read("d"), "kept");
});

test("the same list asked twice at once is one request, and errors are never kept", async () => {
  answer(fresh);
  assert.deepEqual(await Promise.all([read("e"), read("e")]), ["anilist", "anilist"]);
  assert.equal(calls, 1);
  answer(() => Response.json({ data: null, errors: [{ message: "no" }] }));
  await read("f");
  assert.equal(store.has("/anilist-cache?q=f"), false);
});

test("refreshing behind stops when many lists were just asked", async () => {
  answer(fresh);
  for (let i = 0; i < 15; i++) await read(`many${i}`);
  putOld("g", 60 * MINUTE);
  answer(fresh);
  assert.equal(await read("g"), "kept");
  await settle();
  assert.equal(calls, 0);
});
