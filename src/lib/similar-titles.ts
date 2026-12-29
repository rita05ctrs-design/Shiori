import type { MediaDetail, MediaItem } from "@/types/media";

/** Recommendations first, then titles of the same genres: never the title itself, nor its own seasons. */
export function fillSimilar(
  media: Pick<MediaDetail, "id" | "recommendations" | "relations">,
  sameGenre: MediaItem[],
  max: number
): MediaItem[] {
  const skip = new Set([media.id, ...media.relations.map((r) => r.media.id)]);
  const out = [...media.recommendations];
  for (const item of out) skip.add(item.id);
  for (const item of sameGenre) {
    if (skip.has(item.id) || item.isAdult) continue;
    skip.add(item.id);
    out.push(item);
  }
  return out.slice(0, max);
}
