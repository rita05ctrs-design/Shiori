"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MoreHorizontal,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { useShiori } from "@/context/ShioriContext";
import { useTranslation } from "@/hooks/useTranslation";
import { MediaLongPressBox } from "@/components/media/MediaLongPressBox";
import { isWeeklyTrackedEntry } from "@/lib/weekly-library";
import {
  buildMondayToSundayWeek,
  formatAuthenticEpisodeLabel,
  formatCompactAirTime,
  formatDateKeyInTimezone,
} from "@/lib/calendar-utils";
import {
  clearSessionState,
  FILTER_STORAGE_KEYS,
  readSessionState,
  syncUrlSearchParams,
  writeSessionState,
  type PersistedCalendarState,
} from "@/lib/filter-persistence";
import { cn, getDisplayTitle } from "@/lib/utils";
import type { AiringScheduleItem } from "@/types/media";

interface CalendarClientProps {
  initialSchedule: AiringScheduleItem[];
  initialMondayKey: string;
  renderedAtMs: number;
}

const MIN_WEEK_OFFSET = -4;
const MAX_WEEK_OFFSET = 4;

function getFormatPillLabel(format: string | null | undefined, filmLabel: string): string {
  if (format === "MOVIE") return filmLabel.toUpperCase();
  if (format === "ONA") return "ONA";
  if (format === "OVA") return "OVA";
  if (format === "SPECIAL") return "SPECIAL";
  return "ANIME";
}

function ReleaseBannerImage({
  bannerImage,
  coverImage,
  alt,
}: {
  bannerImage: string | null;
  coverImage: string;
  alt: string;
}) {
  const [useCoverFallback, setUseCoverFallback] = useState(!bannerImage);
  const src = !useCoverFallback && bannerImage ? bannerImage : coverImage;

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => {
        if (!useCoverFallback) setUseCoverFallback(true);
      }}
      className={cn(
        "w-full h-full object-cover transition-transform duration-500 group-hover:scale-105",
        useCoverFallback && "object-[center_22%]"
      )}
    />
  );
}

