import test from "node:test";
import assert from "node:assert/strict";

import { computeStreak, mergeActiveDays, withActiveDay } from "../src/lib/active-days.ts";
import { pickForTwo } from "../src/lib/pick-for-two.ts";

test("streak: holds until midnight, breaks on a missed day, survives month and DST changes", () => {
  const days = ["2026-10-24", "2026-10-25", "2026-10-26", "2026-10-31", "2026-11-01"];
  assert.deepEqual(computeStreak(days, "2026-11-01"), { current: 2, best: 3, doneToday: true });
  assert.deepEqual(computeStreak(days, "2026-11-02"), { current: 2, best: 3, doneToday: false });
  assert.equal(computeStreak(days, "2026-11-03").current, 0);
  assert.deepEqual(computeStreak([], "2026-11-03"), { current: 0, best: 0, doneToday: false });
});

test("active days: merges devices without duplicates and drops broken data", () => {
  assert.deepEqual(mergeActiveDays(["2026-01-02", 4, "hier"], null, ["2026-01-01", "2026-01-02"]), [
    "2026-01-01",
    "2026-01-02",
  ]);
  const days = ["2026-01-01"];
  assert.equal(withActiveDay(days, "2026-01-01"), days);
});

test("pick for two: shared plans first, never a title one of them has started", () => {
  const item = (mediaId: number, status: string, genres: string[] = [], score: number | null = null) => ({
    mediaId,
    status,
    genres,
    score,
    type: "ANIME",
    title: `T${mediaId}`,
    coverImage: "",
  });
  const mine = [
    item(1, "PLAN_TO_WATCH", ["Drama"]),
    item(2, "PLAN_TO_WATCH"),
    item(3, "PLAN_TO_WATCH", ["Action"]),
    item(4, "COMPLETED", ["Action"], 9),
  ];
  const theirs = [
    item(2, "PLAN_TO_WATCH"),
    item(1, "COMPLETED", ["Action"], 9),
    item(4, "PLAN_TO_WATCH"),
    item(5, "PLAN_TO_WATCH", ["Horror"]),
    item(6, "PLAN_TO_WATCH", ["Action", "Horror"]),
  ];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const picks = pickForTwo(mine as any, theirs as any);
  assert.deepEqual(
    picks.map((p) => [p.mediaId, p.why]),
    [
      [2, "both"],
      [3, "mine"],
      [6, "theirs"],
    ]
  );
});

test("first episodes: new anime, right discussions, enough reactions, checked answer", async () => {
  const { isNewAnime, firstEpisodeThreads, cleanEpisodeSource, parseFirstEpisodes } = await import(
    "../src/lib/first-episodes.ts"
  );
  const now = Date.UTC(2026, 11, 28);
  assert.equal(isNewAnime({ year: 2026, month: 10, day: 4 }, now), true);
  assert.equal(isNewAnime({ year: 2026, month: 4, day: 4 }, now), false);
  assert.equal(isNewAnime({ year: 2027, month: 1, day: 4 }, now), false);
  assert.equal(isNewAnime(null, now), false);

  const threads = firstEpisodeThreads([
    { id: 1, title: "X - Episode 14 Discussion", replyCount: 5 },
    { id: 2, title: "X - Episode 13 Discussion", replyCount: 1 },
    { id: 3, title: "X - Episode 13 Discussion", replyCount: 9 },
    { id: 4, title: "X announced", replyCount: 90 },
    { id: 5, title: "X - Episode 15 Discussion", replyCount: 0 },
  ]);
  assert.deepEqual(threads.map((t) => t.id), [3, 1]);

  const comment = (n: number) => `Comment number ${n}, a really good start for this story. ~!the hero dies!~`;
  const source = cleanEpisodeSource({
    title: "X",
    episodes: [
      { number: 1, comments: [1, 2, 3].map(comment) },
      { number: 2, comments: [comment(1)] },
    ],
  });
  assert.equal(source?.episodes.length, 1);
  assert.ok(!JSON.stringify(source).includes("dies"));
  const answer = (mood: string) =>
    JSON.stringify({ verdict: "Bon début", episodes: [{ number: 1, mood, text: "Les gens aiment." }] });
  assert.equal(parseFirstEpisodes(answer("loved"), source!)?.episodes[0].count, 3);
  assert.equal(parseFirstEpisodes(answer("other"), source!), null);
});

test("followed AniList list: only newer changes come in, removed titles stay removed", async () => {
  const { followedChanges } = await import("../src/lib/anilist-follow.ts");
  const entry = (mediaId: number, day: number, progress = 0) =>
    ({ mediaId, progress, updatedAt: `2026-12-${day}T00:00:00.000Z` }) as never;
  const since = Date.parse("2026-12-15T00:00:00.000Z");
  const changes = followedChanges(
    [entry(1, 10, 2), entry(2, 25, 9)],
    [entry(1, 20, 5), entry(2, 20, 3), entry(3, 12), entry(4, 18)],
    since
  );
  // 1 moved on AniList, 2 is newer in Shiori, 3 is old (removed in Shiori), 4 is new
  assert.deepEqual(changes.map((e) => [e.mediaId, e.progress]), [[1, 5], [4, 0]]);
});

test("AniList writing: quick changes merge, nothing noted erases nothing, failures wait or stop", async () => {
  const { pushFailure, queuePush, saveMediaListEntryOnAniList } = await import(
    "../src/lib/anilist-write.ts"
  );
  const save = (mediaId: number, progress: number) =>
    ({ action: "save", mediaId, title: "", detail: "", status: "WATCHING", progress, score: null }) as const;
  const favorite = { action: "favorite", mediaId: 1, title: "", detail: "", mediaType: "ANIME", isFavorite: true } as const;
  const queue = [save(1, 1), save(2, 1), favorite, save(1, 2)].reduce(queuePush, [] as never[]);
  assert.deepEqual(queue, [save(2, 1), favorite, save(1, 2)]);
  assert.deepEqual([undefined, 429, 503, 401, 404].map(pushFailure), ["retry", "retry", "retry", "expired", "drop"]);

  const realFetch = globalThis.fetch;
  try {
    let variables: Record<string, unknown> = {};
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      variables = JSON.parse(String(init.body)).variables;
      return Response.json({ data: { SaveMediaListEntry: { id: 1 } } });
    }) as typeof fetch;
    await saveMediaListEntryOnAniList("t", { ...save(1, 3), notes: "" });
    assert.deepEqual(variables, { mediaId: 1, status: "CURRENT", progress: 3 });
    globalThis.fetch = (async () =>
      Response.json({ errors: [{ message: "Invalid token", status: 400 }] }, { status: 400 })) as typeof fetch;
    await assert.rejects(saveMediaListEntryOnAniList("t", save(1, 3)), { status: 401 });
  } finally {
    globalThis.fetch = realFetch;
  }
});
