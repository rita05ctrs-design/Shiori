"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  ExternalLink,
  Film,
  Loader2,
  MessageSquare,
  Search,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { useShiori } from "@/context/ShioriContext";
import { useTranslation } from "@/hooks/useTranslation";
import { EpisodeDiscussion, SpoilerGate } from "@/components/media/EpisodeDiscussion";
import { UserAvatar } from "@/components/ui/UserAvatar";
import {
  getEpisodeScoreTier,
  type AnimeEpisodeGuidePayload,
  type EpisodeCommunitySummary,
  type EpisodeGuideItem,
} from "@/lib/episode-ratings";
import { cn, getDisplayTitle } from "@/lib/utils";
import type { MediaDetail } from "@/types/media";

interface EpisodesImdbSectionProps {
  media: MediaDetail;
}

const LOCAL_EP_RATINGS_KEY = "shiori_episode_ratings_v1";
const CHUNK_SIZE = 40;

type LocalRatingsStore = Record<
  string,
  Record<number, { score: number; review: string; updatedAt: string }>
>;

const translatedOverviewCache = new Map<string, string>();

function readGuestRatings(
  mediaId: number
): Record<number, { score: number; review: string; updatedAt: string }> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(LOCAL_EP_RATINGS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as LocalRatingsStore;
    return parsed?.[String(mediaId)] ?? {};
  } catch {
    return {};
  }
}

function writeGuestRating(
  mediaId: number,
  episodeNumber: number,
  payload: { score: number; review: string; updatedAt: string } | null
): Record<number, { score: number; review: string; updatedAt: string }> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(LOCAL_EP_RATINGS_KEY);
    const parsed: LocalRatingsStore = raw ? (JSON.parse(raw) as LocalRatingsStore) : {};
    const key = String(mediaId);
    const current = { ...(parsed[key] ?? {}) };
    if (payload === null) {
      delete current[episodeNumber];
    } else {
      current[episodeNumber] = payload;
    }
    parsed[key] = current;
    localStorage.setItem(LOCAL_EP_RATINGS_KEY, JSON.stringify(parsed));
    return current;
  } catch {
    return {};
  }
}

function formatAirDate(iso: string | null, locale: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
}

interface EpisodeThumbnailProps {
  primary: string | null;
  fallbacks?: string[];
  mediaBackdrop: string | null;
  alt: string;
  className?: string;
  priority?: boolean;
  iconSize?: "sm" | "lg";
}

/**
 * Resilient episode still renderer:
 * - Sends `referrerPolicy="no-referrer"` so external CDNs never reject hotlink referrers on mobile/Vercel.
 * - Automatically cascades through backup episode still hosts (TVMaze, Kitsu, Metahub) on 403/404.
 * - Falls back gracefully to the anime's HD banner/cover art if no still exists yet (never a broken icon).
 */
function EpisodeThumbnail({
  primary,
  fallbacks,
  mediaBackdrop,
  alt,
  className,
  priority = false,
  iconSize = "sm",
}: EpisodeThumbnailProps) {
  const candidates = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ src: string; isBackdrop: boolean }> = [];
    for (const raw of [primary, ...(fallbacks ?? [])]) {
      const clean = typeof raw === "string" ? raw.trim() : "";
      if (!clean || seen.has(clean)) continue;
      seen.add(clean);
      list.push({ src: clean, isBackdrop: false });
    }
    const backdrop = typeof mediaBackdrop === "string" ? mediaBackdrop.trim() : "";
    if (backdrop && !seen.has(backdrop)) {
      list.push({ src: backdrop, isBackdrop: true });
    }
    return list;
  }, [primary, fallbacks, mediaBackdrop]);

  const candidatesKey = useMemo(
    () => candidates.map((c) => c.src).join("|"),
    [candidates]
  );

  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
  }, [candidatesKey]);

  const active = candidates[idx] ?? null;

  if (!active) {
    return (
      <div className="w-full h-full flex items-center justify-center text-[#5A5F72]">
        <Film className={iconSize === "lg" ? "w-10 h-10" : "w-5 h-5"} />
      </div>
    );
  }

  return (
    <img
      src={active.src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      onError={() => setIdx((prev) => prev + 1)}
      onLoad={(e) => {
        if (e.currentTarget.naturalWidth === 0) {
          setIdx((prev) => prev + 1);
        }
      }}
      className={cn(
        "block w-full h-full object-cover",
        active.isBackdrop && "opacity-75 brightness-90",
        className
      )}
    />
  );
}

