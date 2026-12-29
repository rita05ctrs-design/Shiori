"use client";

import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { catalogueFetch } from "@/lib/catalogue/fetch";
import { STALE_AFTER_MS, useFreshData } from "@/lib/use-fresh-data";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bookmark,
  BookmarkPlus,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  MoreHorizontal,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Users,
  X,
} from "lucide-react";
import { CINEMA_EASE } from "@/components/motion/MotionPrimitives";
import { useShiori } from "@/context/ShioriContext";
import { useTranslation } from "@/hooks/useTranslation";
import { openContextMenu } from "@/hooks/useContextMenu";
import { useLongPress, type LongPressPoint } from "@/hooks/useLongPress";
import { ReleasesTabs } from "@/components/calendar/ReleasesTabs";
import { isSeasonalWatchlistEntry, isWeeklyTrackedEntry } from "@/lib/weekly-library";
import { resolveRealtimeEpisodeStatus } from "@/lib/library-utils";
import {
  getContentWarningToneClasses,
  resolveContentWarning,
} from "@/lib/content-warnings";
import {
  buildMondayToSundayWeek,
  formatAuthenticEpisodeLabel,
  formatCompactAirTime,
  formatCompactCountdown,
  formatDateKeyInTimezone,
  groupByMonth,
} from "@/lib/calendar-utils";
import {
  clearSessionState,
  FILTER_STORAGE_KEYS,
  readSessionState,
  syncUrlSearchParams,
  writeSessionState,
  type PersistedCalendarState,
} from "@/lib/filter-persistence";
import {
  cn,
  formatCompactNumber,
  formatScore,
  getDisplayTitle,
} from "@/lib/utils";
import type { SeasonalBucket } from "@/lib/anilist";
import type { AiringScheduleItem, ContentLanguage, MediaItem } from "@/types/media";

type SortiesTab = "planning" | "seasons";
type SeasonFormatFilter = "ALL" | "TV" | "MOVIE" | "MYLIST";

interface CalendarClientProps {
  initialSchedule: AiringScheduleItem[];
  initialMondayKey: string;
  /** Null when the page opens on the week: fetched just after */
  initialSeasons: { data: SeasonalBucket[]; dataAt: number } | null;
  renderedAtMs: number;
  /** Date of the week's schedule */
  dataAt: number;
}

const MIN_WEEK_OFFSET = -4;
const MAX_WEEK_OFFSET = 4;
const SPRING_PILL = { type: "spring" as const, stiffness: 430, damping: 32, mass: 0.8 };

function getFormatPillLabel(format: string | null | undefined, filmLabel: string): string {
  if (format === "MOVIE") return filmLabel.toUpperCase();
  if (format === "ONA") return "ONA";
  if (format === "OVA") return "OVA";
  if (format === "SPECIAL") return "SPECIAL";
  return "ANIME";
}

function getShortMonthNames(locale: string): string[] {
  const fmt = new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" });
  return Array.from({ length: 12 }, (_, m) => fmt.format(new Date(Date.UTC(2023, m, 15))));
}

function formatSeasonStartDate(
  media: MediaItem,
  nowMs: number,
  monthsShort: string[],
  tSeasonYear: (s: string | null | undefined, y: number | null | undefined) => string,
  tbaLabel: string,
  lang: ContentLanguage
): { label: string; daysUntil: number | null } {
  const d = media.startDate;
  if (d?.year && d?.month && d?.day) {
    const dt = new Date(d.year, d.month - 1, d.day);
    const diffDays = Math.ceil((dt.getTime() - nowMs) / 86400000);
    const label =
      lang === "ja"
        ? `${d.year}年${d.month}月${d.day}日`
        : `${d.day} ${monthsShort[d.month - 1]} ${d.year}`;
    return {
      label,
      daysUntil: diffDays > 0 && diffDays <= 180 ? diffDays : null,
    };
  }
  if (media.season && media.seasonYear) {
    return { label: tSeasonYear(media.season, media.seasonYear), daysUntil: null };
  }
  if (d?.year && d?.month) {
    return {
      label: lang === "ja" ? `${d.year}年${d.month}月` : `${monthsShort[d.month - 1]} ${d.year}`,
      daysUntil: null,
    };
  }
  if (d?.year || media.seasonYear) {
    return { label: String(d?.year ?? media.seasonYear), daysUntil: null };
  }
  return { label: tbaLabel, daysUntil: null };
}

/* -------------------------------------------------------------------------- */
/* Memoized Release Card — Official Base Cover Art, 0 backdrop-blur, 120fps   */
/* -------------------------------------------------------------------------- */

interface ReleaseCardLabels {
  seen: string;
  aired: string;
  upcoming: string;
  tracked: string;
  markUnwatched: string;
  markWatched: string;
  trackingOptions: string;
}

interface ReleaseWarningBadge {
  label: string;
  title: string;
  className: string;
}

interface ReleaseCardProps {
  slot: AiringScheduleItem;
  title: string;
  formatPill: string;
  airTime: string;
  episodeLabel: string;
  episodeLabelTitle?: string;
  countdownLabel: string | null;
  isSoon: boolean;
  isWatching: boolean;
  isPast: boolean;
  isWatched: boolean;
  warning?: ReleaseWarningBadge | null;
  cardIndex: number;
  labels: ReleaseCardLabels;
  onToggleWatched: (slot: AiringScheduleItem, isWatched: boolean) => void;
  onOpenQuickEdit: (media: MediaItem) => void;
  onOpenContextMenu: (media: MediaItem, point?: LongPressPoint) => void;
}

