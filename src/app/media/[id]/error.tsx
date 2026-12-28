"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import AppErrorBoundary from "@/app/error";
import MediaDetailLoading from "./loading";
import { MediaDetailClient } from "@/components/media/MediaDetailClient";
import { openedDetail } from "@/lib/opened-media";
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
  const [media, setMedia] = useState<MediaDetail | null>(() => openedDetail(id));
  const [failed, setFailed] = useState(false);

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

  if (media) return <MediaDetailClient media={media} />;
  return failed ? <AppErrorBoundary {...props} /> : <MediaDetailLoading />;
}
