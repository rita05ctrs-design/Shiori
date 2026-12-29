"use client";

import React, { useEffect, useState } from "react";
import { MediaDetailClient } from "@/components/media/MediaDetailClient";
import { MediaOpinionsSection } from "@/components/media/MediaOpinionsSection";
import { MediaDetailSkeleton } from "@/components/media/MediaDetailSkeleton";
import { openedDetail } from "@/lib/opened-media";
import { requestOpinions } from "@/lib/media-opinions";
import { useShiori } from "@/context/ShioriContext";
import { useTranslation } from "@/hooks/useTranslation";
import type { MediaDetail, MediaType } from "@/types/media";

/**
 * AniList limits requests per IP address and every visitor shares the server's.
 * When the server is refused, the visitor's own browser asks AniList instead.
 */
export function MediaFromBrowser({ id, known }: { id: number; known: { title: string; cover: string; type: MediaType; opinionsReady: boolean } | null }) {
  const { lang } = useTranslation();
  const { hydrated } = useShiori();
  const [media, setMedia] = useState<MediaDetail | null>(() => openedDetail(id));
  const [skeletonShown] = useState(!media && !!known);
  const [failed, setFailed] = useState(false);
  const [slow, setSlow] = useState(false);

  // Not before 2 s: usually the whole page is there by then, and nothing has to move
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 2000);
    return () => clearTimeout(timer);
  }, []);

  // At the same time as the page, not after it. The poster pressed or the known list says if it is an anime
  const isAnime = (media?.type ?? known?.type) === "ANIME";
  useEffect(() => {
    if (hydrated && isAnime) requestOpinions(id, lang).catch(() => {});
  }, [id, lang, isAnime, hydrated]);

  useEffect(() => {
    let cancelled = false;
    import("@/lib/anilist")
      .then(({ fetchMediaDetail }) => fetchMediaDetail(id, { onFirst: (first) => !cancelled && setMedia(first) }))
      .then((found) => {
        if (cancelled) return;
        if (!found) return setFailed(true);
        setMedia(found);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (media) return <MediaDetailClient media={media} posterShown={skeletonShown} />;
  // The error screen of the site, with its "try again" button
  if (failed) throw new Error("AniList unavailable");
  return (
    <MediaDetailSkeleton known={known}>
      {slow && known?.opinionsReady && <MediaOpinionsSection mediaId={id} scores={[]} />}
    </MediaDetailSkeleton>
  );
}
