"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { catalogueFetch } from "@/lib/catalogue/fetch";
import { STALE_AFTER_MS } from "@/lib/use-fresh-data";
import { useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  SlidersHorizontal,
  X,
  Loader2,
  Tv,
  BookOpen,
  RotateCcw,
  Sparkles,
  Flame,
  TrendingUp,
  Star,
  Heart,
  Clock,
  Film,
  Disc,
  Clapperboard,
  Layers,
  Calendar,
  Snowflake,
  Flower2,
  Sun,
  Leaf,
  Radio,
  CheckCircle2,
  Hourglass,
  Check,
  Tag,
  EyeOff,
  Eye,
  Wand2,
} from "lucide-react";
import { useShiori } from "@/context/ShioriContext";
import { useTranslation } from "@/hooks/useTranslation";
import { MediaCard } from "@/components/media/MediaCard";
import { CINEMA_EASE } from "@/components/motion/MotionPrimitives";
import { LuxurySelect, type LuxurySelectOption } from "@/components/ui/LuxurySelect";
import {
  AMBIANCE_OPTIONS,
  FILTER_CATEGORIES,
  getTaxonomyLabel,
  MOOD_PRESETS,
  SCENARIO_GROUPS,
  SCENARIO_PRESETS,
  SITUATION_GROUPS,
  type ScenarioGroupId,
  type SituationGroupId,
  type TagCategory,
  type TagOption,
} from "@/lib/discover-taxonomy";
import {
  clearSessionState,
  DEFAULT_DISCOVER_STATE,
  discoverStateToSearchParams,
  FILTER_STORAGE_KEYS,
  isFreshScrollSnapshot,
  mergeUniqueMediaItems,
  readSessionState,
  sanitizeDiscoverState,
  searchParamsToDiscoverState,
  syncUrlSearchParams,
  writeSessionState,
  type DiscoverScrollSnapshot,
  type PersistedDiscoverState,
} from "@/lib/filter-persistence";
import { discoverQueryCache } from "@/lib/client-cache";
import { resolveSearchAlias } from "@/lib/searchAliases";
import {
  FULL_GENRE_FOCUS_RANK,
  normalizeGenreMinRanks,
  serializeGenreMinRanks,
} from "@/lib/genre-intensity";
import {
  getYearEraOptions,
  getYearFilterCopy,
  getYearFilterLabel,
  parseYearFilter,
} from "@/lib/year-eras";
import { cn } from "@/lib/utils";
import type { MediaItem, MediaType } from "@/types/media";

const INDIVIDUAL_YEARS: string[] = Array.from({ length: 47 }, (_, i) =>
  String(2026 - i)
);

const ANIME_FORMATS: LuxurySelectOption[] = [
  { id: "ALL", label: "Tous formats", icon: Layers },
  { id: "TV", label: "Série TV", hint: "Saisons diffusées à la TV", icon: Tv, accent: "text-sky-400" },
  { id: "MOVIE", label: "Film", hint: "Long-métrage cinéma", icon: Film, accent: "text-[#F0B95B]" },
  { id: "OVA", label: "OVA", hint: "Épisodes spéciaux vidéo", icon: Disc, accent: "text-violet-400" },
  { id: "ONA", label: "ONA", hint: "Diffusion streaming originale", icon: Clapperboard, accent: "text-emerald-400" },
  { id: "SPECIAL", label: "Spécial", hint: "Hors-série & bonus", icon: Sparkles, accent: "text-pink-400" },
];

const MANGA_FORMATS: LuxurySelectOption[] = [
  { id: "ALL", label: "Tous formats", icon: Layers },
  { id: "MANGA", label: "Manga", hint: "Série manga classique", icon: BookOpen, accent: "text-violet-400" },
  { id: "NOVEL", label: "Light Novel", hint: "Roman illustré japonais", icon: Sparkles, accent: "text-[#F0B95B]" },
  { id: "ONE_SHOT", label: "One-Shot", hint: "Histoire complète unique", icon: Film, accent: "text-sky-400" },
];

const SEASON_OPTIONS: LuxurySelectOption[] = [
  { id: "ALL", label: "Toutes saisons", icon: Calendar },
  { id: "WINTER", label: "Hiver", hint: "Janvier – Mars", icon: Snowflake, accent: "text-sky-300" },
  { id: "SPRING", label: "Printemps", hint: "Avril – Juin", icon: Flower2, accent: "text-pink-300" },
  { id: "SUMMER", label: "Été", hint: "Juillet – Septembre", icon: Sun, accent: "text-amber-300" },
  { id: "FALL", label: "Automne", hint: "Octobre – Décembre", icon: Leaf, accent: "text-orange-400" },
];

const STATUS_OPTIONS: LuxurySelectOption[] = [
  { id: "ALL", label: "Tous statuts", icon: Radio },
  { id: "RELEASING", label: "En cours", hint: "Actuellement diffusé / publié", icon: Radio, accent: "text-emerald-400" },
  { id: "FINISHED", label: "Terminé", hint: "Œuvre complète", icon: CheckCircle2, accent: "text-sky-400" },
  { id: "NOT_YET_RELEASED", label: "À venir", hint: "Prochainement annoncé", icon: Hourglass, accent: "text-amber-400" },
];

const MIN_SCORE_OPTIONS: LuxurySelectOption[] = [
  { id: "ALL", label: "Toutes notes", icon: Star },
  { id: "60", label: "6.0+ · Correct", icon: Star, accent: "text-[#9A9EAE]" },
  { id: "70", label: "7.0+ · Bon", icon: Star, accent: "text-[#F0B95B]" },
  { id: "75", label: "7.5+ · Très bon", icon: Star, accent: "text-[#F0B95B]" },
  { id: "80", label: "8.0+ · Excellent", icon: Star, accent: "text-[#F0B95B]" },
  { id: "85", label: "8.5+ · Chef-d'œuvre", icon: Star, accent: "text-[#F0B95B]" },
  { id: "90", label: "9.0+ · Légendaire", icon: Star, accent: "text-[#F0B95B]" },
];

interface LengthPreset {
  id: string;
  label: string;
  hint: string;
  min: string;
  max: string;
}

const ANIME_LENGTH_PRESETS: LengthPreset[] = [
  { id: "ALL", label: "Tous", hint: "Aucune limite d'épisodes", min: "", max: "" },
  { id: "UNDER_13", label: "≤ 13 ép.", hint: "Format court · 1 saison", min: "1", max: "13" },
  { id: "14_26", label: "14 – 26 ép.", hint: "Format 2 cours", min: "14", max: "26" },
  { id: "27_50", label: "27 – 50 ép.", hint: "Série moyenne", min: "27", max: "50" },
  { id: "51_100", label: "51 – 100 ép.", hint: "Grande saga", min: "51", max: "100" },
  { id: "OVER_100", label: "100+ ép.", hint: "Shōnen fleuve", min: "100", max: "" },
];

const MANGA_LENGTH_PRESETS: LengthPreset[] = [
  { id: "ALL", label: "Tous", hint: "Aucune limite de chapitres", min: "", max: "" },
  { id: "UNDER_50", label: "≤ 50 ch.", hint: "Série courte", min: "1", max: "50" },
  { id: "51_150", label: "51 – 150 ch.", hint: "Format moyen", min: "51", max: "150" },
  { id: "151_300", label: "151 – 300 ch.", hint: "Longue série", min: "151", max: "300" },
  { id: "OVER_300", label: "300+ ch.", hint: "Grande épopée", min: "300", max: "" },
];

const QUICK_SCORE_PILLS: { id: string; label: string }[] = [
  { id: "ALL", label: "Toutes" },
  { id: "60", label: "6+" },
  { id: "70", label: "7+" },
  { id: "75", label: "7.5+" },
  { id: "80", label: "8+" },
  { id: "85", label: "8.5+" },
  { id: "90", label: "9+" },
];

const SORT_OPTIONS: LuxurySelectOption[] = [
  { id: "TRENDING_DESC", label: "Tendances", hint: "Les plus actifs maintenant", icon: Flame, accent: "text-accent-hover" },
  { id: "POPULARITY_DESC", label: "Popularité", hint: "Les plus suivis", icon: TrendingUp, accent: "text-sky-400" },
  { id: "SCORE_DESC", label: "Meilleures notes", hint: "Classement critique", icon: Star, accent: "text-[#F0B95B]" },
  { id: "FAVOURITES_DESC", label: "Coups de cœur", hint: "Les plus aimés", icon: Heart, accent: "text-pink-400" },
  { id: "START_DATE_DESC", label: "Plus récents", hint: "Nouvelles sorties", icon: Clock, accent: "text-emerald-400" },
];

interface DiscoverClientProps {
  initialItems: MediaItem[];
  initialTotal: number;
  initialDegraded?: boolean;
  dataAt: number;
}

