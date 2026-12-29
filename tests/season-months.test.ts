import test from "node:test";
import assert from "node:assert/strict";
import { groupByMonth } from "../src/lib/calendar-utils.ts";

const item = (id: number, year: number | null, month: number | null) => ({ id, startDate: { year, month, day: null } });

test("season titles: by month across the new year, same order inside a month, unknown months last", () => {
  const groups = groupByMonth([item(1, 2027, null), item(2, 2027, 1), item(3, 2026, 12), item(4, 2027, 1), { id: 5, startDate: null }]);
  assert.deepEqual(groups.map((g) => [g.key, g.items.map((m) => m.id)]), [["2026-12", [3]], ["2027-01", [2, 4]], ["tba", [1, 5]]]);
});
