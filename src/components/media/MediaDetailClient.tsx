"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  Star,
  Check,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Clock,
  Users,
  Bookmark,
  ExternalLink,
  Tv,
  BookOpen,
} from "lucide-react";
import { useShiori } from "@/context/ShioriContext";
import { useTranslation } from "@/hooks/useTranslation";
import { formatReturnDate, returnDate, upcomingSequels } from "@/lib/waiting";
import { tagName } from "@/lib/tag-names";
import { usePosterTilt } from "@/hooks/usePosterTilt";
import { LibraryTrackerCard } from "@/components/media/LibraryTrackerCard";
import { TranslatedSynopsis } from "@/components/media/TranslatedSynopsis";
import { SeasonChronologySection } from "@/components/media/SeasonChronologySection";
import { isNewAnime } from "@/lib/first-episodes";
import { ProgressFill } from "@/components/motion/EpisodeProgress";
import { PersonalMatchSection } from "@/components/media/PersonalMatchSection";
import { FirstEpisodesSection } from "@/components/media/FirstEpisodesSection";
import { SimilarTitlesSection } from "@/components/media/SimilarTitlesSection";
import { MediaOpinionsSection } from "@/components/media/MediaOpinionsSection";
import { MangaContinuationSection } from "@/components/media/MangaContinuationSection";
import { EpisodesImdbSection } from "@/components/media/EpisodesImdbSection";
import {
  StreamingPillsInline,
  WhereToWatchSection,
} from "@/components/media/WhereToWatchSection";
import { computeGenreIntensities } from "@/lib/genre-intensity";
import { buildMediaSeo } from "@/lib/media-seo";
import {
  buildQuickProgressRanges,
  getDefaultQuickProgressRangeIndex,
  QUICK_PROGRESS_PAGE_SIZE,
  resolveRealtimeEpisodeStatus,
} from "@/lib/library-utils";
import { buildMyAnimeListUrl } from "@/lib/community-ratings";
import {
  getContentWarningToneClasses,
  resolveContentWarning,
} from "@/lib/content-warnings";
import {
  CINEMA_EASE,
  ParallaxBanner,
  RevealSection,
} from "@/components/motion/MotionPrimitives";
import {
  cn,
  formatCompactNumber,
  formatScore,
  getDisplayTitle,
  smallImage,
} from "@/lib/utils";
import type { MediaDetail } from "@/types/media";

const RELATION_FR: Record<string, string> = {
  PREQUEL: "Préquelle",
  SEQUEL: "Suite",
  ADAPTATION: "Adaptation",
  SOURCE: "Œuvre originale",
  SIDE_STORY: "Histoire parallèle",
  SPIN_OFF: "Spin-off",
  ALTERNATIVE: "Version alternative",
  PARENT: "Série mère",
  SUMMARY: "Résumé",
  OTHER: "Lié",
};

interface MediaDetailClientProps {
  media: MediaDetail;
  /** The poster is already on screen: no entrance */
  posterShown?: boolean;
}

