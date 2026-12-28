"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { catalogueFetch } from "@/lib/catalogue/fetch";
import Link from "next/link";
import {
  Sparkles,
  RefreshCw,
  Star,
  Plus,
  Check,
  Tv,
  BookOpen,
  Heart,
  ChevronLeft,
  ChevronRight,
  Bot,
} from "lucide-react";
import { useShiori } from "@/context/ShioriContext";
import { useTranslation } from "@/hooks/useTranslation";
import { ContentWarningBadge } from "@/components/media/ContentWarningBadge";
import { RevealSection } from "@/components/motion/MotionPrimitives";
import { PosterTiltSurface } from "@/components/motion/PosterTiltSurface";
import { MediaLongPressBox } from "@/components/media/MediaLongPressBox";
import { useDragScroll } from "@/hooks/useDragScroll";
import { rememberOpened } from "@/lib/opened-media";
import { cn, formatScore, getDisplayTitle } from "@/lib/utils";
import type { PersonalizedRecommendation } from "@/types/media";

export function PersonalizedRecommendationsSection() {
  const { library, hydrated, getEntry, quickAdd } = useShiori();
  const { tr, tGenre } = useTranslation();
  const [items, setItems] = useState<PersonalizedRecommendation[]>([]);
  const [analyzedGenres, setAnalyzedGenres] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [offset, setOffset] = useState(0);

  const {
    setRef: scrollRef,
    trackThumbRef,
    isDragging,
    canScrollLeft,
    canScrollRight,
    scrollByAmount,
    dragHandlers,
  } = useDragScroll<HTMLDivElement>();

  // Build stable fingerprint of user's highest-rated / favorite anime & manga
  const topSeeds = useMemo(() => {
    return [...library]
      .sort((a, b) => {
        const sA = (a.score ?? 7.5) + (a.isFavorite ? 2 : 0);
        const sB = (b.score ?? 7.5) + (b.isFavorite ? 2 : 0);
        return sB - sA;
      })
      .slice(0, 20)
      .map((e) => ({
        id: e.mediaId,
        title: e.title,
        type: e.type,
        score: e.score,
        isFavorite: e.isFavorite,
        genres: e.genres,
      }));
  }, [library]);

  const excludeIds = useMemo(() => library.map((e) => e.mediaId), [library]);
  const seedsFingerprint = useMemo(
    () => topSeeds.slice(0, 6).map((s) => `${s.id}:${s.score ?? ""}`).join("|"),
    [topSeeds]
  );

  const loadRecommendations = useCallback(
    async (nextOffset: number) => {
      setLoading(true);
      try {
        const res = await catalogueFetch("/api/anilist/recommendations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            topMedia: topSeeds,
            excludeIds,
            offset: nextOffset,
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data?.recommendations)) {
          setItems(data.recommendations.slice(0, 10));
        }
        if (Array.isArray(data?.analyzedGenres)) {
          setAnalyzedGenres(data.analyzedGenres);
        }
      } catch {
        // keep previous recommendations if transient error
      } finally {
        setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [seedsFingerprint, excludeIds.length]
  );

  useEffect(() => {
    if (!hydrated) return;
    void loadRecommendations(offset);
  }, [hydrated, offset, loadRecommendations]);

  return (
    <RevealSection className="relative">
      {/* Header matching MediaRail editorial design */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-accent mb-1 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{tr("Sélection sur mesure")}</span>
          </p>
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#F4F3EE]">
            {tr("Recommandés pour toi")}
          </h2>
          {analyzedGenres.length > 0 ? (
            <p className="text-xs sm:text-sm text-[#868B9F] mt-0.5">
              {tr("D'après les genres de ta liste : {genres}", {
                genres: analyzedGenres.map((g) => tGenre(g)).join(" · "),
              })}
            </p>
          ) : (
            <p className="text-xs sm:text-sm text-[#868B9F] mt-0.5">
              {tr("D'après les titres de ta liste")}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href="/pour-toi"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-accent hover:bg-accent-hover text-xs font-semibold text-accent-fg transition-colors"
          >
            <Heart className="w-3.5 h-3.5 fill-current" />
            <span>{tr("Faits pour toi")}</span>
          </Link>
          <Link
            href="/assistant"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-accent/14 hover:bg-accent/25 border border-accent/35 text-xs font-semibold text-accent-soft hover:text-white transition-colors"
          >
            <Bot className="w-3.5 h-3.5" />
            <span>Shiori AI</span>
          </Link>

          <button
            type="button"
            disabled={loading}
            onClick={() => setOffset((n) => n + 1)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.045] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-[#CFD3E2] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={cn("w-3.5 h-3.5 text-kinpaku", loading && "animate-spin")} />
            <span className="hidden sm:inline">{tr("Rafraîchir")}</span>
          </button>

          <button
            type="button"
            disabled={!canScrollLeft}
            onClick={() => scrollByAmount(-1)}
            aria-label="Défiler vers la gauche"
            className="w-8 h-8 rounded-full bg-white/[0.045] hover:bg-white/[0.12] active:scale-90 disabled:opacity-30 border border-white/[0.08] flex items-center justify-center text-[#C2C6D4] hover:text-white transition-all cursor-pointer disabled:cursor-default"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!canScrollRight}
            onClick={() => scrollByAmount(1)}
            aria-label="Défiler vers la droite"
            className="w-8 h-8 rounded-full bg-white/[0.045] hover:bg-white/[0.12] active:scale-90 disabled:opacity-30 border border-white/[0.08] flex items-center justify-center text-[#C2C6D4] hover:text-white transition-all cursor-pointer disabled:cursor-default"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Horizontal 2:3 Poster Carousel matching MediaRail */}
      {loading && items.length === 0 ? (
        <div className="flex gap-4 sm:gap-5 overflow-hidden py-1">
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={i}
              className="w-[152px] sm:w-[176px] lg:w-[188px] shrink-0 animate-pulse space-y-2.5"
            >
              <div className="aspect-[2/3] rounded-xl bg-white/[0.05] border border-white/[0.06]" />
              <div className="h-3 bg-white/[0.08] rounded w-4/5" />
              <div className="h-2.5 bg-white/[0.05] rounded w-3/5" />
            </div>
          ))}
        </div>
      ) : (
        <div className="relative group/rail">
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute left-0 top-0 bottom-5 w-14 z-10 bg-gradient-to-r from-obsidian to-transparent transition-opacity duration-300",
              canScrollLeft ? "opacity-90" : "opacity-0"
            )}
          />
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute right-0 top-0 bottom-5 w-14 z-10 bg-gradient-to-l from-obsidian to-transparent transition-opacity duration-300",
              canScrollRight ? "opacity-90" : "opacity-0"
            )}
          />

          <div
            ref={scrollRef}
            {...dragHandlers}
            className="flex gap-3.5 sm:gap-5 overflow-x-auto overflow-y-hidden touch-rail no-scrollbar py-5 -my-4 -mx-1 px-1 select-none [transform:translateZ(0)] cursor-grab"
          >
            {items.map((rec) => {
              const m = rec.media;
              const title = getDisplayTitle(m);
              const entry = getEntry(m.id);

              return (
                <MediaLongPressBox
                  key={m.id}
                  media={m}
                  className="shiori-rail-slot w-[148px] sm:w-[176px] lg:w-[188px] shrink-0 group flex flex-col"
                >
                  {/* 2:3 Vertical Poster — 120fps 3D Magnetic Tilt + Cursor Spotlight */}
                  <PosterTiltSurface className="shiori-poster-shell relative z-0 aspect-[2/3] rounded-xl border border-white/[0.08] bg-[#121521] shadow-[0_8px_18px_rgba(0,0,0,0.4)]">
                    <span
                      aria-hidden="true"
                      className="shiori-poster-glow pointer-events-none absolute -inset-2 rounded-2xl z-0"
                    />
                    <Link
                      href={`/media/${m.id}`}
                      onClick={() => rememberOpened(m)}
                      draggable={false}
                      className="relative z-[1] block w-full h-full rounded-[11px] overflow-hidden bg-[#121521] select-none"
                    >
                      <img
                        src={m.coverImage.large || m.coverImage.extraLarge}
                        alt={title}
                        loading="lazy"
                        decoding="async"
                        draggable={false}
                        className="shiori-poster-img w-full h-full object-cover pointer-events-none select-none"
                      />
                      <div className="shiori-poster-vignette absolute inset-0 z-[1] bg-gradient-to-t from-obsidian via-obsidian/20 to-transparent pointer-events-none" />
                      <span
                        aria-hidden="true"
                        className="shiori-poster-glare pointer-events-none absolute inset-0 z-[2] rounded-[11px]"
                      />
                      <span
                        aria-hidden="true"
                        className="shiori-poster-sheen pointer-events-none absolute inset-0 z-[2] bg-gradient-to-r from-transparent via-white/[0.18] to-transparent"
                      />
                      <span
                        aria-hidden="true"
                        className="shiori-poster-rim pointer-events-none absolute inset-0 z-[3] rounded-[11px]"
                      />

                      {/* Type Pill */}
                      <span className="shiori-poster-format absolute top-2 left-2 z-10 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-obsidian/88 border border-white/12 text-[9.5px] font-mono uppercase text-[#D8DBE6]">
                        {m.type === "MANGA" ? (
                          <BookOpen className="w-2.5 h-2.5 text-violet-400" />
                        ) : (
                          <Tv className="w-2.5 h-2.5 text-sky-400" />
                        )}
                        {m.type === "MANGA" ? "Manga" : "Anime"}
                      </span>

                      <ContentWarningBadge media={m} className="absolute top-8 left-2 z-10" />

                      {/* Score Pill */}
                      {m.averageScore && (
                        <span className="shiori-poster-score absolute top-2 right-2 z-10 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-obsidian/88 border border-white/12 font-mono text-[10.5px] font-bold text-kinpaku">
                          <Star className="w-2.5 h-2.5 fill-current" />
                          {formatScore(m.averageScore)}
                        </span>
                      )}

                      {/* Quick Add Overlay Button */}
                      <div className="absolute bottom-2 right-2 z-10">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (!entry) quickAdd(m, "PLAN_TO_WATCH");
                          }}
                          title={entry ? tr("Déjà dans ta liste") : tr("Ajouter en À voir")}
                          className={cn(
                            "w-8 h-8 rounded-full flex items-center justify-center border transition-[transform,opacity,background-color,border-color] duration-280 ease-[cubic-bezier(0.34,1.56,0.64,1)] cursor-pointer shadow-lg active:scale-90",
                            entry
                              ? "bg-emerald-500 border-emerald-400 text-[#07080C]"
                              : "bg-obsidian/92 hover:bg-accent border-white/22 hover:border-accent text-white hover:text-accent-fg hover:scale-110 sm:opacity-0 sm:translate-y-2 sm:scale-85 sm:group-hover:opacity-100 sm:group-hover:translate-y-0 sm:group-hover:scale-100"
                          )}
                        >
                          {entry ? (
                            <Check className="w-4 h-4 stroke-[3]" />
                          ) : (
                            <Plus className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </Link>
                  </PosterTiltSurface>

                  {/* Title & Compact Reason Tag */}
                  <div className="pt-2.5 space-y-1.5">
                    <Link
                      href={`/media/${m.id}`}
                      onClick={() => rememberOpened(m)}
                      draggable={false}
                      className="shiori-poster-title block text-[13px] font-semibold text-[#F4F3EE] group-hover:text-accent-hover line-clamp-1 leading-snug"
                    >
                      {title}
                    </Link>

                    <div
                      className={cn(
                        "px-2 py-0.5 rounded-md border text-[10.5px] leading-snug inline-flex items-center gap-1 max-w-full",
                        rec.reasonKind === "similar"
                          ? "bg-accent/12 border-accent/30 text-accent-soft"
                          : "bg-kinpaku/12 border-kinpaku/30 text-[#F7D794]"
                      )}
                    >
                      {rec.reasonKind === "similar" ? (
                        <Heart className="w-2.5 h-2.5 shrink-0 fill-current" />
                      ) : (
                        <Sparkles className="w-2.5 h-2.5 shrink-0" />
                      )}
                      <span className="truncate">
                        {rec.reason.startsWith("Parce que tu aimes ")
                          ? tr("Parce que tu aimes {topic}", {
                              topic: tGenre(rec.reason.slice("Parce que tu aimes ".length)),
                            })
                          : rec.reason.startsWith("Similaire à ")
                            ? tr("Similaire à {title}", {
                                title: rec.reason.slice("Similaire à ".length),
                              })
                            : rec.reason}
                      </span>
                    </div>
                  </div>
                </MediaLongPressBox>
              );
            })}
          </div>

          {/* Sleek Hairline Glide Track */}
          <div className="mt-1 h-[2px] w-full rounded-full bg-white/[0.05] overflow-hidden">
            <div
              ref={trackThumbRef}
              style={{ width: "28%", transform: "translate3d(0%, 0, 0)" }}
              className={cn(
                "h-full rounded-full transition-colors duration-200 will-change-transform",
                isDragging
                  ? "bg-gradient-to-r from-accent to-[#F0B95B]"
                  : "bg-white/25 group-hover/rail:bg-accent/75"
              )}
            />
          </div>
        </div>
      )}
    </RevealSection>
  );
}
