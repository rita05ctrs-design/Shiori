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
