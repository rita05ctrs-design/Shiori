"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { MediaCard } from "@/components/media/MediaCard";
import { useShiori } from "@/context/ShioriContext";
import { useTranslation } from "@/hooks/useTranslation";
import { catalogueFetch } from "@/lib/catalogue/fetch";
import { keep, readKept } from "@/lib/anilist-fetch";
import { enrichMediaWithMalScores } from "@/lib/community-ratings";
import { computePersonalMatch, matchLabel } from "@/lib/personal-match";
import { GENRE_OPTIONS, otherMainGenres } from "@/lib/discover-taxonomy";
import { tagName } from "@/lib/tag-names";
import { cn } from "@/lib/utils";
import type { LibraryEntry, PersonalizedRecommendation } from "@/types/media";

const THEMES = [
  "Reincarnation", "Isekai", "Revenge", "Love Triangle", "Magic", "Super Power", "Time Manipulation", "Survival",
  "School", "Coming of Age", "Found Family", "Tragedy", "Vampire", "Demons", "Martial Arts", "Samurai", "Military",
  "Detective", "Crime", "Post-Apocalyptic", "Virtual World", "Video Games", "Villainess", "Idol", "Iyashikei",
];

type Item = Pick<PersonalizedRecommendation, "media" | "sourceId">;

async function loadCandidates(library: LibraryEntry[], genre: string | null, full: boolean, theme: string): Promise<Item[]> {
  const rank = (e: LibraryEntry) => (e.score ?? 7.5) + (e.isFavorite ? 2 : 0);
  // Lookalikes of loved titles do not say their themes: with one chosen, the catalogue alone answers
  const topMedia = (theme ? [] : library)
    .filter((e) => e.type === "ANIME" && e.status !== "DROPPED" && (!genre || e.genres.includes(genre)))
    .sort((a, b) => rank(b) - rank(a))
    .slice(0, 20)
    .map(({ mediaId, title, type, score, isFavorite, genres }) => ({ id: mediaId, title, type, score, isFavorite, genres }));
  const res = await catalogueFetch("/api/anilist/recommendations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ topMedia, excludeIds: library.map((e) => e.mediaId), all: true, genre, full, theme: theme || null }),
  });
  if (!res.ok) return [];
  const others = genre && full ? otherMainGenres(genre) : [];
  const list = ((await res.json()).recommendations ?? []) as PersonalizedRecommendation[];
  return list
    .filter(({ media }) => media.type === "ANIME" && (!genre || media.genres.includes(genre)) && !media.genres.some((g) => others.includes(g)))
    .map(({ media, sourceId }) => ({ media, sourceId }));
}

// Survives opening a title: going back finds the same choices, list and scroll position
const last = { genre: null as string | null, full: false, theme: "", lists: {} as Record<string, Item[]> };

