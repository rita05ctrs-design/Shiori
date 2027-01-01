"use client";

import { useEffect, useMemo, useState } from "react";
import { fetchReleaseInfo } from "@/lib/anilist";
import type { ReleaseInfo } from "@/lib/waiting";
import type { LibraryEntry } from "@/types/media";

// shortcut: only the 200 latest titles (4 AniList requests, 30 a minute allowed), raise it if members miss some
const MAX_TITLES = 200;

/** Breaks and announced sequels of the anime being watched or completed. */
export function useReleaseInfo(library: LibraryEntry[]): Map<number, ReleaseInfo> {
  const [info, setInfo] = useState<Map<number, ReleaseInfo>>(new Map());
  const key = useMemo(
    () =>
      library
        .filter((e) => e.type === "ANIME" && (e.status === "WATCHING" || e.status === "COMPLETED"))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, MAX_TITLES)
        .map((e) => e.mediaId)
        .sort((a, b) => a - b)
        .join(","),
    [library]
  );

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    // Without an answer, the usual statuses stay
    fetchReleaseInfo(key.split(",").map(Number), (part) => {
      if (!cancelled) setInfo((known) => new Map([...known, ...part]));
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [key]);

  return info;
}
