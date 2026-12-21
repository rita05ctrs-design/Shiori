"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Plus,
  Radio,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Tv,
} from "lucide-react";
import { useShiori } from "@/context/ShioriContext";
import { useTranslation } from "@/hooks/useTranslation";
import { formatShortAiringCountdown } from "@/hooks/useWatchingAiring";
import { MediaLongPressBox } from "@/components/media/MediaLongPressBox";
import {
  buildWeeklyLibraryRows,
  getMondayFirstDayIndex,
  groupWeeklyLibraryByDay,
  isWeeklyTrackedEntry,
} from "@/lib/weekly-library";
import { cn } from "@/lib/utils";
import type { WatchingAiringItem } from "@/app/api/anilist/watching-airing/route";

type WeeklyStatusFilter = "all" | "unwatched" | "watched" | "upcoming";

interface LibraryWeeklyTabProps {
  airingMap: Map<number, WatchingAiringItem>;
  loading: boolean;
  onSwitchToAnimeTab: () => void;
}

/**
 * Generates localized Monday-first weekday labels (short & full) using Intl
 * so all 7 Shiori languages render crisp native weekday names.
 */
function buildLocalizedWeekdays(locale: string): { short: string; long: string }[] {
  // 2026-01-05 is a Monday (UTC noon avoids timezone date shifts)
  const baseMondayUtc = Date.UTC(2026, 0, 5, 12, 0, 0);
  const shortFmt = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  const longFmt = new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" });

  return Array.from({ length: 7 }, (_, i) => {
    const dt = new Date(baseMondayUtc + i * 86400 * 1000);
    const rawShort = shortFmt.format(dt).replace(/\.$/, "");
    const rawLong = longFmt.format(dt);
    return {
      short: rawShort.charAt(0).toUpperCase() + rawShort.slice(1),
      long: rawLong.charAt(0).toUpperCase() + rawLong.slice(1),
    };
  });
}

