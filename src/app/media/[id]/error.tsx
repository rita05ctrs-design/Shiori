"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import AppErrorBoundary from "@/app/error";
import MediaDetailLoading from "./loading";
import { MediaDetailClient } from "@/components/media/MediaDetailClient";
import { buildMediaSeo } from "@/lib/media-seo";
import type { MediaDetail } from "@/types/media";

/**
 * AniList limits requests per IP address and every visitor shares the server's.
 * When the server is refused, the visitor's own browser asks AniList instead.
 */
export default function MediaError(props: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const id = Number(useParams<{ id: string }>().id);
  const [media, setMedia] = useState<MediaDetail | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    import("@/lib/anilist")
      .then(({ fetchMediaDetail }) => fetchMediaDetail(id))
      .then((found) => {
        if (cancelled) return;
        if (!found) return setFailed(true);
        setMedia(found);
        document.title = `${buildMediaSeo(found).title} | Shiori`;
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (media) return <MediaDetailClient media={media} />;
  return failed ? <AppErrorBoundary {...props} /> : <MediaDetailLoading />;
}
