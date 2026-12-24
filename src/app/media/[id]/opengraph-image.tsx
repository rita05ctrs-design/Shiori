import { fetchMediaDetail } from "@/lib/anilist";
import { buildMediaSeo } from "@/lib/media-seo";
import { OG_SIZE, renderOgImage } from "@/lib/server/og-image";

export const alt = "Fiche Shiori";
export const size = OG_SIZE;
export const contentType = "image/png";
export const revalidate = 86400;

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const media =
    Number.isInteger(id) && id > 0 ? await fetchMediaDetail(id).catch(() => null) : null;
  if (!media) {
    return renderOgImage({
      eyebrow: "Shiori",
      title: "Animés et mangas",
      subtitle: "Suis ta progression épisode par épisode.",
    });
  }
  const year = media.seasonYear ?? media.startYear;
  return renderOgImage({
    eyebrow: [media.type === "MANGA" ? "Manga" : "Animé", year].filter(Boolean).join(" · "),
    title: buildMediaSeo(media).name,
    subtitle:
      media.type === "MANGA"
        ? "Suis tes chapitres et retrouve ta progression."
        : "Dates des épisodes, plateformes et suivi.",
    covers: media.isAdult ? [] : [media.coverImage.extraLarge || media.coverImage.large],
  });
}