const ReleaseCard = memo(function ReleaseCard({
  slot,
  title,
  formatPill,
  airTime,
  episodeLabel,
  episodeLabelTitle,
  countdownLabel,
  isSoon,
  isWatching,
  isPast,
  isWatched,
  warning,
  cardIndex,
  labels,
  onToggleWatched,
  onOpenQuickEdit,
  onOpenContextMenu,
}: ReleaseCardProps) {
  const { isPressing, longPressHandlers } = useLongPress({
    onLongPress: (pt) => onOpenContextMenu(slot.media, pt),
  });

  const shouldStagger = cardIndex < 6;
  const coverSrc = slot.media.coverImage.large || slot.media.coverImage.extraLarge;

  return (
    <div
      data-pressing={isPressing ? "true" : undefined}
      {...longPressHandlers}
      style={
        shouldStagger
          ? { animationDelay: `${Math.min(cardIndex, 5) * 24}ms` }
          : undefined
      }
      className={cn(
        "shiori-touch-card shiori-release-card group relative rounded-xl overflow-hidden bg-[#10131F] border flex flex-col transition-[transform,border-color] duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.985]",
        shouldStagger && "shiori-card-enter",
        isWatching
          ? "border-accent/65 hover:border-accent"
          : !isPast && isSoon
            ? "border-amber-400/40 hover:border-amber-400/70"
            : "border-white/[0.08] hover:border-white/[0.22]"
      )}
    >
      {/* Subtle top sheen line on hover (pure opacity, zero reflow) */}
      <span className="pointer-events-none absolute top-0 inset-x-0 z-20 h-[2px] bg-gradient-to-r from-transparent via-accent/90 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200" />

      {/* Official Base Anime Cover Art (compact 16:10 like before, top-centered on characters) */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0A0D15]">
        <Link href={`/media/${slot.media.id}`} className="block w-full h-full">
          <img
            src={coverSrc}
            alt={title}
            width={230}
            height={144}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover object-[center_20%] transition-transform duration-300 ease-out group-hover:scale-[1.05]"
          />
          {/* Subtle top & bottom edge scrims only — keeps the official cover art crisp and vivid */}
          <div className="absolute inset-x-0 top-0 h-11 bg-gradient-to-b from-black/65 to-transparent pointer-events-none" />
          <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#10131F]/85 to-transparent pointer-events-none" />
        </Link>

        {/* Top-Left Compact Status + Live Countdown Badges */}
        <div className="absolute top-1.5 left-1.5 flex items-center gap-1 max-w-[calc(100%-34px)] pointer-events-none">
          <span className="px-1.5 py-[2px] rounded bg-[#0B0E18]/88 border border-white/15 text-[8.5px] font-bold uppercase tracking-wider text-[#DCE1F0] leading-tight shrink-0">
            {formatPill}
          </span>
          {isWatched ? (
            <span className="px-1.5 py-[2px] rounded bg-emerald-500 text-[#04140B] text-[8.5px] font-extrabold uppercase tracking-wider leading-tight shrink-0">
              {labels.seen} ✓
            </span>
          ) : isPast ? (
            <span className="px-1.5 py-[2px] rounded bg-[#0B0E18]/88 text-emerald-300 text-[9.5px] font-semibold leading-tight shrink-0">
              {labels.aired}
            </span>
          ) : (
            <span
              suppressHydrationWarning
              className="px-1.5 py-[2px] rounded bg-[#0B0E18]/88 text-amber-300 text-[9.5px] font-semibold leading-tight shrink-0 truncate"
            >
              {countdownLabel ?? labels.upcoming}
            </span>
          )}
        </div>

        {/* Top-Right Compact Action: 1-Click Watched Toggle or Quick Edit (...) */}
        {isWatching && isPast ? (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggleWatched(slot, isWatched);
            }}
            aria-label={isWatched ? labels.markUnwatched : labels.markWatched}
            title={isWatched ? labels.markUnwatched : labels.markWatched}
            className={cn(
              "absolute top-1.5 right-1.5 z-10 w-6 h-6 rounded-md flex items-center justify-center transition-[transform,background-color,color] duration-150 active:scale-90 cursor-pointer",
              isWatched
                ? "bg-emerald-500 text-[#04140B] hover:bg-emerald-400"
                : "bg-[#0B0E18]/88 border border-white/18 text-white/85 hover:bg-emerald-500 hover:border-emerald-400 hover:text-[#04140B]"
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
              onOpenQuickEdit(slot.media);
            }}
            aria-label={labels.trackingOptions}
            title={labels.trackingOptions}
            className="absolute top-1.5 right-1.5 z-10 w-6 h-6 rounded-md bg-[#0B0E18]/88 border border-white/15 text-white/80 hover:text-white hover:bg-[#1A2034] flex items-center justify-center transition-[transform,background-color,color] duration-150 active:scale-90 cursor-pointer"
          >
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Subtle "Suivi" indicator on tracked upcoming episodes */}
        {isWatching && !isPast && (
          <span className="absolute bottom-1.5 left-1.5 px-1.5 py-[1px] rounded bg-accent text-accent-fg text-[8.5px] font-bold uppercase tracking-wider pointer-events-none">
            {labels.tracked}
          </span>
        )}
        {/* Compact Content Warning Pill (18+ / Nudité / Ecchi) */}
        {warning && (
          <span
            title={warning.title}
            className={cn(
              "absolute bottom-1.5 right-1.5 z-10 px-1.5 py-[1px] rounded border text-[8.5px] font-extrabold uppercase tracking-wider leading-tight cursor-help",
              warning.className
            )}
          >
            {warning.label}
          </span>
        )}
      </div>

      {/* Clean Title + High-Impact Release Time Bar */}
      <Link
        href={`/media/${slot.media.id}`}
        className="px-2.5 pt-2 pb-2.5 flex flex-col justify-between gap-2 flex-1"
      >
        <p className="text-[12px] xl:text-[12.5px] font-semibold leading-[1.3] text-[#F1F3F9] group-hover:text-white line-clamp-2 min-h-[2.6em]">
          {title}
        </p>

        <div className="pt-1.5 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-x-1 gap-y-1">
          <span
            title={episodeLabelTitle}
            className="text-[10px] xl:text-[10.5px] font-mono font-semibold tracking-tight text-accent-soft whitespace-nowrap"
          >
            {episodeLabel}
          </span>
          <span
            suppressHydrationWarning
            className={cn(
              "inline-flex items-center gap-1 px-1.5 xl:px-2 py-[3px] rounded-md font-mono text-[11.5px] xl:text-[12.5px] font-bold tracking-tight shrink-0 tabular-nums leading-none",
              !isPast
                ? "bg-amber-400/15 text-amber-200"
                : "bg-white/[0.07] text-white/80"
            )}
          >
            <Clock
              className={cn(
                "w-3 h-3 shrink-0",
                !isPast ? "text-amber-300" : "text-white/45"
              )}
            />
            <span>{airTime}</span>
          </span>
        </div>
      </Link>
    </div>
  );
});

/* -------------------------------------------------------------------------- */
/* Memoized Seasonal Poster Card (lightweight, crisp, 120fps scrolling)       */
/* -------------------------------------------------------------------------- */

interface SeasonCardProps {
  media: MediaItem;
  title: string;
  releaseLabel: string;
  daysUntilLabel: string | null;
  formatLabel: string;
  epShort: string;
  statusLabel: string | null;
  addLabel: string;
  trailerTitle: string;
  warning?: ReleaseWarningBadge | null;
  cardIndex: number;
  onAction: (media: MediaItem) => void;
  onTrailer: (trailerId: string, title: string) => void;
  onOpenContextMenu: (media: MediaItem, point?: LongPressPoint) => void;
}

const SeasonCard = memo(function SeasonCard({
  media,
  title,
  releaseLabel,
  daysUntilLabel,
  formatLabel,
  epShort,
  statusLabel,
  addLabel,
  trailerTitle,
  warning,
  cardIndex,
  onAction,
  onTrailer,
  onOpenContextMenu,
}: SeasonCardProps) {
  const { isPressing, longPressHandlers } = useLongPress({
    onLongPress: (pt) => onOpenContextMenu(media, pt),
  });
  const epStatus = resolveRealtimeEpisodeStatus({
    type: media.type,
    episodes: media.episodes,
    status: media.status,
    nextAiringEpisode: media.nextAiringEpisode,
  });
  const isLiveAiring =
    epStatus.isReleasing && epStatus.currentAiredEpisode !== null;
  const shouldStagger = cardIndex < 12;

  return (
    <div
      data-pressing={isPressing ? "true" : undefined}
      {...longPressHandlers}
      style={
        shouldStagger
          ? { animationDelay: `${Math.min(cardIndex, 11) * 20}ms` }
          : undefined
      }
      className={cn(
        "shiori-touch-card shiori-season-card group relative rounded-xl overflow-hidden bg-[#10131F] border border-white/[0.08] hover:border-white/[0.22] flex flex-col transition-[transform,border-color] duration-200 ease-out hover:-translate-y-1 active:scale-[0.985]",
        shouldStagger && "shiori-card-enter"
      )}
    >
      {/* Top Hover Accent Sheen */}
      <span className="pointer-events-none absolute top-0 inset-x-0 z-20 h-[2px] bg-gradient-to-r from-transparent via-accent/90 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200" />

      {/* 2:3 Official Base Cover Poster */}
      <div className="relative aspect-[2/3] w-full overflow-hidden bg-[#0A0D15]">
        <Link href={`/media/${media.id}`} className="block w-full h-full">
          <img
            src={media.coverImage.large || media.coverImage.extraLarge}
            alt={title}
            width={230}
            height={345}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.05]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0E18] via-transparent to-black/55 pointer-events-none" />
        </Link>

        {/* Top-Left Release Date / Countdown Pill */}
        <div className="absolute top-2 left-2 right-10 flex flex-wrap items-center gap-1 pointer-events-none">
          <span
            className={cn(
              "px-1.5 py-0.5 rounded bg-[#0B0E18]/90 border text-[9.5px] font-mono font-bold leading-tight",
              media.status === "RELEASING"
                ? "border-emerald-400/45 text-emerald-300"
                : "border-amber-400/45 text-amber-300"
            )}
          >
            {releaseLabel}
          </span>
          {daysUntilLabel && (
            <span className="px-1.5 py-0.5 rounded bg-accent text-accent-fg text-[9px] font-mono font-bold leading-tight">
              {daysUntilLabel}
            </span>
          )}
          {warning && (
            <span
              title={warning.title}
              className={cn(
                "px-1.5 py-0.5 rounded border text-[9px] font-extrabold uppercase tracking-wider leading-tight pointer-events-auto cursor-help",
                warning.className
              )}
            >
              {warning.label}
            </span>
          )}
        </div>

        {/* Top-Right Score or Popularity */}
        {media.averageScore ? (
          <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-[#0B0E18]/90 border border-[#F0B95B]/40 font-mono text-[10px] font-bold text-[#F0B95B] inline-flex items-center gap-0.5 pointer-events-none">
            <Star className="w-2.5 h-2.5 fill-current" />
            {formatScore(media.averageScore)}
          </span>
        ) : media.popularity ? (
          <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-[#0B0E18]/90 border border-white/12 font-mono text-[9.5px] text-[#D8DBE6] inline-flex items-center gap-0.5 pointer-events-none">
            <Users className="w-2.5 h-2.5 text-sky-400" />
            {formatCompactNumber(media.popularity)}
          </span>
        ) : null}

        {/* Bottom-Right Quick Trailer Button */}
        {media.trailer && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onTrailer(media.trailer!.id, title);
            }}
            title={trailerTitle}
            aria-label={trailerTitle}
            className="absolute bottom-2 right-2 w-7 h-7 rounded-lg bg-[#0B0E18]/90 border border-[#F0B95B]/45 text-[#F0B95B] hover:bg-[#F0B95B] hover:text-[#140E02] flex items-center justify-center transition-[transform,background-color,color] duration-150 active:scale-90 cursor-pointer"
          >
            <Play className="w-3 h-3 fill-current" />
          </button>
        )}
      </div>

      {/* Compact Info Footer */}
      <div className="p-2.5 flex flex-col justify-between gap-2 flex-1">
        <Link href={`/media/${media.id}`} className="block space-y-1">
          <p className="text-xs font-bold text-[#F4F5FA] group-hover:text-white line-clamp-2 leading-snug min-h-[2.45em]">
            {title}
          </p>
          <p className="text-[10.5px] font-mono text-[#8A90A6] truncate">
            {formatLabel}
            {isLiveAiring ? (
              <span className="text-[#F0B95B]">
                {` · ${epShort} ${epStatus.currentAiredEpisode}${epStatus.totalEpisodes ? `/${epStatus.totalEpisodes}` : "+"}`}
              </span>
            ) : media.episodes ? (
              ` · ${media.episodes} ${epShort}`
            ) : null}
            {media.studio ? ` · ${media.studio}` : ""}
          </p>
        </Link>

        <button
          type="button"
          onClick={() => onAction(media)}
          className={cn(
            "w-full h-7 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.97] cursor-pointer",
            statusLabel
              ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-300 hover:bg-emerald-500/25"
              : "bg-accent/16 border-accent/40 text-accent-soft hover:bg-accent hover:text-accent-fg"
          )}
        >
          {statusLabel ? (
            <>
              <Check className="w-3 h-3 shrink-0" />
              <span className="truncate">{statusLabel}</span>
            </>
          ) : (
            <>
              <BookmarkPlus className="w-3 h-3 shrink-0" />
              <span className="truncate">{addLabel}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
});

