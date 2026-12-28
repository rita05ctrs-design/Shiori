import {
  fetchDiscover,
  fetchHomeData,
  fetchMediaDetail,
  fetchWeeklySchedule,
} from "@/lib/anilist";
import { parseGenreMinRanks } from "@/lib/genre-intensity";
import type { MediaType } from "@/types/media";

export async function discover(request: Request) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get("action") ?? "discover";

  try {
    if (action === "home") {
      const data = await fetchHomeData(true);
      return Response.json(data);
    }

    if (action === "schedule") {
      const weekOffsetRaw = searchParams.get("weekOffset");
      const mondayKey = searchParams.get("monday") ?? undefined;
      const weekOffsetNum = weekOffsetRaw !== null ? Number(weekOffsetRaw) : 0;
      const weekOffset = Number.isFinite(weekOffsetNum)
        ? Math.max(-4, Math.min(4, Math.trunc(weekOffsetNum)))
        : 0;
      const items = await fetchWeeklySchedule({ weekOffset, mondayKey, strict: true });
      return Response.json({ items, weekOffset, mondayKey: mondayKey ?? null });
    }

    if (action === "detail") {
      const id = Number(searchParams.get("id"));
      if (!id || Number.isNaN(id)) {
        return Response.json({ error: "Invalid media ID" }, { status: 400 });
      }
      const detail = await fetchMediaDetail(id);
      if (!detail) {
        return Response.json({ error: "Media not found" }, { status: 404 });
      }
      return Response.json(detail);
    }

    // Default: discover / search
    const typeParam = searchParams.get("type");
    const type: MediaType = typeParam === "MANGA" ? "MANGA" : "ANIME";
    const yearParam = searchParams.get("year");
    const minYearParam = searchParams.get("minYear");
    const maxYearParam = searchParams.get("maxYear");
    const minScoreParam = searchParams.get("minScore");
    const maxScoreParam = searchParams.get("maxScore");
    const minEpisodesParam = searchParams.get("minEpisodes");
    const maxEpisodesParam = searchParams.get("maxEpisodes");
    const minChaptersParam = searchParams.get("minChapters");
    const maxChaptersParam = searchParams.get("maxChapters");
    const pageParam = searchParams.get("page");
    const perPageParam = searchParams.get("perPage");
    const genresParam = searchParams.get("genres");
    const genreRanksParam = searchParams.get("genreRanks");
    const minGenreRankParam = searchParams.get("minGenreRank");
    const tagsParam = searchParams.get("tags");

    const genres = genresParam
      ? genresParam
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : undefined;
    const tags = tagsParam
      ? tagsParam
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : undefined;

    const toPosInt = (v: string | null) => {
      if (!v || v === "ALL") return undefined;
      const n = Number(v);
      return Number.isFinite(n) && n > 0 ? Math.trunc(n) : undefined;
    };

    const genreMinRanks = genreRanksParam
      ? parseGenreMinRanks(genreRanksParam, genres)
      : undefined;

    const result = await fetchDiscover({
      search: searchParams.get("search") ?? undefined,
      type,
      genre: searchParams.get("genre") ?? undefined,
      genres,
      minGenreRank: toPosInt(minGenreRankParam),
      genreMinRanks,
      tags,
      minScore: toPosInt(minScoreParam),
      maxScore: toPosInt(maxScoreParam),
      minEpisodes: toPosInt(minEpisodesParam),
      maxEpisodes: toPosInt(maxEpisodesParam),
      minChapters: toPosInt(minChaptersParam),
      maxChapters: toPosInt(maxChaptersParam),
      season: searchParams.get("season") ?? undefined,
      year: yearParam && yearParam !== "ALL" ? yearParam : undefined,
      minYear: toPosInt(minYearParam),
      maxYear: toPosInt(maxYearParam),
      format: searchParams.get("format") ?? undefined,
      status: searchParams.get("status") ?? undefined,
      sort: searchParams.get("sort") ?? "TRENDING_DESC",
      page: pageParam ? Math.max(1, Number(pageParam)) : 1,
      perPage: perPageParam ? Math.min(36, Math.max(1, Number(perPageParam))) : 24,
    });

    return Response.json(result);
  } catch (err) {
    console.error("[/api/anilist] error:", err);
    return Response.json(
      { error: "Failed to fetch AniList data" },
      { status: 500 }
    );
  }
}