export function MediaDetailClient({ media, posterShown }: MediaDetailClientProps) {
  const router = useRouter();
  const { getEntry, upsertEntry, incrementProgress } = useShiori();
  const { t, tr, tGenre, tFormat, tMediaStatus, tSeasonYear, tCountdown, locale, lang } = useTranslation();
  const { tiltRef: detailPosterRef, tiltHandlers: detailPosterHandlers } =
    usePosterTilt<HTMLDivElement>({ maxTilt: 6.5 });

  const handleBack = () => {
    if (
      typeof window !== "undefined" &&
      window.history.length > 1 &&
      (!document.referrer || document.referrer.startsWith(window.location.origin))
    ) {
      router.back();
    } else {
      router.push("/discover");
    }
  };

  const entry = getEntry(media.id);
  const [tab, setTab] = useState<"overview" | "more">("overview");
  const [showEpisodeGrid, setShowEpisodeGrid] = useState(false);
  const title = getDisplayTitle(media);
  const genreBadges =
    media.genreIntensities && media.genreIntensities.length > 0
      ? media.genreIntensities
      : computeGenreIntensities(media.genres, media.tags);

  const totalUnits = media.type === "MANGA" ? media.chapters : media.episodes;

  // Score distribution normalization
  const maxDistAmount = Math.max(
    1,
    ...media.scoreDistribution.map((s) => s.amount)
  );

  const handleSetEpisode = (epNum: number) => {
    upsertEntry(media, {
      status:
        totalUnits && epNum >= totalUnits
          ? "COMPLETED"
          : entry?.status && entry.status !== "PLAN_TO_WATCH" && entry.status !== "COMPLETED"
            ? entry.status
            : "WATCHING",
      progress: epNum,
    });
  };

  // Prefetched links carry no title (see generateMetadata), and an outage page has none either
  const tabTitle = `${buildMediaSeo(media).title} | Shiori`;
  useEffect(() => {
    document.title = tabTitle;
  }, [tabTitle]);

  // Paginated Quick Progress (36 episodes/chapters per tab, strictly capped to real-time aired or final episode)
  const [liveNowMs, setLiveNowMs] = useState<number | undefined>(undefined);
  useEffect(() => {
    setLiveNowMs(Date.now());
    const timer = window.setInterval(() => setLiveNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const epStatus = useMemo(
    () =>
      resolveRealtimeEpisodeStatus({
        type: media.type,
        episodes: media.episodes,
        status: media.status,
        nextAiringEpisode: media.nextAiringEpisode,
        nowMs: liveNowMs,
      }),
    [media.type, media.episodes, media.status, media.nextAiringEpisode, liveNowMs]
  );

  const back =
    media.type === "ANIME" && liveNowMs !== undefined
      ? returnDate({ ...media, sequels: upcomingSequels(media.relations) }, liveNowMs)
      : null;
  const backDate = back && liveNowMs !== undefined ? formatReturnDate(back, locale, liveNowMs) : "";
  const backLabel = `${tr("Suite à venir")}${backDate ? ` · ${backDate}` : ""}`;

  const contentWarning = useMemo(() => resolveContentWarning(media), [media]);
  const warningTone = contentWarning
    ? getContentWarningToneClasses(contentWarning.level)
    : null;

  const hasFutureNextEpisode = Boolean(
    media.nextAiringEpisode &&
      (liveNowMs === undefined || media.nextAiringEpisode.airingAt * 1000 > liveNowMs)
  );

  const {
    ranges: progressRanges,
    effectiveTotal: quickProgressTotal,
  } = useMemo(
    () =>
      buildQuickProgressRanges({
        totalUnits,
        status: media.status,
        currentProgress: entry?.progress ?? 0,
        nextAiringEpisode: media.type === "ANIME" ? media.nextAiringEpisode ?? null : null,
        nowMs: liveNowMs,
        pageSize: QUICK_PROGRESS_PAGE_SIZE,
      }),
    [
      totalUnits,
      media.status,
      entry?.progress,
      media.type,
      media.nextAiringEpisode,
      liveNowMs,
    ]
  );

  const progress = entry?.progress ?? 0;
  // Never above what has aired; a manga still running may have no known total
  const maxProgress = (media.type === "ANIME" ? quickProgressTotal : totalUnits) || 0;

  const [selectedProgressRangeIdx, setSelectedProgressRangeIdx] = useState<number>(() =>
    getDefaultQuickProgressRangeIndex(progressRanges, entry?.progress ?? 0)
  );
  const hasAutoAlignedProgressRef = useRef(false);
  const progressTabsRailRef = useRef<HTMLDivElement>(null);
  const progressTabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Reset pagination cleanly when navigating between different media pages
  useEffect(() => {
    hasAutoAlignedProgressRef.current = false;
  }, [media.id]);

  // Auto-open the range tab containing the user's hydrated progress once (without fighting manual tab clicks)
  useEffect(() => {
    if (hasAutoAlignedProgressRef.current) return;
    if ((entry?.progress ?? 0) > 0 && progressRanges.length > 0) {
      const targetIdx = getDefaultQuickProgressRangeIndex(progressRanges, entry?.progress ?? 0);
      setSelectedProgressRangeIdx(targetIdx);
      hasAutoAlignedProgressRef.current = true;
    }
  }, [entry?.progress, progressRanges]);

  // Clamp active range index safely if total ranges change
  const activeRangeIdx = Math.min(
    Math.max(0, selectedProgressRangeIdx),
    Math.max(0, progressRanges.length - 1)
  );
  const activeProgressRange = progressRanges[activeRangeIdx] ?? null;
  const visibleEpisodeNumbers = useMemo(
    () =>
      activeProgressRange
        ? Array.from(
            { length: activeProgressRange.end - activeProgressRange.start + 1 },
            (_, i) => activeProgressRange.start + i
          )
        : [],
    [activeProgressRange]
  );

  // Keep active range pill centered smoothly inside its horizontal strip (zero vertical scroll jump)
  useEffect(() => {
    const rail = progressTabsRailRef.current;
    const activeBtn = progressTabRefs.current[activeRangeIdx];
    if (!rail || !activeBtn || rail.scrollWidth <= rail.clientWidth + 4) return;
    const targetLeft = Math.max(
      0,
      activeBtn.offsetLeft - (rail.clientWidth - activeBtn.offsetWidth) / 2
    );
    rail.scrollTo({ left: targetLeft, behavior: "smooth" });
  }, [activeRangeIdx, progressRanges.length]);

  return (
    <div className="relative w-full min-w-0 overflow-x-clip pb-16">
      {/* Full-Bleed Scroll-Parallax Atmospheric Banner */}
      <ParallaxBanner
        speed={95}
        className="h-[320px] sm:h-[400px] lg:h-[440px] w-full [mask-image:linear-gradient(black_45%,transparent)]"
      >
        <img
          src={media.bannerImage || media.coverImage.extraLarge}
          alt={title}
          className={cn(
            "w-full h-full object-cover",
            !media.bannerImage && "blur-xl scale-110 opacity-45"
          )}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-obsidian via-obsidian/55 to-obsidian/35" />
        <div className="absolute inset-0 bg-gradient-to-r from-obsidian/85 via-transparent to-obsidian/40" />

        {/* Smart Back button — preserves caller route & active filters */}
        <div className="absolute top-[calc(4.5rem+var(--shiori-banner-h,0px))] sm:top-[calc(5rem+var(--shiori-banner-h,0px))] inset-x-0 max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 z-10">
          <button
            type="button"
            onClick={handleBack}
            className="group inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-black/50 hover:bg-black/75 backdrop-blur-md border border-white/[0.12] text-xs font-medium text-[#E4E6F0] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
            <span>{tr("Retour")}</span>
          </button>
        </div>
      </ParallaxBanner>

      {/* The page takes the colour of the poster */}
      {media.coverImage.color && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[900px] opacity-[0.16]"
          style={{
            background: `radial-gradient(ellipse 70% 60% at 30% 40%, ${media.coverImage.color}, transparent 70%)`,
          }}
        />
      )}

      {/* Main Layout. On phones both columns dissolve, so the title comes right after the poster */}
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 -mt-28 sm:-mt-44 relative z-10 pb-10 md:pb-0">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
          {/* LEFT COLUMN: Poster + Tracker Controls + Metadata */}
          <div className="shiori-detail-aside max-lg:contents lg:col-span-3 min-w-0 lg:space-y-5">
            {/* Poster — 3D Magnetic Perspective Tilt + Cursor-Tracking Specular Spotlight */}
            <motion.div
              initial={posterShown ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="w-36 sm:w-56 lg:w-full max-lg:-order-4"
            >
              <div
                ref={detailPosterRef}
                data-poster-slot
                {...detailPosterHandlers}
                className="shiori-poster-shell shiori-detail-poster relative aspect-[2/3] w-full rounded-2xl border border-white/[0.14] shadow-[0_24px_60px_rgba(0,0,0,0.75)] bg-[#131622]"
              >
                <span
                  aria-hidden="true"
                  className="shiori-poster-glow pointer-events-none absolute -inset-2.5 rounded-3xl z-0"
                />
                <div className="relative z-[1] w-full h-full rounded-[15px] overflow-hidden bg-[#131622]">
                  <img
                    src={media.coverImage.extraLarge}
                    alt={title}
                    draggable={false}
                    className="shiori-poster-img w-full h-full object-cover select-none"
                  />
                  <span
                    aria-hidden="true"
                    className="shiori-poster-glare pointer-events-none absolute inset-0 z-[2] rounded-[15px]"
                  />
                  <span
                    aria-hidden="true"
                    className="shiori-poster-sheen pointer-events-none absolute inset-0 z-[2] bg-gradient-to-r from-transparent via-white/[0.18] to-transparent"
                  />
                  <span
                    aria-hidden="true"
                    className="shiori-poster-rim pointer-events-none absolute inset-0 z-[3] rounded-[15px]"
                  />
                </div>
              </div>
            </motion.div>

            {/* Primary Animated Tracking Card */}
            <div className="max-lg:-order-2">
              <LibraryTrackerCard media={media} title={title} />
            </div>

            {/* Metadata Card (on phones, only in the last tab) */}
            <div
              className={`rounded-2xl card-surface p-4 space-y-3 text-xs max-lg:order-1 ${tab === "more" ? "" : "max-lg:hidden"}`}
            >
              <h3 className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#858A9E]">
                {t("detail.techSheet")}
              </h3>
              <dl className="space-y-2.5">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#7E8397]">{t("discover.format")}</dt>
                  <dd className="text-[#ECEBE6] font-medium text-right">
                    {tFormat(media.format)}
                  </dd>
                </div>
                {media.type === "ANIME" ? (
                  <>
                    {epStatus.isReleasing ? (
                      <>
                        <div className="flex justify-between gap-2">
                          <dt className="text-[#7E8397]">{tr("Épisode actuel")}</dt>
                          <dd className="text-[#F0B95B] font-mono font-semibold text-right">
                            {t("common.epShort")} {epStatus.currentAiredEpisode ?? 0}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-[#7E8397]">{tr("Fin prévue")}</dt>
                          <dd className="text-[#ECEBE6] font-mono text-right">
                            {epStatus.totalEpisodes
                              ? tr("Fin à {n} ép.", { n: epStatus.totalEpisodes })
                              : tr("En cours (fin inconnue)")}
                          </dd>
                        </div>
                      </>
                    ) : epStatus.isUpcoming ? (
                      <div className="flex justify-between gap-2">
                        <dt className="text-[#7E8397]">{tr("Fin prévue")}</dt>
                        <dd className="text-[#ECEBE6] font-mono text-right">
                          {epStatus.totalEpisodes
                            ? `${epStatus.totalEpisodes} ${t("common.epShort")}`
                            : "—"}
                        </dd>
                      </div>
                    ) : (
                      <div className="flex justify-between gap-2">
                        <dt className="text-[#7E8397] first-letter:uppercase">{t("common.episodes")}</dt>
                        <dd className="text-[#ECEBE6] font-mono">
                          {media.episodes ?? "—"}
                        </dd>
                      </div>
                    )}
                    {media.duration && (
                      <div className="flex justify-between gap-2">
                        <dt className="text-[#7E8397]">{tr("Durée")}</dt>
                        <dd className="text-[#ECEBE6] font-mono">{media.duration} min</dd>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#7E8397] first-letter:uppercase">{t("common.chapters")}</dt>
                      <dd className="text-[#ECEBE6] font-mono">
                        {media.chapters ?? "—"}
                      </dd>
                    </div>
                    {media.volumes && (
                      <div className="flex justify-between gap-2">
                        <dt className="text-[#7E8397]">{tr("Tomes / Volumes")}</dt>
                        <dd className="text-[#ECEBE6] font-mono">{media.volumes}</dd>
                      </div>
                    )}
                  </>
                )}
                <div className="flex justify-between gap-2">
                  <dt className="text-[#7E8397]">{tr("Statut")}</dt>
                  <dd className="text-[#ECEBE6] font-medium text-right">
                    {back ? backLabel : tMediaStatus(media.status)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#7E8397]">{tr("Sortie")}</dt>
                  <dd className="text-[#ECEBE6]">
                    {tSeasonYear(media.season, media.seasonYear ?? media.startYear)}
                  </dd>
                </div>
                {media.studio && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#7E8397]">
                      {media.type === "MANGA" ? tr("Auteur") : "Studio"}
                    </dt>
                    <dd className="text-white font-medium text-right">{media.studio}</dd>
                  </div>
                )}
                {media.popularity && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#7E8397]">{tr("Popularité")}</dt>
                    <dd className="text-[#ECEBE6] font-mono">
                      {formatCompactNumber(media.popularity)} {tr("membres")}
                    </dd>
                  </div>
                )}
                {media.favourites && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#7E8397]">{tr("Favoris")}</dt>
                    <dd className="text-[#ECEBE6] font-mono">
                      {formatCompactNumber(media.favourites)}
                    </dd>
                  </div>
                )}
              </dl>

              {(media.malScore || media.anilistScore) && (
                <div className="mt-2 pt-3 border-t border-white/[0.06] space-y-2">
                  <p className="text-[10.5px] font-mono uppercase tracking-[0.14em] text-[#858A9E]">
                    {tr("Notes communautés")}
                  </p>
                  <div className="space-y-1.5">
                    {media.malScore && (
                      <div className="flex items-center justify-between gap-2">
                        {buildMyAnimeListUrl(media.type, media.idMal) ? (
                          <a
                            href={buildMyAnimeListUrl(media.type, media.idMal)!}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#CFD3E2] hover:text-white transition-colors"
                          >
                            <span className="px-1 py-0.5 rounded bg-[#2E51A2]/35 border border-[#4F77D6]/40 font-mono text-[9.5px] font-bold text-[#9DBBFF] leading-none">
                              MAL
                            </span>
                            <span>MyAnimeList</span>
                          </a>
                        ) : (
                          <span className="text-[#CFD3E2]">MyAnimeList</span>
                        )}
                        <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#F0B95B]">
                          <Star className="w-3 h-3 fill-current" />
                          {media.malScore.toFixed(2)}/10
                        </span>
                      </div>
                    )}
                    {media.anilistScore && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#8E93A6]">AniList</span>
                        <span className="inline-flex items-center gap-1 font-mono text-[#CFD3E2]">
                          <Star className="w-3 h-3 text-[#3DB4F2] fill-[#3DB4F2]" />
                          {formatScore(media.anilistScore)}/10
                        </span>
                      </div>
                    )}
                  </div>
                  {media.scoreSource === "MAL" && (
                    <p className="text-[10px] text-[#7E8397] leading-snug">
                      {tr("Basé sur MyAnimeList (plus grande communauté)")}
                    </p>
                  )}
                </div>
              )}

              {(buildMyAnimeListUrl(media.type, media.idMal) || media.siteUrl) && (
                <div className="mt-2 pt-3 border-t border-white/[0.06] space-y-2">
                  {buildMyAnimeListUrl(media.type, media.idMal) && (
                    <a
                      href={buildMyAnimeListUrl(media.type, media.idMal)!}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between text-[#9A9EAE] hover:text-white transition-colors"
                    >
                      <span>{tr("Fiche MyAnimeList")}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {media.siteUrl && (
                    <a
                      href={media.siteUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between text-[#9A9EAE] hover:text-white transition-colors"
                    >
                      <span>{tr("Fiche AniList")}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: Editorial Header, Synopsis, Progress Grid, Characters, Relations, Recs */}
          <div className="max-lg:contents lg:col-span-9 min-w-0 lg:space-y-10 lg:pt-20">
            {/* Title & Key KPIs */}
            <div className="max-lg:-order-3">
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.07] border border-white/[0.1] text-[11px] font-mono uppercase text-[#E4E6F0]">
                  {media.type === "MANGA" ? (
                    <BookOpen className="w-3 h-3 text-violet-400" />
                  ) : (
                    <Tv className="w-3 h-3 text-sky-400" />
                  )}
                  {media.type} · {tFormat(media.format)}
                </span>
                {media.averageScore && (
                  <span
                    title={
                      media.scoreSource === "MAL"
                        ? tr("Note MyAnimeList (plus grande communauté active)")
                        : tr("Note AniList")
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F0B95B]/15 border border-[#F0B95B]/35 text-xs font-mono font-semibold text-[#F0B95B]"
                  >
                    <Star className="w-3.5 h-3.5 fill-current" />
                    <span>
                      {media.scoreSource === "MAL" && media.malScore
                        ? media.malScore.toFixed(2)
                        : formatScore(media.averageScore)}{" "}
                      / 10
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-black/35 border border-white/15 text-[9.5px] font-bold uppercase tracking-wider text-white/90 leading-none">
                      {media.scoreSource === "MAL" ? "MAL" : "AniList"}
                    </span>
                  </span>
                )}
                {media.type === "ANIME" &&
                  epStatus.isReleasing &&
                  epStatus.currentAiredEpisode !== null && (
                    <span
                      title={
                        epStatus.totalEpisodes
                          ? tr("Actuellement à l'ép. {aired} · Se termine à {total} ép.", {
                              aired: epStatus.currentAiredEpisode,
                              total: epStatus.totalEpisodes,
                            })
                          : tr("Actuellement à l'ép. {aired} (en diffusion)", {
                              aired: epStatus.currentAiredEpisode,
                            })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-xs font-mono font-semibold text-[#FDE68A]"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[#F0B95B] animate-pulse shrink-0" />
                      {back
                        ? backLabel
                        : epStatus.totalEpisodes
                        ? tr("Ép. {aired}/{total} en cours", {
                            aired: epStatus.currentAiredEpisode,
                            total: epStatus.totalEpisodes,
                          })
                        : tr("Ép. {aired} en cours", {
                            aired: epStatus.currentAiredEpisode,
                          })}
                    </span>
                  )}
                {media.type === "ANIME" &&
                  epStatus.isFinished &&
                  epStatus.totalEpisodes && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/12 border border-emerald-400/30 text-xs font-mono font-medium text-emerald-300">
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      {tr("Série terminée · {n} ép.", { n: epStatus.totalEpisodes })}
                    </span>
                  )}
                {media.type === "ANIME" &&
                  epStatus.isUpcoming &&
                  epStatus.totalEpisodes && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-500/12 border border-sky-400/30 text-xs font-mono font-medium text-sky-300">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      {tr("À venir · {n} ép.", { n: epStatus.totalEpisodes })}
                    </span>
                  )}
                {media.nextAiringEpisode && hasFutureNextEpisode && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent/18 border border-accent/35 text-xs font-mono text-accent-soft">
                    <Clock className="w-3.5 h-3.5" />
                    {t("common.epShort")} {media.nextAiringEpisode.episode} ·{" "}
                    {tCountdown(media.nextAiringEpisode.airingAt)}
                  </span>
                )}
                {contentWarning && warningTone && (
                  <span
                    title={tr(contentWarning.detailKey)}
                    className={cn(
                      "inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold",
                      warningTone.pill
                    )}
                  >
                    <AlertTriangle className={cn("w-3.5 h-3.5 shrink-0", warningTone.icon)} />
                    <span>{tr(contentWarning.labelKey)}</span>
                  </span>
                )}
              </div>

              {media.title.native && (
                <p className="font-serif italic text-lg text-[#C4C2B8]/80 mb-1">
                  {media.title.native}
                </p>
              )}
              <h1 className="text-3xl sm:text-5xl xl:text-6xl font-bold tracking-tight text-gradient-editorial leading-[1.08]">
                {title}
              </h1>
              {media.title.romaji !== title && (
                <p className="text-sm text-[#858A9E] mt-1.5">{media.title.romaji}</p>
              )}

              {/* Genres with AniList Intensity Percentage & Subtle Progress Bar */}
              <div className="mt-4 flex flex-wrap gap-2">
                {genreBadges.map(({ genre, intensity }) => (
                  <Link
                    key={genre}
                    href={`/discover?genres=${encodeURIComponent(genre)}&type=${media.type}`}
                    className="group relative overflow-hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.045] hover:bg-accent/18 border border-white/[0.09] hover:border-accent/45 text-xs text-[#E4E6F0] hover:text-white transition-all"
                  >
                    <span className="font-medium">{tGenre(genre)}</span>
                    {intensity !== null && (
                      <>
                        <span className="text-white/25">·</span>
                        <span
                          className={cn(
                            "font-mono text-[11px] font-bold",
                            intensity >= 75
                              ? "text-kinpaku"
                              : intensity >= 55
                                ? "text-accent-soft"
                                : "text-[#9A9EAE]"
                          )}
                        >
                          {intensity}%
                        </span>
                        {/* Subtle intensity progress bar along bottom edge */}
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-white/[0.06]"
                        >
                          <span
                            style={{ width: `${intensity}%` }}
                            className={cn(
                              "block h-full rounded-full",
                              intensity >= 75
                                ? "bg-gradient-to-r from-accent to-kinpaku"
                                : "bg-accent/80"
                            )}
                          />
                        </span>
                      </>
                    )}
                  </Link>
                ))}
              </div>

              {/* Simple binary Poitrine banner */}
              {contentWarning && warningTone && (
                <div
                  role="note"
                  className={cn(
                    "mt-4 inline-flex flex-wrap items-center gap-2.5 rounded-xl border px-3.5 py-2",
                    warningTone.banner
                  )}
                >
                  <AlertTriangle className={cn("w-4 h-4 shrink-0", warningTone.icon)} />
                  <span className="text-xs sm:text-[13px] font-bold">
                    {tr(contentWarning.detailKey)}
                  </span>
                  {contentWarning.malRatingBadge && (
                    <span
                      className={cn(
                        "px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold leading-none",
                        warningTone.tag
                      )}
                    >
                      {contentWarning.malRatingBadge}
                    </span>
                  )}
                  {contentWarning.hasCensoredVersion && (
                    <span
                      title={tr("Existe aussi en version censurée (TV / streaming) sans poitrine visible.")}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-emerald-400/40 bg-emerald-500/15 text-emerald-200 text-[10.5px] font-semibold leading-none"
                    >
                      <Check className="w-3 h-3 shrink-0 text-emerald-400" />
                      {tr("Version censurée disponible")}
                    </span>
                  )}
                </div>
              )}

              {/* Above-the-fold Official Streaming Quick Pills */}
              {media.streamingLinks && media.streamingLinks.length > 0 && (
                <div className="mt-3.5 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-[#8E93A6]">
                    {media.type === "MANGA" ? `${t("detail.whereToRead")} :` : `${t("detail.whereToWatch")} :`}
                  </span>
                  <StreamingPillsInline links={media.streamingLinks} max={4} />
                </div>
              )}
            </div>

            {/* Progress first: it is what people open this page for */}
            {media.status !== "NOT_YET_RELEASED" && (
            <section className="max-lg:-order-3 rounded-2xl card-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <h2 className="text-base font-bold text-white">{tr("Où tu en es")}</h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={tr("Un de moins")}
                    disabled={progress <= 0}
                    onClick={() => incrementProgress(media.id, -1)}
                    className="w-11 h-11 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-default"
                  >
                    <Minus className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <label className="flex items-center gap-1.5 text-sm text-[#9A9EAE]">
                    {media.type === "MANGA" ? tr("Chapitre") : tr("Épisode")}
                    <input
                      key={`${media.id}-${progress}`}
                      type="text"
                      inputMode="numeric"
                      defaultValue={progress}
                      onFocus={(e) => e.target.select()}
                      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                      onBlur={(e) => {
                        const typed = e.target.value.trim();
                        const next = Math.min(Number(typed), maxProgress || Infinity);
                        if (/^\d+$/.test(typed) && next !== progress) handleSetEpisode(next);
                        else e.target.value = String(progress);
                      }}
                      className="w-14 h-11 rounded-xl bg-white/[0.06] border border-white/[0.1] text-center text-base font-bold text-white tabular-nums"
                    />
                    {maxProgress ? <span className="tabular-nums">/ {maxProgress}</span> : null}
                  </label>
                  <button
                    type="button"
                    aria-label={tr("Un de plus")}
                    disabled={Boolean(maxProgress) && progress >= maxProgress}
                    onClick={() => (entry ? incrementProgress(media.id, 1) : handleSetEpisode(1))}
                    className="w-11 h-11 rounded-xl bg-accent hover:bg-accent-hover text-accent-fg flex items-center justify-center transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-default"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
              {maxProgress > 0 && (
                <div className="relative mt-4 h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
                  <ProgressFill pct={Math.min(100, (progress / maxProgress) * 100)} />
                </div>
              )}
              {visibleEpisodeNumbers.length > 0 && (
                <button
                  type="button"
                  aria-expanded={showEpisodeGrid}
                  onClick={() => setShowEpisodeGrid(!showEpisodeGrid)}
                  className="mt-2 min-h-10 text-sm font-medium text-accent-soft hover:text-white transition-colors cursor-pointer"
                >
                  {showEpisodeGrid
                    ? tr("Masquer la liste")
                    : media.type === "MANGA"
                      ? tr("Choisir dans la liste des chapitres")
                      : tr("Choisir dans la liste des épisodes")}
                </button>
              )}
              {showEpisodeGrid && (
              <div className="mt-3">
              {/* Range Tabs (e.g. 1–36, 37–64...) — shown strictly when available episodes exceed 36 */}
              {progressRanges.length > 1 && (
                <div className="flex items-center gap-1.5 mb-4">
                  {progressRanges.length > 4 && (
                    <button
                      type="button"
                      disabled={activeRangeIdx <= 0}
                      onClick={() => {
                        hasAutoAlignedProgressRef.current = true;
                        setSelectedProgressRangeIdx(Math.max(0, activeRangeIdx - 1));
                      }}
                      aria-label={tr("Tranche précédente")}
                      className="w-7 h-7 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.09] text-[#C6CAD8] hover:text-white flex items-center justify-center shrink-0 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <div
                    ref={progressTabsRailRef}
                    role="tablist"
                    aria-label={t("detail.quickProgress")}
                    className="flex items-center gap-1.5 overflow-x-auto touch-rail no-scrollbar flex-1 py-0.5"
                  >
                    {progressRanges.map((range) => {
                      const isActive = range.index === activeRangeIdx;
                      const isRangeDone = Boolean(entry && entry.progress >= range.end);
                      const hasCurrentInRange = Boolean(
                        entry && entry.progress >= range.start && entry.progress <= range.end
                      );

                      return (
                        <button
                          key={range.label}
                          ref={(el) => {
                            progressTabRefs.current[range.index] = el;
                          }}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          onClick={() => {
                            hasAutoAlignedProgressRef.current = true;
                            setSelectedProgressRangeIdx(range.index);
                          }}
                          className={cn(
                            "h-7 px-2.5 rounded-lg font-mono text-[11px] font-bold border inline-flex items-center gap-1 shrink-0 whitespace-nowrap transition-[transform,background-color,border-color,color] duration-150 active:scale-95 cursor-pointer",
                            isActive
                              ? "bg-accent border-accent-hover text-accent-fg shadow-accent"
                              : isRangeDone
                                ? "bg-emerald-500/12 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20"
                                : hasCurrentInRange
                                  ? "bg-accent/14 border-accent/40 text-accent-soft hover:bg-accent/22"
                                  : "bg-white/[0.04] border-white/[0.09] text-[#A4AAC0] hover:bg-white/[0.09] hover:text-white"
                          )}
                        >
                          {isRangeDone && !isActive && (
                            <Check className="w-2.5 h-2.5 stroke-[2.8]" />
                          )}
                          <span>{range.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {progressRanges.length > 4 && (
                    <button
                      type="button"
                      disabled={activeRangeIdx >= progressRanges.length - 1}
                      onClick={() => {
                        hasAutoAlignedProgressRef.current = true;
                        setSelectedProgressRangeIdx(
                          Math.min(progressRanges.length - 1, activeRangeIdx + 1)
                        );
                      }}
                      aria-label={tr("Tranche suivante")}
                      className="w-7 h-7 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.09] text-[#C6CAD8] hover:text-white flex items-center justify-center shrink-0 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              {visibleEpisodeNumbers.length === 0 ? (
                <p className="text-xs text-[#858A9E] py-3">
                  {media.status === "NOT_YET_RELEASED"
                    ? tr("Diffusion pas encore commencée.")
                    : tr("Aucun épisode disponible pour le moment.")}
                </p>
              ) : (
                <motion.div
                  key={`${media.id}-${activeProgressRange?.start ?? 1}`}
                  initial={{ opacity: 0.4, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, ease: CINEMA_EASE }}
                  className="grid grid-cols-6 sm:grid-cols-9 md:grid-cols-12 gap-2"
                >
                  {visibleEpisodeNumbers.map((num) => {
                    const watched = Boolean(entry && entry.progress >= num);
                    const isCurrent = entry?.progress === num;
                    return (
                      <button
                        key={num}
                        type="button"
                        onClick={() => handleSetEpisode(num)}
                        className={cn(
                          "h-9 rounded-lg font-mono text-xs font-medium border transition-[transform,background-color,border-color,color,box-shadow] duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:scale-[1.06] active:scale-[0.92] flex items-center justify-center gap-1 cursor-pointer",
                          isCurrent
                            ? "bg-accent border-accent-hover text-accent-fg shadow-[0_0_16px_rgb(var(--shiori-accent-rgb)/0.45)]"
                            : watched
                              ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/25"
                              : "bg-white/[0.03] border-white/[0.07] text-[#9A9EAE] hover:bg-white/[0.09] hover:text-white"
                        )}
                      >
                        {watched && !isCurrent && <Check className="w-2.5 h-2.5" />}
                        <span>{num}</span>
                      </button>
                    );
                  })}
                </motion.div>
              )}
              </div>
              )}
            </section>
            )}

            {/* One subject at a time; hidden panels stay in the page for search engines */}
            <div role="tablist" className="flex gap-1 border-b border-white/[0.08]">
              {(
                [
                  ["overview", "Aperçu"],
                  ["more", "Plus"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={`min-h-11 px-4 text-sm font-semibold border-b-2 -mb-px transition-colors cursor-pointer ${
                    tab === id
                      ? "border-accent text-white"
                      : "border-transparent text-[#9A9EAE] hover:text-white"
                  }`}
                >
                  {tr(label)}
                </button>
              ))}
            </div>

            <div role="tabpanel" hidden={tab !== "overview"} className="space-y-5 lg:space-y-8">
            {/* Synopsis (with On-the-Fly Auto Translation & 1-Click Original Toggle) */}
            <section className="rounded-2xl card-surface p-4 sm:p-6">
              <TranslatedSynopsis
                mediaId={media.id}
                description={media.description}
                variant="detail"
                expandable
              />

              {/* Personal Note Display if present */}
              {entry?.notes && (
                <div className="mt-5 pt-4 border-t border-white/[0.07]">
                  <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#F0B95B] mb-1.5 flex items-center gap-1.5">
                    <Bookmark className="w-3 h-3 fill-current" />
                    {tr("Ta note personnelle")}
                  </p>
                  <p className="text-sm italic text-[#E6E4DD] leading-relaxed">
                    &laquo; {entry.notes} &raquo;
                  </p>
                </div>
              )}
            </section>

            {/* Themes and how strongly each one is present */}
            {media.tags.length > 0 && (
              <section className="rounded-2xl card-surface p-5">
                <h2 className="text-xs font-mono uppercase tracking-[0.18em] text-[#858A9E] mb-3.5">
                  {tr("Thèmes & Atmosphère")}
                </h2>
                <div className="flex flex-wrap gap-2">
                  {media.tags.map((tag) => (
                    <div
                      key={tag.name}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/[0.035] border border-white/[0.07] text-xs"
                    >
                      <span className="text-[#D8DBE6]">{tagName(tag.name, lang)}</span>
                      <span className="font-mono text-[10px] text-[#7D8296]">
                        {tag.rank}%
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <PersonalMatchSection key={media.id} media={media} />

            {media.type === "ANIME" && media.status !== "NOT_YET_RELEASED" && (
              <MediaOpinionsSection mediaId={media.id} malScore={media.malScore} scores={media.scoreDistribution} />
            )}
            {media.type === "ANIME" && isNewAnime(media.startDate) && (
              <FirstEpisodesSection mediaId={media.id} title={media.title.romaji || getDisplayTitle(media)} />
            )}

            {/* Recommendations */}
            <SimilarTitlesSection key={`similar-${media.id}`} media={media} title={title} />
            </div>

            <div role="tabpanel" hidden={tab !== "more"} className="space-y-5 lg:space-y-8">
            {/* Characters & Voice Actors */}
            {media.characters.length > 0 && (
              <RevealSection className="space-y-4">
                <h2 className="text-lg font-semibold text-white">
                  {t("detail.characters")}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {media.characters.map((ch, idx) => (
                    <motion.div
                      key={ch.id}
                      initial={{ opacity: 0, y: 14 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.15 }}
                      transition={{ duration: 0.4, delay: Math.min(idx * 0.04, 0.3), ease: CINEMA_EASE }}
                      whileHover={{ y: -2, borderColor: "rgba(255,255,255,0.16)" }}
                      className="rounded-xl card-surface p-2.5 flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={smallImage(ch.image)}
                          loading="lazy"
                          alt={ch.name}
                          className="w-12 h-16 rounded-lg object-cover shrink-0 border border-white/10"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#F4F3EE] truncate">
                            {ch.name}
                          </p>
                          <p className="text-[11px] font-mono uppercase text-[#7E8397] mt-0.5">
                            {ch.role === "MAIN" ? tr("Principal") : tr("Secondaire")}
                          </p>
                        </div>
                      </div>

                      {ch.voiceActor && (
                        <div className="flex items-center gap-2.5 text-right min-w-0">
                          <div className="min-w-0 hidden sm:block">
                            <p className="text-xs font-medium text-[#D2D5E0] truncate">
                              {ch.voiceActor.name}
                            </p>
                            <p className="text-[10px] text-[#72778B]">
                              Seiyū (JP)
                            </p>
                          </div>
                          <img
                            src={smallImage(ch.voiceActor.image)}
                            loading="lazy"
                            alt={ch.voiceActor.name}
                            className="w-11 h-14 rounded-lg object-cover shrink-0 border border-white/10"
                          />
                        </div>
                      )}
                    </motion.div>
                  ))}
                </div>
              </RevealSection>
            )}

            {/* Interactive Seasons & Franchise Chronology (hidden automatically if standalone) */}
            {media.seasonTimeline && media.seasonTimeline.length > 1 && (
              <SeasonChronologySection
                currentId={media.id}
                timeline={media.seasonTimeline}
                prevSeason={media.prevSeason ?? null}
                nextSeason={media.nextSeason ?? null}
              />
            )}

            {/* Relations */}
            {media.relations.length > 0 && (
              <RevealSection className="space-y-4">
                <h2 className="text-lg font-semibold text-white">{tr("Œuvres liées")}</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                  {media.relations.map((rel) => (
                    <motion.div key={`${rel.relationType}-${rel.media.id}`} whileHover={{ y: -3 }}>
                      <Link
                        href={`/media/${rel.media.id}`}
                        className="group flex items-center gap-3 p-2.5 rounded-xl card-surface hover:border-white/[0.16] transition-all h-full"
                      >
                        <img
                          src={smallImage(rel.media.coverImage)}
                          loading="lazy"
                          alt={rel.media.title}
                          className="w-12 h-16 rounded-lg object-cover shrink-0 border border-white/10 group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="min-w-0">
                          <span className="text-[10px] font-mono uppercase tracking-wider text-accent-hover">
                            {RELATION_FR[rel.relationType] ? tr(RELATION_FR[rel.relationType]) : rel.relationType}
                          </span>
                          <p className="text-xs font-semibold text-[#F4F3EE] group-hover:text-white line-clamp-2 mt-0.5">
                            {rel.media.title}
                          </p>
                          <p className="text-[10.5px] text-[#7E8397] mt-0.5">
                            {tFormat(rel.media.format)}
                          </p>
                        </div>
                      </Link>
                    </motion.div>
                  ))}
                </div>
              </RevealSection>
            )}

            {/* IMDb Episodes Guide, Ratings Heatmap & Shiori Community Episode Reviews */}
            {media.type === "ANIME" && <EpisodesImdbSection media={media} />}

            {/* Where to Watch / Official Streaming Platforms */}
            <WhereToWatchSection
              title={title}
              type={media.type}
              links={media.streamingLinks}
            />

            {/* Where to continue in the Manga / Manhwa / Light Novel (hidden for anime-original works) */}
            {media.type === "ANIME" && <MangaContinuationSection media={media} />}

            {/* Score Distribution */}
            {media.scoreDistribution.length > 0 && (
              <div>
                {media.scoreDistribution.length > 0 && (
                  <section className="rounded-2xl card-surface p-5">
                    <h2 className="text-xs font-mono uppercase tracking-[0.18em] text-[#858A9E] mb-4 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-[#F0B95B]" />
                      {tr("Répartition des notes communautaires")}
                    </h2>
                    <div className="flex items-end gap-2 h-28 pt-2">
                      {media.scoreDistribution.map((bucket) => {
                        const pct = Math.max(8, Math.round((bucket.amount / maxDistAmount) * 100));
                        return (
                          <div
                            key={bucket.score}
                            className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group"
                          >
                            <div
                              style={{ height: `${pct}%` }}
                              title={`${bucket.score / 10}/10 : ${bucket.amount.toLocaleString(locale)}`}
                              className={cn(
                                "w-full rounded-t-md transition-all",
                                bucket.score >= 80
                                  ? "bg-gradient-to-t from-accent/75 to-accent-hover"
                                  : bucket.score >= 60
                                    ? "bg-white/25 group-hover:bg-white/40"
                                    : "bg-white/12"
                              )}
                            />
                            <span className="text-[10px] font-mono text-[#7E8397]">
                              {bucket.score / 10}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
              </div>
            )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
