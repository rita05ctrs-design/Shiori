import type { LibraryEntry, MediaType, PublicProfileLibraryItem } from "@/types/media";

export interface PickForTwo {
  mediaId: number;
  type: MediaType;
  title: string;
  coverImage: string;
  genres: string[];
  why: "both" | "mine" | "theirs";
}

const seen = (status?: string) => Boolean(status) && status !== "PLAN_TO_WATCH";

/**
 * Titles neither has started: first those on both lists, then those one of them plans and
 * whose genres the other likes.
 */
export function pickForTwo(
  mine: readonly LibraryEntry[],
  theirs: readonly PublicProfileLibraryItem[]
): PickForTwo[] {
  const taste = (list: readonly { genres?: string[]; status?: string; score: number | null }[]) => {
    const weights = new Map<string, number>();
    for (const item of list) {
      if (!seen(item.status)) continue;
      for (const g of item.genres ?? []) weights.set(g, (weights.get(g) ?? 0) + (item.score ?? 6));
    }
    const top = Math.max(1, ...weights.values());
    return (genres: string[]) =>
      genres.reduce((sum, g) => sum + (weights.get(g) ?? 0) / top, 0) / Math.max(1, genres.length);
  };
  const iLike = taste(mine);
  const theyLike = taste(theirs);
  const mineById = new Map(mine.map((e) => [e.mediaId, e]));
  const theirsById = new Map(theirs.map((e) => [e.mediaId, e]));

  const ranked: { pick: PickForTwo; rank: number }[] = [];
  const add = (item: LibraryEntry | PublicProfileLibraryItem, why: PickForTwo["why"]) => {
    if (item.type !== "ANIME") return;
    const genres = item.genres ?? [];
    // The card says "to their taste": without a shared genre that would be untrue
    if (why !== "both" && (why === "mine" ? theyLike : iLike)(genres) === 0) return;
    ranked.push({
      pick: {
        mediaId: item.mediaId,
        type: item.type,
        title: item.title,
        coverImage: item.coverImage,
        genres,
        why,
      },
      rank: (why === "both" ? 10 : 0) + iLike(genres) + theyLike(genres),
    });
  };
  for (const e of mine) {
    if (e.status !== "PLAN_TO_WATCH") continue;
    const other = theirsById.get(e.mediaId);
    if (!seen(other?.status)) add(e, other ? "both" : "mine");
  }
  for (const e of theirs) {
    if (e.status === "PLAN_TO_WATCH" && !mineById.has(e.mediaId)) add(e, "theirs");
  }
  return ranked
    .sort((a, b) => b.rank - a.rank)
    .slice(0, 12)
    .map((r) => r.pick);
}