function formatLocalTime(unixSec: number | null, locale: string): string | null {
  if (!unixSec) return null;
  try {
    return new Date(unixSec * 1000).toLocaleTimeString(locale, {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return null;
  }
}

export function LibraryWeeklyTab({
  airingMap,
  loading,
  onSwitchToAnimeTab,
}: LibraryWeeklyTabProps) {
  const { library, hydrated, incrementProgress, openQuickEdit, setCommandOpen } = useShiori();
  const { t, tr, locale } = useTranslation();

  const [statusFilter, setStatusFilter] = useState<WeeklyStatusFilter>("all");
  const [selectedDay, setSelectedDay] = useState<number | "ALL">("ALL");
  const [search, setSearch] = useState("");

  const todayIndex = useMemo(() => getMondayFirstDayIndex(new Date()), []);
  const weekdays = useMemo(() => buildLocalizedWeekdays(locale), [locale]);

  const weeklyRows = useMemo(
    () => buildWeeklyLibraryRows(library, airingMap),
    [library, airingMap]
  );

  const watchingNonAiringCount = useMemo(() => {
    const airingIds = new Set(weeklyRows.map((r) => r.entry.mediaId));
    return library.filter(
      (e) => e.type === "ANIME" && e.status === "WATCHING" && !airingIds.has(e.mediaId)
    ).length;
  }, [library, weeklyRows]);

  const counts = useMemo(() => {
    let unwatched = 0;
    let watched = 0;
    let upcoming = 0;
    let totalBehindEpisodes = 0;
    const byDay = [0, 0, 0, 0, 0, 0, 0];
    const unwatchedByDay = [0, 0, 0, 0, 0, 0, 0];

    for (const row of weeklyRows) {
      if (row.isUnwatched) {
        unwatched++;
        totalBehindEpisodes += row.metrics.behindCount;
      } else if (row.isCaughtUp) {
        watched++;
      } else if (row.isUpcomingOnly) {
        upcoming++;
      }
      if (row.dayIndex !== null && row.dayIndex >= 0 && row.dayIndex < 7) {
        byDay[row.dayIndex]++;
        if (row.isUnwatched) unwatchedByDay[row.dayIndex]++;
      }
    }

    return {
      all: weeklyRows.length,
      unwatched,
      watched,
      upcoming,
      totalBehindEpisodes,
      byDay,
      unwatchedByDay,
    };
  }, [weeklyRows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return weeklyRows.filter((row) => {
      if (statusFilter === "unwatched" && !row.isUnwatched) return false;
      if (statusFilter === "watched" && !row.isCaughtUp) return false;
      if (statusFilter === "upcoming" && !row.isUpcomingOnly && !row.metrics.nextEpisode) {
        return false;
      }
      if (selectedDay !== "ALL" && row.dayIndex !== selectedDay) return false;
      if (q && !row.entry.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [weeklyRows, statusFilter, selectedDay, search]);

  const dayBuckets = useMemo(
    () => groupWeeklyLibraryByDay(filteredRows, todayIndex),
    [filteredRows, todayIndex]
  );

  const hasAnyWatchingAnime = useMemo(
    () => library.some((e) => isWeeklyTrackedEntry(e)),
    [library]
  );

  const unitShort = t("common.epShort");

  return (
    <div className="space-y-5">
      {/* Compact Weekly Overview Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#121522]/96 via-[#0C0E16]/98 to-[#080A11] border border-white/[0.09] p-4 sm:p-5 shadow-[0_24px_70px_-28px_rgba(0,0,0,0.85)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#F0B95B]/45 to-transparent"
        />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#F0B95B]/22 via-accent/18 to-transparent border border-[#F0B95B]/40 flex items-center justify-center text-[#F0B95B] shrink-0">
              <CalendarDays className="w-4.5 h-4.5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold tracking-tight text-[#F6F5F0]">
                  {tr("Animés de la semaine")}
                </h2>
                {counts.all > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-white/[0.07] border border-white/[0.1] font-mono text-[11px] font-semibold text-[#C8CCE0]">
                    {tr("{n} animés cette semaine", { n: counts.all })}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#8A8FA4] mt-0.5">
                {tr("Cochez en 1 clic les épisodes diffusés que vous avez vus ou pas cette semaine.")}
              </p>

              {/* Quick Live Counters */}
              {counts.all > 0 && (
                <div className="flex flex-wrap items-center gap-2 mt-2.5">
                  {counts.totalBehindEpisodes > 0 ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-accent/20 to-[#F0B95B]/20 border border-[#F0B95B]/45 text-[11px] font-semibold text-[#FDE68A]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#F0B95B] animate-pulse" />
                      <span>{tr("{n} à voir", { n: counts.totalBehindEpisodes })}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-[11px] font-semibold text-emerald-300">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{tr("Tout est à jour cette semaine !")}</span>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.09] text-[11px] font-mono text-[#C8CCE0]">
                    <Check className="w-3 h-3 text-emerald-400" />
                    <span>{tr("{n} vus", { n: counts.watched })}</span>
                  </span>
                </div>
              )}
            </div>
          </div>

          <Link
            href="/episodes"
            className="self-start md:self-center inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-semibold text-[#E2E4EE] hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <span>{tr("Toutes les sorties")}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Status Pills + Day-of-Week Bar */}
      {counts.all > 0 && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {(
                [
                  { id: "all", label: t("common.all"), count: counts.all },
                  { id: "unwatched", label: tr("À voir"), count: counts.unwatched },
                  { id: "watched", label: tr("Vus"), count: counts.watched },
                  { id: "upcoming", label: tr("À venir"), count: counts.upcoming },
                ] as const
              )
                .filter((pill) => pill.id !== "upcoming" || pill.count > 0)
                .map((pill) => {
                  const active = statusFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setStatusFilter(pill.id)}
                      className={cn(
                        "inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap shrink-0 transition-all cursor-pointer",
                        active
                          ? pill.id === "unwatched"
                            ? "bg-[#F0B95B] text-[#090A0F] border-[#F0B95B] shadow-[0_6px_18px_rgba(240,185,91,0.3)]"
                            : pill.id === "watched"
                              ? "bg-emerald-500 text-[#06110B] border-emerald-400"
                              : "bg-accent text-accent-fg border-accent shadow-accent"
                          : "bg-surface border-white/[0.08] text-[#B8BCCB] hover:text-white hover:border-white/[0.18]"
                      )}
                    >
                      <span>{pill.label}</span>
                      <span
                        className={cn(
                          "font-mono text-[10.5px] px-1.5 py-0.2 rounded-full",
                          active ? "bg-black/20" : "bg-white/[0.06] text-[#8E93A6]"
                        )}
                      >
                        {pill.count}
                      </span>
                    </button>
                  );
                })}
            </div>

            {counts.all > 4 && (
              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-[#74798E] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={tr("Chercher dans la semaine...")}
                  className="w-full h-9 pl-9 pr-3 rounded-xl bg-surface border border-white/[0.08] text-xs text-white placeholder:text-[#656A7E] focus:outline-none focus:border-accent/60"
                />
              </div>
            )}
          </div>

          {/* 7-Day Selector Pill Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto touch-rail no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedDay("ALL")}
              className={cn(
                "px-3 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 transition-all cursor-pointer",
                selectedDay === "ALL"
                  ? "bg-white text-[#0A0C12] border-white"
                  : "bg-surface border-white/[0.08] text-[#A8ACBC] hover:text-white"
              )}
            >
              {tr("Toute la semaine")}
            </button>

            {weekdays.map((day, idx) => {
              const active = selectedDay === idx;
              const dayCount = counts.byDay[idx];
              const dayUnwatched = counts.unwatchedByDay[idx];
              const isToday = idx === todayIndex;

              return (
                <button
                  key={day.short}
                  type="button"
                  onClick={() => setSelectedDay(active ? "ALL" : idx)}
                  className={cn(
                    "relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 transition-all cursor-pointer",
                    active
                      ? "bg-accent text-accent-fg border-accent shadow-accent"
                      : isToday
                        ? "bg-accent/14 border-accent/45 text-white hover:bg-accent/22"
                        : dayCount > 0
                          ? "bg-surface border-white/[0.09] text-[#D8DBE6] hover:text-white hover:border-white/[0.2]"
                          : "bg-surface/50 border-white/[0.05] text-[#666B7F] hover:text-[#9A9EAE]"
                  )}
                >
                  <span>{day.short}</span>
                  {dayCount > 0 && (
                    <span
                      className={cn(
                        "font-mono text-[10px] px-1.5 rounded-full",
                        active
                          ? "bg-black/22 text-white"
                          : dayUnwatched > 0
                            ? "bg-[#F0B95B]/20 text-[#FDE68A]"
                            : "bg-white/[0.08] text-[#B4B8C8]"
                      )}
                    >
                      {dayCount}
                    </span>
                  )}
                  {isToday && !active && (
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-accent shrink-0"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {(!hydrated || (loading && counts.all === 0 && hasAnyWatchingAnime)) ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-32 rounded-2xl card-surface border border-white/[0.07] animate-pulse p-4 flex gap-3.5"
            >
              <div className="w-[70px] h-full rounded-xl bg-white/[0.06]" />
              <div className="flex-1 space-y-2.5 py-1">
                <div className="h-3.5 w-32 rounded bg-white/[0.07]" />
                <div className="h-4 w-48 rounded bg-white/[0.08]" />
                <div className="h-2 w-full rounded bg-white/[0.05]" />
              </div>
            </div>
          ))}
        </div>
      ) : counts.all === 0 ? (
        /* Empty State: No currently airing anime in library yet */
        <div className="rounded-3xl card-surface border border-white/[0.08] py-14 px-6 text-center space-y-3.5">
          <div className="w-12 h-12 rounded-2xl bg-accent/14 border border-accent/30 flex items-center justify-center text-accent-soft mx-auto">
            <Sparkles className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-white">
            {tr("Aucun animé en diffusion cette semaine")}
          </h3>
          <p className="text-sm text-[#8E93A6] max-w-md mx-auto leading-relaxed">
            {tr(
              "Ajoutez un animé en cours de diffusion dans « En cours » pour le suivre ici jour par jour."
            )}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <Link
              href="/episodes"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-accent hover:bg-accent-hover text-accent-fg text-xs font-semibold transition-colors"
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>{tr("Voir les sorties de la saison")}</span>
            </Link>
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white/[0.07] hover:bg-white/[0.13] border border-white/[0.12] text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{tr("Ajouter un animé")}</span>
            </button>
          </div>
        </div>
      ) : dayBuckets.length === 0 ? (
        /* Filtered Empty State */
        <div className="rounded-2xl card-surface py-12 px-6 text-center space-y-3">
          <CalendarDays className="w-7 h-7 text-[#5A6075] mx-auto" />
          <h3 className="text-sm font-semibold text-white">
            {tr("Aucun animé pour ce filtre")}
          </h3>
          <button
            type="button"
            onClick={() => {
              setStatusFilter("all");
              setSelectedDay("ALL");
              setSearch("");
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{tr("Afficher toute la semaine")}</span>
          </button>
        </div>
      ) : (
        /* Weekly Day Buckets */
        <div className="space-y-6">
          {dayBuckets.map((bucket) => {
            const dayName =
              bucket.dayIndex >= 0 && bucket.dayIndex < 7
                ? weekdays[bucket.dayIndex].long
                : tr("Jour non défini");
            const headerLabel = bucket.isToday
              ? `${tr("Aujourd'hui")} · ${dayName}`
              : dayName;

            return (
              <section key={bucket.dayIndex} className="space-y-3">
                <div className="flex items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "w-2 h-2 rounded-full",
                        bucket.unwatchedCount > 0
                          ? "bg-[#F0B95B]"
                          : bucket.isToday
                            ? "bg-accent"
                            : "bg-emerald-400"
                      )}
                    />
                    <h3 className="text-sm font-bold text-[#F4F3EE] tracking-tight">
                      {headerLabel}
                    </h3>
                    <span className="text-[11px] font-mono text-[#8A8FA4] px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.08]">
                      {tr("{watched}/{total} vus", {
                        watched: bucket.watchedCount,
                        total: bucket.rows.length,
                      })}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                  {bucket.rows.map((row) => {
                    const { entry, metrics } = row;
                    const totalKnown = metrics.totalKnown ?? entry.totalUnits;
                    const watchedBarPct = metrics.watchedPct;
                    const airedBarPct = metrics.airedPct;
                    const timeStr = formatLocalTime(row.referenceAiringAt, locale);
                    const nextCountdown = formatShortAiringCountdown(metrics.timeUntilNextSec);
                    const nextUnitNumber = entry.progress + 1;
                    const atCap = Boolean(totalKnown && entry.progress >= totalKnown);

                    return (
                      <MediaLongPressBox
                        key={entry.mediaId}
                        media={entry}
                        className="group h-full"
                      >
                        <div
                          className={cn(
                            "relative h-full rounded-2xl overflow-hidden bg-[#0E111B]/95 border transition-[border-color,box-shadow] flex flex-col justify-between shadow-[0_14px_34px_-16px_rgba(0,0,0,0.85)]",
                            row.isUnwatched
                              ? "border-[#F0B95B]/35 hover:border-[#F0B95B]/60"
                              : row.isCaughtUp
                                ? "border-emerald-400/22 hover:border-emerald-400/45"
                                : "border-white/[0.09] hover:border-white/[0.2]"
                          )}
                        >
                          {/* Subtle Ambient Art Glow */}
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 overflow-hidden"
                          >
                            <img
                              src={entry.bannerImage || entry.coverImage}
                              alt=""
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover opacity-[0.14] blur-xl scale-125"
                            />
                            <div className="absolute inset-0 bg-gradient-to-r from-[#0B0D15]/95 via-[#0B0D15]/90 to-[#0B0D15]/96" />
                          </div>

                          <div className="relative z-10 p-3.5 flex gap-3.5 items-stretch">
                            <Link
                              href={`/media/${entry.mediaId}`}
                              className="relative shrink-0 w-[72px] h-[104px] rounded-xl overflow-hidden border border-white/[0.14] shadow-lg bg-[#141724]"
                            >
                              <img
                                src={entry.coverImage}
                                alt={entry.title}
                                loading="lazy"
                                decoding="async"
                                className="w-full h-full object-cover group-hover:scale-[1.06] transition-transform duration-500 ease-out"
                              />
                            </Link>

                            <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-1.5">
                                  {row.isUnwatched ? (
                                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-gradient-to-r from-accent/24 to-[#F0B95B]/22 border border-[#F0B95B]/50 text-[10.5px] font-semibold text-[#FDE68A] truncate">
                                      <Radio className="w-2.5 h-2.5 text-[#F0B95B] shrink-0 animate-pulse" />
                                      <span className="truncate">
                                        {totalKnown
                                          ? tr("Ép. {aired}/{total} sorti · +{behind}", {
                                              aired: metrics.latestAiredEpisode,
                                              total: totalKnown,
                                              behind: metrics.behindCount,
                                            })
                                          : tr("Ép. {aired} sorti · +{behind}", {
                                              aired: metrics.latestAiredEpisode,
                                              behind: metrics.behindCount,
                                            })}
                                      </span>
                                    </span>
                                  ) : row.isCaughtUp ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-[10.5px] font-semibold text-emerald-300 truncate">
                                      <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
                                      <span className="truncate">
                                        {totalKnown
                                          ? tr("À jour · Ép. {aired}/{total}", {
                                              aired: metrics.latestAiredEpisode,
                                              total: totalKnown,
                                            })
                                          : tr("À jour · Ép. {aired}", {
                                              aired: metrics.latestAiredEpisode,
                                            })}
                                      </span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/35 text-[10.5px] font-semibold text-sky-300 truncate">
                                      <Clock className="w-2.5 h-2.5 shrink-0" />
                                      <span>
                                        {tr("Ép. {n} bientôt", {
                                          n: metrics.nextEpisode ?? 1,
                                        })}
                                      </span>
                                    </span>
                                  )}

                                  {timeStr && (
                                    <span className="text-[10.5px] font-mono text-[#8C91A6] shrink-0">
                                      {timeStr}
                                    </span>
                                  )}
                                </div>

                                <Link
                                  href={`/media/${entry.mediaId}`}
                                  className="block text-sm font-bold text-[#F6F5F0] hover:text-accent-soft transition-colors line-clamp-2 leading-snug"
                                >
                                  {entry.title}
                                </Link>
                              </div>

                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2 text-[11.5px] font-mono">
                                  <span className="text-[#C5C9D8] truncate">
                                    {unitShort}{" "}
                                    <strong className="text-white font-bold">
                                      {entry.progress}
                                    </strong>
                                    {metrics.latestAiredEpisode > 0 ? (
                                      <>
                                        <span className="text-[#F0B95B]/90">
                                          /{metrics.latestAiredEpisode}
                                        </span>
                                        {totalKnown &&
                                          totalKnown > metrics.latestAiredEpisode && (
                                            <span className="ml-1 text-[10px] text-[#7E8398]">
                                              ({tr("fin à {n} ép.", { n: totalKnown })})
                                            </span>
                                          )}
                                      </>
                                    ) : totalKnown ? (
                                      <span className="text-[#7E8398]"> / {totalKnown}</span>
                                    ) : (
                                      <span className="text-[#7E8398]"> / ?</span>
                                    )}
                                  </span>

                                  {nextCountdown && metrics.nextEpisode && (
                                    <span className="inline-flex items-center gap-1 text-[10px] text-[#8A8FA4] shrink-0">
                                      <Clock className="w-2.5 h-2.5 text-[#F0B95B]/80" />
                                      <span>
                                        {unitShort} {metrics.nextEpisode} · {nextCountdown}
                                      </span>
                                    </span>
                                  )}
                                </div>

                                <div className="relative h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                                  {airedBarPct !== null && airedBarPct > watchedBarPct && (
                                    <div
                                      style={{ width: `${airedBarPct}%` }}
                                      className="absolute inset-y-0 left-0 rounded-full bg-[#F0B95B]/35 transition-all duration-300"
                                    />
                                  )}
                                  <div
                                    style={{ width: `${watchedBarPct}%` }}
                                    className="relative z-10 h-full rounded-full bg-gradient-to-r from-accent via-accent-hover to-[#F0B95B] transition-all duration-300"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* 1-Click Watched / Unwatched Action Footer */}
                          <div className="relative z-10 px-3.5 pb-3 pt-0.5 flex items-center gap-2">
                            {row.isUnwatched ? (
                              <>
                                <button
                                  type="button"
                                  disabled={atCap}
                                  onClick={() => incrementProgress(entry.mediaId, 1)}
                                  title={tr("Marquer comme vu")}
                                  className="flex-1 h-9 px-3 rounded-xl bg-gradient-to-r from-accent to-accent-deep hover:brightness-110 disabled:opacity-40 text-xs font-semibold text-accent-fg shadow-[0_8px_22px_-8px_rgba(229,72,77,0.75)] inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98]"
                                >
                                  <Check className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">
                                    {tr("Vu · Ép. {n}", { n: nextUnitNumber })}
                                  </span>
                                </button>
                                {entry.progress > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => incrementProgress(entry.mediaId, -1)}
                                    title={tr("Marquer comme non vu")}
                                    aria-label={tr("Marquer comme non vu")}
                                    className="h-9 px-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.09] text-xs font-mono text-[#B2B6C6] hover:text-white transition-colors cursor-pointer"
                                  >
                                    -1
                                  </button>
                                )}
                              </>
                            ) : row.isCaughtUp ? (
                              <>
                                <div className="flex-1 h-9 px-3 rounded-xl bg-emerald-500/14 border border-emerald-400/35 text-xs font-semibold text-emerald-300 inline-flex items-center justify-center gap-1.5">
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>{tr("Vu ✓")}</span>
                                </div>
                                {entry.progress > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => incrementProgress(entry.mediaId, -1)}
                                    title={tr("Marquer comme non vu")}
                                    className="h-9 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.09] text-xs font-medium text-[#C5C9D8] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    {tr("Pas vu")}
                                  </button>
                                )}
                              </>
                            ) : (
                              <div className="flex-1 h-9 px-3 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs font-medium text-[#9A9EAE] inline-flex items-center justify-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                                <span>
                                  {nextCountdown
                                    ? `${unitShort} ${metrics.nextEpisode ?? 1} · ${nextCountdown}`
                                    : tr("Ép. {n} bientôt", { n: metrics.nextEpisode ?? 1 })}
                                </span>
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={() => openQuickEdit(entry)}
                              aria-label={tr("Éditer & collections")}
                              title={tr("Éditer & collections")}
                              className="w-9 h-9 rounded-xl bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.09] flex items-center justify-center text-[#B2B6C6] hover:text-white transition-colors cursor-pointer shrink-0"
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </MediaLongPressBox>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Subtle footer note when finished-broadcast WATCHING anime live in the Animés tab */}
      {watchingNonAiringCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl bg-white/[0.03] border border-white/[0.07] px-4 py-3 text-xs text-[#9A9EAE]">
          <span className="inline-flex items-center gap-2">
            <Tv className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>
              {tr("{n} autre(s) animé(s) déjà terminé(s) sont dans l'onglet Animés.", {
                n: watchingNonAiringCount,
              })}
            </span>
          </span>
          <button
            type="button"
            onClick={onSwitchToAnimeTab}
            className="text-xs font-semibold text-accent-soft hover:text-white transition-colors cursor-pointer"
          >
            {tr("Voir dans Animés")} →
          </button>
        </div>
      )}
    </div>
  );
}
