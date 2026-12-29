"use client";

import React, { useEffect, useRef, useState } from "react";
import { useInView } from "framer-motion";
import { MediaCard } from "@/components/media/MediaCard";
import { RevealSection } from "@/components/motion/MotionPrimitives";
import { useTranslation } from "@/hooks/useTranslation";
import { fillSimilar } from "@/lib/similar-titles";
import type { MediaDetail, MediaItem } from "@/types/media";

const SHOWN = 8;
const ENOUGH = 4;

/** What AniList members recommend; for the titles that have too few, popular ones of the same genres. */
export function SimilarTitlesSection({ media, title }: { media: MediaDetail; title: string }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  // Asked only when the visitor scrolls near it: AniList counts every list
  const near = useInView(ref, { once: true, margin: "800px" });
  const [sameGenre, setSameGenre] = useState<MediaItem[] | null>(null);
  const missing = media.recommendations.length < ENOUGH;
  // Before AniList answers, the page only holds what the poster knew: its recommendations may still come
  const complete = !!media.siteUrl;
  const { type } = media;
  const genres = media.genres.slice(0, 3).join(",");

  useEffect(() => {
    if (!missing || !near) return;
    let cancelled = false;
    const load = async () => {
      const { fetchDiscover } = await import("@/lib/anilist");
      const wanted = genres ? genres.split(",") : [];
      let found: MediaItem[] = [];
      // The three genres together, then fewer of them if that is too rare
      for (let n = wanted.length; n >= 0 && found.length < SHOWN; n--) {
        const { items } = await fetchDiscover({ type, genres: wanted.slice(0, n), sort: "POPULARITY_DESC", perPage: 24 });
        found = [...found, ...items];
      }
      return found;
    };
    const timer = setTimeout(
      () => load().catch(() => []).then((found) => !cancelled && setSameGenre(found)),
      complete ? 0 : 5000
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [missing, near, complete, type, genres]);

  const items = missing ? fillSimilar(media, sameGenre ?? [], SHOWN) : media.recommendations.slice(0, SHOWN);
  const loading = missing && !sameGenre;
  if (!loading && items.length === 0) return null;

  return (
    <div ref={ref}>
      <RevealSection className="space-y-4">
        <h2 className="text-lg font-semibold text-white">
          {t("detail.recommendations")} · {title}
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4" aria-busy={loading}>
          {items.map((item) => (
            <MediaCard key={item.id} media={item} />
          ))}
          {loading &&
            Array.from({ length: ENOUGH - items.length }, (_, i) => (
              <div key={i} aria-hidden="true" className="aspect-[2/3] rounded-2xl bg-white/[0.05] animate-pulse" />
            ))}
        </div>
      </RevealSection>
    </div>
  );
}