/** The titles this user is most likely to enjoy, best match first. */
export function ForYouClient() {
  const { library, hydrated } = useShiori();
  const { tr, tGenre, lang } = useTranslation();
  const [genre, setGenre] = useState(last.genre);
  const [lists, setLists] = useState(last.lists);
  const [full, setFull] = useState(last.full);
  const [theme, setTheme] = useState(last.theme);
  const name = (genre ? `${genre}${full ? ":full" : ""}` : "") + (theme && `#${theme}`);
  const items = lists[name];
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    Object.assign(last, { genre, full, theme, lists });
  }, [genre, full, theme, lists]);
  const ready = hydrated && library.length > 0;

  // The library is read when a genre opens: adding a title from here must not reshuffle the page
  useEffect(() => {
    if (!ready || items) return;
    let left = false;
    const id = `for-you:${name}`;
    const owned = new Set(library.map((e) => e.mediaId));
    const show = (found: Item[]) => {
      if (!left) setLists((all) => ({ ...all, [name]: found.filter((x) => !owned.has(x.media.id)) }));
    };
    void (async () => {
      // Last visit's titles at once, however old, then fresh ones for the next visit
      const old = (await readKept(id, true)) as Item[] | null;
      if (old) show(old);
      if (old && (await readKept(id))) return;
      const found = await loadCandidates(library, genre, full, theme).catch(() => []);
      if (!old) show(found);
      if (!found.length) return;
      // The nudity warning needs the MyAnimeList age rating
      const media = await enrichMediaWithMalScores(found.map((x) => x.media)).catch(() => found.map((x) => x.media));
      const rated = found.map((x, i) => ({ ...x, media: media[i] }));
      void keep(id, rated);
      if (!old) show(rated);
    })();
    return () => {
      left = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, name, attempt]);

  const ranked = useMemo(
    () =>
      (items ?? [])
        .flatMap(({ media, sourceId }) => {
          const average = media.averageScore && media.averageScore > 10 ? media.averageScore / 10 : media.averageScore;
          const match = computePersonalMatch(library, {
            id: media.id,
            genres: media.genres,
            closeIds: sourceId ? [sourceId] : [],
            // Not the MyAnimeList score: it arrives later and would reorder the page
            communityScore: average ?? null,
          });
          return match && (genre || theme || match.percent >= 55) ? [{ media, percent: match.percent }] : [];
        })
        .sort((a, b) => b.percent - a.percent)
        .slice(0, 36),
    [items, library, genre, theme]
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
      {!tooShort && (
        <div className="flex sm:flex-wrap gap-2 overflow-x-auto touch-rail no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0">
          {[null, ...GENRE_OPTIONS.map((g) => g.id)].map((g) => (
            <button
              key={g ?? "all"}
              type="button"
              aria-pressed={genre === g}
              onClick={() => setGenre(genre === g ? null : g)}
              className={cn(
                "shrink-0 min-h-10 px-4 rounded-full border text-sm font-semibold transition-colors cursor-pointer",
                genre === g
                  ? "bg-accent border-accent text-accent-fg"
                  : "bg-white/[0.045] border-white/[0.08] text-[#CFD3E2] hover:bg-white/[0.1] hover:text-white"
              )}
            >
              {g ? tGenre(g) : tr("Tous")}
            </button>
          ))}
        </div>
      )}
      {!tooShort && (
        <label className="flex items-center gap-3 text-sm font-bold text-white">
          {tr("Thème")}
          <select
            value={theme}
            onChange={(e) => setTheme(e.target.value)}
            className={cn(
              "min-h-11 min-w-0 px-4 rounded-full border text-base sm:text-sm font-semibold cursor-pointer [color-scheme:dark]",
              theme ? "bg-accent/20 border-accent text-white" : "bg-[#171A26] border-white/[0.08] text-[#CFD3E2]"
            )}
          >
            <option value="">{tr("Tous les thèmes")}</option>
            {THEMES.map((id) => ({ id, label: tagName(id, lang) }))
              .sort((a, b) => a.label.localeCompare(b.label, lang))
              .map(({ id, label }) => (
                <option key={id} value={id}>{label}</option>
              ))}
          </select>
        </label>
      )}
      {genre && (
        <button
          type="button"
          role="switch"
          aria-checked={full}
          onClick={() => setFull(!full)}
          className="flex items-center gap-3 min-h-11 text-left cursor-pointer"
        >
          <span className={cn("w-11 h-6 p-0.5 rounded-full shrink-0 transition-colors", full ? "bg-accent" : "bg-white/[0.14]")}>
            <span className={cn("block w-5 h-5 rounded-full bg-white transition-transform", full && "translate-x-5")} />
          </span>
          <span>
            <span className="block text-sm font-bold text-white">{tr("Full {genre}", { genre: tGenre(genre) })}</span>
            <span className="block text-xs text-[#9A9EAE]">{tr("Seulement les animés centrés sur ce genre.")}</span>
          </span>
        </button>
      )}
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
              setLists((all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== name)));
              setAttempt((n) => n + 1);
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
