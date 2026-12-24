import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { fetchMediaDetail } from "@/lib/anilist";
import { getDisplayTitle } from "@/lib/utils";
import { describeWrappedShare, parseWrappedShare } from "@/lib/wrapped-share";

type PageProps = { params: Promise<{ share: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const share = parseWrappedShare((await params).share);
  if (!share) notFound();
  return {
    title: `Mon année ${share.year} : ${share.archetype}`,
    description: `${describeWrappedShare(share)}. Et toi ? Crée ton bilan sur Shiori, sans compte.`,
    robots: { index: false, follow: true },
  };
}

export default async function SharedWrappedPage({ params }: PageProps) {
  const share = parseWrappedShare((await params).share);
  if (!share) notFound();
  const details = await Promise.all(
    share.mediaIds.map((id) => fetchMediaDetail(id).catch(() => null))
  );
  const titles = details.filter((media) => media !== null && !media.isAdult);

  return (
    <div className="pt-28 pb-20 max-w-3xl mx-auto px-4 sm:px-6">
      <p className="text-base text-[#A3A7B8]">Une année {share.year} sur Shiori</p>
      <h1 className="mt-1 text-4xl sm:text-5xl font-bold tracking-tight text-white">
        {share.archetype}
      </h1>
      <p className="mt-4 text-lg text-[#D7DAE6] leading-relaxed">{describeWrappedShare(share)}</p>

      {titles.length > 0 && (
        <ul className="mt-8 grid grid-cols-3 gap-3 sm:gap-5">
          {titles.map((media) => (
            <li key={media!.id}>
              <Link href={`/media/${media!.id}`} className="block">
                <img
                  src={media!.coverImage.large}
                  alt=""
                  className="w-full aspect-[2/3] object-cover rounded-xl border border-white/10"
                />
                <span className="mt-2 block text-sm text-[#D7DAE6] line-clamp-2">
                  {getDisplayTitle(media!)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Link
        href="/wrapped"
        className="mt-9 inline-flex items-center justify-center h-12 px-6 rounded-full bg-accent hover:bg-accent-hover text-accent-fg text-sm font-semibold transition-colors"
      >
        Créer mon bilan
      </Link>
    </div>
  );
}