export function CalendarClient({
  initialSchedule,
  initialMondayKey,
  renderedAtMs,
}: CalendarClientProps) {
  const { getEntry, upsertEntry, openQuickEdit } = useShiori();
  const { t, tr, lang, locale } = useTranslation();

  const [localTimeZone, setLocalTimeZone] = useState<string>("UTC");
  const [nowMs, setNowMs] = useState<number>(renderedAtMs);
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [search, setSearch] = useState<string>("");
  const [onlyMyList, setOnlyMyList] = useState<boolean>(false);
  const [filtersReady, setFiltersReady] = useState<boolean>(false);

  const [scheduleByMonday, setScheduleByMonday] = useState<
    Record<string, AiringScheduleItem[]>
  >(() => ({
    [initialMondayKey]: initialSchedule,
  }));
  const [loadingMondayKey, setLoadingMondayKey] = useState<string | null>(null);
  const [failedMondayKey, setFailedMondayKey] = useState<string | null>(null);
  const fetchedKeysRef = useRef<Set<string>>(new Set([initialMondayKey]));

  // Hydrate browser timezone & live clock after mount so SSR and client never diverge
  useEffect(() => {
    let tz = "UTC";
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch {
      tz = "UTC";
    }
    setLocalTimeZone(tz);
    setNowMs(Date.now());

    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Restore simple URL/session filters
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const saved = readSessionState<PersistedCalendarState>(FILTER_STORAGE_KEYS.calendar);
    const hasUrl = Array.from(params.keys()).length > 0;

    const mylist = hasUrl ? params.get("mylist") === "1" : Boolean(saved?.onlyMyList);
    if (mylist) setOnlyMyList(true);

    const q = hasUrl ? (params.get("q") ?? "") : (saved?.search ?? "");
    if (q) setSearch(q);

    const rawOffset = hasUrl ? Number(params.get("week") ?? "0") : (saved?.weekOffset ?? 0);
    if (Number.isFinite(rawOffset) && rawOffset !== 0) {
      setWeekOffset(Math.max(MIN_WEEK_OFFSET, Math.min(MAX_WEEK_OFFSET, Math.trunc(rawOffset))));
    }

    setFiltersReady(true);
  }, []);

  // Persist filters cleanly to URL & sessionStorage
  useEffect(() => {
    if (!filtersReady) return;
    const params = new URLSearchParams();
    if (onlyMyList) params.set("mylist", "1");
    if (search.trim()) params.set("q", search.trim());
    if (weekOffset !== 0) params.set("week", String(weekOffset));

    const qs = syncUrlSearchParams("/calendar", params);
    if (qs) {
      writeSessionState<PersistedCalendarState>(FILTER_STORAGE_KEYS.calendar, {
        onlyMyList,
        search,
        weekOffset,
      });
    } else {
      clearSessionState(FILTER_STORAGE_KEYS.calendar);
    }
  }, [filtersReady, onlyMyList, search, weekOffset]);

  const week = useMemo(
    () =>
      buildMondayToSundayWeek({
        anchorDate: new Date(nowMs),
        weekOffset,
        timeZone: localTimeZone,
        locale,
      }),
    [nowMs, weekOffset, localTimeZone, locale]
  );

  // Selected day for mobile (< lg) view: defaults to Today in current week, or Monday in other weeks
  const [selectedMobileDayKey, setSelectedMobileDayKey] = useState<string>(
    () => week.days.find((d) => d.isToday)?.dateKey ?? week.days[0].dateKey
  );

  useEffect(() => {
    const todayInWeek = week.days.find((d) => d.isToday);
    setSelectedMobileDayKey(todayInWeek ? todayInWeek.dateKey : week.days[0].dateKey);
  }, [week.mondayKey, week.days]);

  const loadWeekSchedule = useCallback(async (mondayKey: string, signal?: AbortSignal) => {
    setLoadingMondayKey(mondayKey);
    setFailedMondayKey(null);
    try {
      const res = await fetch(
        `/api/anilist?action=schedule&monday=${encodeURIComponent(mondayKey)}`,
        { signal }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { items?: AiringScheduleItem[] };
      const items = Array.isArray(json.items) ? json.items : [];
      fetchedKeysRef.current.add(mondayKey);
      setScheduleByMonday((prev) => ({ ...prev, [mondayKey]: items }));
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") return;
      setFailedMondayKey(mondayKey);
    } finally {
      setLoadingMondayKey((cur) => (cur === mondayKey ? null : cur));
    }
  }, []);

  // Automatically fetch authentic AniList schedule when switching weeks or when local Monday != UTC Monday
  useEffect(() => {
    if (fetchedKeysRef.current.has(week.mondayKey)) return;
    const controller = new AbortController();
    void loadWeekSchedule(week.mondayKey, controller.signal);
    return () => controller.abort();
  }, [week.mondayKey, loadWeekSchedule]);

  const activeSchedule = useMemo(
    () => scheduleByMonday[week.mondayKey] ?? [],
    [scheduleByMonday, week.mondayKey]
  );
  const isLoadingWeek = loadingMondayKey === week.mondayKey;
  const hasFetchError = failedMondayKey === week.mondayKey;

  // Strictly WATCHING anime only for "Ma liste" (never DROPPED or PLAN_TO_WATCH)
  const isWatchingEntry = useCallback(
    (mediaId: number) => isWeeklyTrackedEntry(getEntry(mediaId)),
    [getEntry]
  );

  const normalizedQuery = search.trim().toLowerCase();

  const { byDay, totalVisible, trackedInWeekCount } = useMemo(() => {
    const map: Record<string, AiringScheduleItem[]> = {};
    for (const d of week.days) map[d.dateKey] = [];

    let visible = 0;
    let tracked = 0;

    for (const slot of activeSchedule) {
      const dateKey = formatDateKeyInTimezone(
        new Date(slot.airingAt * 1000),
        localTimeZone
      );
      if (!map[dateKey]) continue;

      const isTracked = isWatchingEntry(slot.media.id);
      if (isTracked) tracked += 1;
      if (onlyMyList && !isTracked) continue;

      if (normalizedQuery) {
        const display = getDisplayTitle(slot.media).toLowerCase();
        const romaji = (slot.media.title.romaji ?? "").toLowerCase();
        const english = (slot.media.title.english ?? "").toLowerCase();
        const native = (slot.media.title.native ?? "").toLowerCase();
        if (
          !display.includes(normalizedQuery) &&
          !romaji.includes(normalizedQuery) &&
          !english.includes(normalizedQuery) &&
          !native.includes(normalizedQuery)
        ) {
          continue;
        }
      }

      map[dateKey].push(slot);
      visible += 1;
    }

    for (const k of Object.keys(map)) {
      map[k].sort((a, b) => a.airingAt - b.airingAt);
    }

    return { byDay: map, totalVisible: visible, trackedInWeekCount: tracked };
  }, [activeSchedule, week.days, localTimeZone, isWatchingEntry, onlyMyList, normalizedQuery]);

  const activeMobileDay =
    week.days.find((d) => d.dateKey === selectedMobileDayKey) ?? week.days[0];
  const activeMobileItems = byDay[activeMobileDay.dateKey] ?? [];

  const renderReleaseCard = (slot: AiringScheduleItem) => {
    const title = getDisplayTitle(slot.media);
    const entry = getEntry(slot.media.id);
    const isWatching = isWeeklyTrackedEntry(entry);
    const isPast = slot.airingAt * 1000 <= nowMs;
    const isWatched = Boolean(entry && entry.progress >= slot.episode);
    const formatPill = getFormatPillLabel(slot.media.format, tr("Film"));
    const airTime = formatCompactAirTime(slot.airingAt, localTimeZone, lang);
    const episodeLabel = formatAuthenticEpisodeLabel(
      [slot.media.title.english, slot.media.title.romaji, slot.media.title.native],
      slot.episode,
      {
        seasonLabel: tr("Saison"),
        episodeLabel: tr("Épisode"),
        epShortLabel: t("common.epShort"),
      }
    );

    const handleToggleWatched = (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (isWatched) {
        upsertEntry(slot.media, {
          status: "WATCHING",
          progress: Math.max(0, slot.episode - 1),
        });
      } else {
        const total = slot.media.episodes;
        upsertEntry(slot.media, {
          status: total && slot.episode >= total ? "COMPLETED" : "WATCHING",
          progress: slot.episode,
        });
      }
    };

    return (
      <MediaLongPressBox
        key={`${slot.media.id}-${slot.episode}`}
        media={slot.media}
        className={cn(
          "group relative rounded-xl overflow-hidden bg-[#10131F] border transition-all duration-200 flex flex-col isolate [transform:translateZ(0)]",
          isWatching
            ? "border-accent/55 shadow-[0_6px_18px_rgb(var(--shiori-accent-rgb)/0.16)] hover:border-accent"
            : "border-white/[0.08] hover:border-white/[0.22] hover:bg-[#141826]"
        )}
      >
        {/* Landscape Banner Thumbnail */}
        <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0A0D15]">
          <Link href={`/media/${slot.media.id}`} className="block w-full h-full">
            <ReleaseBannerImage
              bannerImage={slot.media.bannerImage}
              coverImage={slot.media.coverImage.extraLarge || slot.media.coverImage.large}
              alt={title}
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/75 pointer-events-none" />
          </Link>

          {/* Top-Left Compact Badges (ANIME + SORTI / À VENIR / VU) */}
          <div className="absolute top-1.5 left-1.5 flex items-center gap-1 max-w-[calc(100%-34px)] pointer-events-none">
            <span className="px-1.5 py-[2px] rounded bg-[#0C0F1A]/85 backdrop-blur-sm border border-white/15 text-[8.5px] font-bold uppercase tracking-wider text-[#DCE1F0] leading-tight shrink-0">
              {formatPill}
            </span>
            {isWatched ? (
              <span className="px-1.5 py-[2px] rounded bg-emerald-500 text-[#04140B] text-[8.5px] font-extrabold uppercase tracking-wider leading-tight shrink-0">
                {tr("Vu")} ✓
              </span>
            ) : isPast ? (
              <span className="px-1.5 py-[2px] rounded bg-emerald-500/90 text-[#04140B] text-[8.5px] font-extrabold uppercase tracking-wider leading-tight shrink-0">
                {tr("Sorti")}
              </span>
            ) : (
              <span className="px-1.5 py-[2px] rounded bg-amber-400/92 text-[#1A1002] text-[8.5px] font-extrabold uppercase tracking-wider leading-tight shrink-0">
                {tr("À venir")}
              </span>
            )}
          </div>

          {/* Top-Right Compact Action: 1-Click Watched Toggle (for aired tracked) or Quick Menu (...) */}
          {isWatching && isPast ? (
            <button
              type="button"
              onClick={handleToggleWatched}
              aria-label={isWatched ? tr("Marquer non vu") : tr("Marquer comme vu")}
              title={isWatched ? tr("Marquer non vu") : tr("Marquer comme vu")}
              className={cn(
                "absolute top-1.5 right-1.5 z-10 w-6 h-6 rounded-md flex items-center justify-center transition-all cursor-pointer",
                isWatched
                  ? "bg-emerald-500 text-[#04140B] shadow-[0_2px_10px_rgba(16,185,129,0.45)] hover:bg-emerald-400"
                  : "bg-[#0C0F1A]/85 backdrop-blur-sm border border-white/18 text-white/85 hover:bg-emerald-500 hover:border-emerald-400 hover:text-[#04140B]"
              )}
            >
              <Check className="w-3.5 h-3.5 stroke-[2.8]" />
            </button>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                openQuickEdit(slot.media);
              }}
              aria-label={tr("Options de suivi")}
              title={tr("Options de suivi")}
              className="absolute top-1.5 right-1.5 z-10 w-6 h-6 rounded-md bg-[#0C0F1A]/85 backdrop-blur-sm border border-white/15 text-white/80 hover:text-white hover:bg-[#171C2E] flex items-center justify-center transition-colors cursor-pointer"
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Subtle "Suivi" accent indicator on tracked upcoming episodes */}
          {isWatching && !isPast && (
            <span className="absolute bottom-1.5 left-1.5 px-1.5 py-[1px] rounded bg-accent/90 text-accent-fg text-[8.5px] font-bold uppercase tracking-wider pointer-events-none">
              {tr("Suivi")}
            </span>
          )}
        </div>

        {/* Clean Title + Episode & Exact Local Time Footer */}
        <Link
          href={`/media/${slot.media.id}`}
          className="px-2.5 py-2 flex flex-col justify-between gap-1.5 flex-1"
        >
          <p className="text-[11px] xl:text-[11.5px] font-bold uppercase tracking-[0.015em] leading-[1.3] text-[#F1F3F9] group-hover:text-white line-clamp-2 min-h-[2.6em]">
            {title}
          </p>

          <div className="flex items-center justify-between gap-1.5 pt-0.5">
            <span className="text-[10.5px] font-semibold text-accent-soft truncate">
              {episodeLabel}
            </span>
            <span
              suppressHydrationWarning
              className="text-[11px] font-mono font-bold text-white/95 shrink-0 tabular-nums"
            >
              {airTime}
            </span>
          </div>
        </Link>
      </MediaLongPressBox>
    );
  };

  return (
    <div className="pt-[calc(4.75rem+env(safe-area-inset-top))] sm:pt-22 pb-28 md:pb-14 max-w-[1620px] mx-auto px-3 sm:px-5 lg:px-6 space-y-5">
      {/* Compact, Clean Top Control Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Left: Search input (matches clean planning search bar) */}
        <div className="flex items-center gap-2.5 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#747B92] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr("Rechercher...")}
              aria-label={tr("Rechercher un anime dans le planning")}
              className="w-full h-10 pl-9 pr-8 rounded-xl bg-surface/90 border border-white/[0.1] text-sm text-white placeholder:text-[#697086] focus:outline-none focus:border-accent transition-colors"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label={tr("Effacer")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7C8299] hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Right: Simple Scope Toggle + Week Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          {/* All vs My List (strictly WATCHING) */}
          <div className="inline-flex items-center p-1 rounded-xl bg-surface/90 border border-white/[0.09]">
            <button
              type="button"
              onClick={() => setOnlyMyList(false)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap",
                !onlyMyList
                  ? "bg-accent text-accent-fg shadow-accent"
                  : "text-[#9AA0B5] hover:text-white"
              )}
            >
              {tr("Toutes les sorties")}
            </button>
            <button
              type="button"
              onClick={() => setOnlyMyList(true)}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap",
                onlyMyList
                  ? "bg-accent text-accent-fg shadow-accent"
                  : "text-[#9AA0B5] hover:text-white"
              )}
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>
                {t("nav.myList")} ({trackedInWeekCount})
              </span>
            </button>
          </div>

          {/* Week Switcher (< Cette semaine >) */}
          <div className="inline-flex items-center gap-0.5 p-1 rounded-xl bg-surface/90 border border-white/[0.09]">
            <button
              type="button"
              disabled={weekOffset <= MIN_WEEK_OFFSET || isLoadingWeek}
              onClick={() => setWeekOffset((w) => Math.max(MIN_WEEK_OFFSET, w - 1))}
              aria-label={tr("Semaine précédente")}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#B4BACD] hover:text-white hover:bg-white/[0.08] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setWeekOffset(0)}
              title={tr("Revenir à cette semaine")}
              className={cn(
                "px-2.5 h-8 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5",
                weekOffset === 0
                  ? "text-white"
                  : "text-accent-soft hover:bg-white/[0.06]"
              )}
            >
              {isLoadingWeek && <Loader2 className="w-3 h-3 animate-spin" />}
              <span>
                {weekOffset === 0
                  ? tr("Cette semaine")
                  : `${week.days[0].shortDate} – ${week.days[6].shortDate}`}
              </span>
            </button>
            <button
              type="button"
              disabled={weekOffset >= MAX_WEEK_OFFSET || isLoadingWeek}
              onClick={() => setWeekOffset((w) => Math.min(MAX_WEEK_OFFSET, w + 1))}
              aria-label={tr("Semaine suivante")}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#B4BACD] hover:text-white hover:bg-white/[0.08] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Subtle authentic source caption */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7F869C] px-0.5">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          <span>
            {tr("Sorties officielles AniList")} ·{" "}
            <span className="font-mono text-[#A6ACC2]">{localTimeZone}</span>
          </span>
        </span>
        <span className="font-mono text-[#8B91A7]">
          {week.days[0].shortDate} – {week.days[6].shortDate} · {totalVisible}{" "}
          {t("common.epShort")}
        </span>
      </div>

      {/* Fetch Error Banner (never shows fabricated data) */}
      {hasFetchError && !isLoadingWeek && (
        <div className="rounded-2xl card-surface border border-rose-500/30 p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-white">
            {tr("Impossible de charger le planning AniList pour cette semaine.")}
          </p>
          <button
            type="button"
            onClick={() => void loadWeekSchedule(week.mondayKey)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-accent-fg text-xs font-semibold cursor-pointer hover:opacity-90 transition-opacity"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{tr("Réessayer")}</span>
          </button>
        </div>
      )}

      {/* ==================================================================== */}
      {/* DESKTOP VIEW (>= lg): 7-Column Monday -> Sunday Weekly Board         */}
      {/* ==================================================================== */}
      {!hasFetchError && (
        <div className="hidden lg:block overflow-x-auto no-scrollbar pb-2">
          <div className="grid grid-cols-7 gap-2.5 xl:gap-3 min-w-[1080px] items-start">
            {week.days.map((day) => {
              const items = byDay[day.dateKey] ?? [];
              return (
                <section
                  key={day.dateKey}
                  aria-label={`${day.weekdayUpper} ${day.shortDate}`}
                  className={cn(
                    "rounded-2xl flex flex-col transition-colors",
                    day.isToday
                      ? "bg-gradient-to-b from-accent/[0.11] via-accent/[0.035] to-transparent border border-accent/35 shadow-[0_0_28px_rgb(var(--shiori-accent-rgb)/0.12)] px-2 pb-3 pt-2.5"
                      : "px-1 pb-3 pt-2.5"
                  )}
                >
                  {/* Day Column Header: LUNDI + Divider + 07/12 */}
                  <div className="text-center px-1">
                    <h2
                      className={cn(
                        "text-[13px] xl:text-[14px] font-extrabold tracking-[0.07em] uppercase truncate",
                        day.isToday ? "text-white" : "text-[#E6E9F4]"
                      )}
                    >
                      {day.weekdayUpper}
                    </h2>
                    <div
                      className={cn(
                        "h-[2px] w-full my-1.5 rounded-full",
                        day.isToday ? "bg-accent" : "bg-white/[0.14]"
                      )}
                    />
                    <p
                      className={cn(
                        "text-[12px] font-mono font-semibold tabular-nums",
                        day.isToday ? "text-white" : "text-[#9CA2B8]"
                      )}
                    >
                      {day.shortDate}
                    </p>
                  </div>

                  {/* Cards Stack */}
                  <div className="mt-3 flex flex-col gap-2.5">
                    {isLoadingWeek ? (
                      Array.from({ length: 4 }).map((_, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl overflow-hidden bg-[#10131F] border border-white/[0.06] animate-pulse"
                        >
                          <div className="aspect-[16/10] bg-white/[0.05]" />
                          <div className="p-2.5 space-y-2">
                            <div className="h-3 w-4/5 rounded bg-white/[0.07]" />
                            <div className="flex justify-between">
                              <div className="h-2.5 w-16 rounded bg-white/[0.05]" />
                              <div className="h-2.5 w-10 rounded bg-white/[0.06]" />
                            </div>
                          </div>
                        </div>
                      ))
                    ) : items.length === 0 ? (
                      <p className="py-10 text-center text-[11px] text-[#5D6378]">
                        {tr("Aucune sortie")}
                      </p>
                    ) : (
                      items.map((slot) => renderReleaseCard(slot))
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MOBILE & TABLET VIEW (< lg): 7-Day Selector + 2-Col Clean Grid       */}
      {/* ==================================================================== */}
      {!hasFetchError && (
        <div className="lg:hidden space-y-4">
          {/* 7-Day Pill Strip (Lun 07/12 .. Dim 13/12) */}
          <div className="flex gap-1.5 overflow-x-auto touch-rail no-scrollbar pb-1 sm:grid sm:grid-cols-7 sm:overflow-visible">
            {week.days.map((day) => {
              const isSelected = activeMobileDay.dateKey === day.dateKey;
              const count = (byDay[day.dateKey] ?? []).length;
              return (
                <button
                  key={day.dateKey}
                  type="button"
                  onClick={() => setSelectedMobileDayKey(day.dateKey)}
                  className={cn(
                    "relative min-w-[68px] shrink-0 sm:min-w-0 rounded-xl px-2 py-2 border text-center transition-all cursor-pointer",
                    isSelected
                      ? "bg-accent/18 border-accent text-white shadow-[0_6px_18px_rgb(var(--shiori-accent-rgb)/0.22)]"
                      : day.isToday
                        ? "bg-surface border-accent/40 text-white"
                        : "bg-surface/80 border-white/[0.08] text-[#A2A8BE]"
                  )}
                >
                  <div className="flex items-center justify-center gap-1">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider">
                      {day.weekdayShort}
                    </span>
                    {day.isToday && (
                      <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" />
                    )}
                  </div>
                  <p className="text-[10.5px] font-mono opacity-80 mt-0.5 tabular-nums">
                    {day.shortDate}
                  </p>
                  <span
                    className={cn(
                      "inline-block mt-1 px-1.5 py-[1px] rounded-full font-mono text-[9.5px] font-bold",
                      isSelected
                        ? "bg-accent text-accent-fg"
                        : "bg-white/[0.07] text-[#B8BED3]"
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active Day Heading */}
          <div className="flex items-center justify-between px-0.5">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-extrabold uppercase tracking-[0.07em] text-white">
                {activeMobileDay.weekdayUpper}
              </h2>
              <span className="text-xs font-mono text-[#9CA2B8]">
                {activeMobileDay.shortDate}
              </span>
              {activeMobileDay.isToday && (
                <span className="px-2 py-0.5 rounded-full bg-accent/20 border border-accent/40 text-[10px] font-bold uppercase text-accent-soft">
                  {tr("Aujourd'hui")}
                </span>
              )}
            </div>
            <span className="text-xs font-mono text-[#8B91A7]">
              {activeMobileItems.length} {t("common.epShort")}
            </span>
          </div>

          {/* Mobile 2-Col / Tablet 3-Col Release Cards Grid */}
          {isLoadingWeek ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="rounded-xl overflow-hidden bg-[#10131F] border border-white/[0.06] animate-pulse"
                >
                  <div className="aspect-[16/10] bg-white/[0.05]" />
                  <div className="p-2.5 space-y-2">
                    <div className="h-3 w-4/5 rounded bg-white/[0.07]" />
                    <div className="flex justify-between">
                      <div className="h-2.5 w-16 rounded bg-white/[0.05]" />
                      <div className="h-2.5 w-10 rounded bg-white/[0.06]" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : activeMobileItems.length === 0 ? (
            <div className="rounded-2xl card-surface py-12 px-5 text-center space-y-2.5">
              <Sparkles className="w-6 h-6 text-[#5B6178] mx-auto" />
              <p className="text-sm font-semibold text-white">
                {tr("Aucune sortie")}
              </p>
              {onlyMyList && (
                <button
                  type="button"
                  onClick={() => setOnlyMyList(false)}
                  className="mt-1 px-4 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white cursor-pointer"
                >
                  {tr("Afficher toutes les sorties")}
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
              {activeMobileItems.map((slot) => renderReleaseCard(slot))}
            </div>
          )}
        </div>
      )}

      {/* Empty state if active filter hides every day on Desktop */}
      {!hasFetchError && !isLoadingWeek && totalVisible === 0 && (
        <div className="hidden lg:block rounded-2xl card-surface py-10 px-6 text-center space-y-3">
          <Sparkles className="w-6 h-6 text-[#5B6178] mx-auto" />
          <p className="text-sm font-semibold text-white">
            {tr("Aucune sortie trouvée pour ce filtre.")}
          </p>
          <div className="flex items-center justify-center gap-2">
            {onlyMyList && (
              <button
                type="button"
                onClick={() => setOnlyMyList(false)}
                className="px-4 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white cursor-pointer"
              >
                {tr("Afficher toutes les sorties")}
              </button>
            )}
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="px-4 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white cursor-pointer"
              >
                {tr("Effacer")}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
