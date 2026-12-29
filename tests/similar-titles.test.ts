import test from "node:test";
import assert from "node:assert/strict";
import { fillSimilar } from "../src/lib/similar-titles.ts";

const item = (id: number, isAdult = false) => ({ id, isAdult }) as never;

test("similar titles: recommendations first, without the title, its seasons, adult ones or repeats", () => {
  const media = { id: 1, recommendations: [item(5)], relations: [{ media: { id: 2 } }] } as never;
  const found = fillSimilar(media, [item(1), item(2), item(5), item(6), item(7, true), item(6), item(8), item(9)], 3);
  assert.deepEqual(found.map((m) => m.id), [5, 6, 8]);
});
