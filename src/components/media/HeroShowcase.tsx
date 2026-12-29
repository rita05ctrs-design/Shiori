"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  motion,
  AnimatePresence,
  animate,
  useMotionValue,
  useReducedMotionConfig,
  useScroll,
  useTransform,
} from "framer-motion";
import {
  AlertTriangle,
  Play,
  Plus,
  Check,
  Star,
  Info,
  Sparkles,
  Tv,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { useShiori } from "@/context/ShioriContext";
import { useTranslation } from "@/hooks/useTranslation";
import { TranslatedSynopsis } from "@/components/media/TranslatedSynopsis";
import { StreamingPillsInline } from "@/components/media/WhereToWatchSection";
import { CINEMA_EASE } from "@/components/motion/MotionPrimitives";
import { resolveRealtimeEpisodeStatus } from "@/lib/library-utils";
import {
  getContentWarningToneClasses,
  resolveContentWarning,
} from "@/lib/content-warnings";
import {
  cn,
  formatScore,
  formatSeason,
  getDisplayTitle,
} from "@/lib/utils";
import type { MediaItem } from "@/types/media";

const SLIDE_DURATION_MS = 8000;

interface HeroShowcaseProps {
  items: MediaItem[];
  featuredHero?: {
    mediaId: number;
    customTagline?: string;
  } | null;
}

export function HeroShowcase({ items, featuredHero }: HeroShowcaseProps) {
  const { getEntry, openQuickEdit, openTrailer } = useShiori();
  const { t, tr, tStatus, tGenre, tSeason, tFormat } = useTranslation();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [heroDragging, setHeroDragging] = useState(false);
  const dragX = useMotionValue(0);
  const heroDragRef = useRef({
    down: false,
    startX: 0,
    startY: 0,
    lockedAxis: null as "x" | "y" | null,
    didSwipe: false,
    suppressClickUntil: 0,
  });

  // Whole transform strings run on the graphics card, but the reduced-motion setting does not see them
  const reduced = useReducedMotionConfig();
  const from = (transform: string) => (reduced ? "translateY(0px)" : transform);

  // Scroll-linked parallax depth
  const heroRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const bgY = useTransform(scrollYProgress, [0, 1], [0, 120]);
  const bgScale = useTransform(scrollYProgress, [0, 1], [1, 1.1]);
  const contentY = useTransform(scrollYProgress, [0, 1], [0, 42]);
  const contentOpacity = useTransform(scrollYProgress, [0, 0.85], [1, 0.2]);

  const slides = items;
  const active = slides[index] ?? slides[0];

  useEffect(() => {
    if (slides.length <= 1 || paused) return;
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % slides.length);
    }, SLIDE_DURATION_MS);
    return () => clearInterval(timer);
  }, [slides.length, paused]);

  // Neighbour banners are fetched ahead so a swipe never lands on an empty image
  useEffect(() => {
    // A newcomer has the welcome text instead: this block is hidden
    if (slides.length <= 1 || !heroRef.current?.offsetParent) return;
    for (const step of [1, -1]) {
      const next = slides[(index + step + slides.length) % slides.length];
      if (next) new Image().src = next.bannerImage || next.coverImage.extraLarge;
    }
  }, [slides, index]);

  if (!active) return null;

  const entry = getEntry(active.id);
  const title = getDisplayTitle(active);
  const activeEpStatus = resolveRealtimeEpisodeStatus({
    type: active.type,
    episodes: active.episodes,
    status: active.status,
    nextAiringEpisode: active.nextAiringEpisode,
  });
  const activeIsLiveAiring =
    active.type === "ANIME" &&
    activeEpStatus.isReleasing &&
    activeEpStatus.currentAiredEpisode !== null;
  const activeContentWarning = resolveContentWarning(active);
  const activeWarningTone = activeContentWarning
    ? getContentWarningToneClasses(activeContentWarning.level)
    : null;

  const prevSlide = () => setIndex((i) => (i - 1 + slides.length) % slides.length);
  const nextSlide = () => setIndex((i) => (i + 1) % slides.length);

  const handleHeroMouseDown = (e: React.MouseEvent<HTMLElement>) => {
    if (e.button !== 0 || slides.length <= 1) return;
    if ((e.target as HTMLElement | null)?.closest("button, a")) return;

    const st = heroDragRef.current;
    dragX.stop();
    st.down = true;
    st.startX = e.clientX;
    st.didSwipe = false;

    const onMove = (ev: MouseEvent) => {
      if (!st.down) return;
      const dx = ev.clientX - st.startX;
      if (!st.didSwipe && Math.abs(dx) > 6) {
        st.didSwipe = true;
        setHeroDragging(true);
      }
      if (st.didSwipe) {
        ev.preventDefault();
        dragX.set(Math.max(-140, Math.min(140, dx * 0.45)));
      }
    };

    const onUp = (ev: MouseEvent) => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      if (!st.down) return;
      st.down = false;

      const dx = ev.clientX - st.startX;
      setHeroDragging(false);
      animate(dragX, 0, { type: "spring", stiffness: 320, damping: 28 });

      if (st.didSwipe) {
        st.suppressClickUntil = performance.now() + 180;
        if (dx <= -55) nextSlide();
        else if (dx >= 55) prevSlide();
      }
    };

    window.addEventListener("mousemove", onMove, { passive: false });
    window.addEventListener("mouseup", onUp);
  };

  // Smooth directional touch swipe on mobile (never hijacks vertical scroll; 0 React re-renders per frame)
  const handleHeroTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (slides.length <= 1 || e.touches.length !== 1) return;
    if ((e.target as HTMLElement | null)?.closest("[data-hero-thumbs]")) return;
    const touch = e.touches[0];
    const st = heroDragRef.current;
    dragX.stop();
    st.down = true;
    st.startX = touch.clientX;
    st.startY = touch.clientY;
    st.lockedAxis = null;
    st.didSwipe = false;
    setPaused(true);
  };

  const handleHeroTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    const st = heroDragRef.current;
    if (!st.down || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const dx = touch.clientX - st.startX;
    const dy = touch.clientY - st.startY;

    if (!st.lockedAxis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      st.lockedAxis = Math.abs(dx) > Math.abs(dy) * 1.15 ? "x" : "y";
    }

    if (st.lockedAxis === "x") {
      if (!st.didSwipe) {
        st.didSwipe = true;
        setHeroDragging(true);
      }
      dragX.set(Math.max(-110, Math.min(110, dx * 0.48)));
    }
  };

  const handleHeroTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    const st = heroDragRef.current;
    if (!st.down) return;
    st.down = false;
    const changed = e.changedTouches[0];
    const dx = changed ? changed.clientX - st.startX : 0;
    const wasHorizontal = st.lockedAxis === "x" && st.didSwipe;
    st.lockedAxis = null;
    setHeroDragging(false);
    animate(dragX, 0, { type: "spring", stiffness: 320, damping: 28 });
    setPaused(false);

    if (wasHorizontal) {
      st.suppressClickUntil = performance.now() + 220;
      if (dx <= -42) nextSlide();
      else if (dx >= 42) prevSlide();
    }
  };

  return (
    <section
      ref={heroRef}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onMouseDown={handleHeroMouseDown}
      onTouchStart={handleHeroTouchStart}
      onTouchMove={handleHeroTouchMove}
      onTouchEnd={handleHeroTouchEnd}
      onTouchCancel={handleHeroTouchEnd}
      onDragStart={(e) => e.preventDefault()}
      onClickCapture={(e) => {
        if (performance.now() < heroDragRef.current.suppressClickUntil) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      className={cn(
        "relative w-full min-h-[370px] sm:min-h-[420px] lg:min-h-[clamp(500px,76vh,760px)] flex items-end overflow-hidden pt-[calc(4.75rem+env(safe-area-inset-top))] pb-8 sm:pb-10 lg:pb-16 select-none",
        heroDragging ? "cursor-grabbing" : "cursor-grab"
      )}
    >
      {/* Scroll-Parallax + Ken Burns Cinema Backdrop */}
      <motion.div
        style={{ y: bgY, scale: bgScale }}
        className="absolute inset-0 z-0 will-change-transform"
      >
        {/* Cross-fade: waiting for the old image to leave left the banner dark for a second */}
        <AnimatePresence>
          <motion.div
            key={active.id}
            initial={{ opacity: 0, transform: reduced ? "scale(1)" : "scale(1.08)" }}
            animate={{ opacity: 1, transform: "scale(1)" }}
            exit={{ opacity: 0, transform: reduced ? "scale(1)" : "scale(1.02)" }}
            transition={{ duration: 1.1, ease: CINEMA_EASE }}
            className="absolute inset-0"
          >
            <img
              src={active.bannerImage || active.coverImage.extraLarge}
              alt={title}
              loading="lazy"
              className="w-full h-full object-cover object-center"
            />
            {/* Atmospheric editorial gradients (static GPU layer — no idle infinite animation) */}
            <div className="absolute inset-0 bg-gradient-to-r from-obsidian via-obsidian/78 to-obsidian/20 lg:from-obsidian/95 lg:via-obsidian/70 lg:to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-t from-obsidian via-obsidian/35 to-obsidian/55 lg:via-obsidian/15 lg:to-obsidian/35" />
            <div
              className="absolute inset-0 opacity-30"
              style={{
                background: `radial-gradient(circle at 26% 42%, ${active.coverImage.color || "#E5484D"}55, transparent 62%)`,
              }}
            />
          </motion.div>
        </AnimatePresence>
      </motion.div>

      {/* The zoomed picture overflows its own gradient: this one stays put and hides the cut */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-obsidian to-transparent"
      />

      {/* Foreground Content with gentle scroll parallax + GPU motion-value drag follow */}
      <motion.div
        style={{ y: contentY, opacity: contentOpacity, x: dragX }}
        className="relative z-10 max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 w-full will-change-[transform,opacity]"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
          {/* Left Choreographed Editorial Column */}
          <div className="lg:col-span-8">
            <AnimatePresence mode="wait">
              <motion.div
                key={active.id}
                initial="hidden"
                animate="visible"
                exit="exit"
                variants={{
                  hidden: {},
                  visible: {
                    transition: { staggerChildren: 0.065, delayChildren: 0.04 },
                  },
                  exit: {
                    opacity: 0,
                    y: -10,
                    transition: { duration: 0.2 },
                  },
                }}
              >
                {/* Eyebrow badges */}
                <motion.div
                  variants={{
                    hidden: { opacity: 0, transform: from("translateY(14px)") },
                    visible: { opacity: 1, transform: "translateY(0px)", transition: { duration: 0.45, ease: CINEMA_EASE } },
                  }}
                  className="flex flex-wrap items-center gap-2 mb-4"
                >
                  {featuredHero && active.id === featuredHero.mediaId ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F0B95B]/20 border border-[#F0B95B]/55 text-[11px] font-bold uppercase tracking-[0.14em] text-[#FDE68A] shadow-[0_0_20px_-4px_rgba(240,185,91,0.55)]">
                      <Star className="w-3 h-3 fill-current text-[#F0B95B]" />
                      {tr("Sélection Shiori")}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-accent/18 border border-accent/35 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-soft">
                      <Sparkles className="w-3 h-3" />
                      {t("home.heroTrending")}
                    </span>
                  )}
                  {active.averageScore && (
                    <span
                      title={
                        active.scoreSource === "MAL"
                          ? tr("Note MyAnimeList (plus grande communauté active)")
                          : tr("Note AniList")
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md lg:backdrop-blur-none border border-white/[0.12] text-xs font-mono font-semibold text-[#F0B95B]"
                    >
                      <Star className="w-3.5 h-3.5 fill-current" />
                      <span>
                        {active.scoreSource === "MAL" && active.malScore
                          ? active.malScore.toFixed(2)
                          : formatScore(active.averageScore)}
                      </span>
                      {active.scoreSource === "MAL" && (
                        <span className="px-1 py-[1px] rounded bg-[#2E51A2]/45 border border-[#4F77D6]/45 text-[9px] font-bold tracking-wider text-[#B6CCFF] leading-none">
                          MAL
                        </span>
                      )}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.06] backdrop-blur-md lg:backdrop-blur-none border border-white/[0.08] text-xs text-[#CFD3E0]">
                    <Tv className="w-3 h-3 text-[#9A9EAE]" />
                    <span>{tFormat(active.format)}</span>
                    {activeIsLiveAiring ? (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1.5 text-[#FDE68A] font-medium">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#F0B95B] animate-pulse shrink-0" />
                          {activeEpStatus.totalEpisodes
                            ? tr("Ép. {aired}/{total} en cours", {
                                aired: activeEpStatus.currentAiredEpisode ?? 0,
                                total: activeEpStatus.totalEpisodes,
                              })
                            : tr("Ép. {aired} en cours", {
                                aired: activeEpStatus.currentAiredEpisode ?? 0,
                              })}
                        </span>
                      </>
                    ) : active.episodes ? (
                      <span>{` · ${active.episodes} ${t("common.epShort")}`}</span>
                    ) : null}
                  </span>
                  {active.seasonYear && (
                    <span className="text-xs font-mono text-[#A6AAB8] px-1">
                      {active.season
                        ? `${tSeason(active.season)} ${active.seasonYear}`
                        : formatSeason(active.season, active.seasonYear)}
                    </span>
                  )}
                  {activeContentWarning && activeWarningTone && (
                    <span
                      title={tr(activeContentWarning.detailKey)}
                      className={cn(
                        "inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-semibold backdrop-blur-md lg:backdrop-blur-none",
                        activeWarningTone.pill
                      )}
                    >
                      <AlertTriangle className={cn("w-3 h-3 shrink-0", activeWarningTone.icon)} />
                      <span>{tr(activeContentWarning.badgeKey)}</span>
                    </span>
                  )}
                </motion.div>

                {/* Native Japanese Subtitle */}
                {active.title.native && (
                  <motion.p
                    variants={{
                      hidden: { opacity: 0, transform: from("translateY(12px)") },
                      visible: { opacity: 1, transform: "translateY(0px)", transition: { duration: 0.48, ease: CINEMA_EASE } },
                    }}
                    className="font-serif italic text-base sm:text-lg text-[#C9C7BE]/80 tracking-wide mb-1"
                  >
                    {active.title.native}
                  </motion.p>
                )}

                {/* Main Title */}
                <motion.h2
                  variants={{
                    hidden: { opacity: 0, transform: from("translateY(16px)") },
                    visible: {
                      opacity: 1,
                      transform: "translateY(0px)",
                      transition: { duration: 0.45, ease: CINEMA_EASE },
                    },
                  }}
                  className="text-3xl sm:text-5xl lg:text-[68px] font-bold tracking-tight text-gradient-editorial leading-[1.06] max-w-3xl"
                >
                  {title}
                </motion.h2>

                {/* Genres & Studio */}
                <motion.div
                  variants={{
                    hidden: { opacity: 0, transform: from("translateY(14px)") },
                    visible: { opacity: 1, transform: "translateY(0px)", transition: { duration: 0.45, ease: CINEMA_EASE } },
                  }}
                  className="mt-4 flex flex-wrap items-center gap-2 text-xs text-[#B6BAC8]"
                >
                  {active.studio && (
                    <span className="font-semibold text-white">{active.studio}</span>
                  )}
                  {active.studio && active.genres.length > 0 && (
                    <span className="text-white/30">•</span>
                  )}
                  {active.genres.slice(0, 4).map((g) => (
                    <Link
                      key={g}
                      href={`/discover?genre=${encodeURIComponent(g)}`}
                      className="px-2.5 py-0.5 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.08] text-[#D7DAE6] transition-colors"
                    >
                      {tGenre(g)}
                    </Link>
                  ))}
                </motion.div>

                {/* Official Streaming Platforms on Hero */}
                {active.streamingLinks && active.streamingLinks.length > 0 && (
                  <motion.div
                    variants={{
                      hidden: { opacity: 0, transform: from("translateY(14px)") },
                      visible: { opacity: 1, transform: "translateY(0px)", transition: { duration: 0.46, ease: CINEMA_EASE } },
                    }}
                    className="mt-3 flex flex-wrap items-center gap-2"
                  >
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#9A9EAE]">
                      {t("detail.whereToWatch")} :
                    </span>
                    <StreamingPillsInline links={active.streamingLinks} max={3} />
                  </motion.div>
                )}

                {/* Optional Creator Tagline for Featured "Sélection Shiori" */}
                {featuredHero &&
                  active.id === featuredHero.mediaId &&
                  featuredHero.customTagline && (
                    <motion.p
                      variants={{
                        hidden: { opacity: 0, transform: from("translateY(12px)") },
                        visible: {
                          opacity: 1,
                          transform: "translateY(0px)",
                          transition: { duration: 0.45, ease: CINEMA_EASE },
                        },
                      }}
                      className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F0B95B]/12 border border-[#F0B95B]/35 text-xs sm:text-sm font-medium text-[#FDE68A] max-w-2xl"
                    >
                      <Star className="w-3.5 h-3.5 fill-current text-[#F0B95B] shrink-0" />
                      <span>{featuredHero.customTagline}</span>
                    </motion.p>
                  )}

                {/* Synopsis (auto-translated in chosen content language) */}
                <motion.div
                  variants={{
                    hidden: { opacity: 0, transform: from("translateY(14px)") },
                    visible: { opacity: 1, transform: "translateY(0px)", transition: { duration: 0.48, ease: CINEMA_EASE } },
                  }}
                  className="mt-4"
                >
                  <TranslatedSynopsis
                    mediaId={active.id}
                    description={active.description}
                    variant="hero"
                  />
                </motion.div>

                {/* Actions */}
                <motion.div
                  variants={{
                    hidden: { opacity: 0, transform: from("translateY(16px)") },
                    visible: { opacity: 1, transform: "translateY(0px)", transition: { duration: 0.5, ease: CINEMA_EASE } },
                  }}
                  className="mt-6 sm:mt-7 flex flex-wrap items-center gap-2.5 sm:gap-3"
                >
                  <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.96 }}>
                    <Link
                      href={`/media/${active.id}`}
                      className="inline-flex items-center gap-2 h-10 sm:h-11 px-4 sm:px-6 rounded-full bg-accent hover:bg-accent-hover text-accent-fg text-xs sm:text-sm font-semibold shadow-[0_12px_34px_rgb(var(--shiori-accent-rgb)/0.45)] transition-colors"
                    >
                      <Info className="w-4 h-4" />
                      <span>{t("home.heroViewSheet")}</span>
                    </Link>
                  </motion.div>

                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => openQuickEdit(active)}
                    className={cn(
                      "inline-flex items-center gap-2 h-10 sm:h-11 px-4 sm:px-5 rounded-full backdrop-blur-md lg:backdrop-blur-none border text-xs sm:text-sm font-medium transition-all cursor-pointer",
                      entry
                        ? "bg-emerald-500/18 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/28"
                        : "bg-white/[0.08] hover:bg-white/[0.15] border-white/[0.14] text-white"
                    )}
                  >
                    {entry ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-400" />
                        <span>
                          {tStatus(entry.status, entry.type)}
                          {entry.progress > 0 ? ` · ${entry.progress}` : ""}
                        </span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4" />
                        <span>{t("home.heroAddToList")}</span>
                      </>
                    )}
                  </motion.button>

                  {active.trailer && (
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.03 }}
                      whileTap={{ scale: 0.96 }}
                      onClick={() => openTrailer(active.trailer!.id, title)}
                      className="inline-flex items-center gap-2 h-10 sm:h-11 px-4 sm:px-5 rounded-full bg-black/45 hover:bg-black/70 backdrop-blur-md lg:backdrop-blur-none border border-white/[0.14] text-xs sm:text-sm font-medium text-[#E9E8E3] transition-all cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current text-[#F0B95B]" />
                      <span>{t("detail.watchTrailer")}</span>
                    </motion.button>
                  )}
                </motion.div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Right Slide Selector Thumbnails + Live Auto-Advance Progress */}
          <div className="lg:col-span-4 min-w-0 flex flex-col items-start lg:items-end justify-end gap-3">
            <div
              data-hero-thumbs="1"
              className="flex items-center gap-2 overflow-x-auto touch-rail no-scrollbar max-w-full pb-1"
            >
              {slides.map((slide, idx) => {
                const isSelected = idx === index;
                return (
                  <motion.button
                    key={slide.id}
                    type="button"
                    whileHover={{ y: -3, scale: isSelected ? 1.06 : 1.04 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => setIndex(idx)}
                    aria-label={getDisplayTitle(slide)}
                    className={cn(
                      "relative group rounded-lg overflow-hidden transition-all duration-300 cursor-pointer border shrink-0",
                      isSelected
                        ? "w-14 h-20 lg:w-[72px] lg:h-[104px] border-accent shadow-[0_0_24px_rgb(var(--shiori-accent-rgb)/0.5)]"
                        : "w-11 h-16 lg:w-[58px] lg:h-[84px] border-white/[0.14] opacity-55 hover:opacity-95"
                    )}
                  >
                    <img
                      src={slide.coverImage.large}
                      loading="lazy"
                      alt={getDisplayTitle(slide)}
                      className="w-full h-full object-cover"
                    />
                    {isSelected && (
                      <div className="absolute bottom-0 inset-x-0 h-[3px] bg-black/60">
                        <motion.div
                          key={`${active.id}-${paused ? "p" : "r"}`}
                          // A full transform string runs on the compositor; scaleX kept the page busy all the time
                          initial={{ transform: "scaleX(0)" }}
                          animate={{ transform: `scaleX(${paused ? 0.35 : 1})` }}
                          transition={{
                            duration: paused ? 0.2 : SLIDE_DURATION_MS / 1000,
                            ease: "linear",
                          }}
                          style={{ transformOrigin: "left center" }}
                          className="h-full w-full bg-gradient-to-r from-accent to-[#F0B95B]"
                        />
                      </div>
                    )}
                  </motion.button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <p className="text-[11px] font-mono text-[#7F8499] hidden sm:block truncate max-w-[240px]">
                0{index + 1} / 0{slides.length} · {title}
              </p>
              {slides.length > 1 && (
                <div className="flex items-center gap-1">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onClick={prevSlide}
                    aria-label="Diapositive précédente"
                    className="w-7 h-7 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.1] flex items-center justify-center text-[#D2D5E0] hover:text-white cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onClick={nextSlide}
                    aria-label="Diapositive suivante"
                    className="w-7 h-7 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.1] flex items-center justify-center text-[#D2D5E0] hover:text-white cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </motion.button>
                </div>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  );
}
