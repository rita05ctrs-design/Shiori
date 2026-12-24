import { fetchMediaDetail } from "@/lib/anilist";
import { OG_SIZE, renderOgImage } from "@/lib/server/og-image";
import { describeWrappedShare, parseWrappedShare } from "@/lib/wrapped-share";

export const alt = "Bilan de l'année sur Shiori";
export const size = OG_SIZE;
export const contentType = "image/png";
export const revalidate = 86400;

export default async function Image({ params }: { params: Promise<{ share: string }> }) {
  const share = parseWrappedShare((await params).share);
  const details = await Promise.all(
    (share?.mediaIds ?? []).map((id) => fetchMediaDetail(id).catch(() => null))
  );
  return renderOgImage({
    eyebrow: share ? `Mon année ${share.year}` : "Shiori",
    title: share?.archetype ?? "Ton année en animés et mangas",
    subtitle: share ? describeWrappedShare(share) : "Crée ton bilan, sans compte.",
    covers: details.map((media) =>
      media && !media.isAdult ? media.coverImage.extraLarge || media.coverImage.large : null
    ),
  });
}
