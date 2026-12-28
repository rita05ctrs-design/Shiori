import titles from "@/data/known-titles.json";

type Row = [name: string, type: "A" | "M", year: number | null, cover: string];

/** Name and cover of the 3000 best-known titles, for link previews when AniList refuses the server. */
export function knownTitle(id: number) {
  const row = (titles as unknown as Record<string, Row>)[id];
  if (!row) return null;
  const [name, type, year, cover] = row;
  return {
    seo: {
      type: type === "M" ? ("MANGA" as const) : ("ANIME" as const),
      title: { romaji: name, english: name, native: null },
      seasonYear: year,
      startYear: year,
      episodes: null,
      chapters: null,
      status: null,
      studio: null,
    },
    cover: `https://s4.anilist.co/file/anilistcdn/media/${cover}`,
  };
}
