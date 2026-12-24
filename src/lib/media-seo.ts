import type { MediaItem } from "@/types/media";

type SeoMedia = Pick<
  MediaItem,
  "type" | "title" | "seasonYear" | "startYear" | "episodes" | "chapters" | "status" | "studio"
>;

/** Search and share texts of a media page, built only from facts AniList provides. */
export function buildMediaSeo(media: SeoMedia): { name: string; title: string; description: string } {
  const name = media.title.english || media.title.romaji || media.title.native || "Sans titre";
  const isManga = media.type === "MANGA";
  const year = media.seasonYear ?? media.startYear;
  const count = isManga
    ? media.chapters && `${media.chapters} chapitre${media.chapters > 1 ? "s" : ""}`
    : media.episodes && `${media.episodes} épisode${media.episodes > 1 ? "s" : ""}`;
  const facts = [
    isManga ? "Manga" : "Animé",
    year,
    count,
    media.studio,
    media.status === "RELEASING" && (isManga ? "en cours de parution" : "en cours de diffusion"),
  ].filter(Boolean);

  return {
    name,
    title: isManga ? `${name} : chapitres et suivi` : `${name} : épisodes et où regarder`,
    description: `${name} — ${facts.join(", ")}. ${
      isManga
        ? "Synopsis, personnages, notes et suivi de vos chapitres"
        : "Dates de sortie, plateformes, notes et suivi de vos épisodes"
    } sur Shiori, en français et sans compte.`,
  };
}