export function EpisodesImdbSection({ media }: EpisodesImdbSectionProps) {
  const { isAuthenticated, getEntry, toast } = useShiori();
  const { tr, lang, locale } = useTranslation();

  const [guide, setGuide] = useState<AnimeEpisodeGuidePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [communityMap, setCommunityMap] = useState<Record<number, EpisodeCommunitySummary>>({});
  const [myRatings, setMyRatings] = useState<
    Record<number, { score: number; review: string; updatedAt: string }>
  >({});

  const [selectedChunk, setSelectedChunk] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [sectionExpanded, setSectionExpanded] = useState(false);
  const [expandedList, setExpandedList] = useState(false);

  // Episode Detail Modal state
  const [activeEpNum, setActiveEpNum] = useState<number | null>(null);
  const [draftScore, setDraftScore] = useState<number>(8);
  const [draftReview, setDraftReview] = useState<string>("");
  const [savingRating, setSavingRating] = useState(false);
  const [translatedOverview, setTranslatedOverview] = useState<string | null>(null);
  const [translatingOverview, setTranslatingOverview] = useState(false);

  const userEntry = getEntry(media.id);
  const isAnime = media.type === "ANIME";

  // Fetch IMDb + Episode Guide & Shiori community ratings in parallel
  useEffect(() => {
    if (!isAnime) return;
    let cancelled = false;
    setLoading(true);

    const params = new URLSearchParams({
      mediaId: String(media.id),
      title: getDisplayTitle(media),
      romaji: media.title.romaji || "",
      format: media.format || "TV",
      lang,
    });

    const loadGuide = fetch(`/api/episodes-guide?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);

    const loadRatings = fetch(`/api/episode-ratings?mediaId=${media.id}`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);

    void Promise.all([loadGuide, loadRatings]).then(([guideData, ratingsData]) => {
      if (cancelled) return;
      if (guideData && typeof guideData === "object") {
        const g = guideData as AnimeEpisodeGuidePayload;
        setGuide(g);
        if (g.episodes.length > CHUNK_SIZE && userEntry && userEntry.progress > 0) {
          const idx = Math.floor(Math.max(0, userEntry.progress - 1) / CHUNK_SIZE);
          setSelectedChunk(Math.min(idx, Math.floor((g.episodes.length - 1) / CHUNK_SIZE)));
        } else {
          setSelectedChunk(0);
        }
      }

      const localGuest = readGuestRatings(media.id);
      if (ratingsData && typeof ratingsData === "object") {
        setCommunityMap(ratingsData.summaryByEpisode ?? {});
        const serverMine = (ratingsData.myRatings ?? {}) as Record<
          number,
          { score: number; review: string; updatedAt: string }
        >;
        setMyRatings(isAuthenticated ? { ...localGuest, ...serverMine } : localGuest);
      } else {
        setMyRatings(localGuest);
      }

      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAnime, media.id, lang, isAuthenticated]);

  const episodes = useMemo(() => guide?.episodes ?? [], [guide]);

  // Compute best episode highlight
  const bestEpisode = useMemo<EpisodeGuideItem | null>(() => {
    let best: EpisodeGuideItem | null = null;
    for (const ep of episodes) {
      if (ep.externalRating === null) continue;
      if (!best || (best.externalRating ?? 0) < ep.externalRating) {
        best = ep;
      }
    }
    return best;
  }, [episodes]);

  const chunks = useMemo(() => {
    if (episodes.length <= CHUNK_SIZE) return [];
    const list: Array<{ index: number; label: string; start: number; end: number }> = [];
    for (let i = 0; i < episodes.length; i += CHUNK_SIZE) {
      const slice = episodes.slice(i, i + CHUNK_SIZE);
      const first = slice[0]?.number ?? i + 1;
      const last = slice[slice.length - 1]?.number ?? Math.min(episodes.length, i + CHUNK_SIZE);
      list.push({
        index: list.length,
        label: `${first}–${last}`,
        start: i,
        end: i + CHUNK_SIZE,
      });
    }
    return list;
  }, [episodes]);

  const filteredEpisodes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      return episodes.filter(
        (ep) =>
          String(ep.number) === q ||
          `ep ${ep.number}`.includes(q) ||
          ep.title.toLowerCase().includes(q) ||
          (ep.titleEn?.toLowerCase().includes(q) ?? false) ||
          (ep.overview?.toLowerCase().includes(q) ?? false)
      );
    }
    if (chunks.length > 0) {
      const c = chunks[selectedChunk] ?? chunks[0];
      return episodes.slice(c.start, c.end);
    }
    return episodes;
  }, [episodes, searchQuery, chunks, selectedChunk]);

  const activeEpisode = useMemo(
    () => (activeEpNum !== null ? episodes.find((e) => e.number === activeEpNum) ?? null : null),
    [episodes, activeEpNum]
  );

  const openEpisodeModal = useCallback(
    (ep: EpisodeGuideItem) => {
      setActiveEpNum(ep.number);
      const existing = myRatings[ep.number];
      setDraftScore(existing?.score ?? 8);
      setDraftReview(existing?.review ?? "");
      setTranslatedOverview(null);
    },
    [myRatings]
  );

  // Keyboard shortcuts (Escape / ArrowLeft / ArrowRight) & body scroll lock inside Episode Detail Modal
  useEffect(() => {
    if (activeEpNum === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveEpNum(null);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        const idx = episodes.findIndex((x) => x.number === activeEpNum);
        if (idx === -1) return;
        const nextIdx = e.key === "ArrowRight" ? idx + 1 : idx - 1;
        if (nextIdx >= 0 && nextIdx < episodes.length) {
          openEpisodeModal(episodes[nextIdx]);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [activeEpNum, episodes, openEpisodeModal]);

  // Translate episode synopsis on-demand when UI language is non-English
  useEffect(() => {
    if (!activeEpisode?.overview) {
      setTranslatedOverview(null);
      setTranslatingOverview(false);
      return;
    }
    if (lang === "en") {
      setTranslatedOverview(null);
      setTranslatingOverview(false);
      return;
    }
    const cacheKey = `${media.id}:${activeEpisode.number}:${lang}`;
    const cached = translatedOverviewCache.get(cacheKey);
    if (cached) {
      setTranslatedOverview(cached);
      setTranslatingOverview(false);
      return;
    }

    let cancelled = false;
    setTranslatingOverview(true);
    fetch("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: activeEpisode.overview,
        targetLang: lang,
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const raw =
          typeof data?.translatedText === "string" && data.translated
            ? data.translatedText
            : "";
        if (!cancelled && raw.trim()) {
          const plain =
            typeof DOMParser !== "undefined"
              ? (
                  new DOMParser().parseFromString(
                    raw.replace(/<br\s*\/?>/gi, "\n"),
                    "text/html"
                  ).body.textContent ?? ""
                ).trim()
              : raw.replace(/<[^>]+>/g, "").trim();
          if (plain) {
            translatedOverviewCache.set(cacheKey, plain);
            setTranslatedOverview(plain);
          }
        }
      })
      .catch(() => {
        // gracefully keep original English synopsis
      })
      .finally(() => {
        if (!cancelled) setTranslatingOverview(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeEpisode, lang, media.id]);

  const handleSaveRating = async () => {
    if (!activeEpisode) return;
    setSavingRating(true);
    const nowIso = new Date().toISOString();
    const cleanReview = draftReview.trim().slice(0, 400);

    try {
      if (isAuthenticated) {
        const res = await fetch("/api/episode-ratings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mediaId: media.id,
            episodeNumber: activeEpisode.number,
            score: draftScore,
            review: cleanReview,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || tr("Impossible d'enregistrer la note."));
        }
        if (data.summaryByEpisode) setCommunityMap(data.summaryByEpisode);
        if (data.myRatings) setMyRatings(data.myRatings);
        writeGuestRating(media.id, activeEpisode.number, {
          score: draftScore,
          review: cleanReview,
          updatedAt: nowIso,
        });
        toast({
          title: tr("Note d'épisode enregistrée"),
          description: `Ép. ${activeEpisode.number} · ${draftScore}/10`,
          variant: "success",
        });
      } else {
        const updated = writeGuestRating(media.id, activeEpisode.number, {
          score: draftScore,
          review: cleanReview,
          updatedAt: nowIso,
        });
        setMyRatings(updated);
        toast({
          title: tr("Note enregistrée en local"),
          description: `Ép. ${activeEpisode.number} · ${draftScore}/10`,
          variant: "success",
        });
      }
    } catch (err) {
      toast({
        title: tr("Enregistrement impossible"),
        description: err instanceof Error ? err.message : tr("Impossible d'enregistrer la note."),
        variant: "warning",
      });
    } finally {
      setSavingRating(false);
    }
  };

  const handleDeleteRating = async () => {
    if (!activeEpisode) return;
    setSavingRating(true);
    try {
      if (isAuthenticated) {
        const res = await fetch("/api/episode-ratings", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mediaId: media.id,
            episodeNumber: activeEpisode.number,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          if (data.summaryByEpisode) setCommunityMap(data.summaryByEpisode);
          if (data.myRatings) setMyRatings(data.myRatings);
        }
      }
      const updated = writeGuestRating(media.id, activeEpisode.number, null);
      if (!isAuthenticated) setMyRatings(updated);
      setDraftReview("");
      toast({ title: tr("Note supprimée"), variant: "info" });
    } finally {
      setSavingRating(false);
    }
  };

  if (!isAnime) return null;
  if (!loading && !guide?.imdbUrl && episodes.length === 0) return null;

  const userRatedCount = Object.keys(myRatings).length;
  const visibleCards = expandedList ? filteredEpisodes : filteredEpisodes.slice(0, 6);
  const mediaBackdrop =
    media.bannerImage || media.coverImage.extraLarge || media.coverImage.large || null;

  return (
    <section
      id="episodes-imdb"
      aria-label={tr("Épisodes & notes IMDb")}
      className={cn(
        "relative overflow-hidden rounded-2xl card-surface border border-white/[0.11] min-w-0 transition-[padding] duration-200",
        sectionExpanded ? "p-4 sm:p-6 space-y-5" : "p-3.5 sm:p-4"
      )}
    >
      {/* Subtle golden IMDb accent hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#F5C518]/70 to-transparent"
      />

      {/* Compact Header Row (always visible, toggleable) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.16em] text-[#F5C518]">
              <Film className="w-3.5 h-3.5" />
              <span>{tr("Épisodes & notes IMDb")}</span>
            </span>

            {guide?.imdbRating && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#F5C518]/18 border border-[#F5C518]/50 text-[11px] font-mono font-bold text-[#F5C518]">
                <span className="px-1 rounded bg-[#F5C518] text-[#090A0F] text-[9px] font-black tracking-tight">
                  IMDb
                </span>
                <span>{guide.imdbRating.toFixed(1)}/10</span>
                {guide.imdbVotes && (
                  <span className="text-[10px] font-normal text-[#FDE68A]/85">
                    ({new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }).format(guide.imdbVotes)})
                  </span>
                )}
              </span>
            )}

            {!loading && episodes.length > 0 && (
              <span className="text-[11px] font-mono text-[#8D92A4]">
                {episodes.length} {tr("épisodes")}
              </span>
            )}

            {loading && (
              <span className="inline-flex items-center gap-1 text-[11px] text-[#8E93A6]">
                <Loader2 className="w-3 h-3 animate-spin text-[#F5C518]" />
              </span>
            )}
          </div>

          {!sectionExpanded ? (
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#9A9EAE]">
              {bestEpisode && bestEpisode.externalRating !== null && (
                <button
                  type="button"
                  onClick={() => openEpisodeModal(bestEpisode)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300 hover:text-emerald-200 transition-colors cursor-pointer"
                >
                  <Trophy className="w-3 h-3 shrink-0" />
                  <span>
                    {tr("Meilleur épisode")} : #{bestEpisode.number} ·{" "}
                    <strong className="font-mono">{bestEpisode.externalRating.toFixed(1)}</strong>
                  </span>
                </button>
              )}
              {userRatedCount > 0 && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#FDE68A]">
                  <Star className="w-3 h-3 fill-[#F5C518] text-[#F5C518]" />
                  <span>{tr("{n} notés par vous", { n: userRatedCount })}</span>
                </span>
              )}
              {!loading && !bestEpisode && episodes.length === 0 && guide?.imdbUrl && (
                <span className="text-[11px] text-[#8E93A6]">
                  {tr("Guide des épisodes & notes")}
                </span>
              )}
            </div>
          ) : (
            <p className="text-xs text-[#8E93A6]">
              {tr("Cliquez sur un épisode pour voir son résumé détaillé, sa note externe et ajouter votre propre note.")}
            </p>
          )}
        </div>

        {/* Actions: Compact Direct IMDb Link + Expand / Collapse Button */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {guide?.imdbUrl && (
            <a
              href={guide.imdbUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F5C518] hover:bg-[#FFD33D] text-[#090A0F] text-xs font-extrabold transition-colors shadow-[0_6px_18px_-8px_rgba(245,197,24,0.55)]"
            >
              <span>{tr("Voir sur IMDb")}</span>
              <ExternalLink className="w-3 h-3 stroke-[2.5]" />
            </a>
          )}
          {sectionExpanded && guide?.imdbSeasonUrl && episodes.length > 0 && (
            <a
              href={guide.imdbSeasonUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-xs font-semibold text-[#E2E4EE] hover:text-white transition-colors"
            >
              <span>{tr("Épisodes sur IMDb")}</span>
              <ExternalLink className="w-3 h-3 text-[#F5C518]" />
            </a>
          )}
          <button
            type="button"
            aria-expanded={sectionExpanded}
            onClick={() => setSectionExpanded((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer",
              sectionExpanded
                ? "bg-white/[0.08] hover:bg-white/[0.14] border-white/[0.16] text-white"
                : "bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.14] text-[#ECEEF6] hover:text-white"
            )}
          >
            <span>{sectionExpanded ? tr("Réduire") : tr("Voir les épisodes")}</span>
            {sectionExpanded ? (
              <ChevronUp className="w-3.5 h-3.5 text-[#F5C518]" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-[#F5C518]" />
            )}
          </button>
        </div>
      </div>

      {/* Expandable Episode Heatmap & List */}
      {sectionExpanded && (loading ? (
        <div className="flex items-center gap-2.5 py-6 justify-center text-xs text-[#9A9EAE]">
          <Loader2 className="w-4 h-4 animate-spin text-[#F5C518]" />
          <span>{tr("Chargement des épisodes et des notes IMDb...")}</span>
        </div>
      ) : episodes.length === 0 ? (
        <div className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-[#A5A9BB]">
            {tr("Le détail épisode par épisode n'est pas encore indexé pour cette entrée, mais vous pouvez consulter la fiche officielle sur IMDb.")}
          </p>
          {guide?.imdbUrl && (
            <a
              href={guide.imdbUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F5C518]/18 hover:bg-[#F5C518]/28 border border-[#F5C518]/45 text-xs font-semibold text-[#FDE68A] shrink-0 self-start"
            >
              <span>{tr("Ouvrir sur IMDb")}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      ) : (
        <>
          {/* Quick Highlights + Search / Chunk Selector */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {bestEpisode && bestEpisode.externalRating !== null && (
                <button
                  type="button"
                  onClick={() => openEpisodeModal(bestEpisode)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-500/14 hover:bg-emerald-500/22 border border-emerald-400/35 text-[11px] font-semibold text-emerald-200 transition-colors cursor-pointer"
                >
                  <Trophy className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  <span>
                    {tr("Meilleur épisode")} : #{bestEpisode.number} ·{" "}
                    <strong className="font-mono">{bestEpisode.externalRating.toFixed(1)}</strong>
                  </span>
                </button>
              )}

              {userRatedCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#F5C518]/12 border border-[#F5C518]/35 text-[11px] font-semibold text-[#FDE68A]">
                  <Star className="w-3 h-3 fill-[#F5C518] text-[#F5C518]" />
                  <span>
                    {tr("{n} notés par vous", { n: userRatedCount })}
                  </span>
                </span>
              )}
            </div>

            {episodes.length > 10 && (
              <div className="relative w-full md:w-56">
                <Search className="w-3.5 h-3.5 text-[#7C8194] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={tr("Chercher un épisode (ex. 10)...")}
                  className="w-full h-9 pl-8 pr-7 rounded-xl bg-obsidian/80 border border-white/[0.1] focus:border-[#F5C518]/55 focus:outline-none text-xs text-white placeholder:text-[#666B7D]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label={tr("Effacer")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8E93A6] hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Chunk selector for long-running anime (>40 episodes) */}
          {chunks.length > 0 && !searchQuery.trim() && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 touch-rail">
              {chunks.map((c) => (
                <button
                  key={c.index}
                  type="button"
                  onClick={() => setSelectedChunk(c.index)}
                  className={cn(
                    "px-2.5 py-1 rounded-lg font-mono text-[11px] font-semibold border shrink-0 transition-colors cursor-pointer",
                    selectedChunk === c.index
                      ? "bg-[#F5C518]/20 border-[#F5C518]/55 text-[#FDE68A]"
                      : "bg-white/[0.04] hover:bg-white/[0.09] border-white/[0.08] text-[#9A9EAE] hover:text-white"
                  )}
                >
                  {c.label}
                </button>
              ))}
            </div>
          )}

          {/* IMDb / SeriesGraph Style Episode Ratings Heatmap */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-[10.5px] text-[#8E93A6]">
              <span className="font-mono uppercase tracking-wider">
                {tr("Carte des notes par épisode")}
              </span>
              <div className="hidden sm:flex items-center gap-2.5 font-mono text-[10px]">
                <span className="inline-flex items-center gap-1 text-emerald-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" /> 9+
                </span>
                <span className="inline-flex items-center gap-1 text-sky-300">
                  <span className="w-2 h-2 rounded-full bg-sky-400" /> 8+
                </span>
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <span className="w-2 h-2 rounded-full bg-amber-400" /> 7+
                </span>
                <span className="inline-flex items-center gap-1 text-rose-300">
                  <span className="w-2 h-2 rounded-full bg-rose-400" /> &lt;7
                </span>
              </div>
            </div>

            <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-1.5">
              {filteredEpisodes.map((ep) => {
                const tier = getEpisodeScoreTier(ep.externalRating);
                const myScore = myRatings[ep.number]?.score ?? null;
                const shioriAvg = communityMap[ep.number]?.average ?? null;
                const displayScore = ep.externalRating ?? shioriAvg;
                return (
                  <button
                    key={ep.number}
                    type="button"
                    onClick={() => openEpisodeModal(ep)}
                    title={`Ép. ${ep.number} — ${ep.title}${displayScore ? ` (${displayScore.toFixed(1)}/10)` : ""}`}
                    className={cn(
                      "relative rounded-xl border px-1.5 py-1.5 text-center transition-all cursor-pointer active:scale-95 touch-manipulation",
                      tier.cellClass
                    )}
                  >
                    <span className="block text-[9.5px] font-mono opacity-80 leading-none">
                      E{ep.number}
                    </span>
                    <span className="block text-xs font-mono font-bold mt-1 leading-none">
                      {displayScore !== null ? displayScore.toFixed(1) : "—"}
                    </span>
                    {myScore !== null && (
                      <span
                        title={`${tr("Votre note")} : ${myScore}/10`}
                        className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#F5C518] text-[#090A0F] text-[8px] font-black flex items-center justify-center shadow"
                      >
                        ★
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Detailed Episode Cards Preview List */}
          <div className="space-y-2.5 pt-1">
            {visibleCards.map((ep) => {
              const tier = getEpisodeScoreTier(ep.externalRating);
              const myScore = myRatings[ep.number]?.score ?? null;
              const comm = communityMap[ep.number];

              return (
                <div
                  key={ep.number}
                  onClick={() => openEpisodeModal(ep)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openEpisodeModal(ep);
                    }
                  }}
                  className="group rounded-xl bg-obsidian/70 hover:bg-white/[0.045] border border-white/[0.08] hover:border-white/[0.18] p-2.5 sm:p-3 flex items-start gap-3 transition-all cursor-pointer min-w-0"
                >
                  {/* Thumbnail */}
                  <div className="relative w-24 sm:w-32 aspect-video rounded-lg overflow-hidden bg-white/[0.05] border border-white/[0.1] shrink-0">
                    <EpisodeThumbnail
                      primary={ep.thumbnail}
                      fallbacks={ep.thumbnailFallbacks}
                      mediaBackdrop={mediaBackdrop}
                      alt={ep.title}
                      className="group-hover:scale-105 transition-transform duration-300"
                    />
                    <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/80 font-mono text-[9.5px] font-bold text-white">
                      Ép. {ep.number}
                    </span>
                  </div>

                  {/* Episode Content */}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-xs sm:text-sm font-semibold text-white group-hover:text-[#FDE68A] transition-colors line-clamp-1">
                        {ep.title}
                      </h3>

                      {/* Score Badges */}
                      <div className="flex items-center gap-1 shrink-0">
                        {ep.externalRating !== null && (
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border font-mono text-[10.5px] font-bold",
                              tier.pillClass
                            )}
                          >
                            <Star className="w-2.5 h-2.5 fill-current" />
                            <span>{ep.externalRating.toFixed(1)}</span>
                            {ep.externalVotes && (
                              <span className="text-[9.5px] font-normal opacity-80">
                                ({new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }).format(ep.externalVotes)})
                              </span>
                            )}
                          </span>
                        )}
                        {myScore !== null && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#F5C518]/18 border border-[#F5C518]/45 font-mono text-[10.5px] font-bold text-[#F5C518]">
                            <span>{myScore}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10.5px] font-mono text-[#858A9E]">
                      {ep.airDate && <span>{formatAirDate(ep.airDate, locale)}</span>}
                      {ep.runtime && <span>· {ep.runtime} min</span>}
                      {comm && (
                        <span className="text-accent-soft">
                          · Shiori {comm.average.toFixed(1)}/10 ({comm.count})
                        </span>
                      )}
                    </div>

                    {ep.overview && (
                      <p className="text-[11.5px] text-[#A2A6B8] line-clamp-2 leading-relaxed">
                        {ep.overview}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}

            {filteredEpisodes.length > 6 && (
              <button
                type="button"
                onClick={() => setExpandedList((v) => !v)}
                className="w-full py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.09] text-xs font-semibold text-[#D6D9E6] hover:text-white inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                {expandedList ? (
                  <>
                    <ChevronUp className="w-4 h-4" />
                    <span>{tr("Réduire la liste des épisodes")}</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-4 h-4" />
                    <span>
                      {tr("Afficher les {n} épisodes", { n: filteredEpisodes.length })}
                    </span>
                  </>
                )}
              </button>
            )}
          </div>
        </>
      ))}

      {/* EPISODE DETAIL & PERSONAL RATING MODAL (portaled to body to escape card-surface stacking context) */}
      {activeEpisode &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setActiveEpNum(null);
            }}
            className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-md"
            role="dialog"
            aria-modal="true"
            aria-label={`Épisode ${activeEpisode.number} — ${activeEpisode.title}`}
          >
            <div className="relative w-full sm:max-w-2xl max-h-[92dvh] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-3xl bg-[#0D0F18] border border-white/[0.14] shadow-[0_32px_96px_rgba(0,0,0,0.92)]">
              {/* Hero Episode Screencap */}
              <div className="relative h-44 sm:h-56 bg-[#131622] overflow-hidden">
                <EpisodeThumbnail
                  primary={activeEpisode.thumbnail}
                  fallbacks={activeEpisode.thumbnailFallbacks}
                  mediaBackdrop={mediaBackdrop}
                  alt={activeEpisode.title}
                  priority
                  iconSize="lg"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0D0F18] via-[#0D0F18]/55 to-black/30 pointer-events-none" />

                {/* Top Controls */}
                <div className="absolute top-3 inset-x-3 z-10 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/75 border border-white/15 font-mono text-[11px] font-bold text-white">
                    <span>{tr("Épisode")} {activeEpisode.number}</span>
                    {activeEpisode.seasonNumber && activeEpisode.seasonEpisodeNumber && (
                      <span className="text-[#F5C518]">
                        · S{activeEpisode.seasonNumber}E{activeEpisode.seasonEpisodeNumber}
                      </span>
                    )}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={episodes.findIndex((x) => x.number === activeEpisode.number) <= 0}
                      onClick={() => {
                        const idx = episodes.findIndex((x) => x.number === activeEpisode.number);
                        if (idx > 0) openEpisodeModal(episodes[idx - 1]);
                      }}
                      aria-label={tr("Épisode précédent")}
                      className="w-8 h-8 rounded-full bg-black/75 hover:bg-black/95 disabled:opacity-35 border border-white/15 text-white flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={
                        episodes.findIndex((x) => x.number === activeEpisode.number) >=
                        episodes.length - 1
                      }
                      onClick={() => {
                        const idx = episodes.findIndex((x) => x.number === activeEpisode.number);
                        if (idx >= 0 && idx < episodes.length - 1) openEpisodeModal(episodes[idx + 1]);
                      }}
                      aria-label={tr("Épisode suivant")}
                      className="w-8 h-8 rounded-full bg-black/75 hover:bg-black/95 disabled:opacity-35 border border-white/15 text-white flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveEpNum(null)}
                      aria-label={tr("Fermer")}
                      className="w-8 h-8 rounded-full bg-black/75 hover:bg-black/95 border border-white/15 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Episode Title Overlay */}
                <div className="absolute bottom-3 inset-x-4 sm:inset-x-6 pointer-events-none">
                  <h3 className="text-lg sm:text-xl font-bold text-white leading-snug">
                    {activeEpisode.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-3 mt-1 text-xs font-mono text-[#B8BCCB]">
                    {activeEpisode.airDate && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-[#F5C518]" />
                        {formatAirDate(activeEpisode.airDate, locale)}
                      </span>
                    )}
                    {activeEpisode.runtime && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-sky-300" />
                        {activeEpisode.runtime} min
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Modal Body */}
              <div className="p-4 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-5">
                {/* 3-Card Score Strip */}
                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                  {/* External / IMDb Score */}
                  <div className="rounded-2xl bg-[#F5C518]/[0.08] border border-[#F5C518]/30 p-3 text-center">
                    <p className="text-[10px] font-mono uppercase tracking-wider text-[#F5C518]">
                      {activeEpisode.externalRatingSource === "imdb"
                        ? "IMDb"
                        : activeEpisode.externalRatingSource === "tvmaze"
                          ? tr("Note TV / IMDb")
                          : tr("Note externe")}
                    </p>
                    <p className="text-lg sm:text-xl font-mono font-extrabold text-white mt-1">
                      {activeEpisode.externalRating !== null
                        ? `${activeEpisode.externalRating.toFixed(1)}`
                        : "—"}
                      <span className="text-xs font-normal text-[#9A9EAE]">/10</span>
                    </p>
                    {activeEpisode.externalVotes && (
                      <p className="text-[10px] font-mono text-[#FDE68A]/75 mt-0.5">
                        {activeEpisode.externalVotes.toLocaleString(locale)} {tr("votes")}
                      </p>
                    )}
                  </div>

                  {/* Shiori Community Average */}
                  <div className="rounded-2xl bg-accent/[0.08] border border-accent/30 p-3 text-center">
                    <p className="text-[10px] font-mono uppercase tracking-wider text-accent-soft inline-flex items-center justify-center gap-1">
                      <Users className="w-3 h-3" />
                      <span>Shiori</span>
                    </p>
                    <p className="text-lg sm:text-xl font-mono font-extrabold text-white mt-1">
                      {communityMap[activeEpisode.number]
                        ? communityMap[activeEpisode.number].average.toFixed(1)
                        : "—"}
                      <span className="text-xs font-normal text-[#9A9EAE]">/10</span>
                    </p>
                    <p className="text-[10px] font-mono text-[#A6AAB8] mt-0.5">
                      {communityMap[activeEpisode.number]?.count ?? 0} {tr("votes")}
                    </p>
                  </div>

                  {/* User Personal Score */}
                  <div className="rounded-2xl bg-white/[0.04] border border-white/[0.1] p-3 text-center">
                    <p className="text-[10px] font-mono uppercase tracking-wider text-[#B8BCCB]">
                      {tr("Votre note")}
                    </p>
                    <p className="text-lg sm:text-xl font-mono font-extrabold text-[#F5C518] mt-1">
                      {myRatings[activeEpisode.number]
                        ? `${myRatings[activeEpisode.number].score}`
                        : "—"}
                      <span className="text-xs font-normal text-[#9A9EAE]">/10</span>
                    </p>
                    <p className="text-[10px] text-[#8E93A6] mt-0.5 truncate">
                      {myRatings[activeEpisode.number] ? tr("Noté") : tr("Non noté")}
                    </p>
                  </div>
                </div>

                {/* Detailed Episode Synopsis */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-mono uppercase tracking-wider text-[#9A9EAE] inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#F5C518]" />
                      <span>{tr("Résumé détaillé de l'épisode")}</span>
                    </p>
                    {translatingOverview && (
                      <span className="inline-flex items-center gap-1 text-[10px] text-[#8E93A6]">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>{tr("Traduction...")}</span>
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-[#D8DBE8] leading-relaxed rounded-2xl bg-white/[0.03] border border-white/[0.07] p-3.5">
                    {translatedOverview ||
                      activeEpisode.overview ||
                      tr("Aucun résumé détaillé disponible pour cet épisode.")}
                  </p>
                </div>

                {/* Personal Interactive Rating Box */}
                <div className="rounded-2xl bg-white/[0.035] border border-white/[0.1] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
                      <Star className="w-3.5 h-3.5 text-[#F5C518] fill-[#F5C518]" />
                      <span>{tr("Noter cet épisode")}</span>
                    </p>
                    <span className="font-mono text-sm font-bold text-[#F5C518]">
                      {draftScore}/10
                    </span>
                  </div>

                  {/* 1 to 10 Tactile Score Buttons */}
                  <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => {
                      const active = Math.round(draftScore) === val;
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setDraftScore(val)}
                          className={cn(
                            "h-9 rounded-xl font-mono text-xs font-bold border transition-all cursor-pointer active:scale-95",
                            active
                              ? "bg-[#F5C518] border-[#F5C518] text-[#090A0F] shadow-[0_4px_14px_rgba(245,197,24,0.45)]"
                              : "bg-obsidian/80 border-white/[0.1] text-[#C8CCE0] hover:border-[#F5C518]/45 hover:text-white"
                          )}
                        >
                          {val}
                        </button>
                      );
                    })}
                  </div>

                  <textarea
                    rows={2}
                    maxLength={400}
                    value={draftReview}
                    onChange={(e) => setDraftReview(e.target.value)}
                    placeholder={tr("Votre avis sur cet épisode (optionnel)...")}
                    className="w-full px-3 py-2 rounded-xl bg-obsidian border border-white/[0.1] focus:border-[#F5C518]/60 focus:outline-none text-base sm:text-xs text-white placeholder:text-[#666B7D] resize-none"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10.5px] text-[#858A9E]">
                      {isAuthenticated
                        ? tr("Synchronisé avec la communauté Shiori.")
                        : tr("Sauvegardé sur cet appareil (connectez-vous pour partager).")}
                    </span>
                    <div className="flex items-center gap-2">
                      {myRatings[activeEpisode.number] && (
                        <button
                          type="button"
                          disabled={savingRating}
                          onClick={() => void handleDeleteRating()}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-500/12 hover:bg-rose-500/22 border border-rose-400/35 text-xs font-semibold text-rose-200 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{tr("Supprimer")}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={savingRating}
                        onClick={() => void handleSaveRating()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent hover:bg-accent-hover text-accent-fg text-xs font-bold shadow-[0_8px_20px_-6px_rgb(var(--shiori-accent-rgb)/0.55)] cursor-pointer disabled:opacity-50"
                      >
                        {savingRating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>{tr("Enregistrer ma note")}</span>
                      </button>
                    </div>
                  </div>
                </div>

                <SpoilerGate
                  key={activeEpisode.number}
                  episode={activeEpisode.number}
                  watched={
                    userEntry?.status === "COMPLETED" ||
                    (userEntry?.progress ?? 0) >= activeEpisode.number
                  }
                >
                <EpisodeDiscussion mediaId={media.id} episode={activeEpisode.number} />

                {/* Community Reviews on Shiori */}
                {communityMap[activeEpisode.number]?.recentReviews?.length ? (
                  <div className="space-y-2">
                    <p className="text-xs font-mono uppercase tracking-wider text-[#9A9EAE] inline-flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-accent-soft" />
                      <span>{tr("Avis de la communauté Shiori")}</span>
                    </p>
                    <div className="space-y-2">
                      {communityMap[activeEpisode.number].recentReviews.map((rev, idx) => (
                        <div
                          key={`${rev.username ?? rev.displayName}-${idx}`}
                          className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3 flex items-start gap-2.5"
                        >
                          <UserAvatar
                            avatarUrl={rev.avatarUrl}
                            initials={rev.displayName.slice(0, 2).toUpperCase()}
                            alt={rev.displayName}
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              {rev.username ? (
                                <Link
                                  href={`/profile/${encodeURIComponent(rev.username)}`}
                                  onClick={() => setActiveEpNum(null)}
                                  className="text-xs font-semibold text-white hover:text-accent-soft truncate"
                                >
                                  {rev.displayName}
                                </Link>
                              ) : (
                                <span className="text-xs font-semibold text-white truncate">
                                  {rev.displayName}
                                </span>
                              )}
                              <span className="px-1.5 py-0.5 rounded bg-[#F5C518]/18 border border-[#F5C518]/40 font-mono text-[10.5px] font-bold text-[#F5C518] shrink-0">
                                ★ {rev.score}/10
                              </span>
                            </div>
                            <p className="text-xs text-[#C6CAD8] mt-1 leading-relaxed">
                              {rev.review}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
                </SpoilerGate>

                {/* Direct IMDb Link Footer */}
                {(activeEpisode.imdbEpisodeUrl || guide?.imdbUrl) && (
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08]">
                    <span className="text-[11px] text-[#8E93A6]">
                      {tr("Vous préférez consulter les critiques directement sur IMDb ?")}
                    </span>
                    <a
                      href={activeEpisode.imdbEpisodeUrl || guide?.imdbUrl || "#"}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F5C518] hover:bg-[#FFD33D] text-[#090A0F] text-xs font-extrabold transition-colors"
                    >
                      <span>{tr("Ouvrir cet épisode sur IMDb")}</span>
                      <ExternalLink className="w-3.5 h-3.5 stroke-[2.5]" />
                    </a>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </section>
  );
}
