import React, { cache } from "react";
import type { Metadata } from "next";
import { notFound, unstable_rethrow } from "next/navigation";
import { fetchMediaDetail } from "@/lib/anilist";
import { buildMediaSeo } from "@/lib/media-seo";
import { verifyStreamingLinksServer } from "@/lib/server/verify-streaming-links";
import { MediaDetailClient } from "@/components/media/MediaDetailClient";

// Each page is kept ready from its first visit, then refreshed behind the scenes. If AniList is down
// at that moment, the last good page stays. "force-static" also covers the uncached side requests.
export const dynamic = "force-static";
export const revalidate = 300;

type PageProps = { params: Promise<{ id: string }> };

const getMedia = cache(async (rawId: string) => {
  const id = Number(rawId);
  const media = Number.isInteger(id) && id > 0 ? await fetchMediaDetail(id, { demoFallback: false }) : null;
  return media ?? notFound();
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const media = await getMedia(id).catch((err) => {
    // 404s must go through; for an outage, error.tsx takes over and only needs a title
    unstable_rethrow(err);
    return null;
  });
  if (!media) return { title: { absolute: "Shiori" }, robots: { index: false } };
  const { title, description } = buildMediaSeo(media);
  return {
    title,
    description,
    alternates: { canonical: `/media/${media.id}` },
    ...(media.isAdult ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function MediaDetailPage({ params }: PageProps) {
  const media = await getMedia((await params).id);
  const verifiedStreamingLinks = await verifyStreamingLinksServer(media.streamingLinks);

  return (
    <MediaDetailClient
      media={{
        ...media,
        streamingLinks: verifiedStreamingLinks,
      }}
    />
  );
}
