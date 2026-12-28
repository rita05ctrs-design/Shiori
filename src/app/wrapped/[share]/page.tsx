import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { fetchMediaDetail } from "@/lib/anilist";
import { SharedWrappedTitles } from "@/components/wrapped/SharedWrappedTitles";
import type { MediaItem } from "@/types/media";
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

      <SharedWrappedTitles ids={share.mediaIds} initial={titles as MediaItem[]} />

      <Link
        href="/wrapped"
        className="mt-9 inline-flex items-center justify-center h-12 px-6 rounded-full bg-accent hover:bg-accent-hover text-accent-fg text-sm font-semibold transition-colors"
      >
        Créer mon bilan
      </Link>
    </div>
  );
}
