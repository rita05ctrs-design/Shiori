"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getDisplayTitle } from "@/lib/utils";
import type { MediaItem } from "@/types/media";

export function SharedWrappedTitles({ ids, initial }: { ids: number[]; initial: MediaItem[] }) {
  const [titles, setTitles] = useState(initial);

  useEffect(() => {
    if (initial.length > 0) return;
    let cancelled = false;
    void import("@/lib/anilist")
      .then(({ fetchMediaDetail }) =>
        Promise.all(ids.map((id) => fetchMediaDetail(id).catch(() => null)))
      )
      .then((details) => {
        if (!cancelled) setTitles(details.filter((media) => media !== null && !media.isAdult) as MediaItem[]);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [ids, initial]);

  if (titles.length === 0) return null;
  return (
    <ul className="mt-8 grid grid-cols-3 gap-3 sm:gap-5">
      {titles.map((media) => (
        <li key={media.id}>
          <Link href={`/media/${media.id}`} className="block">
            <img
              src={media.coverImage.large}
              alt=""
              className="w-full aspect-[2/3] object-cover rounded-xl border border-white/10"
            />
            <span className="mt-2 block text-sm text-[#D7DAE6] line-clamp-2">
              {getDisplayTitle(media)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
