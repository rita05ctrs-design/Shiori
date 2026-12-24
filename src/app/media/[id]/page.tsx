import React, { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fetchMediaDetail } from "@/lib/anilist";
import { buildMediaSeo } from "@/lib/media-seo";
import { verifyStreamingLinksServer } from "@/lib/server/verify-streaming-links";
import { MediaDetailClient } from "@/components/media/MediaDetailClient";

export const revalidate = 300;

type PageProps = { params: Promise<{ id: string }> };

const getMedia = cache(async (rawId: string) => {
  const id = Number(rawId);
  const media = Number.isInteger(id) && id > 0 ? await fetchMediaDetail(id) : null;
  return media ?? notFound();
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const media = await getMedia((await params).id);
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
