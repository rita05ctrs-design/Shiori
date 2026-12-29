import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_HOME_SECTIONS, normalizeHomeSections } from "../src/lib/home-sections.ts";

const untouched = [
  ["hero", true],
  ["trending_season", true],
  ["weekly_episodes", true],
  ["recommendations", true],
  ["catalog_rails", true],
  ["favorites_shelf", false],
  ["stats_strip", false],
  ["mood_roulette", false],
  ["recent_activity", false],
  ["community_pulse", false],
].map(([id, visible]) => ({ id, visible }));

test("the lighter home reaches those who never arranged theirs, and nobody else", () => {
  assert.deepEqual(normalizeHomeSections(untouched), DEFAULT_HOME_SECTIONS);

  const withFavorites = untouched.map((s) => (s.id === "favorites_shelf" ? { ...s, visible: true } : s));
  assert.deepEqual(normalizeHomeSections(withFavorites), withFavorites);

  const reordered = [untouched[0], untouched[2], untouched[1], ...untouched.slice(3)];
  assert.deepEqual(normalizeHomeSections(reordered), reordered);
  assert.deepEqual(normalizeHomeSections(DEFAULT_HOME_SECTIONS), DEFAULT_HOME_SECTIONS);
});