export function DiscoverClient({
  initialItems,
  initialTotal,
  initialDegraded = false,
  dataAt,
}: DiscoverClientProps) {
  const searchParams = useSearchParams();
  const searchParamsKey = searchParams.toString();
  const { library, contentLanguage } = useShiori();
  const { t, tr, locale, tGenre, tFormat, tSeason, tMediaStatus } = useTranslation();

  const animeFormatOptions = useMemo<LuxurySelectOption[]>(
    () =>
      ANIME_FORMATS.map((o) => ({
        ...o,
        label: o.id === "ALL" ? tr("Tous les formats") : tFormat(o.id),
        hint: o.hint ? tr(o.hint) : undefined,
      })),
    [tFormat, tr]
  );
  const mangaFormatOptions = useMemo<LuxurySelectOption[]>(
    () =>
      MANGA_FORMATS.map((o) => ({
        ...o,
        label: o.id === "ALL" ? tr("Tous les formats") : tFormat(o.id),
        hint: o.hint ? tr(o.hint) : undefined,
      })),
    [tFormat, tr]
  );
  const seasonOptions = useMemo<LuxurySelectOption[]>(
    () =>
      SEASON_OPTIONS.map((o) => ({
        ...o,
        label: o.id === "ALL" ? tr("Toutes les saisons") : tSeason(o.id),
        hint: o.hint ? tr(o.hint) : undefined,
      })),
    [tSeason, tr]
  );
  const statusOptions = useMemo<LuxurySelectOption[]>(
    () =>
      STATUS_OPTIONS.map((o) => ({
        ...o,
        label: o.id === "ALL" ? tr("Tous statuts") : tMediaStatus(o.id),
        hint: o.hint ? tr(o.hint) : undefined,
      })),
    [tMediaStatus, tr]
  );
  const minScoreOptions = useMemo<LuxurySelectOption[]>(
    () =>
      MIN_SCORE_OPTIONS.map((o) => ({
        ...o,
        label: tr(o.label),
      })),
    [tr]
  );
  const sortOptions = useMemo<LuxurySelectOption[]>(
    () =>
      SORT_OPTIONS.map((o) => ({
        ...o,
        label: tr(o.label),
        hint: o.hint ? tr(o.hint) : undefined,
      })),
    [tr]
  );

  const yearCopy = useMemo(() => getYearFilterCopy(contentLanguage), [contentLanguage]);
  const yearEraOptions = useMemo(() => getYearEraOptions(contentLanguage), [contentLanguage]);
  const yearSelectOptions = useMemo<LuxurySelectOption[]>(() => {
    return [
      { id: "ALL", label: yearCopy.allLabel },
      { id: "__eras_header__", label: yearCopy.erasGroupLabel, groupHeader: true },
      ...yearEraOptions.map((era) => ({
        id: era.id,
        label: era.label,
        hint: era.hint,
        colSpan: 2 as const,
      })),
      { id: "__years_header__", label: yearCopy.yearsGroupLabel, groupHeader: true },
      ...INDIVIDUAL_YEARS.map((y) => ({ id: y, label: y })),
    ];
  }, [yearCopy, yearEraOptions]);

  // Compute initial state synchronously from URL params when present (Back button & deep links)
  const initialStateRef = useRef<PersistedDiscoverState | null>(null);
  if (initialStateRef.current === null) {
    initialStateRef.current = searchParamsKey
      ? searchParamsToDiscoverState(
          new URLSearchParams(searchParamsKey),
          undefined,
          MOOD_PRESETS
        )
      : DEFAULT_DISCOVER_STATE;
  }
  const init = initialStateRef.current;

  const [hideInLibrary, setHideInLibrary] = useState(init.hideInLibrary);
  const [type, setType] = useState<MediaType>(init.type);
  const [search, setSearch] = useState(init.search);
  const [debouncedSearch, setDebouncedSearch] = useState(init.search);

  // Multi-select Genres & Independent Per-Genre Min Intensity (Record<string, number>)
  const [selectedGenres, setSelectedGenres] = useState<string[]>(init.selectedGenres);
  const [genreMinRanks, setGenreMinRanks] = useState<Record<string, number>>(
    init.genreMinRanks
  );
  const [debouncedGenreMinRanks, setDebouncedGenreMinRanks] = useState<
    Record<string, number>
  >(init.genreMinRanks);
  const [selectedTags, setSelectedTags] = useState<string[]>(init.selectedTags);
  const [activeMoodId, setActiveMoodId] = useState<string | null>(init.activeMoodId);
  const [activeCategory, setActiveCategory] = useState<TagCategory["id"]>(init.activeCategory);
  const [situationGroup, setSituationGroup] = useState<SituationGroupId>(init.situationGroup);
  const [scenarioGroup, setScenarioGroup] = useState<ScenarioGroupId>("ALL");
  const [tagSearch, setTagSearch] = useState("");

  // Structured Luxury Dropdown Filters
  const [year, setYear] = useState(init.year);
  const [customYearFrom, setCustomYearFrom] = useState(() => {
    const p = parseYearFilter(init.year);
    return p?.minYear ? String(p.minYear) : "";
  });
  const [customYearTo, setCustomYearTo] = useState(() => {
    const p = parseYearFilter(init.year);
    return p?.maxYear ? String(p.maxYear) : "";
  });
  const [season, setSeason] = useState(init.season);
  const [format, setFormat] = useState(init.format);
  const [status, setStatus] = useState(init.status);
  const [minScore, setMinScore] = useState(init.minScore);
  const [maxScore, setMaxScore] = useState(init.maxScore);
  const [minUnits, setMinUnits] = useState(init.minUnits);
  const [maxUnits, setMaxUnits] = useState(init.maxUnits);
  const [debouncedMinUnits, setDebouncedMinUnits] = useState(init.minUnits);
  const [debouncedMaxUnits, setDebouncedMaxUnits] = useState(init.maxUnits);
  const [sort, setSort] = useState(init.sort);
  const [showFilters, setShowFilters] = useState(init.showFilters);
  const [showMoods, setShowMoods] = useState(init.showMoods);
  const [filtersReady, setFiltersReady] = useState(false);

  const [items, setItems] = useState<MediaItem[]>(initialItems);
  const [loadError, setLoadError] = useState(initialDegraded);
  const [total, setTotal] = useState<number>(initialTotal);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(true);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const reqIdRef = useRef(0);
  const didInitRef = useRef(false);
  const lastWrittenQsRef = useRef<string | null>(null);
  const itemsRef = useRef<MediaItem[]>(initialItems);
  const pageRef = useRef(1);
  const totalRef = useRef(initialTotal);
  const hasNextPageRef = useRef<boolean>(true);
  const prevQueryKeyRef = useRef<string | null>(null);
  const isRestoringScrollRef = useRef(false);
  const navigatingAwayRef = useRef(false);
  const scrollCleanupRef = useRef<(() => void) | null>(null);

  const applyDiscoverState = useCallback((next: PersistedDiscoverState) => {
    setType(next.type);
    setSearch(next.search);
    setDebouncedSearch(next.search);
    setSelectedGenres(next.selectedGenres);
    setGenreMinRanks(next.genreMinRanks);
    setDebouncedGenreMinRanks(next.genreMinRanks);
    setSelectedTags(next.selectedTags);
    setActiveMoodId(next.activeMoodId);
    setActiveCategory(next.activeCategory);
    setSituationGroup(next.situationGroup);
    setYear(next.year);
    const parsedInitYear = parseYearFilter(next.year);
    setCustomYearFrom(parsedInitYear?.minYear ? String(parsedInitYear.minYear) : "");
    setCustomYearTo(parsedInitYear?.maxYear ? String(parsedInitYear.maxYear) : "");
    setSeason(next.season);
    setFormat(next.format);
    setStatus(next.status);
    setMinScore(next.minScore);
    setMaxScore(next.maxScore);
    setMinUnits(next.minUnits);
    setMaxUnits(next.maxUnits);
    setDebouncedMinUnits(next.minUnits.trim());
    setDebouncedMaxUnits(next.maxUnits.trim());
    setSort(next.sort);
    setHideInLibrary(next.hideInLibrary);
    setShowFilters(next.showFilters);
    setShowMoods(next.showMoods);
  }, []);

  // Restore saved filters on mount (Priority 1: URL query params; Priority 2: sessionStorage fallback)
  useEffect(() => {
    if (didInitRef.current && lastWrittenQsRef.current === searchParamsKey) {
      return;
    }

    const saved = readSessionState<PersistedDiscoverState>(FILTER_STORAGE_KEYS.discover);

    if (!didInitRef.current) {
      didInitRef.current = true;
      if (searchParamsKey) {
        const parsed = searchParamsToDiscoverState(
          new URLSearchParams(searchParamsKey),
          {
            activeCategory: saved?.activeCategory,
            situationGroup: saved?.situationGroup,
            showFilters: saved?.showFilters,
            showMoods: saved?.showMoods,
          },
          MOOD_PRESETS
        );
        applyDiscoverState(parsed);
      } else if (saved) {
        applyDiscoverState(sanitizeDiscoverState(saved, MOOD_PRESETS));
      }
      setFiltersReady(true);
      return;
    }

    // Subsequent external URL navigation while mounted (e.g. clicking a genre or mood deep link)
    if (searchParamsKey) {
      applyDiscoverState(
        searchParamsToDiscoverState(
          new URLSearchParams(searchParamsKey),
          undefined,
          MOOD_PRESETS
        )
      );
    }
  }, [searchParamsKey, applyDiscoverState]);

  // Persist active discover filters to URL (replaceState) & sessionStorage so Back / revisit never loses them
  useEffect(() => {
    if (!filtersReady) return;
    const snapshot: PersistedDiscoverState = {
      type,
      search: debouncedSearch,
      selectedGenres,
      genreMinRanks: normalizeGenreMinRanks(debouncedGenreMinRanks, selectedGenres),
      selectedTags,
      activeMoodId,
      activeCategory,
      situationGroup,
      year,
      season,
      format,
      status,
      minScore,
      maxScore,
      minUnits: debouncedMinUnits,
      maxUnits: debouncedMaxUnits,
      sort,
      hideInLibrary,
      showFilters,
      showMoods,
    };
    const qs = syncUrlSearchParams("/discover", discoverStateToSearchParams(snapshot));
    lastWrittenQsRef.current = qs;

    if (qs || showFilters || showMoods) {
      writeSessionState(FILTER_STORAGE_KEYS.discover, snapshot);
    } else {
      clearSessionState(FILTER_STORAGE_KEYS.discover);
    }
  }, [
    filtersReady,
    type,
    debouncedSearch,
    selectedGenres,
    debouncedGenreMinRanks,
    selectedTags,
    activeMoodId,
    activeCategory,
    situationGroup,
    year,
    season,
    format,
    status,
    minScore,
    maxScore,
    debouncedMinUnits,
    debouncedMaxUnits,
    sort,
    hideInLibrary,
    showFilters,
    showMoods,
  ]);

  // Debounce search text, genre intensity slider & episode/chapter custom inputs
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 260);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedGenreMinRanks(genreMinRanks), 180);
    return () => clearTimeout(t);
  }, [genreMinRanks]);

  const encodedDebouncedGenreRanks = useMemo(
    () => serializeGenreMinRanks(debouncedGenreMinRanks, selectedGenres),
    [debouncedGenreMinRanks, selectedGenres]
  );

  const searchAliasPreview = useMemo(() => resolveSearchAlias(search), [search]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedMinUnits(minUnits.trim());
      setDebouncedMaxUnits(maxUnits.trim());
    }, 260);
    return () => clearTimeout(t);
  }, [minUnits, maxUnits]);

  const baseQueryKey = useMemo(() => {
    const qs = new URLSearchParams({
      action: "discover",
      type,
      sort,
      perPage: "24",
    });
    if (debouncedSearch.trim()) qs.set("search", debouncedSearch.trim());
    if (selectedGenres.length > 0) {
      qs.set("genres", selectedGenres.join(","));
      if (encodedDebouncedGenreRanks) {
        qs.set("genreRanks", encodedDebouncedGenreRanks);
      }
    }
    if (selectedTags.length > 0) qs.set("tags", selectedTags.join(","));
    if (minScore !== "ALL") qs.set("minScore", minScore);
    if (maxScore !== "ALL") qs.set("maxScore", maxScore);
    if (type === "ANIME") {
      if (debouncedMinUnits && Number(debouncedMinUnits) > 0) {
        qs.set("minEpisodes", debouncedMinUnits);
      }
      if (debouncedMaxUnits && Number(debouncedMaxUnits) > 0) {
        qs.set("maxEpisodes", debouncedMaxUnits);
      }
    } else {
      if (debouncedMinUnits && Number(debouncedMinUnits) > 0) {
        qs.set("minChapters", debouncedMinUnits);
      }
      if (debouncedMaxUnits && Number(debouncedMaxUnits) > 0) {
        qs.set("maxChapters", debouncedMaxUnits);
      }
    }
    if (year !== "ALL") qs.set("year", year);
    if (season !== "ALL" && type === "ANIME") qs.set("season", season);
    if (format !== "ALL") qs.set("format", format);
    if (status !== "ALL") qs.set("status", status);
    return qs.toString();
  }, [
    type,
    debouncedSearch,
    selectedGenres,
    encodedDebouncedGenreRanks,
    selectedTags,
    minScore,
    maxScore,
    debouncedMinUnits,
    debouncedMaxUnits,
    year,
    season,
    format,
    status,
    sort,
  ]);

  const compactMediaForCache = useCallback(
    (list: readonly MediaItem[]): MediaItem[] =>
      list.map((item) => ({
        ...item,
        description: null,
        tags: undefined,
      })),
    []
  );

  const baseQueryKeyRef = useRef(baseQueryKey);
  useEffect(() => {
    baseQueryKeyRef.current = baseQueryKey;
  }, [baseQueryKey]);

  const saveDiscoverScrollNow = useCallback((overrideScrollY?: number) => {
    if (typeof window === "undefined" || isRestoringScrollRef.current) return;
    if (navigatingAwayRef.current && overrideScrollY === undefined) return;
    if (window.location.pathname !== "/discover") return;

    const y = Math.round(overrideScrollY ?? window.scrollY);
    if (y <= 0 && pageRef.current <= 1) {
      clearSessionState(FILTER_STORAGE_KEYS.discoverScroll);
      return;
    }
    writeSessionState<DiscoverScrollSnapshot>(FILTER_STORAGE_KEYS.discoverScroll, {
      queryKey: baseQueryKeyRef.current,
      scrollY: Math.max(0, y),
      page: pageRef.current,
      itemCount: itemsRef.current.length,
      savedAt: Date.now(),
    });
  }, []);

  const persistCurrentResultsToCache = useCallback(
    (queryKey: string, list: readonly MediaItem[], targetPage: number, nextHasPage: boolean, nextTotal: number) => {
      if (list.length === 0) return;
      discoverQueryCache.set(queryKey, {
        items: compactMediaForCache(list),
        hasNextPage: nextHasPage,
        total: nextTotal,
        page: targetPage,
      });
    },
    [compactMediaForCache]
  );

  const handleCardNavigationCapture = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest('a[href^="/media/"], a[href^="/anime/"]');
      if (!anchor) return;
      // Ignore modified clicks that open in a new tab
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;

      const currentY = Math.round(window.scrollY);
      // Cancel any ongoing scroll restoration so we save the real live position
      if (scrollCleanupRef.current) {
        scrollCleanupRef.current();
        scrollCleanupRef.current = null;
      }

      // Freeze scroll/cache mutations from route-exit scrollTo(0, 0) or late in-flight fetches
      navigatingAwayRef.current = true;
      window.setTimeout(() => {
        navigatingAwayRef.current = false;
      }, 2500);

      persistCurrentResultsToCache(
        baseQueryKeyRef.current,
        itemsRef.current,
        pageRef.current,
        hasNextPageRef.current,
        totalRef.current
      );

      writeSessionState<DiscoverScrollSnapshot>(FILTER_STORAGE_KEYS.discoverScroll, {
        queryKey: baseQueryKeyRef.current,
        scrollY: Math.max(0, currentY),
        page: pageRef.current,
        itemCount: itemsRef.current.length,
        savedAt: Date.now(),
      });
    },
    [persistCurrentResultsToCache]
  );

  const restoreScrollPosition = useCallback((targetY: number) => {
    if (typeof window === "undefined" || targetY <= 0) return;

    // Cancel any previous restoration timers/listeners
    if (scrollCleanupRef.current) {
      scrollCleanupRef.current();
      scrollCleanupRef.current = null;
    }

    isRestoringScrollRef.current = true;
    let cancelled = false;
    const timers: number[] = [];
    let raf1 = 0;
    let raf2 = 0;
    let resizeObs: ResizeObserver | null = null;

    const cleanup = () => {
      if (cancelled) return;
      cancelled = true;
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      timers.forEach((id) => window.clearTimeout(id));
      if (resizeObs) {
        resizeObs.disconnect();
        resizeObs = null;
      }
      window.removeEventListener("wheel", onUserInteract);
      window.removeEventListener("touchstart", onUserInteract);
      window.removeEventListener("pointerdown", onUserInteract);
      window.removeEventListener("keydown", onKeyInteract);
      window.removeEventListener("scroll", onUnexpectedReset);
      isRestoringScrollRef.current = false;
      if (scrollCleanupRef.current === cleanup) {
        scrollCleanupRef.current = null;
      }
    };

    const onUserInteract = () => cleanup();
    const onKeyInteract = (e: KeyboardEvent) => {
      if (
        e.key === "ArrowDown" ||
        e.key === "ArrowUp" ||
        e.key === "PageDown" ||
        e.key === "PageUp" ||
        e.key === "Space" ||
        e.key === "Home" ||
        e.key === "End"
      ) {
        cleanup();
      }
    };

    const jumpNow = () => {
      if (cancelled) return;
      const maxScrollable = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight
      );
      if (maxScrollable <= 0) return;
      const clampedY = Math.min(targetY, maxScrollable);
      if (Math.abs(window.scrollY - clampedY) > 2) {
        window.scrollTo({
          top: clampedY,
          left: 0,
          behavior: "instant" as ScrollBehavior,
        });
      }
    };

    // Counteract Next.js App Router's delayed post-navigation window.scrollTo(0, 0)
    const onUnexpectedReset = () => {
      if (cancelled) return;
      if (window.scrollY < Math.min(targetY * 0.5, 80)) {
        window.requestAnimationFrame(jumpNow);
      }
    };

    window.addEventListener("wheel", onUserInteract, { passive: true });
    window.addEventListener("touchstart", onUserInteract, { passive: true });
    window.addEventListener("pointerdown", onUserInteract, { passive: true });
    window.addEventListener("keydown", onKeyInteract);
    window.addEventListener("scroll", onUnexpectedReset, { passive: true });

    if (typeof ResizeObserver !== "undefined" && document.body) {
      resizeObs = new ResizeObserver(() => {
        jumpNow();
      });
      resizeObs.observe(document.body);
    }

    scrollCleanupRef.current = cleanup;

    raf1 = window.requestAnimationFrame(() => {
      jumpNow();
      raf2 = window.requestAnimationFrame(() => {
        jumpNow();
      });
    });

    // Re-apply across initial paint & Next.js router settle window, cancelling immediately on user input
    timers.push(window.setTimeout(jumpNow, 60));
    timers.push(window.setTimeout(jumpNow, 160));
    timers.push(window.setTimeout(jumpNow, 320));
    timers.push(window.setTimeout(jumpNow, 520));
    timers.push(window.setTimeout(jumpNow, 760));
    timers.push(window.setTimeout(cleanup, 900));
  }, []);

  useEffect(() => {
    return () => {
      if (scrollCleanupRef.current) {
        scrollCleanupRef.current();
      }
    };
  }, []);

  // Track live scroll position (throttled) so browser Back always lands back at the exact spot
  useEffect(() => {
    if (!filtersReady || typeof window === "undefined") return;
    let timer: number | null = null;
    const onScroll = () => {
      if (isRestoringScrollRef.current || navigatingAwayRef.current) return;
      if (window.location.pathname !== "/discover") return;
      if (timer !== null) return;
      timer = window.setTimeout(() => {
        timer = null;
        if (isRestoringScrollRef.current || navigatingAwayRef.current) return;
        if (window.location.pathname !== "/discover") return;
        saveDiscoverScrollNow(window.scrollY);
      }, 140);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [filtersReady, saveDiscoverScrollNow]);

  const fetchResults = useCallback(
    async (
      targetPage: number,
      append: boolean,
      options?: { restoreScrollY?: number }
    ) => {
      const reqId = ++reqIdRef.current;
      if (append) setLoadingMore(true);
      else setLoading(true);
      setLoadError(false);

      try {
        const res = await catalogueFetch(`/api/anilist?${baseQueryKey}&page=${targetPage}`);
        if (!res.ok) throw new Error("fetch failed");
        const data = await res.json();
        if (reqId !== reqIdRef.current || navigatingAwayRef.current) return;

        // The built-in catalog holds a few titles only: never pass it off as the next page
        if (data.degraded && append) throw new Error("AniList unavailable");
        setLoadError(Boolean(data.degraded));

        const nextItems: MediaItem[] = data.items ?? [];
        const nextHasPage = Boolean(data.hasNextPage);
        const nextTotal = Number(data.total ?? nextItems.length ?? 0);

        const mergedItems = append
          ? mergeUniqueMediaItems(itemsRef.current, nextItems)
          : nextItems;

        itemsRef.current = mergedItems;
        pageRef.current = targetPage;
        totalRef.current = nextTotal;
        hasNextPageRef.current = nextHasPage;

        if (!data.degraded) {
          persistCurrentResultsToCache(
            baseQueryKey,
            mergedItems,
            targetPage,
            nextHasPage,
            nextTotal
          );
        }

        setItems(mergedItems);
        setHasNextPage(nextHasPage);
        setTotal(nextTotal);
        setPage(targetPage);

        if (append) {
          saveDiscoverScrollNow();
        } else if (options?.restoreScrollY && options.restoreScrollY > 0) {
          restoreScrollPosition(options.restoreScrollY);
        }
      } catch {
        if (reqId !== reqIdRef.current || navigatingAwayRef.current) return;
        setLoadError(true);
        if (!append) {
          // The titles on screen answer the previous filters
          itemsRef.current = [];
          setItems([]);
          setTotal(0);
          setHasNextPage(false);
        }
      } finally {
        if (reqId === reqIdRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [
      baseQueryKey,
      persistCurrentResultsToCache,
      restoreScrollPosition,
      saveDiscoverScrollNow,
    ]
  );

  // Hydrate multi-page cached items + scroll position on Back return, or fetch clean page 1 on filter change
  useEffect(() => {
    if (!filtersReady) return;

    const isInitialMount = prevQueryKeyRef.current === null;
    prevQueryKeyRef.current = baseQueryKey;

    if (!isInitialMount) {
      // Active filter change or "Tout effacer": clear saved scroll & start fresh from page 1
      clearSessionState(FILTER_STORAGE_KEYS.discoverScroll);
      pageRef.current = 1;
      void fetchResults(1, false);
      return;
    }

    const savedScroll = readSessionState<DiscoverScrollSnapshot>(
      FILTER_STORAGE_KEYS.discoverScroll
    );
    const matchingScroll =
      savedScroll &&
      savedScroll.queryKey === baseQueryKey &&
      isFreshScrollSnapshot(savedScroll)
        ? savedScroll
        : null;

    const cached = discoverQueryCache.get(baseQueryKey);
    const hasCachedItems = Boolean(
      cached && Array.isArray(cached.items) && cached.items.length > 0
    );

    if (hasCachedItems && cached) {
      const cachedItems = cached.items as MediaItem[];
      const cachedPage = Math.max(
        1,
        Number(cached.page ?? Math.ceil(cachedItems.length / 24))
      );
      const cachedTotal = Number(cached.total ?? cachedItems.length);
      const cachedHasNext = Boolean(cached.hasNextPage);

      // Invalidate any in-flight request before restoring cached multi-page snapshot
      const reqId = ++reqIdRef.current;
      itemsRef.current = cachedItems;
      pageRef.current = cachedPage;
      totalRef.current = cachedTotal;
      hasNextPageRef.current = cachedHasNext;
      setItems(cachedItems);
      setHasNextPage(cachedHasNext);
      setTotal(cachedTotal);
      setPage(cachedPage);
      setLoading(false);
      setLoadingMore(false);

      if (matchingScroll) {
        const targetPages = Math.min(Math.max(1, matchingScroll.page), 8);
        if (targetPages > cachedPage && cachedHasNext) {
          void (async () => {
            setLoadingMore(true);
            try {
              let accumulated = cachedItems;
              let currentHasNext: boolean = cachedHasNext;
              let currentTotal = cachedTotal;
              let lastLoadedPage = cachedPage;

              for (let p = cachedPage + 1; p <= targetPages && currentHasNext; p++) {
                const res = await catalogueFetch(`/api/anilist?${baseQueryKey}&page=${p}`);
                if (!res.ok || reqId !== reqIdRef.current) break;
                const data = await res.json();
                if (reqId !== reqIdRef.current || navigatingAwayRef.current) return;
                const pageItems: MediaItem[] = data.items ?? [];
                accumulated = mergeUniqueMediaItems(accumulated, pageItems);
                currentHasNext = Boolean(data.hasNextPage);
                currentTotal = Number(data.total ?? currentTotal);
                lastLoadedPage = p;
              }

              if (reqId !== reqIdRef.current || navigatingAwayRef.current) return;
              itemsRef.current = accumulated;
              pageRef.current = lastLoadedPage;
              totalRef.current = currentTotal;
              hasNextPageRef.current = currentHasNext;
              persistCurrentResultsToCache(
                baseQueryKey,
                accumulated,
                lastLoadedPage,
                currentHasNext,
                currentTotal
              );
              setItems(accumulated);
              setHasNextPage(currentHasNext);
              setTotal(currentTotal);
              setPage(lastLoadedPage);
            } finally {
              if (reqId === reqIdRef.current) {
                setLoadingMore(false);
              }
            }
            if (matchingScroll.scrollY > 0) {
              restoreScrollPosition(matchingScroll.scrollY);
            }
          })();
        } else if (matchingScroll.scrollY > 0) {
          restoreScrollPosition(matchingScroll.scrollY);
        }
      }
      return;
    }

    // Cache miss on Back return after multi-page "Charger plus": rebuild pages 1..N then jump back
    if (matchingScroll && matchingScroll.page > 1) {
      const reqId = ++reqIdRef.current;
      const targetPages = Math.min(matchingScroll.page, 8);
      setLoading(true);
      void (async () => {
        try {
          let accumulated: MediaItem[] = [];
          let currentHasNext = true;
          let currentTotal = 0;
          let lastLoadedPage = 1;

          for (let p = 1; p <= targetPages && currentHasNext; p++) {
            const res = await catalogueFetch(`/api/anilist?${baseQueryKey}&page=${p}`);
            if (!res.ok || reqId !== reqIdRef.current) break;
            const data = await res.json();
            if (reqId !== reqIdRef.current || navigatingAwayRef.current) return;
            const pageItems: MediaItem[] = data.items ?? [];
            accumulated = mergeUniqueMediaItems(accumulated, pageItems);
            currentHasNext = Boolean(data.hasNextPage);
            currentTotal = Number(data.total ?? accumulated.length);
            lastLoadedPage = p;
          }

          if (reqId !== reqIdRef.current || navigatingAwayRef.current) return;
          if (accumulated.length > 0) {
            itemsRef.current = accumulated;
            pageRef.current = lastLoadedPage;
            totalRef.current = currentTotal;
            hasNextPageRef.current = currentHasNext;
            persistCurrentResultsToCache(
              baseQueryKey,
              accumulated,
              lastLoadedPage,
              currentHasNext,
              currentTotal
            );
            setItems(accumulated);
            setHasNextPage(currentHasNext);
            setTotal(currentTotal);
            setPage(lastLoadedPage);
            if (matchingScroll.scrollY > 0) {
              restoreScrollPosition(matchingScroll.scrollY);
            }
          } else {
            setLoadError(true);
          }
        } catch {
          if (reqId === reqIdRef.current) setLoadError(true);
        } finally {
          if (reqId === reqIdRef.current) {
            setLoading(false);
          }
        }
      })();
      return;
    }

    // Fresh default SSR landing: seed cache with SSR initialItems immediately (avoids racing with quick "Charger plus")
    const isDefaultTrendingQuery =
      baseQueryKey === "action=discover&type=ANIME&sort=TRENDING_DESC&perPage=24";
    if (isDefaultTrendingQuery && initialItems.length > 0 && Date.now() - dataAt < STALE_AFTER_MS) {
      itemsRef.current = initialItems;
      pageRef.current = 1;
      totalRef.current = initialTotal;
      hasNextPageRef.current = true;
      persistCurrentResultsToCache(
        baseQueryKey,
        initialItems,
        1,
        true,
        initialTotal
      );
      if (matchingScroll && matchingScroll.scrollY > 0) {
        restoreScrollPosition(matchingScroll.scrollY);
      }
      return;
    }

    void fetchResults(1, false, {
      restoreScrollY: matchingScroll?.scrollY,
    });
  }, [
    filtersReady,
    baseQueryKey,
    fetchResults,
    initialItems,
    initialTotal,
    dataAt,
    persistCurrentResultsToCache,
    restoreScrollPosition,
  ]);

  const handleTypeSwitch = (next: MediaType) => {
    setType(next);
    setFormat("ALL");
    setMinUnits("");
    setMaxUnits("");
    if (next === "MANGA") setSeason("ALL");
  };

  const toggleGenre = (id: string) => {
    setActiveMoodId(null);
    setSelectedGenres((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((g) => g !== id) : [...prev, id];
      setGenreMinRanks((curr) => {
        if (exists) {
          const rest = { ...curr };
          delete rest[id];
          return rest;
        }
        return { ...curr, [id]: curr[id] ?? 0 };
      });
      if (exists) {
        setDebouncedGenreMinRanks((curr) => {
          const rest = { ...curr };
          delete rest[id];
          return rest;
        });
      }
      return next;
    });
  };

  const toggleGenreFocus = (genreId: string) => {
    setActiveMoodId(null);
    if (!selectedGenres.includes(genreId)) {
      setSelectedGenres((prev) => [...prev, genreId]);
    }
    setGenreMinRanks((curr) => {
      const isCurrentlyFull = (curr[genreId] ?? 0) >= FULL_GENRE_FOCUS_RANK;
      const updated = {
        ...curr,
        [genreId]: isCurrentlyFull ? 0 : FULL_GENRE_FOCUS_RANK,
      };
      setDebouncedGenreMinRanks(updated);
      return updated;
    });
  };

  const toggleTag = (id: string) => {
    setActiveMoodId(null);
    setSelectedTags((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]
    );
  };

  const applyYearSelection = useCallback((nextYear: string) => {
    setYear(nextYear);
    const parsed = parseYearFilter(nextYear);
    if (!parsed || parsed.exactYear !== undefined) {
      setCustomYearFrom("");
      setCustomYearTo("");
    } else {
      setCustomYearFrom(parsed.minYear ? String(parsed.minYear) : "");
      setCustomYearTo(parsed.maxYear ? String(parsed.maxYear) : "");
    }
  }, []);

  const handleCustomYearInput = useCallback((fromVal: string, toVal: string) => {
    const cleanFrom = fromVal.replace(/[^\d]/g, "").slice(0, 4);
    const cleanTo = toVal.replace(/[^\d]/g, "").slice(0, 4);
    setCustomYearFrom(cleanFrom);
    setCustomYearTo(cleanTo);

    const fromValid = cleanFrom.length === 4 ? Number(cleanFrom) : null;
    const toValid = cleanTo.length === 4 ? Number(cleanTo) : null;

    if (!cleanFrom && !cleanTo) {
      setYear("ALL");
      return;
    }
    if (fromValid && toValid) {
      const a = Math.min(fromValid, toValid);
      const b = Math.max(fromValid, toValid);
      setYear(a === b ? String(a) : `${a}-${b}`);
    } else if (fromValid && !cleanTo) {
      setYear(`${fromValid}+`);
    } else if (toValid && !cleanFrom) {
      setYear(`-${toValid}`);
    }
  }, []);

  const resetAll = () => {
    setSearch("");
    setDebouncedSearch("");
    setActiveMoodId(null);
    setSelectedGenres([]);
    setGenreMinRanks({});
    setDebouncedGenreMinRanks({});
    setSelectedTags([]);
    setTagSearch("");
    setYear("ALL");
    setCustomYearFrom("");
    setCustomYearTo("");
    setSeason("ALL");
    setFormat("ALL");
    setStatus("ALL");
    setMinScore("ALL");
    setMaxScore("ALL");
    setMinUnits("");
    setMaxUnits("");
    setDebouncedMinUnits("");
    setDebouncedMaxUnits("");
    setSort("TRENDING_DESC");
  };

  const hasUnitFilter = Boolean(debouncedMinUnits || debouncedMaxUnits);
  const unitShortLabel = type === "ANIME" ? t("common.epShort") : t("common.chShort");
  const lengthPresets = useMemo<LengthPreset[]>(() => {
    const raw = type === "ANIME" ? ANIME_LENGTH_PRESETS : MANGA_LENGTH_PRESETS;
    return raw.map((p) => ({
      ...p,
      label:
        p.id === "ALL"
          ? tr("Tous")
          : p.min && p.max
            ? `${p.min} – ${p.max} ${unitShortLabel}`
            : p.max
              ? `≤ ${p.max} ${unitShortLabel}`
              : `${p.min}+ ${unitShortLabel}`,
      hint: tr(p.hint),
    }));
  }, [type, tr, unitShortLabel]);

  const activeLengthPresetId = useMemo(() => {
    const match = lengthPresets.find(
      (p) => p.min === minUnits.trim() && p.max === maxUnits.trim()
    );
    if (match) return match.id;
    // Also match when user came from URL ?maxEpisodes=13 without minEpisodes
    if (!minUnits.trim() && maxUnits.trim() === "13" && type === "ANIME") {
      return "UNDER_13";
    }
    return hasUnitFilter ? "CUSTOM" : "ALL";
  }, [lengthPresets, minUnits, maxUnits, type, hasUnitFilter]);

  const formatUnitRangeLabel = () => {
    if (debouncedMinUnits && debouncedMaxUnits) {
      return `${debouncedMinUnits} – ${debouncedMaxUnits} ${unitShortLabel}`;
    }
    if (debouncedMaxUnits) return `≤ ${debouncedMaxUnits} ${unitShortLabel}`;
    if (debouncedMinUnits) return `${debouncedMinUnits}+ ${unitShortLabel}`;
    return "";
  };

  const activeGenreRankCount = selectedGenres.filter(
    (g) => (debouncedGenreMinRanks[g] ?? 0) > 0
  ).length;

  const activeFilterCount =
    selectedGenres.length +
    activeGenreRankCount +
    selectedTags.length +
    (year !== "ALL" ? 1 : 0) +
    (season !== "ALL" ? 1 : 0) +
    (format !== "ALL" ? 1 : 0) +
    (status !== "ALL" ? 1 : 0) +
    (minScore !== "ALL" ? 1 : 0) +
    (maxScore !== "ALL" ? 1 : 0) +
    (hasUnitFilter ? 1 : 0);

  const hasActiveFilters = Boolean(debouncedSearch.trim()) || activeFilterCount > 0;
  const formats = type === "ANIME" ? animeFormatOptions : mangaFormatOptions;

  const isAmbianceSelected = useCallback(
    (item: { presetGenres?: string[]; presetTags?: string[]; id: string }) => {
      const pGenres = item.presetGenres ?? [];
      const pTags = item.presetTags ?? [];
      if (pGenres.length === 0 && pTags.length === 0) {
        return selectedTags.includes(item.id);
      }
      return (
        pGenres.every((g) => selectedGenres.includes(g)) &&
        pTags.every((tg) => selectedTags.includes(tg))
      );
    },
    [selectedGenres, selectedTags]
  );

  const toggleAmbiance = useCallback(
    (
      item: { presetGenres?: string[]; presetTags?: string[]; id: string },
      exclusiveGroup?: readonly TagOption[]
    ) => {
      setActiveMoodId(null);
      const pGenres = item.presetGenres ?? [];
      const pTags = item.presetTags ?? [];
      if (pGenres.length === 0 && pTags.length === 0) {
        setSelectedTags((prev) =>
          prev.includes(item.id) ? prev.filter((t) => t !== item.id) : [...prev, item.id]
        );
        return;
      }

      const active =
        pGenres.every((g) => selectedGenres.includes(g)) &&
        pTags.every((tg) => selectedTags.includes(tg));

      // Compute genres/tags owned by other currently active scenarios so switching never leaves parasites behind
      const otherActiveGenres = new Set<string>();
      const otherActiveTags = new Set<string>();
      if (exclusiveGroup && !active) {
        for (const other of exclusiveGroup) {
          if (other.id === item.id) continue;
          const oG = other.presetGenres ?? [];
          const oT = other.presetTags ?? [];
          if (oG.length === 0 && oT.length === 0) continue;
          const isOtherActive =
            oG.every((g) => selectedGenres.includes(g)) &&
            oT.every((tg) => selectedTags.includes(tg));
          if (isOtherActive) {
            oG.forEach((g) => otherActiveGenres.add(g));
            oT.forEach((tg) => otherActiveTags.add(tg));
          }
        }
      }

      if (active) {
        if (pGenres.length > 0) {
          setSelectedGenres((prev) => prev.filter((g) => !pGenres.includes(g)));
          setGenreMinRanks((prev) => {
            const next = { ...prev };
            for (const g of pGenres) delete next[g];
            return next;
          });
          setDebouncedGenreMinRanks((prev) => {
            const next = { ...prev };
            for (const g of pGenres) delete next[g];
            return next;
          });
        }
        if (pTags.length > 0) {
          setSelectedTags((prev) => prev.filter((tg) => !pTags.includes(tg)));
        }
      } else {
        setSelectedGenres((prev) => {
          const cleaned = prev.filter((g) => !otherActiveGenres.has(g));
          return Array.from(new Set([...cleaned, ...pGenres]));
        });
        if (otherActiveGenres.size > 0 || pGenres.length > 0) {
          setGenreMinRanks((prev) => {
            const next = { ...prev };
            for (const g of otherActiveGenres) {
              if (!pGenres.includes(g)) delete next[g];
            }
            for (const g of pGenres) {
              if (next[g] === undefined) next[g] = 0;
            }
            return next;
          });
          setDebouncedGenreMinRanks((prev) => {
            const next = { ...prev };
            for (const g of otherActiveGenres) {
              if (!pGenres.includes(g)) delete next[g];
            }
            for (const g of pGenres) {
              if (next[g] === undefined) next[g] = 0;
            }
            return next;
          });
        }
        setSelectedTags((prev) => {
          const cleaned = prev.filter((tg) => !otherActiveTags.has(tg));
          return Array.from(new Set([...cleaned, ...pTags]));
        });
      }
    },
    [selectedGenres, selectedTags]
  );

  // Detect active Scenario & Ambiance bundles so "Filtres actifs :" shows 1 clean removable chip per bundle (zero parasites)
  const { activeBundles, unbundledGenres, unbundledTags } = useMemo(() => {
    const coveredGenres = new Set<string>();
    const coveredTags = new Set<string>();
    const bundles: { option: TagOption; isScenario: boolean }[] = [];

    const checkList = (list: TagOption[], isScenario: boolean) => {
      for (const opt of list) {
        const pG = opt.presetGenres ?? [];
        const pT = opt.presetTags ?? [];
        if (pG.length === 0 && pT.length === 0) continue;
        // Prefer the most specific matching bundle whose genres & tags aren't already fully absorbed
        const matchesAll =
          pG.every((g) => selectedGenres.includes(g)) &&
          pT.every((tg) => selectedTags.includes(tg));
        if (!matchesAll) continue;
        const alreadyCovered =
          pG.every((g) => coveredGenres.has(g)) &&
          pT.every((tg) => coveredTags.has(tg));
        if (alreadyCovered) continue;
        bundles.push({ option: opt, isScenario });
        pG.forEach((g) => coveredGenres.add(g));
        pT.forEach((tg) => coveredTags.add(tg));
      }
    };

    // Scenarios take priority (more specific than broad Ambiance presets)
    checkList(SCENARIO_PRESETS, true);
    checkList(AMBIANCE_OPTIONS, false);

    return {
      activeBundles: bundles,
      unbundledGenres: selectedGenres.filter((g) => !coveredGenres.has(g)),
      unbundledTags: selectedTags.filter((tg) => !coveredTags.has(tg)),
    };
  }, [selectedGenres, selectedTags]);

  // Compute counts per category tab
  const categoryCounts = useMemo(() => {
    const counts: Record<TagCategory["id"], number> = {
      genres: selectedGenres.length,
      scenarios: 0,
      ambiance: 0,
      situations: 0,
      universes: 0,
      themes: 0,
      demographics: 0,
    };
    for (const cat of FILTER_CATEGORIES) {
      if (cat.id === "genres") continue;
      if (cat.id === "ambiance" || cat.id === "scenarios") {
        counts[cat.id] = cat.items.filter((i) => isAmbianceSelected(i)).length;
      } else {
        counts[cat.id] = cat.items.filter((i) => selectedTags.includes(i.id)).length;
      }
    }
    return counts;
  }, [selectedGenres, selectedTags, isAmbianceSelected]);

  // If user types in mini tag search, search across ALL categories cleanly
  const tagSearchTrimmed = tagSearch.trim().toLowerCase();
  const visibleCategory =
    FILTER_CATEGORIES.find((c) => c.id === activeCategory) ?? FILTER_CATEGORIES[0];

  const searchedAllItems = useMemo(() => {
    if (!tagSearchTrimmed) return null;
    const matches: {
      id: string;
      label: string;
      hint?: string;
      isGenre: boolean;
      isAmbiance: boolean;
      presetGenres?: string[];
      presetTags?: string[];
      catLabel: string;
    }[] = [];
    for (const cat of FILTER_CATEGORIES) {
      for (const item of cat.items) {
        const displayLabel =
          cat.id === "genres"
            ? tGenre(item.id)
            : cat.id === "ambiance" || cat.id === "scenarios"
              ? tr(item.label)
              : contentLanguage === "fr"
                ? item.label
                : item.id;
        if (
          displayLabel.toLowerCase().includes(tagSearchTrimmed) ||
          item.label.toLowerCase().includes(tagSearchTrimmed) ||
          (item.hint && item.hint.toLowerCase().includes(tagSearchTrimmed)) ||
          item.id.toLowerCase().includes(tagSearchTrimmed)
        ) {
          matches.push({
            id: item.id,
            label: displayLabel,
            hint: item.hint ? tr(item.hint) : undefined,
            isGenre: cat.id === "genres",
            isAmbiance: cat.id === "ambiance" || cat.id === "scenarios",
            presetGenres: item.presetGenres,
            presetTags: item.presetTags,
            catLabel: tr(cat.label),
          });
        }
      }
    }
    return matches;
  }, [contentLanguage, tGenre, tagSearchTrimmed, tr]);

  const libraryIds = useMemo(
    () => new Set(library.map((e) => e.mediaId)),
    [library]
  );

  const visibleItems = useMemo(
    () => (hideInLibrary ? items.filter((item) => !libraryIds.has(item.id)) : items),
    [items, hideInLibrary, libraryIds]
  );

  const hiddenCount = items.length - visibleItems.length;

  const QUICK_GENRES = [
    { id: "Action", label: "Action" },
    { id: "Adventure", label: "Aventure" },
    { id: "Drama", label: "Drame" },
    { id: "Fantasy", label: "Fantaisie" },
    { id: "Romance", label: "Romance" },
    { id: "Sci-Fi", label: "Sci-Fi" },
    { id: "Comedy", label: "Comédie" },
    { id: "Slice of Life", label: "Tranche de vie" },
    { id: "Thriller", label: "Thriller" },
  ];

  return (
    <div className="w-full min-w-0 pt-[calc(4.5rem+env(safe-area-inset-top))] sm:pt-24 pb-24 md:pb-16 max-w-[1400px] mx-auto px-3 sm:px-6 lg:px-8 space-y-4 sm:space-y-5">
      {/* Compact Header — immediate focus on search & posters */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-gradient-editorial leading-tight">
            {type === "ANIME" ? t("discover.titleAnime") : t("discover.titleManga")}
          </h1>
          <p className="text-xs sm:text-sm text-[#8A8FA4] mt-0.5 sm:mt-1 line-clamp-2 sm:line-clamp-none">
            {t("discover.subtitle")}
          </p>
        </div>

        {/* Anime / Manga Switcher */}
        <div className="inline-flex items-center p-1 rounded-full bg-white/[0.04] border border-white/[0.08] self-start sm:self-auto shrink-0">
          {(["ANIME", "MANGA"] as MediaType[]).map((mt) => {
            const active = type === mt;
            const Icon = mt === "ANIME" ? Tv : BookOpen;
            return (
              <button
                key={mt}
                type="button"
                onClick={() => handleTypeSwitch(mt)}
                className={cn(
                  "relative inline-flex items-center gap-1.5 sm:gap-2 px-3.5 sm:px-5 py-1.5 sm:py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer",
                  active ? "text-white" : "text-[#9A9EAE] hover:text-white"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="discover-type-pill"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    className="absolute inset-0 rounded-full bg-accent shadow-[0_6px_20px_rgb(var(--shiori-accent-rgb)/0.38)]"
                  />
                )}
                <Icon className="w-3.5 h-3.5 relative z-10" />
                <span className="relative z-10">
                  {mt === "ANIME" ? t("common.anime") : t("common.manga")}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Primary Search & Controls Strip — puts posters right above the fold */}
      <div className="w-full min-w-0 rounded-2xl card-surface border-white/[0.09] p-3 sm:p-4 space-y-3 sm:space-y-3.5">
        {/* Top Row: Search + Sort + Envies + Filtres avancés (fits 1 clean row on 360px/390px!) */}
        <div className="flex flex-col sm:flex-row gap-2 sm:gap-2.5">
          <div className="relative flex-1 min-w-0 group">
            <Search className="w-4 h-4 text-accent absolute left-3.5 top-1/2 -translate-y-1/2 transition-transform group-focus-within:scale-110" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("discover.searchPlaceholder")}
              className="w-full h-12 sm:h-10 pl-10 pr-9 text-ellipsis rounded-xl bg-[#080A10] border border-white/[0.09] text-base sm:text-sm text-white placeholder:text-[#656A7E] focus:outline-none focus:border-accent/70 transition-all"
            />
            {search && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.85 }}
                onClick={() => setSearch("")}
                aria-label={tr("Effacer")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-white/[0.08] text-[#7D8296] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </motion.button>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <LuxurySelect
              label={undefined}
              value={sort}
              onChange={setSort}
              options={sortOptions}
              defaultValue="TRENDING_DESC"
              align="right"
              className="flex-1 min-w-0 sm:flex-none sm:w-44"
            />

            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => {
                setShowFilters((v) => {
                  const next = !v;
                  if (next && selectedTags.length === 0) {
                    setActiveCategory("genres");
                  }
                  return next;
                });
              }}
              className={cn(
                "inline-flex items-center gap-1.5 sm:gap-2 h-10 px-2.5 sm:px-3.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer shrink-0",
                showFilters || activeFilterCount > 0
                  ? "bg-white/[0.1] border-white/[0.2] text-white"
                  : "bg-[#090B12] border-white/[0.09] text-[#A2A6B8] hover:text-white"
              )}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-accent-soft shrink-0" />
              <span>{t("discover.filters")}</span>
              {activeFilterCount > 0 && (
                <motion.span
                  key={activeFilterCount}
                  initial={{ scale: 0.6 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 420, damping: 18 }}
                  className="min-w-[18px] h-[18px] px-1 rounded-full bg-accent text-[10px] font-mono text-accent-fg flex items-center justify-center"
                >
                  {activeFilterCount}
                </motion.span>
              )}
            </motion.button>
          </div>
        </div>

        {/* 1-Click Quick Genres Row (90% of discovery in 1 tap) */}
        {searchAliasPreview.didExpand && searchAliasPreview.canonicalLabel && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-kinpaku/10 border border-kinpaku/25 text-xs text-[#F5D68E]">
            <Wand2 className="w-3.5 h-3.5 text-kinpaku shrink-0" />
            <span className="truncate">
              {tr("Alias détecté :")}{" "}
              <strong className="text-white">{searchAliasPreview.canonicalLabel}</strong>
            </span>
          </div>
        )}

        <div className="flex items-center gap-1.5 overflow-x-auto touch-rail no-scrollbar pb-0.5 pt-0.5">
          <button
            type="button"
            onClick={() => {
              setSelectedGenres([]);
              setGenreMinRanks({});
              setDebouncedGenreMinRanks({});
              setSelectedTags([]);
              setActiveMoodId(null);
            }}
            className={cn(
              "px-3 py-1 rounded-full text-xs font-medium border whitespace-nowrap shrink-0 cursor-pointer transition-[transform,background-color,border-color,color] duration-150 hover:-translate-y-0.5 active:scale-[0.94]",
              selectedGenres.length === 0 && selectedTags.length === 0
                ? "bg-white text-[#090A0F] border-white font-semibold"
                : "bg-white/[0.03] border-white/[0.08] text-[#9A9EAE] hover:text-white"
            )}
          >
            {t("common.all")}
          </button>
          {QUICK_GENRES.map((g) => {
            const selected = selectedGenres.includes(g.id);
            const isFull = selected && (genreMinRanks[g.id] ?? 0) >= FULL_GENRE_FOCUS_RANK;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => toggleGenre(g.id)}
                className={cn(
                  "px-3 py-1 rounded-full text-xs font-medium border whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1 transition-[transform,background-color,border-color,color] duration-150 hover:-translate-y-0.5 active:scale-[0.94]",
                  isFull
                    ? "bg-gradient-to-r from-accent to-[#F0B95B] border-[#F0B95B]/80 text-[#090A0F] font-bold shadow-[0_6px_18px_rgba(240,185,91,0.34)]"
                    : selected
                      ? "bg-accent border-accent text-accent-fg font-semibold shadow-[0_4px_14px_rgb(var(--shiori-accent-rgb)/0.32)]"
                      : "bg-white/[0.03] border-white/[0.08] text-[#B8BCCB] hover:text-white hover:border-white/[0.16]"
                )}
              >
                {isFull && <Sparkles className="w-3 h-3 shrink-0" />}
                <span>{isFull ? tr("Full {genre}", { genre: tGenre(g.id) }) : tGenre(g.id)}</span>
              </button>
            );
          })}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAll}
              className="ml-auto px-2.5 py-1 rounded-full text-xs font-medium text-accent-soft hover:text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{tr("Effacer")}</span>
            </button>
          )}
        </div>

        {/* 1-Click "Full [Genre]" Focus Strip — appears cleanly whenever a genre is selected */}
        {selectedGenres.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8E93A6] mr-0.5">
              <Sparkles className="w-3 h-3 text-[#F0B95B]" />
              <span>{tr("Centrer sur :")}</span>
            </span>
            {selectedGenres.map((genreId) => {
              const isFull = (genreMinRanks[genreId] ?? 0) >= FULL_GENRE_FOCUS_RANK;
              const genreLabel = tGenre(genreId);
              return (
                <button
                  key={`focus-${genreId}`}
                  type="button"
                  onClick={() => toggleGenreFocus(genreId)}
                  aria-pressed={isFull}
                  title={
                    isFull
                      ? tr("Désactiver le mode Full")
                      : tr("Activer le mode Full (centré sur ce genre)")
                  }
                  className={cn(
                    "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-semibold border transition-all cursor-pointer active:scale-95",
                    isFull
                      ? "bg-gradient-to-r from-accent/90 to-[#F0B95B]/90 border-[#F0B95B]/75 text-[#090A0F] shadow-[0_6px_18px_-6px_rgba(240,185,91,0.6)]"
                      : "bg-white/[0.04] hover:bg-[#F0B95B]/14 border-white/[0.12] hover:border-[#F0B95B]/45 text-[#D8DBE6] hover:text-[#FDE68A]"
                  )}
                >
                  <Sparkles className={cn("w-3 h-3 shrink-0", isFull ? "text-[#090A0F]" : "text-[#F0B95B]")} />
                  <span>{tr("Full {genre}", { genre: genreLabel })}</span>
                  {isFull && <Check className="w-3 h-3 stroke-[2.8]" />}
                </button>
              );
            })}
            {selectedGenres.some((g) => (genreMinRanks[g] ?? 0) >= FULL_GENRE_FOCUS_RANK) && (
              <span className="hidden md:inline text-[11px] text-[#8A8FA4] ml-1">
                {tr("Uniquement les œuvres vraiment centrées sur ce genre")}
              </span>
            )}
          </div>
        )}

        {/* Collapsible Advanced Filters Studio (collapsed by default!) */}
        <AnimatePresence initial={false}>
          {showFilters && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.32, ease: CINEMA_EASE }}
              className="overflow-visible"
            >
              <div className="pt-3.5 sm:pt-4 border-t border-white/[0.07] space-y-3.5 sm:space-y-5">
                {/* 5 Custom Animated Glass Dropdowns (Mobile Bottom Sheet <640px, Popover >=640px) */}
                <div
                  className={cn(
                    "grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3",
                    type === "ANIME" ? "lg:grid-cols-5" : "lg:grid-cols-4"
                  )}
                >
                  <LuxurySelect
                    label={tr("Format")}
                    value={format}
                    onChange={setFormat}
                    options={formats}
                    icon={Layers}
                  />
                  <LuxurySelect
                    label={yearCopy.sectionTitle}
                    value={year}
                    onChange={applyYearSelection}
                    options={yearSelectOptions}
                    icon={Calendar}
                    columns={4}
                  />
                  {type === "ANIME" && (
                    <LuxurySelect
                      label={tr("Saison")}
                      value={season}
                      onChange={setSeason}
                      options={seasonOptions}
                      icon={Sparkles}
                    />
                  )}
                  <LuxurySelect
                    label={tr("Diffusion")}
                    value={status}
                    onChange={setStatus}
                    options={statusOptions}
                    icon={Radio}
                  />
                  <LuxurySelect
                    label={tr("Note minimale")}
                    value={minScore}
                    onChange={setMinScore}
                    options={minScoreOptions}
                    icon={Star}
                    align="right"
                    className={type === "ANIME" ? "col-span-2 sm:col-span-1" : undefined}
                  />
                </div>

                {/* Era & Year Range Category Pills (2020-2026, 2010-2019, 2000-2010, 90s, 80s, <1980 + custom range) */}
                <div className="rounded-2xl bg-obsidian/75 border border-white/[0.07] p-3 sm:p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#9A9EAE] flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-accent" />
                      <span>{yearCopy.sectionTitle}</span>
                    </span>

                    <div className="flex items-center gap-1.5 text-[11px]">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={customYearFrom}
                        onChange={(e) => handleCustomYearInput(e.target.value, customYearTo)}
                        placeholder={yearCopy.fromPlaceholder}
                        aria-label={yearCopy.fromPlaceholder}
                        className="w-20 sm:w-16 h-9 sm:h-7 px-2 rounded-lg bg-surface border border-white/[0.09] font-mono text-base sm:text-xs text-white placeholder:text-[#656A7E] focus:outline-none focus:border-accent"
                      />
                      <span className="text-[#656A7E]">{yearCopy.toConnector}</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={customYearTo}
                        onChange={(e) => handleCustomYearInput(customYearFrom, e.target.value)}
                        placeholder={yearCopy.toPlaceholder}
                        aria-label={yearCopy.toPlaceholder}
                        className="w-20 sm:w-16 h-9 sm:h-7 px-2 rounded-lg bg-surface border border-white/[0.09] font-mono text-base sm:text-xs text-white placeholder:text-[#656A7E] focus:outline-none focus:border-accent"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto touch-rail no-scrollbar pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
                    <button
                      type="button"
                      onClick={() => applyYearSelection("ALL")}
                      className={cn(
                        "px-3 py-1 rounded-full text-xs font-semibold border whitespace-nowrap shrink-0 transition-all cursor-pointer",
                        year === "ALL"
                          ? "bg-accent border-accent text-accent-fg shadow-accent"
                          : "bg-white/[0.03] border-white/[0.08] text-[#B8BCCB] hover:text-white hover:border-white/[0.18]"
                      )}
                    >
                      {yearCopy.allShort}
                    </button>
                    {yearEraOptions.map((era) => {
                      const active = year === era.id;
                      return (
                        <button
                          key={era.id}
                          type="button"
                          title={era.hint}
                          onClick={() => applyYearSelection(active ? "ALL" : era.id)}
                          className={cn(
                            "px-3 py-1 rounded-full text-xs font-semibold border whitespace-nowrap shrink-0 transition-all cursor-pointer",
                            active
                              ? "bg-accent border-accent text-accent-fg shadow-accent"
                              : "bg-white/[0.03] border-white/[0.08] text-[#B8BCCB] hover:text-white hover:border-white/[0.18]"
                          )}
                        >
                          {era.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quick Tactile Bar: Episode/Chapter Length + Score Filter */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
                  {/* Episode / Chapter Count Filter */}
                  <div className="xl:col-span-7 rounded-2xl bg-obsidian/75 border border-white/[0.07] p-3 sm:p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-mono uppercase tracking-wider text-[#9A9EAE] flex items-center gap-1.5">
                        <Tv className="w-3.5 h-3.5 text-accent" />
                        <span>
                          {type === "ANIME" ? tr("Nombre d'épisodes") : tr("Nombre de chapitres")}
                        </span>
                      </span>

                      {/* Custom Min / Max Inputs */}
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <input
                          type="number"
                          min={1}
                          max={2000}
                          value={minUnits}
                          onChange={(e) => setMinUnits(e.target.value)}
                          placeholder="Min"
                          aria-label="Min"
                          className="w-20 sm:w-16 h-9 sm:h-7 px-2 rounded-lg bg-surface border border-white/[0.09] font-mono text-base sm:text-xs text-white placeholder:text-[#656A7E] focus:outline-none focus:border-accent"
                        />
                        <span className="text-[#656A7E]">–</span>
                        <input
                          type="number"
                          min={1}
                          max={2000}
                          value={maxUnits}
                          onChange={(e) => setMaxUnits(e.target.value)}
                          placeholder="Max"
                          aria-label="Max"
                          className="w-20 sm:w-16 h-9 sm:h-7 px-2 rounded-lg bg-surface border border-white/[0.09] font-mono text-base sm:text-xs text-white placeholder:text-[#656A7E] focus:outline-none focus:border-accent"
                        />
                        <span className="font-mono text-[#7D8296]">{unitShortLabel}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 overflow-x-auto touch-rail no-scrollbar pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
                      {lengthPresets.map((preset) => {
                        const active = activeLengthPresetId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            title={preset.hint}
                            onClick={() => {
                              setMinUnits(preset.min);
                              setMaxUnits(preset.max);
                            }}
                            className={cn(
                              "px-3 py-1 rounded-full text-xs font-semibold border whitespace-nowrap shrink-0 transition-all cursor-pointer",
                              active
                                ? "bg-accent border-accent text-accent-fg shadow-accent"
                                : "bg-white/[0.03] border-white/[0.08] text-[#B8BCCB] hover:text-white hover:border-white/[0.18]"
                            )}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Score / Rating Quick Filter */}
                  <div className="xl:col-span-5 rounded-2xl bg-obsidian/75 border border-white/[0.07] p-3 sm:p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-mono uppercase tracking-wider text-[#9A9EAE] flex items-center gap-1.5">
                        <Star className="w-3.5 h-3.5 text-kinpaku fill-current" />
                        <span>{tr("Filtrer par note (/10)")}</span>
                      </span>

                      <div className="flex items-center gap-1.5 text-[11px] font-mono">
                        <span className="text-[#7D8296]">Max :</span>
                        {["ALL", "80", "70"].map((cap) => (
                          <button
                            key={cap}
                            type="button"
                            onClick={() => setMaxScore(cap)}
                            className={cn(
                              "px-2 py-0.5 rounded-md border transition-colors cursor-pointer",
                              maxScore === cap
                                ? "bg-kinpaku/20 border-kinpaku/45 text-kinpaku font-semibold"
                                : "bg-white/[0.03] border-white/[0.08] text-[#8E93A6] hover:text-white"
                            )}
                          >
                            {cap === "ALL" ? tr("Aucun") : `≤ ${Number(cap) / 10}`}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 overflow-x-auto touch-rail no-scrollbar pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
                      {QUICK_SCORE_PILLS.map((pill) => {
                        const active = minScore === pill.id;
                        return (
                          <button
                            key={pill.id}
                            type="button"
                            onClick={() => setMinScore(pill.id)}
                            className={cn(
                              "px-3 py-1 rounded-full text-xs font-semibold border whitespace-nowrap shrink-0 transition-all cursor-pointer inline-flex items-center gap-1",
                              active
                                ? "bg-kinpaku text-[#090A0F] border-kinpaku shadow-[0_6px_18px_rgba(240,185,91,0.35)]"
                                : "bg-white/[0.03] border-white/[0.08] text-[#B8BCCB] hover:text-white hover:border-white/[0.18]"
                            )}
                          >
                            {pill.id !== "ALL" && <Star className="w-3 h-3 fill-current" />}
                            <span>{pill.id === "ALL" ? t("common.all") : pill.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Multi-Genre & Situations Explorer */}
                <div className="rounded-2xl bg-[#090B12]/90 border border-white/[0.07] p-3 sm:p-4 space-y-3 sm:space-y-4">
                  {/* Category Tabs + Quick Tag Search */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex items-center gap-1 overflow-x-auto touch-rail no-scrollbar p-1 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                      {FILTER_CATEGORIES.map((cat) => {
                        const isActive = activeCategory === cat.id && !tagSearchTrimmed;
                        const count = categoryCounts[cat.id];
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => {
                              setActiveCategory(cat.id);
                              setTagSearch("");
                            }}
                            className={cn(
                              "relative px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer",
                              isActive
                                ? "text-white"
                                : "text-[#8C91A6] hover:text-[#ECEBE6]"
                            )}
                          >
                            {isActive && (
                              <motion.span
                                layoutId="discover-taxonomy-tab"
                                transition={{ type: "spring", stiffness: 380, damping: 30 }}
                                className="absolute inset-0 rounded-lg bg-white/[0.11] border border-white/[0.12]"
                              />
                            )}
                            <span className="relative z-10">{tr(cat.label)}</span>
                            {count > 0 && (
                              <span className="relative z-10 text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-accent text-accent-fg">
                                {count}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Quick Tag Search */}
                    <div className="relative w-full lg:w-64 shrink-0">
                      <Tag className="w-3.5 h-3.5 text-[#757A8F] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={tagSearch}
                        onChange={(e) => setTagSearch(e.target.value)}
                        placeholder={tr("Chercher (ex. roman, jeu vidéo, vengeance...)")}
                        className="w-full h-9 pl-8 pr-8 rounded-lg bg-[#0F121C] border border-white/[0.08] text-base sm:text-xs text-white placeholder:text-[#63687B] focus:outline-none focus:border-accent/60"
                      />
                      {tagSearch && (
                        <button
                          type="button"
                          onClick={() => setTagSearch("")}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7D8296] hover:text-white cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Category Description + Situations Sub-Group Filter */}
                  <div className="space-y-3">
                    <p className="text-[11.5px] text-[#7D8296]">
                      {tagSearchTrimmed
                        ? `${tr("Résultats")} « ${tagSearch.trim()} » (${searchedAllItems?.length ?? 0})`
                        : tr(visibleCategory.description)}
                    </p>

                    {!tagSearchTrimmed && activeCategory === "scenarios" && (
                      <div className="flex items-center gap-1.5 overflow-x-auto touch-rail no-scrollbar pb-0.5">
                        {SCENARIO_GROUPS.map((grp) => {
                          const isGrpActive = scenarioGroup === grp.id;
                          const grpCount =
                            grp.id === "ALL"
                              ? visibleCategory.items.length
                              : visibleCategory.items.filter((i) => i.group === grp.id).length;
                          const selectedInGrp =
                            grp.id === "ALL"
                              ? visibleCategory.items.filter((i) => isAmbianceSelected(i)).length
                              : visibleCategory.items.filter(
                                  (i) => i.group === grp.id && isAmbianceSelected(i)
                                ).length;

                          return (
                            <motion.button
                              key={grp.id}
                              type="button"
                              whileTap={{ scale: 0.95 }}
                              onClick={() => setScenarioGroup(grp.id)}
                              className={cn(
                                "px-3 py-1 rounded-lg text-[11px] font-medium border whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer shrink-0",
                                isGrpActive
                                  ? "bg-[#F0B95B]/20 border-[#F0B95B]/55 text-[#FDE68A]"
                                  : "bg-white/[0.02] border-white/[0.06] text-[#8E93A6] hover:text-white hover:bg-white/[0.06]"
                              )}
                            >
                              <span>{grp.id === "ALL" ? t("common.all") : tr(grp.label)}</span>
                              <span className="font-mono text-[10px] opacity-65">
                                {grpCount}
                              </span>
                              {selectedInGrp > 0 && grp.id !== "ALL" && (
                                <span className="w-1.5 h-1.5 rounded-full bg-[#F0B95B]" />
                              )}
                            </motion.button>
                          );
                        })}
                      </div>
                    )}

                    {!tagSearchTrimmed && activeCategory === "situations" && (
                      <div className="flex items-center gap-1.5 overflow-x-auto touch-rail no-scrollbar pb-0.5">
                        {SITUATION_GROUPS.map((grp) => {
                          const isGrpActive = situationGroup === grp.id;
                          const grpCount =
                            grp.id === "ALL"
                              ? visibleCategory.items.length
                              : visibleCategory.items.filter((i) => i.group === grp.id).length;
                          const selectedInGrp =
                            grp.id === "ALL"
                              ? visibleCategory.items.filter((i) => selectedTags.includes(i.id)).length
                              : visibleCategory.items.filter(
                                  (i) => i.group === grp.id && selectedTags.includes(i.id)
                                ).length;

                          return (
                            <motion.button
                              key={grp.id}
                              type="button"
                              whileTap={{ scale: 0.95 }}
                              onClick={() => setSituationGroup(grp.id)}
                              className={cn(
                                "px-3 py-1 rounded-lg text-[11px] font-medium border whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer shrink-0",
                                isGrpActive
                                  ? "bg-violet-500/20 border-violet-400/50 text-violet-100"
                                  : "bg-white/[0.02] border-white/[0.06] text-[#8E93A6] hover:text-white hover:bg-white/[0.06]"
                              )}
                            >
                              <span>{grp.id === "ALL" ? t("common.all") : tr(grp.label)}</span>
                              <span className="font-mono text-[10px] opacity-65">
                                {grpCount}
                              </span>
                              {selectedInGrp > 0 && grp.id !== "ALL" && (
                                <span className="w-1.5 h-1.5 rounded-full bg-violet-300" />
                              )}
                            </motion.button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Animated Multi-Select Pills Grid */}
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={
                        tagSearchTrimmed
                          ? `search-${tagSearchTrimmed}`
                          : activeCategory === "scenarios"
                            ? `scenarios-${scenarioGroup}`
                            : activeCategory === "situations"
                              ? `situations-${situationGroup}`
                              : activeCategory
                      }
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.18, ease: CINEMA_EASE }}
                      className="flex flex-wrap gap-1.5 sm:gap-2 max-h-[36dvh] sm:max-h-none overflow-y-auto pr-0.5"
                    >
                      {searchedAllItems ? (
                        searchedAllItems.length === 0 ? (
                          <span className="text-xs text-[#6E7387] py-2">
                            {tr("Aucun résultat trouvé")} « {tagSearch} »
                          </span>
                        ) : (
                          searchedAllItems.map((m) => {
                            const selected = m.isGenre
                              ? selectedGenres.includes(m.id)
                              : m.isAmbiance
                                ? isAmbianceSelected(m)
                                : selectedTags.includes(m.id);
                            return (
                              <motion.button
                                key={`${m.isGenre ? "g" : m.isAmbiance ? "a" : "t"}-${m.id}`}
                                type="button"
                                title={m.hint}
                                whileHover={{ y: -1 }}
                                whileTap={{ scale: 0.93 }}
                                onClick={() =>
                                  m.isGenre
                                    ? toggleGenre(m.id)
                                    : m.isAmbiance
                                      ? toggleAmbiance(
                                          m,
                                          SCENARIO_PRESETS.some((s) => s.id === m.id)
                                            ? SCENARIO_PRESETS
                                            : undefined
                                        )
                                      : toggleTag(m.id)
                                }
                                className={cn(
                                  "px-3 py-1.5 rounded-full text-xs font-medium border transition-all flex items-center gap-1.5 cursor-pointer",
                                  selected
                                    ? m.isGenre
                                      ? "bg-accent border-accent-hover text-accent-fg shadow-[0_4px_16px_rgb(var(--shiori-accent-rgb)/0.4)]"
                                      : m.isAmbiance
                                        ? "bg-gradient-to-r from-[#E5484D]/26 to-[#F0B95B]/24 border-[#F0B95B]/60 text-[#FDE68A] shadow-[0_4px_16px_rgba(240,185,91,0.28)]"
                                        : "bg-violet-500/25 border-violet-400/60 text-violet-100 shadow-[0_4px_16px_rgba(139,92,246,0.3)]"
                                    : "bg-white/[0.03] border-white/[0.08] text-[#B8BCCB] hover:text-white hover:bg-white/[0.08]"
                                )}
                              >
                                {selected && <Check className="w-3 h-3" />}
                                <span>{m.label}</span>
                                <span className="text-[10px] opacity-60 font-mono">
                                  · {m.catLabel}
                                </span>
                              </motion.button>
                            );
                          })
                        )
                      ) : (
                        visibleCategory.items
                          .filter((item) =>
                            activeCategory === "scenarios" && scenarioGroup !== "ALL"
                              ? item.group === scenarioGroup
                              : activeCategory === "situations" && situationGroup !== "ALL"
                                ? item.group === situationGroup
                                : true
                          )
                          .map((item) => {
                            const isGenreCat = visibleCategory.id === "genres";
                            const isBundleCat =
                              visibleCategory.id === "ambiance" ||
                              visibleCategory.id === "scenarios";
                            const selected = isGenreCat
                              ? selectedGenres.includes(item.id)
                              : isBundleCat
                                ? isAmbianceSelected(item)
                                : selectedTags.includes(item.id);
                            const pillLabel = isGenreCat
                              ? tGenre(item.id)
                              : isBundleCat
                                ? tr(item.label)
                                : contentLanguage === "fr"
                                  ? item.label
                                  : item.id;

                            return (
                              <motion.button
                                key={item.id}
                                type="button"
                                title={item.hint ? tr(item.hint) : undefined}
                                whileHover={{ y: -1.5 }}
                                whileTap={{ scale: 0.93 }}
                                onClick={() =>
                                  isGenreCat
                                    ? toggleGenre(item.id)
                                    : isBundleCat
                                      ? toggleAmbiance(
                                          item,
                                          visibleCategory.id === "scenarios"
                                            ? SCENARIO_PRESETS
                                            : undefined
                                        )
                                      : toggleTag(item.id)
                                }
                                className={cn(
                                  "px-3.5 py-1.5 rounded-full text-xs font-medium border transition-all flex items-center gap-1.5 cursor-pointer",
                                  selected
                                    ? isGenreCat
                                      ? "bg-accent border-accent-hover text-accent-fg shadow-[0_6px_18px_rgb(var(--shiori-accent-rgb)/0.42)]"
                                      : isBundleCat
                                        ? "bg-gradient-to-r from-[#E5484D]/26 to-[#F0B95B]/24 border-[#F0B95B]/60 text-[#FDE68A] shadow-[0_6px_18px_rgba(240,185,91,0.3)]"
                                        : "bg-violet-500/25 border-violet-400/60 text-violet-100 shadow-[0_6px_18px_rgba(139,92,246,0.3)]"
                                    : "bg-white/[0.03] border-white/[0.075] text-[#B8BCCB] hover:text-white hover:border-white/[0.18] hover:bg-white/[0.07]"
                                )}
                              >
                                {selected && <Check className="w-3 h-3" />}
                                <span>{pillLabel}</span>
                              </motion.button>
                            );
                          })
                      )}
                    </motion.div>
                  </AnimatePresence>
                </div>

                {/* Mobile 1-Tap Apply & Close Filters Bar */}
                <div className="flex sm:hidden items-center gap-2 pt-1">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetAll}
                      className="h-10 px-3.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-xs font-semibold text-[#C8CCE0] inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{tr("Effacer")}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowFilters(false)}
                    className="flex-1 h-10 px-4 rounded-xl bg-accent hover:bg-accent-hover text-accent-fg text-xs font-bold shadow-accent inline-flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-transform"
                  >
                    <Check className="w-4 h-4" />
                    <span>
                      {tr("Voir les résultats")}
                      {!loading && total > 0 ? ` (${total.toLocaleString(locale)})` : ""}
                    </span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Active Combined Filter Chips Bar — stays visible even when filter drawer is closed */}
        <AnimatePresence>
          {hasActiveFilters && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-white/[0.07]"
            >
              <span className="text-[11px] font-medium text-[#7A7F94] mr-0.5">
                {tr("Filtres actifs :")}
              </span>

              {activeBundles.map(({ option, isScenario }) => (
                <motion.span
                  key={`active-bundle-${option.id}`}
                  layout
                  initial={{ scale: 0.85, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.85, opacity: 0 }}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-medium",
                    isScenario
                      ? "bg-gradient-to-r from-[#E5484D]/26 to-[#F0B95B]/24 border-[#F0B95B]/60 text-[#FDE68A]"
                      : "bg-violet-500/22 border-violet-400/50 text-violet-100"
                  )}
                >
                  <span>{tr(option.label)}</span>
                  <button
                    type="button"
                    onClick={() => toggleAmbiance(option)}
                    aria-label={`${tr("Retirer")} ${tr(option.label)}`}
                    className="opacity-80 hover:opacity-100 hover:text-white cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </motion.span>
              ))}

              {unbundledGenres.map((g) => {
                const rankVal = genreMinRanks[g] ?? 0;
                const isFull = rankVal >= FULL_GENRE_FOCUS_RANK;
                return (
                  <motion.span
                    key={`active-g-${g}`}
                    layout
                    initial={{ scale: 0.85, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.85, opacity: 0 }}
                    className={cn(
                      "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-medium",
                      isFull
                        ? "bg-gradient-to-r from-accent/28 to-[#F0B95B]/22 border-[#F0B95B]/55 text-[#FDE68A]"
                        : "bg-accent/18 border-accent/40 text-white"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => toggleGenreFocus(g)}
                      title={
                        isFull
                          ? tr("Désactiver le mode Full")
                          : tr("Activer le mode Full (centré sur ce genre)")
                      }
                      className="inline-flex items-center gap-1 cursor-pointer hover:opacity-90"
                    >
                      {isFull && <Sparkles className="w-3 h-3 text-[#F0B95B]" />}
                      <span>{isFull ? tr("Full {genre}", { genre: tGenre(g) }) : tGenre(g)}</span>
                      {!isFull && rankVal > 0 && (
                        <span className="font-mono text-[10.5px] font-bold text-kinpaku">
                          ≥ {rankVal}%
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleGenre(g)}
                      aria-label={`${tr("Retirer")} ${tGenre(g)}`}
                      className="text-accent-soft hover:text-white cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </motion.span>
                );
              })}

              {unbundledTags.map((tagId) => {
                const tagLabel = contentLanguage === "fr" ? getTaxonomyLabel(tagId) : tagId;
                return (
                  <motion.span
                    key={`active-t-${tagId}`}
                    layout
                    initial={{ scale: 0.85, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.85, opacity: 0 }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-violet-500/18 border border-violet-400/40 text-xs font-medium text-violet-100"
                  >
                    <span>{tagLabel}</span>
                    <button
                      type="button"
                      onClick={() => toggleTag(tagId)}
                      aria-label={`${tr("Retirer")} ${tagLabel}`}
                      className="text-violet-300 hover:text-white cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </motion.span>
                );
              })}

              {format !== "ALL" && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.08] border border-white/[0.14] text-xs text-white">
                  <span>{formats.find((f) => f.id === format)?.label ?? tFormat(format)}</span>
                  <button type="button" onClick={() => setFormat("ALL")} className="text-[#9A9EAE] hover:text-white cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {year !== "ALL" && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.08] border border-white/[0.14] text-xs font-mono text-white">
                  <Calendar className="w-3 h-3 text-accent-soft" />
                  <span>{getYearFilterLabel(year, contentLanguage)}</span>
                  <button
                    type="button"
                    onClick={() => applyYearSelection("ALL")}
                    className="text-[#9A9EAE] hover:text-white cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {season !== "ALL" && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.08] border border-white/[0.14] text-xs text-white">
                  <span>{tSeason(season)}</span>
                  <button type="button" onClick={() => setSeason("ALL")} className="text-[#9A9EAE] hover:text-white cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {status !== "ALL" && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.08] border border-white/[0.14] text-xs text-white">
                  <span>{tMediaStatus(status)}</span>
                  <button type="button" onClick={() => setStatus("ALL")} className="text-[#9A9EAE] hover:text-white cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {minScore !== "ALL" && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F0B95B]/16 border border-[#F0B95B]/40 text-xs font-mono text-[#F0B95B]">
                  <span>★ {Number(minScore) / 10}+</span>
                  <button type="button" onClick={() => setMinScore("ALL")} className="hover:text-white cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {maxScore !== "ALL" && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F0B95B]/16 border border-[#F0B95B]/40 text-xs font-mono text-[#F0B95B]">
                  <span>★ ≤ {Number(maxScore) / 10}</span>
                  <button type="button" onClick={() => setMaxScore("ALL")} className="hover:text-white cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {hasUnitFilter && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-500/18 border border-sky-400/40 text-xs font-mono text-sky-200">
                  <span>{formatUnitRangeLabel()}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setMinUnits("");
                      setMaxUnits("");
                      setDebouncedMinUnits("");
                      setDebouncedMaxUnits("");
                    }}
                    className="hover:text-white cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              <button
                type="button"
                onClick={resetAll}
                className="ml-auto inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium text-accent-soft hover:text-white hover:bg-accent/20 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{tr("Tout effacer")}</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Results Meta Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#858A9E]">
        <div className="flex items-center gap-2">
          {loading ? (
            <span className="inline-flex items-center gap-2 text-white">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
              {t("common.loading")}
            </span>
          ) : (
            <span>
              <strong className="text-white font-mono">{visibleItems.length}</strong>{" "}
              {tr("{count} affichés", { count: "" }).trim()}
              {total > items.length ? ` / ${total.toLocaleString(locale)} ${t("common.titles")}` : ""}
              {hideInLibrary && hiddenCount > 0 && (
                <span className="ml-1.5 text-accent-soft">
                  ({hiddenCount} {tr("masqué(s)")})
                </span>
              )}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          {selectedGenres.length + selectedTags.length > 1 && (
            <span className="text-[11px] font-mono text-[#7D8296] hidden sm:inline">
              {tr("Mode combiné : {n} critères actifs", {
                n: selectedGenres.length + selectedTags.length,
              })}
            </span>
          )}
          <button
            type="button"
            onClick={() => setHideInLibrary((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition-colors cursor-pointer",
              hideInLibrary
                ? "bg-accent/18 border-accent/45 text-accent-soft"
                : "bg-white/[0.04] hover:bg-white/[0.09] border-white/[0.09] text-[#C8CCE0] hover:text-white"
            )}
          >
            {hideInLibrary ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{tr("Masquer ma bibliothèque")}</span>
          </button>
        </div>
      </div>

      {/* Results Grid */}
      {loading && items.length === 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-5">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="space-y-2.5 animate-pulse">
              <div className="aspect-[2/3] rounded-xl bg-white/[0.05]" />
              <div className="h-3.5 w-3/4 rounded bg-white/[0.05]" />
              <div className="h-3 w-1/2 rounded bg-white/[0.04]" />
            </div>
          ))}
        </div>
      ) : loadError && items.length === 0 ? (
        <div role="alert" className="rounded-2xl card-surface py-16 px-6 text-center">
          <h3 className="text-base font-semibold text-white">
            {tr("Le catalogue ne répond pas")}
          </h3>
          <p className="text-sm text-[#A8ADBE] mt-1 max-w-md mx-auto">
            {tr("Tes filtres sont gardés. Réessaie dans un instant.")}
          </p>
          <button
            type="button"
            onClick={() => void fetchResults(1, false)}
            className="mt-5 px-5 py-2.5 rounded-full bg-accent text-accent-fg text-sm font-semibold hover:bg-accent-hover cursor-pointer"
          >
            {tr("Réessayer")}
          </button>
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="rounded-2xl card-surface py-16 px-6 text-center">
          <Sparkles className="w-8 h-8 text-[#52576B] mx-auto mb-3" />
          <h3 className="text-base font-semibold text-white">{tr("Aucun résultat trouvé")}</h3>
          <p className="text-sm text-[#868B9F] mt-1 max-w-md mx-auto">
            {hideInLibrary && items.length > 0
              ? tr("Toutes les œuvres de cette page figurent déjà dans ta bibliothèque. Charge la suite ou désactive le filtre.")
              : tr("Cette combinaison de filtres est très précise. Retire un critère ou réinitialise pour élargir les résultats.")}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {hideInLibrary && items.length > 0 && (
              <button
                type="button"
                onClick={() => setHideInLibrary(false)}
                className="px-5 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.12] text-white text-xs font-semibold cursor-pointer"
              >
                {tr("Afficher ma bibliothèque")}
              </button>
            )}
            <button
              type="button"
              onClick={resetAll}
              className="px-5 py-2 rounded-full bg-accent text-accent-fg text-xs font-semibold hover:bg-accent-hover cursor-pointer"
            >
              {tr("Tout réinitialiser")}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div
            onClickCapture={handleCardNavigationCapture}
            className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-5"
          >
            {visibleItems.map((item) => (
              <MediaCard key={`${item.id}-${item.type}`} media={item} />
            ))}
          </div>

          {loadError && (
            <div role="alert" className="pt-4 flex flex-wrap items-center justify-center gap-3 text-sm text-[#D6D9E6]">
              <span>{tr("Le catalogue ne répond pas : cette liste est incomplète.")}</span>
              <button
                type="button"
                onClick={() => (hasNextPage ? void fetchResults(page + 1, true) : void fetchResults(1, false))}
                className="py-2 underline underline-offset-4 cursor-pointer"
              >
                {tr("Réessayer")}
              </button>
            </div>
          )}

          {hasNextPage && !loadError && (
            <div className="pt-4 flex justify-center">
              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                disabled={loadingMore}
                onClick={() => void fetchResults(page + 1, true)}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-sm font-medium text-white transition-all cursor-pointer disabled:opacity-50"
              >
                {loadingMore ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-accent" />
                    <span>{t("common.loading")}</span>
                  </>
                ) : (
                  <span>{t("discover.loadMore")}</span>
                )}
              </motion.button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