/* -------------------------------------------------------------------------- */
/* Main CalendarClient                                                        */
/* -------------------------------------------------------------------------- */

const NO_SEASONS: SeasonalBucket[] = [];
const loadSeasons = () => import("@/lib/anilist").then((m) => m.fetchSeasonalCalendarData(true));

export function CalendarClient({
  initialSchedule,
  initialMondayKey,
  initialSeasons,
  renderedAtMs,
  dataAt,
}: CalendarClientProps) {
  const {
    getEntry,
    quickAdd,
    upsertEntry,
    openQuickEdit,
    openTrailer,
  } = useShiori();
  const { t, tr, lang, locale, tStatus, tFormat, tSeasonYear } = useTranslation();

  const [activeTab, setActiveTab] = useState<SortiesTab>("planning");
  // Asked only once the tab is open: AniList counts every list
  const [ownSeasons, setOwnSeasons] = useState(initialSeasons);
  const newerSeasons = useFreshData<SeasonalBucket[] | null>(
    null,
    activeTab === "seasons" && ownSeasons ? ownSeasons.dataAt : Infinity,
    loadSeasons
  );
  const seasons = newerSeasons ?? ownSeasons?.data ?? NO_SEASONS;
  const seasonsMissing = !ownSeasons;
  useEffect(() => {
    if (!seasonsMissing) return;
    let cancelled = false;
    fetch("/api/calendar-seasons")
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .catch(() => ({ data: [], dataAt: 0 }))
      .then((answer) => !cancelled && setOwnSeasons(answer));
    return () => {
      cancelled = true;
    };
  }, [seasonsMissing]);
  const [localTimeZone, setLocalTimeZone] = useState<string>("UTC");
  const [nowMs, setNowMs] = useState<number>(renderedAtMs);
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [weekDirection, setWeekDirection] = useState<number>(0);
  const [mobileDayDirection, setMobileDayDirection] = useState<number>(0);
  const [search, setSearch] = useState<string>("");
  const [onlyMyList, setOnlyMyList] = useState<boolean>(false);
  const [filtersReady, setFiltersReady] = useState<boolean>(false);

  // Seasons tab state (defaults to Next season when available, otherwise Current)
  const defaultSeasonId = seasons[1]?.id ?? seasons[0]?.id ?? "ANNOUNCED";
  const [chosenSeasonId, setSelectedSeasonId] = useState<string | null>(null);
  // Kept as it is until the seasons are there to check it
  const selectedSeasonId =
    chosenSeasonId && (seasons.length === 0 || seasons.some((s) => s.id === chosenSeasonId))
      ? chosenSeasonId
      : defaultSeasonId;
  const [seasonFormat, setSeasonFormat] = useState<SeasonFormatFilter>("ALL");

  const [scheduleByMonday, setScheduleByMonday] = useState<
    Record<string, AiringScheduleItem[]>
  >(() => ({
    [initialMondayKey]: initialSchedule,
  }));
  const [loadingMondayKey, setLoadingMondayKey] = useState<string | null>(null);
  const [failedMondayKey, setFailedMondayKey] = useState<string | null>(null);
  const fetchedKeysRef = useRef<Set<string>>(new Set([initialMondayKey]));

  // Intentional horizontal flick ref on mobile (never interferes with vertical scroll)
  const mobileSwipeStartRef = useRef<{ x: number; y: number } | null>(null);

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

  // Restore filters from URL or sessionStorage
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const saved = readSessionState<PersistedCalendarState>(FILTER_STORAGE_KEYS.calendar);
    const hasUrl = Array.from(params.keys()).length > 0;

    const tabParam = hasUrl ? params.get("tab") : saved?.tab;
    if (tabParam === "seasons" || tabParam === "planning") {
      setActiveTab(tabParam);
    }

    const mylist = hasUrl ? params.get("mylist") === "1" : Boolean(saved?.onlyMyList);
    if (mylist) setOnlyMyList(true);

    const q = hasUrl ? (params.get("q") ?? "") : (saved?.search ?? "");
    if (q) setSearch(q);

    const rawOffset = hasUrl ? Number(params.get("week") ?? "0") : (saved?.weekOffset ?? 0);
    if (Number.isFinite(rawOffset) && rawOffset !== 0) {
      setWeekOffset(Math.max(MIN_WEEK_OFFSET, Math.min(MAX_WEEK_OFFSET, Math.trunc(rawOffset))));
    }

    const seasonId = hasUrl ? params.get("season") : saved?.selectedSeasonId;
    if (seasonId) {
      setSelectedSeasonId(seasonId);
    }

    const fmt = hasUrl ? params.get("format") : saved?.seasonFormat;
    if (fmt === "ALL" || fmt === "TV" || fmt === "MOVIE" || fmt === "MYLIST") {
      setSeasonFormat(fmt);
    }

    setFiltersReady(true);
  }, []);

  // Persist filters cleanly to URL & sessionStorage
  useEffect(() => {
    if (!filtersReady) return;
    const params = new URLSearchParams();
    if (activeTab !== "planning") params.set("tab", activeTab);
    if (onlyMyList) params.set("mylist", "1");
    if (search.trim()) params.set("q", search.trim());
    if (weekOffset !== 0) params.set("week", String(weekOffset));
    if (activeTab === "seasons" && selectedSeasonId !== defaultSeasonId) {
      params.set("season", selectedSeasonId);
    }
    if (activeTab === "seasons" && seasonFormat !== "ALL") {
      params.set("format", seasonFormat);
    }

    const qs = syncUrlSearchParams("/calendar", params);
    if (qs) {
      writeSessionState<PersistedCalendarState>(FILTER_STORAGE_KEYS.calendar, {
        tab: activeTab,
        onlyMyList,
        search,
        weekOffset,
        selectedSeasonId,
        seasonFormat,
      });
    } else {
      clearSessionState(FILTER_STORAGE_KEYS.calendar);
    }
  }, [
    filtersReady,
    activeTab,
    onlyMyList,
    search,
    weekOffset,
    selectedSeasonId,
    defaultSeasonId,
    seasonFormat,
  ]);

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

  // Active selected day on mobile/tablet (< lg): defaults to Today (or Monday on other weeks)
  const [selectedMobileDayKey, setSelectedMobileDayKey] = useState<string>(
    () => week.days.find((d) => d.isToday)?.dateKey ?? week.days[0].dateKey
  );

  // Reset mobile selected day cleanly when switching weeks
  useEffect(() => {
    const targetDay = week.days.find((d) => d.isToday) ?? week.days[0];
    setMobileDayDirection(0);
    setSelectedMobileDayKey(targetDay.dateKey);
  }, [week.mondayKey, week.days]);

  const selectMobileDay = useCallback(
    (nextKey: string, resetScrollIfDeep = true) => {
      const curIdx = week.days.findIndex((d) => d.dateKey === selectedMobileDayKey);
      const nextIdx = week.days.findIndex((d) => d.dateKey === nextKey);
      if (nextIdx === -1) return;
      setMobileDayDirection(nextIdx > curIdx ? 1 : nextIdx < curIdx ? -1 : 0);
      setSelectedMobileDayKey(nextKey);
      if (resetScrollIfDeep && typeof window !== "undefined" && window.scrollY > 200) {
        window.scrollTo({ top: 145, behavior: "smooth" });
      }
    },
    [week.days, selectedMobileDayKey]
  );

  const loadWeekSchedule = useCallback(async (mondayKey: string, signal?: AbortSignal) => {
    setLoadingMondayKey(mondayKey);
    setFailedMondayKey(null);
    try {
      const res = await catalogueFetch(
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

  // Declared before the loading effect below, which then asks for this week again
  useEffect(() => {
    if (Date.now() - dataAt >= STALE_AFTER_MS) fetchedKeysRef.current.delete(initialMondayKey);
  }, [dataAt, initialMondayKey]);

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

  const episodeLabelConfig = useMemo(
    () => ({
      seasonLabel: tr("Saison"),
      episodeLabel: tr("Épisode"),
      epShortLabel: t("common.epShort"),
    }),
    [tr, t]
  );

  const buildWarningBadge = useCallback(
    (media: MediaItem): ReleaseWarningBadge | null => {
      const cw = resolveContentWarning(media);
      if (!cw) return null;
      const tone = getContentWarningToneClasses(cw.level);
      return {
        label: tr(cw.badgeKey),
        title: `${tr(cw.labelKey)} — ${tr(cw.detailKey)}${
          cw.nudityRank !== null
            ? ` (${tr("Intensité nudité AniList : {pct}%", { pct: cw.nudityRank })})`
            : ""
        }`,
        className: tone.cardBadge,
      };
    },
    [tr]
  );

  const releaseCardLabels = useMemo<ReleaseCardLabels>(
    () => ({
      seen: tr("Vu"),
      aired: tr("Sorti"),
      upcoming: tr("À venir"),
      tracked: tr("Suivi"),
      markUnwatched: tr("Marquer non vu"),
      markWatched: tr("Marquer comme vu"),
      trackingOptions: tr("Options de suivi"),
    }),
    [tr]
  );

  const countdownLabels = useMemo(
    () => ({
      soon: tr("Bientôt"),
      tomorrow: tr("Demain"),
      inMinutes: (m: number) => tr("Dans {m}m", { m }),
      inHours: (h: number) => tr("Dans {h}h", { h }),
      inHoursMinutes: (h: number, m: string) => tr("Dans {h}h{m}", { h, m }),
      inDays: (d: number) => tr("Dans {n}j", { n: d }),
    }),
    [tr]
  );

  const nowTimeLabel = useMemo(
    () => formatCompactAirTime(Math.floor(nowMs / 1000), localTimeZone, lang),
    [nowMs, localTimeZone, lang]
  );

  const filmLabel = tr("Film");

  const { byDay, totalVisible, trackedInWeekCount, nextUpcoming } = useMemo(() => {
    const map: Record<
      string,
      Array<{
        slot: AiringScheduleItem;
        title: string;
        formatPill: string;
        airTime: string;
        episodeLabel: string;
        cardEpisodeLabel: string;
      }>
    > = {};
    const dayMetaByKey = new Map(week.days.map((d) => [d.dateKey, d]));
    for (const d of week.days) map[d.dateKey] = [];

    let visible = 0;
    let tracked = 0;
    let earliestUpcoming: {
      slot: AiringScheduleItem;
      title: string;
      airTime: string;
      episodeLabel: string;
      dayShort: string;
      isToday: boolean;
    } | null = null;

    for (const slot of activeSchedule) {
      const dateKey = formatDateKeyInTimezone(
        new Date(slot.airingAt * 1000),
        localTimeZone
      );
      if (!map[dateKey]) continue;

      const isTracked = isWatchingEntry(slot.media.id);
      if (isTracked) tracked += 1;
      if (onlyMyList && !isTracked) continue;

      const title = getDisplayTitle(slot.media);
      if (normalizedQuery) {
        const display = title.toLowerCase();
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

      const airTime = formatCompactAirTime(slot.airingAt, localTimeZone, lang);
      const episodeLabel = formatAuthenticEpisodeLabel(
        [slot.media.title.english, slot.media.title.romaji, slot.media.title.native],
        slot.episode,
        episodeLabelConfig,
        slot.media.episodes
      );
      const epCountText =
        typeof slot.media.episodes === "number" &&
        Number.isFinite(slot.media.episodes) &&
        slot.media.episodes > 0
          ? `${slot.episode}/${Math.trunc(slot.media.episodes)}`
          : `${slot.episode}`;
      const rawShort = episodeLabelConfig.epShortLabel;
      const capShort = rawShort.charAt(0).toUpperCase() + rawShort.slice(1);
      const seasonMatch = /(?:season|saison)\s*(\d{1,2})\b|\b(\d{1,2})(?:nd|rd|th)\s+season\b/i.exec(
        `${slot.media.title.english ?? ""} ${slot.media.title.romaji ?? ""}`
      );
      const seasonNum = seasonMatch ? Number(seasonMatch[1] || seasonMatch[2]) : null;
      const cardEpisodeLabel =
        seasonNum && Number.isFinite(seasonNum) && seasonNum >= 1 && seasonNum <= 30
          ? `S${seasonNum}·${epCountText}`
          : `${capShort} ${epCountText}`;

      map[dateKey].push({
        slot,
        title,
        formatPill: getFormatPillLabel(slot.media.format, filmLabel),
        airTime,
        episodeLabel,
        cardEpisodeLabel,
      });
      visible += 1;

      if (
        slot.airingAt * 1000 > nowMs &&
        (!earliestUpcoming || slot.airingAt < earliestUpcoming.slot.airingAt)
      ) {
        const meta = dayMetaByKey.get(dateKey);
        earliestUpcoming = {
          slot,
          title,
          airTime,
          episodeLabel,
          dayShort: meta?.weekdayShort ?? "",
          isToday: Boolean(meta?.isToday),
        };
      }
    }

    for (const k of Object.keys(map)) {
      map[k].sort((a, b) => a.slot.airingAt - b.slot.airingAt);
    }

    return {
      byDay: map,
      totalVisible: visible,
      trackedInWeekCount: tracked,
      nextUpcoming: earliestUpcoming,
    };
  }, [
    activeSchedule,
    week.days,
    localTimeZone,
    isWatchingEntry,
    onlyMyList,
    normalizedQuery,
    filmLabel,
    lang,
    episodeLabelConfig,
    nowMs,
  ]);

  // Auto-select first matching day on mobile when searching or toggling "Ma liste"
  useEffect(() => {
    if (activeTab !== "planning") return;
    if (!normalizedQuery && !onlyMyList) return;
    if ((byDay[selectedMobileDayKey]?.length ?? 0) > 0) return;
    const firstNonEmpty = week.days.find((d) => (byDay[d.dateKey]?.length ?? 0) > 0);
    if (!firstNonEmpty) return;
    setMobileDayDirection(0);
    setSelectedMobileDayKey(firstNonEmpty.dateKey);
  }, [activeTab, normalizedQuery, onlyMyList, byDay, selectedMobileDayKey, week.days]);

  const activeMobileDayIndex = Math.max(
    0,
    week.days.findIndex((d) => d.dateKey === selectedMobileDayKey)
  );
  const activeMobileDay = week.days[activeMobileDayIndex] ?? week.days[0];
  const activeMobileItems = byDay[activeMobileDay.dateKey] ?? [];

  // Strict deliberate horizontal flick on mobile (never conflicts with vertical scrolling!)
  const handleMobileTouchStart = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) {
      mobileSwipeStartRef.current = null;
      return;
    }
    const touch = e.touches[0];
    // Ignore left-edge iOS back-swipe zone
    if (touch.clientX <= 28) {
      mobileSwipeStartRef.current = null;
      return;
    }
    mobileSwipeStartRef.current = { x: touch.clientX, y: touch.clientY };
  }, []);

  const handleMobileTouchEnd = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      const start = mobileSwipeStartRef.current;
      mobileSwipeStartRef.current = null;
      if (!start || e.changedTouches.length !== 1) return;
      const touch = e.changedTouches[0];
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;

      // Require a clear horizontal flick (|dx| >= 64px and > 2x vertical drift)
      if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 2) return;

      if (dx < 0 && activeMobileDayIndex < week.days.length - 1) {
        selectMobileDay(week.days[activeMobileDayIndex + 1].dateKey, false);
      } else if (dx > 0 && activeMobileDayIndex > 0) {
        selectMobileDay(week.days[activeMobileDayIndex - 1].dateKey, false);
      }
    },
    [activeMobileDayIndex, week.days, selectMobileDay]
  );

  const handleToggleWatched = useCallback(
    (slot: AiringScheduleItem, isWatched: boolean) => {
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
    },
    [upsertEntry]
  );

  const handleSeasonAction = useCallback(
    (media: MediaItem) => {
      const entry = getEntry(media.id);
      if (entry) {
        openQuickEdit(media);
      } else {
        quickAdd(media, media.status === "RELEASING" ? "WATCHING" : "PLAN_TO_WATCH");
      }
    },
    [getEntry, openQuickEdit, quickAdd]
  );

  // Seasons tab memoized data
  const monthsShort = useMemo(() => getShortMonthNames(locale), [locale]);
  const activeSeason = useMemo(
    () => seasons.find((s) => s.id === selectedSeasonId) ?? seasons[0] ?? null,
    [seasons, selectedSeasonId]
  );

  const getSeasonBucketLabel = useCallback(
    (bucket: SeasonalBucket): string => {
      const match = bucket.id.match(/^(WINTER|SPRING|SUMMER|FALL)_(\d{4})$/);
      if (match) return tSeasonYear(match[1], Number(match[2]));
      if (bucket.id === "ANNOUNCED") return tr("Annoncés");
      return bucket.label;
    },
    [tSeasonYear, tr]
  );

  const getSeasonBucketSublabel = useCallback(
    (bucket: SeasonalBucket): string => {
      if (bucket.isCurrent) return tr("En cours");
      if (bucket.isNext) return tr("Prochaine");
      if (bucket.id === "ANNOUNCED") return tr("Prochainement");
      return tr("À venir");
    },
    [tr]
  );

  const filteredSeasonItems = useMemo(() => {
    const list = activeSeason?.items ?? [];
    return list.filter((m) => {
      if (normalizedQuery) {
        const title = getDisplayTitle(m).toLowerCase();
        const studio = (m.studio ?? "").toLowerCase();
        const romaji = (m.title.romaji ?? "").toLowerCase();
        if (
          !title.includes(normalizedQuery) &&
          !romaji.includes(normalizedQuery) &&
          !studio.includes(normalizedQuery)
        ) {
          return false;
        }
      }
      if (seasonFormat === "TV") return m.format === "TV" || m.format === "TV_SHORT";
      if (seasonFormat === "MOVIE") return m.format === "MOVIE";
      if (seasonFormat === "MYLIST") return isSeasonalWatchlistEntry(getEntry(m.id));
      return true;
    });
  }, [activeSeason, normalizedQuery, seasonFormat, getEntry]);

  const seasonMonths = useMemo(() => groupByMonth(filteredSeasonItems), [filteredSeasonItems]);
  const monthLabel = (key: string): string => {
    if (!key.includes("-")) return tr("Date à confirmer");
    const label = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(
      new Date(`${key}-15T00:00:00Z`)
    );
    return label.charAt(0).toLocaleUpperCase(locale) + label.slice(1);
  };

  return (
    <div className="pt-[calc(4.5rem+env(safe-area-inset-top))] sm:pt-22 pb-28 md:pb-14 max-w-[1620px] mx-auto px-3 sm:px-5 lg:px-6 space-y-3.5 sm:space-y-4">
      {/* ==================================================================== */}
      {/* TOP BAR: Tabs (Planning | Épisodes | Saisons) + Search & Quick Controls */}
      {/* ==================================================================== */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3">
        {/* Left: Main Tab Switcher (Planning | Saisons) + Search */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
          <ReleasesTabs active={activeTab} onSelect={setActiveTab} />

          {/* Search Input */}
          <div className="relative flex-1 lg:max-w-sm">
            <Search className="w-4 h-4 text-[#747B92] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr("Rechercher...")}
              aria-label={tr("Rechercher un anime dans le planning")}
              className="w-full h-12 sm:h-10 pl-9 pr-8 text-ellipsis rounded-xl bg-surface/90 border border-white/[0.1] text-sm text-white placeholder:text-[#697086] focus:outline-none focus:border-accent transition-colors"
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

        {/* Right Controls: Context-sensitive to active tab */}
        {activeTab === "planning" ? (
          <div className="flex items-center justify-between lg:justify-end gap-1.5 sm:gap-2">
            {/* Scope Toggle with Spring Pill */}
            <div className="inline-flex items-center p-0.5 sm:p-1 rounded-xl bg-surface/90 border border-white/[0.09]">
              <button
                type="button"
                onClick={() => setOnlyMyList(false)}
                className={cn(
                  "relative px-2.5 sm:px-3 py-1.5 rounded-lg text-[11.5px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap",
                  !onlyMyList ? "text-accent-fg" : "text-[#9AA0B5] hover:text-white"
                )}
              >
                {!onlyMyList && (
                  <motion.span
                    layoutId="sorties-scope-pill"
                    transition={SPRING_PILL}
                    className="absolute inset-0 rounded-lg bg-accent shadow-accent"
                  />
                )}
                <span className="relative z-10 sm:hidden">{tr("Toutes")}</span>
                <span className="relative z-10 hidden sm:inline">
                  {tr("Toutes les sorties")}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setOnlyMyList(true)}
                className={cn(
                  "relative inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-[11.5px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap",
                  onlyMyList ? "text-accent-fg" : "text-[#9AA0B5] hover:text-white"
                )}
              >
                {onlyMyList && (
                  <motion.span
                    layoutId="sorties-scope-pill"
                    transition={SPRING_PILL}
                    className="absolute inset-0 rounded-lg bg-accent shadow-accent"
                  />
                )}
                <Bookmark className="w-3 h-3 sm:w-3.5 sm:h-3.5 relative z-10" />
                <span className="relative z-10">
                  {t("nav.myList")} ({trackedInWeekCount})
                </span>
              </button>
            </div>

            {/* Week Switcher (< Semaine >) */}
            <div className="inline-flex items-center gap-0.5 p-0.5 sm:p-1 rounded-xl bg-surface/90 border border-white/[0.09] shrink-0">
              <button
                type="button"
                disabled={weekOffset <= MIN_WEEK_OFFSET || isLoadingWeek}
                onClick={() => {
                  setWeekDirection(-1);
                  setWeekOffset((w) => Math.max(MIN_WEEK_OFFSET, w - 1));
                }}
                aria-label={tr("Semaine précédente")}
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-[#B4BACD] hover:text-white hover:bg-white/[0.08] disabled:opacity-35 disabled:cursor-not-allowed transition-[transform,background-color,color] duration-150 active:scale-90 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setWeekDirection(weekOffset > 0 ? -1 : weekOffset < 0 ? 1 : 0);
                  setWeekOffset(0);
                  const today = week.days.find((d) => d.isToday);
                  if (today) selectMobileDay(today.dateKey, false);
                }}
                title={tr("Revenir à cette semaine")}
                className={cn(
                  "px-1.5 sm:px-2.5 h-7 sm:h-8 rounded-lg text-[11.5px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1",
                  weekOffset === 0
                    ? "text-white"
                    : "text-accent-soft hover:bg-white/[0.06]"
                )}
              >
                {isLoadingWeek && <Loader2 className="w-3 h-3 animate-spin" />}
                {weekOffset === 0 ? (
                  <>
                    <span className="sm:hidden">{tr("Semaine")}</span>
                    <span className="hidden sm:inline">{tr("Cette semaine")}</span>
                  </>
                ) : (
                  <span className="font-mono text-[11px] sm:text-xs">
                    {week.days[0].shortDate}–{week.days[6].shortDate}
                  </span>
                )}
              </button>
              <button
                type="button"
                disabled={weekOffset >= MAX_WEEK_OFFSET || isLoadingWeek}
                onClick={() => {
                  setWeekDirection(1);
                  setWeekOffset((w) => Math.min(MAX_WEEK_OFFSET, w + 1));
                }}
                aria-label={tr("Semaine suivante")}
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-[#B4BACD] hover:text-white hover:bg-white/[0.08] disabled:opacity-35 disabled:cursor-not-allowed transition-[transform,background-color,color] duration-150 active:scale-90 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          /* Seasons Format Quick Filter Pills */
          <div className="inline-flex items-center p-0.5 sm:p-1 rounded-xl bg-surface/90 border border-white/[0.09] self-start lg:self-auto overflow-x-auto no-scrollbar max-w-full">
            {(
              [
                { id: "ALL" as const, label: tr("Toutes") },
                { id: "TV" as const, label: "TV" },
                { id: "MOVIE" as const, label: tr("Films") },
                { id: "MYLIST" as const, label: t("nav.myList") },
              ] as const
            ).map((f) => {
              const active = seasonFormat === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSeasonFormat(f.id)}
                  className={cn(
                    "relative px-3 py-1.5 rounded-lg text-[11.5px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap",
                    active ? "text-accent-fg" : "text-[#9AA0B5] hover:text-white"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="sorties-season-fmt-pill"
                      transition={SPRING_PILL}
                      className="absolute inset-0 rounded-lg bg-accent shadow-accent"
                    />
                  )}
                  <span className="relative z-10">{f.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* ==================================================================== */}
      {/* TAB 1: PLANNING DE LA SEMAINE (Lundi -> Dimanche, 60/120fps)         */}
      {/* ==================================================================== */}
      <AnimatePresence mode="wait" initial={false}>
        {activeTab === "planning" ? (
          <motion.div
            key="tab-planning"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: CINEMA_EASE }}
            className="space-y-3.5 sm:space-y-4"
          >
            {/* Single-line authentic source & count caption */}
            <div className="flex items-center justify-between gap-2 text-[11px] text-[#7F869C] px-0.5">
              <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
                </span>
                <span className="sm:hidden truncate">
                  AniList ·{" "}
                  <span className="font-mono text-[#A6ACC2]">
                    {week.days[0].shortDate} – {week.days[6].shortDate}
                  </span>
                </span>
                <span className="hidden sm:inline truncate">
                  {tr("Sorties officielles AniList")} ·{" "}
                  <span className="font-mono text-[#A6ACC2]">{localTimeZone}</span>
                </span>
              </span>
              <span className="font-mono text-[#8B91A7] shrink-0">
                <span className="hidden sm:inline">
                  {week.days[0].shortDate} – {week.days[6].shortDate} ·{" "}
                </span>
                {totalVisible} {t("common.epShort")}
              </span>
            </div>

            {/* Live "Prochaine sortie" High-Impact Spotlight Strip (current week) */}
            {!hasFetchError && !isLoadingWeek && weekOffset === 0 && nextUpcoming && (
              <Link
                href={`/media/${nextUpcoming.slot.media.id}`}
                className="group flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 sm:px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400/[0.12] via-[#131624] to-[#10131F] border border-amber-400/35 hover:border-amber-400/65 transition-[border-color,background-color] duration-200"
              >
                <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 sm:flex-1">
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-400 text-[#150C00] text-[9.5px] sm:text-[10px] font-black uppercase tracking-wider shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#150C00] animate-pulse" />
                    <span>{tr("Prochaine sortie")}</span>
                  </span>
                  <span className="text-xs sm:text-[13px] font-extrabold text-white group-hover:text-amber-200 transition-colors truncate min-w-0">
                    {nextUpcoming.title}
                  </span>
                  <span className="hidden md:inline text-[11px] font-semibold text-accent-soft shrink-0">
                    {nextUpcoming.episodeLabel}
                  </span>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                  <span className="sm:hidden text-[11px] font-semibold text-accent-soft truncate">
                    {nextUpcoming.episodeLabel}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      suppressHydrationWarning
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400 text-[#150C00] font-mono text-xs font-extrabold tabular-nums leading-none shadow-[0_2px_10px_rgba(251,191,36,0.28)]"
                    >
                      <Clock className="w-3.5 h-3.5 stroke-[2.6]" />
                      <span>
                        {nextUpcoming.isToday
                          ? `${tr("Aujourd'hui")} · ${nextUpcoming.airTime}`
                          : `${nextUpcoming.dayShort} · ${nextUpcoming.airTime}`}
                      </span>
                    </span>
                    {(() => {
                      const nextCd = formatCompactCountdown(
                        nextUpcoming.slot.airingAt,
                        nowMs,
                        countdownLabels
                      );
                      if (!nextCd) return null;
                      return (
                        <span
                          suppressHydrationWarning
                          className="px-2 py-1 rounded-lg bg-[#0B0E18] border border-amber-400/45 font-mono text-[11px] font-bold text-amber-300 tabular-nums leading-none"
                        >
                          {nextCd}
                        </span>
                      );
                    })()}
                  </div>
                </div>
              </Link>
            )}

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

            {/* ============================================================== */}
            {/* DESKTOP (>= lg): Iconic 7-Column Side-by-Side Weekly Board     */}
            {/* ============================================================== */}
            {!hasFetchError && (
              <motion.div
                key={week.mondayKey}
                initial={
                  weekDirection !== 0
                    ? { opacity: 0.35, x: weekDirection * 22 }
                    : false
                }
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.24, ease: CINEMA_EASE }}
                className="hidden lg:block overflow-x-auto no-scrollbar pb-2"
              >
                <div className="grid grid-cols-7 gap-2.5 xl:gap-3 min-w-[1080px] items-start">
                  {week.days.map((day, dayIdx) => {
                    const items = byDay[day.dateKey] ?? [];
                    return (
                      <section
                        key={day.dateKey}
                        aria-label={`${day.weekdayUpper} ${day.shortDate}`}
                        style={{ animationDelay: `${dayIdx * 24}ms` }}
                        className={cn(
                          "shiori-col-enter rounded-2xl flex flex-col",
                          day.isToday
                            ? "bg-gradient-to-b from-accent/[0.11] via-accent/[0.03] to-transparent border border-accent/35 px-2 pb-3 pt-2.5"
                            : "px-1 pb-3 pt-2.5"
                        )}
                      >
                        {/* Bold Day Column Header: LUNDI + Divider + 07/12 */}
                        <div className="text-center px-1">
                          <h2
                            className={cn(
                              "text-[15px] xl:text-base font-semibold lowercase first-letter:uppercase truncate text-white",
                              day.isToday &&
                                "drop-shadow-[0_1px_10px_rgb(var(--shiori-accent-rgb)/0.45)]"
                            )}
                          >
                            {day.weekdayUpper}
                          </h2>
                          <div
                            className={cn(
                              "h-[2.5px] w-full my-1.5 rounded-full",
                              day.isToday ? "bg-accent" : "bg-white/[0.22]"
                            )}
                          />
                          <div className="flex items-center justify-center gap-1.5">
                            <p
                              className={cn(
                                "text-[12.5px] font-mono font-bold tabular-nums",
                                day.isToday ? "text-white" : "text-[#CBD1E4]"
                              )}
                            >
                              {day.shortDate}
                            </p>
                            {day.isToday && (
                              <span className="px-1.5 py-[1px] rounded bg-accent text-accent-fg text-[8.5px] font-black uppercase tracking-wider leading-tight">
                                {tr("Aujourd'hui")}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Official Base Cover Cards Stack */}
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
                            (() => {
                              const firstUpcomingIdx = day.isToday
                                ? items.findIndex((it) => it.slot.airingAt * 1000 > nowMs)
                                : -1;
                              const showNowDivider = firstUpcomingIdx > 0;

                              return items.map((item, cardIndex) => {
                                const entry = getEntry(item.slot.media.id);
                                const isWatching = isWeeklyTrackedEntry(entry);
                                const isPast = item.slot.airingAt * 1000 <= nowMs;
                                const isWatched = Boolean(
                                  entry && entry.progress >= item.slot.episode
                                );
                                const countdownLabel = !isPast
                                  ? formatCompactCountdown(
                                      item.slot.airingAt,
                                      nowMs,
                                      countdownLabels
                                    )
                                  : null;
                                const isSoon =
                                  !isPast && item.slot.airingAt * 1000 - nowMs <= 24 * 3600 * 1000;

                                return (
                                  <React.Fragment
                                    key={`${item.slot.media.id}-${item.slot.episode}`}
                                  >
                                    {showNowDivider && cardIndex === firstUpcomingIdx && (
                                      <div className="flex items-center gap-1.5 py-0.5">
                                        <span className="h-[1.5px] flex-1 bg-amber-400/50 rounded-full" />
                                        <span
                                          suppressHydrationWarning
                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/18 border border-amber-400/55 font-mono text-[9.5px] font-extrabold text-amber-300 uppercase tracking-wider shrink-0"
                                        >
                                          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                                          <span>
                                            {tr("Maintenant")} · {nowTimeLabel}
                                          </span>
                                        </span>
                                        <span className="h-[1.5px] flex-1 bg-amber-400/50 rounded-full" />
                                      </div>
                                    )}
                                    <ReleaseCard
                                      slot={item.slot}
                                      title={item.title}
                                      formatPill={item.formatPill}
                                      airTime={item.airTime}
                                      episodeLabel={item.cardEpisodeLabel}
                                      episodeLabelTitle={item.episodeLabel}
                                      countdownLabel={countdownLabel}
                                      isSoon={isSoon}
                                      isWatching={isWatching}
                                      isPast={isPast}
                                      isWatched={isWatched}
                                      warning={buildWarningBadge(item.slot.media)}
                                      cardIndex={cardIndex}
                                      labels={releaseCardLabels}
                                      onToggleWatched={handleToggleWatched}
                                      onOpenQuickEdit={openQuickEdit}
                                      onOpenContextMenu={openContextMenu}
                                    />
                                  </React.Fragment>
                                );
                              });
                            })()
                          )}
                        </div>
                      </section>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {/* ============================================================== */}
            {/* MOBILE & TABLET (< lg): Pure Vertical Scroll + Sticky Day Bar  */}
            {/* ============================================================== */}
            {!hasFetchError && (
              <div className="lg:hidden space-y-3">
                {/* Sticky 7-Day Selector + Bold Active Day Header (0 backdrop-blur for 120fps) */}
                <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] sm:top-[calc(4rem+env(safe-area-inset-top))] z-30 -mx-3 px-3 sm:-mx-5 sm:px-5 pt-1.5 pb-2.5 bg-obsidian/96 border-b border-white/[0.08] space-y-2">
                  {/* All 7 Days Across Full Width (1-tap day switching anywhere while scrolling) */}
                  <div
                    role="tablist"
                    aria-label={tr("Planning des sorties")}
                    className="grid grid-cols-7 gap-1"
                  >
                    {week.days.map((day) => {
                      const isSelected = activeMobileDay.dateKey === day.dateKey;
                      const dayCount = (byDay[day.dateKey] ?? []).length;
                      const isFilteredEmpty =
                        (Boolean(normalizedQuery) || onlyMyList) && dayCount === 0;
                      const dayNum = day.dateKey.slice(8, 10);

                      return (
                        <button
                          key={day.dateKey}
                          type="button"
                          role="tab"
                          aria-selected={isSelected}
                          onClick={() => selectMobileDay(day.dateKey, true)}
                          className={cn(
                            "relative py-1.5 px-0.5 rounded-xl border text-center transition-colors cursor-pointer flex flex-col items-center justify-center overflow-hidden",
                            isSelected
                              ? "border-accent text-white"
                              : day.isToday
                                ? "bg-surface/95 border-accent/45 text-white"
                                : "bg-surface/75 border-white/[0.08] text-[#B4BACF]",
                            isFilteredEmpty && !isSelected && "opacity-40"
                          )}
                        >
                          {isSelected && (
                            <motion.span
                              layoutId="sorties-mobile-day-pill"
                              transition={SPRING_PILL}
                              className="absolute inset-0 bg-accent/24 pointer-events-none"
                            />
                          )}
                          <span
                            className={cn(
                              "relative z-10 text-[10.5px] font-black uppercase tracking-tight leading-none",
                              isSelected || day.isToday ? "text-white" : "text-[#E4E8F5]"
                            )}
                          >
                            {day.weekdayShort.slice(0, 3)}
                          </span>
                          <span
                            className={cn(
                              "relative z-10 text-[11px] font-mono font-bold mt-1 leading-none tabular-nums",
                              isSelected || day.isToday ? "text-white" : "text-[#BCC4DA]"
                            )}
                          >
                            {dayNum}
                          </span>
                          {day.isToday && (
                            <span className="relative z-10 w-1 h-1 rounded-full bg-accent mt-1" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Active Bold Day Banner with 1-Tap Prev/Next Day Arrows */}
                  <div className="flex items-center justify-between gap-2 px-0.5">
                    <button
                      type="button"
                      disabled={activeMobileDayIndex <= 0}
                      onClick={() =>
                        selectMobileDay(week.days[activeMobileDayIndex - 1].dateKey, true)
                      }
                      aria-label={tr("Jour précédent")}
                      className="w-8 h-8 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.09] flex items-center justify-center text-white disabled:opacity-30 disabled:cursor-not-allowed active:scale-90 transition-[transform,background-color] cursor-pointer shrink-0"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>

                    <div className="flex items-center justify-center gap-2 min-w-0">
                      <h2 className="text-[15px] font-black uppercase tracking-[0.07em] text-white truncate">
                        {activeMobileDay.weekdayUpper}
                      </h2>
                      <span className="text-[12.5px] font-mono font-bold text-[#CBD1E4] tabular-nums shrink-0">
                        {activeMobileDay.shortDate}
                      </span>
                      {activeMobileDay.isToday && (
                        <span className="px-1.5 py-0.5 rounded-md bg-accent/22 border border-accent/45 text-[9.5px] font-extrabold uppercase tracking-wider text-accent-soft shrink-0">
                          {tr("Aujourd'hui")}
                        </span>
                      )}
                      <span className="text-[11px] font-mono font-semibold text-[#8E95AC] shrink-0">
                        · {activeMobileItems.length}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={activeMobileDayIndex >= week.days.length - 1}
                      onClick={() =>
                        selectMobileDay(week.days[activeMobileDayIndex + 1].dateKey, true)
                      }
                      aria-label={tr("Jour suivant")}
                      className="w-8 h-8 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.09] flex items-center justify-center text-white disabled:opacity-30 disabled:cursor-not-allowed active:scale-90 transition-[transform,background-color] cursor-pointer shrink-0"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Pure Vertical 2-Col / Tablet 3-Col Grid (supports deliberate horizontal day flick without vertical scroll fight) */}
                <div
                  onTouchStart={handleMobileTouchStart}
                  onTouchEnd={handleMobileTouchEnd}
                >
                  <motion.div
                    key={`${week.mondayKey}-${activeMobileDay.dateKey}`}
                    initial={
                      mobileDayDirection !== 0
                        ? { opacity: 0.35, x: mobileDayDirection * 22 }
                        : false
                    }
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.2, ease: CINEMA_EASE }}
                  >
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
                        <div className="flex items-center justify-center gap-2 pt-1">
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
                    ) : (
                      (() => {
                        const firstUpcomingIdx = activeMobileDay.isToday
                          ? activeMobileItems.findIndex((it) => it.slot.airingAt * 1000 > nowMs)
                          : -1;
                        const showNowDivider = firstUpcomingIdx > 0;
                        const mobileAired = showNowDivider
                          ? activeMobileItems.slice(0, firstUpcomingIdx)
                          : activeMobileItems;
                        const mobileUpcoming = showNowDivider
                          ? activeMobileItems.slice(firstUpcomingIdx)
                          : [];

                        const renderMobileGrid = (
                          list: typeof activeMobileItems,
                          offset: number
                        ) => (
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
                            {list.map((item, idx) => {
                              const cardIndex = offset + idx;
                              const entry = getEntry(item.slot.media.id);
                              const isWatching = isWeeklyTrackedEntry(entry);
                              const isPast = item.slot.airingAt * 1000 <= nowMs;
                              const isWatched = Boolean(
                                entry && entry.progress >= item.slot.episode
                              );
                              const countdownLabel = !isPast
                                ? formatCompactCountdown(
                                    item.slot.airingAt,
                                    nowMs,
                                    countdownLabels
                                  )
                                : null;
                              const isSoon =
                                !isPast && item.slot.airingAt * 1000 - nowMs <= 24 * 3600 * 1000;

                              return (
                                <ReleaseCard
                                  key={`${item.slot.media.id}-${item.slot.episode}`}
                                  slot={item.slot}
                                  title={item.title}
                                  formatPill={item.formatPill}
                                  airTime={item.airTime}
                                  episodeLabel={item.episodeLabel}
                                  episodeLabelTitle={item.episodeLabel}
                                  countdownLabel={countdownLabel}
                                  isSoon={isSoon}
                                  isWatching={isWatching}
                                  isPast={isPast}
                                  isWatched={isWatched}
                                  warning={buildWarningBadge(item.slot.media)}
                                  cardIndex={cardIndex}
                                  labels={releaseCardLabels}
                                  onToggleWatched={handleToggleWatched}
                                  onOpenQuickEdit={openQuickEdit}
                                  onOpenContextMenu={openContextMenu}
                                />
                              );
                            })}
                          </div>
                        );

                        return (
                          <div className="space-y-3">
                            {renderMobileGrid(mobileAired, 0)}
                            {showNowDivider && (
                              <>
                                <div className="flex items-center gap-2 py-1">
                                  <span className="h-[1.5px] flex-1 bg-gradient-to-r from-transparent to-amber-400/60" />
                                  <span
                                    suppressHydrationWarning
                                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/18 border border-amber-400/55 font-mono text-[10.5px] font-extrabold text-amber-300 uppercase tracking-wider shrink-0"
                                  >
                                    <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                                    <span>
                                      {tr("Maintenant")} · {nowTimeLabel}
                                    </span>
                                  </span>
                                  <span className="h-[1.5px] flex-1 bg-gradient-to-l from-transparent to-amber-400/60" />
                                </div>
                                {renderMobileGrid(mobileUpcoming, firstUpcomingIdx)}
                              </>
                            )}
                          </div>
                        );
                      })()
                    )}
                  </motion.div>
                </div>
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
          </motion.div>
        ) : (
          /* ==================================================================== */
          /* TAB 2: SAISONS & PROCHAINEMENT (Automne, Hiver, Printemps, Été, TBA) */
          /* ==================================================================== */
          <motion.div
            key="tab-seasons"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: CINEMA_EASE }}
            className="space-y-4"
          >
            {/* Clean Horizontal Season Selector (Automne, Hiver, Printemps, Été, Annoncés) */}
            <div className="flex items-center gap-2 overflow-x-auto touch-rail no-scrollbar pb-1 -mx-3 px-3 sm:mx-0 sm:px-0">
              {seasons.map((bucket) => {
                const isSelected = activeSeason?.id === bucket.id;
                return (
                  <button
                    key={bucket.id}
                    type="button"
                    onClick={() => setSelectedSeasonId(bucket.id)}
                    className={cn(
                      "relative px-3.5 py-2 rounded-xl border text-left transition-colors cursor-pointer shrink-0 overflow-hidden",
                      isSelected
                        ? "border-accent text-white"
                        : "bg-surface/80 border-white/[0.08] text-[#9EA4BA] hover:text-white hover:border-white/[0.18]"
                    )}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="sorties-season-bucket-pill"
                        transition={SPRING_PILL}
                        className="absolute inset-0 bg-accent/18 pointer-events-none"
                      />
                    )}
                    <div className="relative z-10 flex items-center gap-2">
                      <span className="text-xs sm:text-[13px] font-bold whitespace-nowrap">
                        {getSeasonBucketLabel(bucket)}
                      </span>
                      <span
                        className={cn(
                          "text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md",
                          isSelected
                            ? "bg-accent text-accent-fg"
                            : "bg-white/[0.07] text-[#9EA4BA]"
                        )}
                      >
                        {bucket.items.length}
                      </span>
                    </div>
                    <span
                      className={cn(
                        "relative z-10 block text-[9.5px] font-mono uppercase tracking-wider mt-0.5",
                        bucket.isCurrent
                          ? "text-emerald-400"
                          : bucket.isNext
                            ? "text-amber-300"
                            : "text-[#7A8096]"
                      )}
                    >
                      {getSeasonBucketSublabel(bucket)}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Active Season Summary Row */}
            {activeSeason && (
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#7F869C] px-0.5">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarClock className="w-3.5 h-3.5 text-accent-soft" />
                  <span className="font-semibold text-[#D6DAE8]">
                    {getSeasonBucketLabel(activeSeason)}
                  </span>
                  <span>·</span>
                  <span>{tr("Sorties officielles AniList")}</span>
                </span>
                <span className="font-mono text-[#8B91A7]">
                  {filteredSeasonItems.length}
                </span>
              </div>
            )}

            {/* Lightweight, 120fps Seasonal Poster Grid */}
            {seasons.length === 0 && !newerSeasons ? (
              <div aria-hidden="true" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 sm:gap-3.5 animate-pulse">
                {Array.from({ length: 12 }, (_, i) => (
                  <div key={i} className="aspect-[2/3] rounded-xl bg-white/[0.05]" />
                ))}
              </div>
            ) : filteredSeasonItems.length === 0 ? (
              <div className="rounded-2xl card-surface py-12 px-6 text-center space-y-3">
                <Sparkles className="w-6 h-6 text-[#5B6178] mx-auto" />
                <p className="text-sm font-semibold text-white">
                  {tr("Aucune sortie trouvée pour ce filtre.")}
                </p>
                <div className="flex items-center justify-center gap-2">
                  {seasonFormat !== "ALL" && (
                    <button
                      type="button"
                      onClick={() => setSeasonFormat("ALL")}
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
            ) : (
              <div key={`${activeSeason?.id ?? "empty"}-${seasonFormat}`} className="space-y-6 sm:space-y-8">
                {seasonMonths.length > 1 && (
                  <nav aria-label={tr("Mois")} className="flex flex-wrap gap-2">
                    {seasonMonths.map(({ key, items }) => (
                      <button
                        key={key}
                        type="button"
                        // A smooth scroll would miss: posters take their real height only as they pass by
                        onClick={() => document.getElementById(`mois-${key}`)?.scrollIntoView({ behavior: "instant" })}
                        className="min-h-10 px-4 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-semibold text-white transition-colors cursor-pointer"
                      >
                        {monthLabel(key)} <span className="ml-1 font-mono text-[#8B91A7]">{items.length}</span>
                      </button>
                    ))}
                  </nav>
                )}
                {seasonMonths.map(({ key, items }) => (
                  <section key={key} aria-labelledby={`mois-${key}`} className="space-y-3">
                    <h2 id={`mois-${key}`} className="scroll-mt-24 text-lg sm:text-xl font-bold text-white">
                      {monthLabel(key)} <span className="ml-1 text-sm font-mono font-normal text-[#8B91A7]">{items.length}</span>
                    </h2>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 sm:gap-3.5">
                      {items.map((media, idx) => {
                        const title = getDisplayTitle(media);
                        const entry = getEntry(media.id);
                        const rel = formatSeasonStartDate(
                          media,
                          nowMs,
                          monthsShort,
                          tSeasonYear,
                          tr("Date à confirmer"),
                          lang
                        );
                        return (
                          <SeasonCard
                            key={media.id}
                            media={media}
                            title={title}
                            releaseLabel={rel.label}
                            daysUntilLabel={
                              rel.daysUntil ? tr("Dans {n}j", { n: rel.daysUntil }) : null
                            }
                            formatLabel={tFormat(media.format)}
                            epShort={t("common.epShort")}
                            statusLabel={entry ? tStatus(entry.status, media.type) : null}
                            addLabel={
                              media.status === "RELEASING"
                                ? tStatus("WATCHING", media.type)
                                : tStatus("PLAN_TO_WATCH", media.type)
                            }
                            trailerTitle={t("detail.watchTrailer")}
                            warning={buildWarningBadge(media)}
                            cardIndex={idx}
                            onAction={handleSeasonAction}
                            onTrailer={openTrailer}
                            onOpenContextMenu={openContextMenu}
                          />
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
