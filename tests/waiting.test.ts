import test from "node:test";
import assert from "node:assert/strict";
import { entryReturnDate, formatReturnDate, upcomingSequels } from "../src/lib/waiting.ts";

const now = Date.UTC(2027, 0, 1, 18);
const inDays = (days: number) => Math.floor(now / 1000) + days * 86400;
const airing = (days: number) => ({
  status: "RELEASING", episodes: 24, sequels: [], nextAiringEpisode: { episode: 13, airingAt: inDays(days) },
});
const entry = (status: "WATCHING" | "COMPLETED" | "DROPPED", progress: number) => ({ type: "ANIME" as const, status, progress });
const finished = { status: "FINISHED", episodes: 12, nextAiringEpisode: null, sequels: [{ year: 2027, month: 10 }, { year: 2027, month: 4 }] };

test("a break counts once every released episode is watched, not in a normal week", () => {
  assert.equal(entryReturnDate(entry("WATCHING", 12), airing(9), now)?.day, 10);
  assert.equal(entryReturnDate(entry("WATCHING", 11), airing(9), now), null);
  assert.equal(entryReturnDate(entry("WATCHING", 12), airing(7), now), null);
  assert.equal(entryReturnDate(entry("DROPPED", 12), airing(9), now), null);
});

test("a completed anime waits for its announced sequel, the nearest one", () => {
  assert.deepEqual(entryReturnDate(entry("COMPLETED", 12), finished, now), { year: 2027, month: 4 });
  assert.equal(entryReturnDate(entry("WATCHING", 5), finished, now), null);
  assert.equal(entryReturnDate(entry("COMPLETED", 12), { ...finished, sequels: [] }, now), null);
  assert.equal(entryReturnDate(entry("COMPLETED", 12), undefined, now), null);
});

test("only anime sequels not out yet, and dates as precise as what is known", () => {
  const of = (relationType: string, type: string, status: string) => ({ relationType, media: { type, status, startDate: null } });
  assert.equal(upcomingSequels([of("SEQUEL", "ANIME", "NOT_YET_RELEASED"), of("SEQUEL", "ANIME", "FINISHED"), of("SEQUEL", "MANGA", "NOT_YET_RELEASED"), of("SIDE_STORY", "ANIME", "NOT_YET_RELEASED")]).length, 1);
  assert.equal(formatReturnDate({ year: 2027, month: 4 }, "fr-FR", now), "avril 2027");
  assert.equal(formatReturnDate({ year: 2027, month: 1, day: 10 }, "fr-FR", now), "10 janv.");
  assert.equal(formatReturnDate({ year: 2028 }, "fr-FR", now), "2028");
  assert.equal(formatReturnDate({}, "fr-FR", now), "");
});
