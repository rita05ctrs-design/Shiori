"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { MediaCard } from "@/components/media/MediaCard";
import { useShiori } from "@/context/ShioriContext";
import { useTranslation } from "@/hooks/useTranslation";
import { catalogueFetch } from "@/lib/catalogue/fetch";
import { computePersonalMatch, matchLabel } from "@/lib/personal-match";
import type { LibraryEntry, PersonalizedRecommendation } from "@/types/media";

// Kept while the site stays open, so coming back from a title is instant
let kept: { key: string; items: PersonalizedRecommendation[] } | null = null;

async function loadCandidates(library: LibraryEntry[]): Promise<PersonalizedRecommendation[]> {
  const rank = (e: LibraryEntry) => (e.score ?? 7.5) + (e.isFavorite ? 2 : 0);
  const topMedia = library
    .filter((e) => e.type === "ANIME" && e.status !== "DROPPED")
    .sort((a, b) => rank(b) - rank(a))
    .slice(0, 20)
    .map(({ mediaId, title, type, score, isFavorite, genres }) => ({ id: mediaId, title, type, score, isFavorite, genres }));
  const excludeIds = library.map((e) => e.mediaId);
  // Each offset starts from other loved titles and another page of the catalogue
  const lists = await Promise.allSettled(
    [0, 4, 8].map(async (offset) => {
      const res = await catalogueFetch("/api/anilist/recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topMedia, excludeIds, offset, all: true }),
      });
      if (!res.ok) throw new Error(String(res.status));
      return ((await res.json()).recommendations ?? []) as PersonalizedRecommendation[];
    })
  );
  const byId = new Map<number, PersonalizedRecommendation>();
  for (const list of lists) {
    if (list.status !== "fulfilled") continue;
    for (const rec of list.value) {
      if (rec.media.type === "ANIME" && (!byId.has(rec.media.id) || rec.sourceId)) byId.set(rec.media.id, rec);
    }
  }
  return [...byId.values()];
}

/** The titles this user is most likely to enjoy, best match first. */
export function ForYouClient() {
  const { library, hydrated } = useShiori();
  const { tr } = useTranslation();
  const key = library.map((e) => `${e.mediaId}:${e.score ?? ""}:${e.isFavorite}`).sort().join("|");
  const [items, setItems] = useState<PersonalizedRecommendation[] | null>(kept?.items ?? null);

  const load = useCallback(async () => {
    const found = await loadCandidates(library);
    if (found.length) kept = { key, items: found };
    setItems(found);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Loaded once per visit: adding a title from here must not reshuffle the page
  const [started, setStarted] = useState(false);
  useEffect(() => {
    if (!hydrated || started || !library.length) return;
    setStarted(true);
    if (kept?.key !== key) void load();
  }, [hydrated, started, library.length, key, load]);

  const ranked = useMemo(
    () =>
      (items ?? [])
        .flatMap(({ media, sourceId }) => {
          const average = media.averageScore && media.averageScore > 10 ? media.averageScore / 10 : media.averageScore;
          const match = computePersonalMatch(library, {
            id: media.id,
            genres: media.genres,
            closeIds: sourceId ? [sourceId] : [],
            communityScore: media.malScore ?? average ?? null,
          });
          return match && match.percent >= 55 ? [{ media, percent: match.percent }] : [];
        })
        .sort((a, b) => b.percent - a.percent)
        .slice(0, 36),
    [items, library]
  );

  // Same answer for every title when the library is too short to judge
  const tooShort = hydrated && computePersonalMatch(library, { id: 0, genres: ["Action"], closeIds: [], communityScore: 7 }) === null;

  return (
    <div className="w-full min-w-0 pt-[calc(4.5rem+env(safe-area-inset-top))] sm:pt-24 pb-24 md:pb-16 max-w-[1400px] mx-auto px-3 sm:px-6 lg:px-8 space-y-6">
      <div>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-gradient-editorial">{tr("Faits pour toi")}</h1>
        <p className="mt-1.5 text-sm text-[#9A9EAE]">
          {tr("Les animés qui ont le plus de chances de te plaire, d'après ta liste et tes notes.")}
        </p>
      </div>
      {tooShort ? (
        <div className="rounded-2xl card-surface p-6 space-y-4">
          <p className="text-sm text-[#D5D8E3]">
            {tr("Note ou ajoute en favori au moins 5 titres que tu as vus pour découvrir ta sélection.")}
          </p>
          <Link href="/discover" className="inline-flex px-5 py-2.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-fg text-sm font-semibold">
            {tr("Découvrir")}
          </Link>
        </div>
      ) : items && !ranked.length ? (
        <div className="rounded-2xl card-surface p-6 space-y-4">
          <p className="text-sm text-[#D5D8E3]">{tr("Rien à te proposer pour l'instant.")}</p>
          <button
            type="button"
            onClick={() => {
              setItems(null);
              void load();
            }}
            className="px-5 py-2.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-fg text-sm font-semibold cursor-pointer"
          >
            {tr("Réessayer")}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-3 gap-y-6 sm:gap-x-5">
          {!items
            ? Array.from({ length: 12 }, (_, i) => (
                <div key={i} className="aspect-[2/3] rounded-xl bg-white/[0.05] animate-pulse" />
              ))
            : ranked.map(({ media, percent }) => {
                const label = matchLabel(percent);
                return (
                  <div key={media.id} className="min-w-0">
                    <p className="mb-2 leading-tight">
                      <span className="block text-2xl font-bold text-white tabular-nums">{percent} %</span>
                      <span className={`block text-xs font-semibold ${label.color}`}>{tr(label.text)}</span>
                    </p>
                    <MediaCard media={media} />
                  </div>
                );
              })}
        </div>
      )}
    </div>
  );
}
