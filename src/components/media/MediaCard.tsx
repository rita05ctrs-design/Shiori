"use client";

import React from "react";
import Link from "next/link";
import { Star, Plus, Check, Edit3 } from "lucide-react";
import { useShiori } from "@/context/ShioriContext";
import { useTranslation } from "@/hooks/useTranslation";
import { usePosterTilt } from "@/hooks/usePosterTilt";
import { useLongPress } from "@/hooks/useLongPress";
import { StreamingIconsStrip } from "@/components/media/WhereToWatchSection";
import { resolveRealtimeEpisodeStatus } from "@/lib/library-utils";
import {
  getContentWarningToneClasses,
  resolveContentWarning,
} from "@/lib/content-warnings";
import {
  cn,
  formatScore,
  getDisplayTitle,
  STATUS_CONFIG,
} from "@/lib/utils";
import type { MediaItem } from "@/types/media";

interface MediaCardProps {
  media: MediaItem;
  rank?: number;
  className?: string;
}

export const MediaCard = React.memo(function MediaCard({
  media,
  rank,
  className,
}: MediaCardProps) {
  const { getEntry, openQuickEdit, openContextMenu } = useShiori();
  const { t, tr, tStatus, tFormat, tGenre } = useTranslation();
  const { tiltRef, tiltHandlers } = usePosterTilt<HTMLDivElement>();
  const { isPressing, longPressHandlers } = useLongPress({
    onLongPress: (pt) => openContextMenu(media, pt),
  });
  const entry = getEntry(media.id);
  const title = getDisplayTitle(media);
  const statusCfg = entry ? STATUS_CONFIG[entry.status] : null;
  const contentWarning = resolveContentWarning(media);
  const warningTone = contentWarning
    ? getContentWarningToneClasses(contentWarning.level)
    : null;
  const warningTooltip = contentWarning
    ? `${tr(contentWarning.labelKey)} — ${tr(contentWarning.detailKey)}${
        contentWarning.nudityRank !== null
          ? ` (${tr("Intensité nudité AniList : {pct}%", { pct: contentWarning.nudityRank })})`
          : ""
      }`
    : undefined;
  const epStatus = resolveRealtimeEpisodeStatus({
    type: media.type,
    episodes: media.episodes,
    status: media.status,
    nextAiringEpisode: media.nextAiringEpisode,
  });
  const isLiveAiringAnime =
    media.type === "ANIME" &&
    epStatus.isReleasing &&
    epStatus.currentAiredEpisode !== null;
  const showTotalCount =
    media.type === "ANIME" &&
    !isLiveAiringAnime &&
    epStatus.totalEpisodes !== null &&
    !(media.format === "MOVIE" && epStatus.totalEpisodes === 1);
  const formatTooltip = isLiveAiringAnime
    ? epStatus.totalEpisodes
      ? tr("Actuellement à l'ép. {aired} · Se termine à {total} ép.", {
          aired: epStatus.currentAiredEpisode ?? 0,
          total: epStatus.totalEpisodes,
        })
      : tr("Actuellement à l'ép. {aired} (en diffusion)", {
          aired: epStatus.currentAiredEpisode ?? 0,
        })
    : undefined;

  return (
    /* Non-moving outer hit-area wrapper eliminates hover edge jitter while preserving native 120fps horizontal touch swiping */
    <div
      data-pressing={isPressing ? "true" : undefined}
      {...longPressHandlers}
      className={cn("shiori-touch-card group relative flex flex-col", className)}
    >
      {/* Zero-repaint 120fps 3D Magnetic Tilt + Cursor Spotlight Poster Container */}
      <div
        ref={tiltRef}
        {...tiltHandlers}
        className="shiori-poster-shell relative z-0 aspect-[2/3] w-full rounded-xl bg-[#121520] border border-white/[0.09] shadow-[0_8px_18px_rgba(0,0,0,0.4)]"
      >
        {/* Lightweight cursor-following ambient aura (0 shadow-blur rasterization at rest!) */}
        <span
          aria-hidden="true"
          className="shiori-poster-glow pointer-events-none absolute -inset-2 rounded-2xl z-0"
        />

        {/* Clipped artwork & cinema overlays */}
        <div className="relative z-[1] w-full h-full rounded-[11px] overflow-hidden bg-[#121520]">
          <Link
            href={`/media/${media.id}`}
            draggable={false}
            className="block w-full h-full select-none"
          >
            <img
              src={media.coverImage.large || media.coverImage.extraLarge}
              alt={title}
              loading="lazy"
              decoding="async"
              draggable={false}
              className="shiori-poster-img w-full h-full object-cover pointer-events-none select-none"
            />
            {/* Cinematic bottom vignette */}
            <div className="shiori-poster-vignette absolute inset-0 z-[1] bg-gradient-to-t from-obsidian/94 via-obsidian/10 to-black/22 pointer-events-none" />
            {/* Cursor-tracking specular light glare */}
            <span
              aria-hidden="true"
              className="shiori-poster-glare pointer-events-none absolute inset-0 z-[2] rounded-[11px]"
            />
            {/* Pure GPU diagonal glass specular sheen sweep on hover */}
            <span
              aria-hidden="true"
              className="shiori-poster-sheen pointer-events-none absolute inset-0 z-[2] bg-gradient-to-r from-transparent via-white/[0.18] to-transparent"
            />
            {/* Crisp luminous inner highlight rim */}
            <span
              aria-hidden="true"
              className="shiori-poster-rim pointer-events-none absolute inset-0 z-[3] rounded-[11px]"
            />
          </Link>

          {/* Top Left: Rank, Tracked Status & Content Warning Pill */}
          <div className="absolute top-2 left-2 sm:top-2.5 sm:left-2.5 z-10 flex flex-col items-start gap-1 max-w-[68%]">
            <div className="flex items-center gap-1 sm:gap-1.5 pointer-events-none max-w-full">
              {rank !== undefined && (
                <span className="px-1.5 sm:px-2 py-0.5 rounded-md bg-[#090B12]/90 border border-white/15 font-mono text-[10px] sm:text-[11px] font-semibold text-white shrink-0">
                  #{String(rank).padStart(2, "0")}
                </span>
              )}
              {entry && statusCfg && (
                <span
                  className={cn(
                    "px-1.5 sm:px-2 py-0.5 rounded-md bg-[#090B12]/90 border text-[9.5px] sm:text-[10px] font-semibold flex items-center gap-1 truncate",
                    statusCfg.border,
                    statusCfg.color
                  )}
                >
                  <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", statusCfg.dot)} />
                  <span className="truncate">
                    {entry.progress > 0
                      ? `${entry.type === "MANGA" ? t("common.chShort") : t("common.epShort")} ${entry.progress}`
                      : tStatus(entry.status, entry.type)}
                  </span>
                </span>
              )}
            </div>
            {contentWarning && warningTone && (
              <span
                title={warningTooltip}
                className={cn(
                  "px-1.5 py-[2px] rounded-md border text-[9px] sm:text-[9.5px] font-bold uppercase tracking-wider leading-tight pointer-events-auto cursor-help",
                  warningTone.cardBadge
                )}
              >
                {tr(contentWarning.badgeKey)}
              </span>
            )}
          </div>

          {/* Top Right: Objective Community Score Pill */}
          {media.averageScore && (
            <div
              title={
                media.scoreSource === "MAL" && media.malScore
                  ? `MyAnimeList : ${media.malScore.toFixed(2)}/10${media.anilistScore ? ` · AniList : ${formatScore(media.anilistScore)}/10` : ""}`
                  : `AniList : ${formatScore(media.averageScore)}/10`
              }
              className="shiori-poster-score absolute top-2 right-2 sm:top-2.5 sm:right-2.5 z-10 px-1.5 sm:px-2 py-0.5 rounded-md bg-[#090B12]/90 border border-white/12 flex items-center gap-1 pointer-events-none"
            >
              <Star className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-[#F0B95B] fill-[#F0B95B]" />
              <span className="font-mono text-[10px] sm:text-[11px] font-semibold text-[#F4F3EE]">
                {formatScore(media.averageScore)}
              </span>
            </div>
          )}

          {/* Quick Action Button */}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              openQuickEdit(media);
            }}
            title={entry ? tr("Modifier dans ma bibliothèque") : tr("Ajouter à ma bibliothèque")}
            className={cn(
              "absolute bottom-2.5 right-2.5 z-10 w-8 h-8 rounded-full flex items-center justify-center border transition-[transform,opacity,background-color,border-color] duration-280 ease-[cubic-bezier(0.34,1.56,0.64,1)] cursor-pointer active:scale-90",
              entry
                ? "bg-[#0B1E18]/92 border-emerald-400/50 text-emerald-300 opacity-95 hover:bg-emerald-500/35 hover:scale-110"
                : "bg-[#090B12]/92 border-white/22 text-white opacity-95 sm:opacity-0 sm:translate-y-2.5 sm:scale-85 sm:group-hover:opacity-100 sm:group-hover:translate-y-0 sm:group-hover:scale-100 hover:bg-accent hover:border-accent hover:scale-110"
            )}
          >
            {entry ? <Edit3 className="w-3.5 h-3.5" /> : <Plus className="w-4 h-4" />}
          </button>

          {/* Bottom Left Format + Live/Final Episode Badge */}
          <div className="absolute bottom-2.5 left-2.5 z-10 pointer-events-none max-w-[calc(100%-3rem)]">
            <span
              title={formatTooltip}
              className="shiori-poster-format inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#090B12]/90 text-[#D2D5E0] border border-white/[0.1] max-w-full truncate"
            >
              {isLiveAiringAnime && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#F0B95B] shrink-0" />
              )}
              <span className="truncate">
                {tFormat(media.format)}
                {isLiveAiringAnime
                  ? ` · ${t("common.epShort")} ${epStatus.currentAiredEpisode}${epStatus.totalEpisodes ? `/${epStatus.totalEpisodes}` : "+"}`
                  : showTotalCount
                    ? ` · ${epStatus.totalEpisodes} ${t("common.epShort")}`
                    : ""}
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* Metadata below poster */}
      <Link
        href={`/media/${media.id}`}
        draggable={false}
        className="mt-2.5 block min-w-0 select-none"
      >
        <h3 className="shiori-poster-title text-[13.5px] font-semibold text-[#F2F1EC] group-hover:text-accent-hover line-clamp-1 leading-snug">
          {title}
        </h3>
        <div className="mt-1 flex items-center gap-1.5 text-[11.5px] text-[#7E8397] min-w-0">
          {media.seasonYear && <span className="font-mono shrink-0">{media.seasonYear}</span>}
          {media.seasonYear && media.genres[0] && <span className="shrink-0">·</span>}
          {media.genres[0] && <span className="truncate">{tGenre(media.genres[0])}</span>}
          <div className="ml-auto flex items-center gap-1 shrink-0">
            <StreamingIconsStrip links={media.streamingLinks} max={2} />
            {entry && <Check className="w-3 h-3 text-emerald-400 shrink-0" />}
          </div>
        </div>
      </Link>
    </div>
  );
});
