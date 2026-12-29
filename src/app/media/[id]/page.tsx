import React, { cache } from "react";
import type { Metadata } from "next";
import { unstable_cache } from "next/cache";
import { headers } from "next/headers";
import { notFound, unstable_rethrow } from "next/navigation";
import { fetchMediaDetail } from "@/lib/anilist";
import { buildMediaSeo } from "@/lib/media-seo";
import { knownTitle } from "@/lib/server/known-titles";
import { preparedOpinions } from "@/lib/server/media-opinions";
import { verifyStreamingLinksServer } from "@/lib/server/verify-streaming-links";
import { MediaDetailClient } from "@/components/media/MediaDetailClient";
import { MediaFromBrowser } from "@/components/media/MediaFromBrowser";

type PageProps = { params: Promise<{ id: string }> };

// Data is kept from the first visit, then refreshed behind the scenes; if AniList is down at that moment, the
// last good copy stays. The page itself must stay dynamic: links to a static page preload it in full, and
// preloading every visible poster exhausts AniList's rate limit.
const loadMedia = unstable_cache(
  async (id: number) => {
    const media = await fetchMediaDetail(id, { demoFallback: false });
    return media && { ...media, streamingLinks: await verifyStreamingLinksServer(media.streamingLinks) };
  },
  ["media-detail"],
  { revalidate: 300 }
);

const getMedia = cache(async (rawId: string) => {
  const id = Number(rawId);
  const media = Number.isInteger(id) && id > 0 ? await loadMedia(id) : null;
  return media ?? notFound();
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  // Set by proxy.ts: a link is only being prepared, the real title comes with the click
  if ((await headers()).has("x-shiori-prefetch")) return {};
  const { id } = await params;
  const media = await getMedia(id).catch((err) => {
    // 404s must go through; for an outage, the browser takes over and the page only needs a title
    unstable_rethrow(err);
    return null;
  });
  if (!media) {
    // The browser fills the page in by itself, so search engines may keep it
    const canonical = `/media/${Number(id)}`;
    const known = knownTitle(Number(id));
    if (!known) return { title: { absolute: "Shiori" }, alternates: { canonical } };
    const { title, description } = buildMediaSeo(known.seo);
    return { title, description, alternates: { canonical } };
  }
  const { title, description } = buildMediaSeo(media);
  return {
    title,
    description,
    alternates: { canonical: `/media/${media.id}` },
    ...(media.isAdult ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function MediaDetailPage({ params }: PageProps) {
  const { id: rawId } = await params;
  const media = await getMedia(rawId).catch((err) => {
    unstable_rethrow(err);
    return null;
  });
  if (media) return <MediaDetailClient media={media} />;
  const id = Number(rawId);
  const known = knownTitle(id);
  return (
    <MediaFromBrowser
      key={id}
      id={id}
      known={
        known && {
          title: known.seo.title.romaji,
          cover: known.cover,
          type: known.seo.type,
          opinionsReady: !!preparedOpinions(id, "fr"),
        }
      }
    />
  );
}
