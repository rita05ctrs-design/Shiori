// Writes in advance the community summaries of the most watched anime: node scripts/prepare-opinions.mjs [how many]
// It asks the published site, so it needs no key. Run it again now and then, for the new seasons:
// titles already done are skipped (delete their line in the JSON file to redo them).
import { readFileSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";

registerHooks({
  resolve: (name, context, next) =>
    next(name.startsWith("@/") ? new URL(`../src/${name.slice(2)}.ts`, import.meta.url).href : name, context),
});
const { anilist, fetchOpinionSource } = await import("../src/lib/opinion-source.ts");

const SITE = "https://shiori-ba4a.onrender.com/api/media-opinions";
const FILE = new URL("../src/data/prepared-opinions.json", import.meta.url);
// The site accepts 60 summaries per 10 minutes from one address
const PACE_MS = 10_500;
const done = JSON.parse(readFileSync(FILE, "utf8"));
const max = Number(process.argv[2]) || 120;

const list = (name, sort, page) =>
  `${name}: Page(page: ${page}, perPage: 50) { media(type: ANIME, sort: ${sort}, status_not: NOT_YET_RELEASED, isAdult: false) { id } }`;
const found = await anilist(
  `{ ${list("a", "TRENDING_DESC", 1)} ${list("b", "POPULARITY_DESC", 1)} ${list("c", "POPULARITY_DESC", 2)} }`,
  {}
);
const ids = [...new Set(["a", "b", "c"].flatMap((key) => found[key].media.map((m) => m.id)))].slice(0, max);

const save = () =>
  writeFileSync(FILE, `{\n${Object.entries(done).map(([id, row]) => `"${id}":${JSON.stringify(row)}`).join(",\n")}\n}\n`);
let failures = 0;
for (const id of ids) {
  if (done[id]) continue;
  if (failures >= 6) break;
  const start = Date.now();
  try {
    const res = await fetch(SITE, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lang: "fr", source: await fetchOpinionSource(id) }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { data } = await res.json();
    if (data && !/dessins? animé/i.test(JSON.stringify(data))) {
      done[id] = data;
      save();
    }
    failures = 0;
    console.log(id, data ? data.verdict : "pas assez d'avis", `${Date.now() - start} ms`);
  } catch (err) {
    failures++;
    console.log(id, "raté :", err.message);
  }
  await new Promise((resolve) => setTimeout(resolve, Math.max(0, PACE_MS - (Date.now() - start))));
}
console.log("prêts :", Object.keys(done).length);
