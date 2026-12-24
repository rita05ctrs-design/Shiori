import { OG_SIZE, renderOgImage } from "@/lib/server/og-image";

export const alt = "Shiori — le suivi d'animés et de mangas en français";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return renderOgImage({
    eyebrow: "Suivi d'animés et de mangas",
    title: "Ne perds plus jamais le fil de tes animés",
    subtitle: "Ta progression, les prochains épisodes et où les regarder.",
  });
}
