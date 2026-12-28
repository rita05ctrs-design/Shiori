import { otherMainGenres } from "../src/lib/discover-taxonomy.ts";
import { tagName } from "../src/lib/tag-names.ts";
import { computePersonalMatch } from "../src/lib/personal-match.ts";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { cleanOpinionSource, communityStats, parseOpinions, parseQuotes, pickComments, pickReviews } from "../src/lib/media-opinions.ts";
import { UI_PHRASES, translatePhrase } from "../src/lib/ui-phrases.ts";
import {
  formatFormat,
  formatMediaStatus,
  formatRelativeTime,
  formatSeason,
} from "../src/lib/utils.ts";

import {
  applyMalScoresToMedia,
  buildMyAnimeListUrl,
  makeMalScoreKey,
  type MalCommunityScore,
} from "../src/lib/community-ratings.ts";
import {
  clampProgress,
  computeProgressStep,
  getProgressPercent,
  filterAndSortLibrary,
  libraryToCsv,
  DEFAULT_LIBRARY_FILTERS,
  buildQuickProgressRanges,
  getDefaultQuickProgressRangeIndex,
  resolveRealtimeEpisodeStatus,
} from "../src/lib/library-utils.ts";
import { computeLibraryAnalytics, computeShioriWrapped } from "../src/lib/stats.ts";
import {
  formatDateKeyInTimezone,
  formatTimeInTimezone,
  buildMonthCalendarGrid,
  getMondayDateKey,
  buildMondayToSundayWeek,
  formatCompactAirTime,
  formatAuthenticEpisodeLabel,
  formatCompactCountdown,
} from "../src/lib/calendar-utils.ts";
import { computeProfileAffinity } from "../src/lib/affinity.ts";
import {
  ADMIN_GRANTABLE_BADGE_IDS,
  evaluateAllBadges,
  extractBadgeMetrics,
  extractSpecialBadgeIds,
} from "../src/lib/badges.ts";
import {
  isCreatorRole,
  isStaffRole,
  normalizeRole,
  resolveEffectiveRole,
} from "../src/lib/server/role-resolver.ts";
import {
  applyAdminGrantRole,
  applyAdminGrantsToBadges,
  type AdminUserGrantEntry,
} from "../src/lib/admin-grants-utils.ts";
import {
  DEFAULT_SITE_CONFIG,
  sanitizeCtaHref,
  sanitizeSiteConfigInput,
} from "../src/lib/site-config-utils.ts";
import { resolveDonationLink } from "../src/lib/donation.ts";
import { CONTENT_LANGUAGES, normalizeContentLanguage } from "../src/lib/i18n.ts";
import {
  applyLiveEpisodeAdjustment,
  CURATED_CONTINUATION_COUNT,
  detectSourceMediumKind,
  findSourceMangaRelation,
  getCuratedMangaContinuation,
  resolveLatestAiredEpisode,
  shouldShowMangaContinuation,
} from "../src/lib/manga-continuation.ts";
import {
  parseMangaUpdatesField,
  resolveFromMangaUpdatesSeries,
} from "../src/lib/mangaupdates-parser.ts";
import {
  translateGenreName,
  translateLibraryStatus,
  translateSeasonName,
  translateUi,
  UI_TRANSLATIONS,
} from "../src/lib/ui-translations.ts";
import {
  DEFAULT_DISCOVER_STATE,
  discoverStateToSearchParams,
  isFreshScrollSnapshot,
  libraryStateToSearchParams,
  mergeUniqueMediaItems,
  searchParamsToDiscoverState,
  searchParamsToLibraryState,
} from "../src/lib/filter-persistence.ts";
import { parseMalXml } from "../src/lib/mal-import.ts";
import { BoundedClientCache } from "../src/lib/client-cache.ts";
import {
  buildRegionalSearchLinks,
  normalizeStreamingLinks,
} from "../src/lib/streaming.ts";
import {
  AI_RECS_END,
  AI_RECS_START,
  buildShioriSystemPrompt,
  buildUserTasteSummary,
  detectRequestedMediaIntent,
  extractAiRecommendationsBlock,
  extractPreviouslySuggestedTitles,
  filterUnseenResolvedRecommendations,
  inferGenresFromPrompt,
  inferVerifiedAniListTagsFromPrompt,
  stripRecommendationsMarkerForDisplay,
} from "../src/lib/ai-recommend.ts";
import {
  normalizeSearchText,
  resolveSearchAlias,
} from "../src/lib/searchAliases.ts";
import {
  buildTypoFallbackQueries,
  rankMediaByFuzzySearch,
} from "../src/lib/fuzzy-search.ts";
import {
  computeGenreIntensities,
  DEFAULT_STRICT_TAG_RANK,
  mediaMatchesGenreMinRanks,
  mediaMatchesMinGenreIntensity,
  mediaMatchesStrictTags,
} from "../src/lib/genre-intensity.ts";
import {
  buildSeasonChronology,
  type RawRelationMediaNode,
} from "../src/lib/season-timeline.ts";
import {
  deleteSavedAiChat,
  deriveAiChatTitle,
  upsertSavedAiChat,
} from "../src/lib/ai-chat-storage.ts";
import {
  formatRecordingDuration,
  getAudioFileExtension,
  mapMediaDeviceErrorToFrench,
  mergeTranscriptWithDraft,
  resolveSpeechLocale,
  sanitizeTextForSpeech,
} from "../src/lib/ai-voice.ts";
import {
  extractContentWarningFlags,
  resolveContentWarning,
} from "../src/lib/content-warnings.ts";
import {
  matchesNovelReincarnation,
  SCENARIO_PRESETS,
  VIRTUAL_NOVEL_REINC_TAG,
} from "../src/lib/discover-taxonomy.ts";
import type {
  AiringScheduleItem,
  CustomCollection,
  LibraryEntry,
  MediaItem,
  PublicUserProfile,
} from "../src/types/media.ts";

function makeEntry(overrides: Partial<LibraryEntry> = {}): LibraryEntry {
  return {
    mediaId: 1001,
    type: "ANIME",
    title: "Frieren: Beyond Journey's End",
    nativeTitle: "葬送のフリーレン",
    coverImage: "https://example.com/frieren.jpg",
    bannerImage: null,
    status: "COMPLETED",
    progress: 28,
    totalUnits: 28,
    score: 9.5,
    averageScore: 93,
    isFavorite: true,
    notes: "Chef-d'œuvre absolu, émotion pure",
    genres: ["Adventure", "Drama", "Fantasy"],
    format: "TV",
    season: "FALL",
    seasonYear: 2023,
    studio: "Madhouse",
    duration: 24,
    startedAt: "2025-01-10T10:00:00.000Z",
    completedAt: "2025-03-20T21:00:00.000Z",
    updatedAt: "2025-03-20T21:00:00.000Z",
    ...overrides,
  };
}

test("library-utils: clampProgress enforces non-negative and totalUnits upper bound", () => {
  assert.equal(clampProgress(-5, 12), 0);
  assert.equal(clampProgress(0, 12), 0);
  assert.equal(clampProgress(7.8, 12), 7);
  assert.equal(clampProgress(99, 12), 12);
  assert.equal(clampProgress(450, null), 450);
  assert.equal(clampProgress(Number.NaN, 24), 0);
});

test("library-utils: computeProgressStep auto-completes on last episode & promotes PLAN_TO_WATCH", () => {
  const watching = makeEntry({ status: "WATCHING", progress: 11, totalUnits: 12, completedAt: null });
  const finished = computeProgressStep(watching, 1);
  assert.equal(finished.progress, 12);
  assert.equal(finished.status, "COMPLETED");
  assert.ok(finished.completedAt, "completedAt should be set when reaching totalUnits");

  const planned = makeEntry({ status: "PLAN_TO_WATCH", progress: 0, totalUnits: 24, startedAt: null });
  const started = computeProgressStep(planned, 1);
  assert.equal(started.progress, 1);
  assert.equal(started.status, "WATCHING");
  assert.ok(started.startedAt, "startedAt should be populated on first progress");

  const atZero = computeProgressStep(planned, -1);
  assert.equal(atZero.progress, 0);
  assert.equal(atZero.changed, false);
});

test("library-utils: getProgressPercent handles known and unknown totalUnits safely", () => {
  assert.equal(getProgressPercent({ progress: 12, totalUnits: 24, status: "WATCHING" }), 50);
  assert.equal(getProgressPercent({ progress: 28, totalUnits: 28, status: "COMPLETED" }), 100);
  assert.equal(getProgressPercent({ progress: 15, totalUnits: null, status: "WATCHING" }), null);
  assert.equal(getProgressPercent({ progress: 15, totalUnits: null, status: "COMPLETED" }), 100);
});

test("library-utils: filterAndSortLibrary combines genre, year, collection, score & sort", () => {
  const e1 = makeEntry({ mediaId: 1, title: "Frieren", score: 9.5, seasonYear: 2023, studio: "Madhouse" });
  const e2 = makeEntry({
    mediaId: 2,
    type: "MANGA",
    title: "Berserk",
    score: 9.8,
    genres: ["Action", "Dark Fantasy"],
    format: "MANGA",
    season: null,
    seasonYear: 1989,
    studio: "Kentaro Miura",
    status: "WATCHING",
    progress: 320,
    totalUnits: null,
    isFavorite: false,
  });
  const e3 = makeEntry({
    mediaId: 3,
    title: "Solo Leveling",
    score: 8.2,
    genres: ["Action", "Fantasy"],
    seasonYear: 2024,
    season: "WINTER",
    studio: "A-1 Pictures",
    status: "WATCHING",
    progress: 10,
    totalUnits: 12,
    isFavorite: false,
  });

  const col: CustomCollection = {
    id: "col-1",
    name: "Incontournables",
    description: "",
    color: "#E5484D",
    mediaIds: [1, 3],
    isPublic: true,
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
  };

  const filtered = filterAndSortLibrary(
    [e1, e2, e3],
    {
      ...DEFAULT_LIBRARY_FILTERS,
      genre: "Fantasy",
      collectionId: "col-1",
      scoreFilter: "8",
    },
    "SCORE",
    { collections: [col], favoriteRankMap: new Map([[1, 0]]) }
  );

  assert.deepEqual(
    filtered.map((x) => x.mediaId),
    [1, 3]
  );

  const almostDone = filterAndSortLibrary(
    [e1, e2, e3],
    { ...DEFAULT_LIBRARY_FILTERS, progressFilter: "ALMOST_DONE" },
    "TITLE"
  );
  assert.deepEqual(
    almostDone.map((x) => x.mediaId),
    [3]
  );
});

test("library-utils: libraryToCsv escapes commas and quotes per RFC-4180", () => {
  const entry = makeEntry({
    title: 'Kaguya-sama: "Love is War", S3',
    notes: 'Incroyable, "drôle" et touchant',
  });
  const csv = libraryToCsv([entry]);
  const lines = csv.split("\n");
  assert.equal(lines.length, 2);
  assert.ok(lines[0].startsWith("mediaId,type,title,"));
  assert.ok(lines[1].includes('"Kaguya-sama: ""Love is War"", S3"'));
  assert.ok(lines[1].includes('"Incroyable, ""drôle"" et touchant"'));
});

test("stats: computeLibraryAnalytics reports accurate lifecycle counts & unknown durations", () => {
  const library: LibraryEntry[] = [
    makeEntry({ mediaId: 1, status: "COMPLETED", progress: 28, duration: 24, score: 9.5, seasonYear: 2023 }),
    makeEntry({ mediaId: 2, status: "WATCHING", progress: 5, duration: null, score: 8.0, seasonYear: 2024 }),
    makeEntry({ mediaId: 3, status: "DROPPED", progress: 2, duration: 24, score: 5.0, seasonYear: 2024 }),
    makeEntry({
      mediaId: 4,
      type: "MANGA",
      status: "COMPLETED",
      progress: 139,
      totalUnits: 139,
      duration: null,
      score: 9.0,
      seasonYear: 2021,
      genres: ["Action", "Drama"],
      studio: "Hajime Isayama",
    }),
  ];

  const analytics = computeLibraryAnalytics(library, [], new Date("2025-05-01T00:00:00.000Z"));
  assert.equal(analytics.totalTitles, 4);
  assert.equal(analytics.animeStarted, 3);
  assert.equal(analytics.animeCompleted, 1);
  assert.equal(analytics.animeWatching, 1);
  assert.equal(analytics.animeDropped, 1);
  assert.equal(analytics.mangaRead, 1);
  assert.equal(analytics.mangaCompleted, 1);
  assert.equal(analytics.totalEpisodes, 35);
  assert.equal(analytics.totalChapters, 139);
  assert.equal(analytics.unknownDurationCount, 1);
  assert.equal(analytics.meanScore, 7.88);
  assert.equal(analytics.yearEvolution.length, 3);
  assert.equal(analytics.monthlyActivity.length, 12);
});

test("stats: computeShioriWrapped builds real year summary and ranks top titles", () => {
  const library: LibraryEntry[] = [
    makeEntry({ mediaId: 1, title: "Frieren", score: 10, isFavorite: true, completedAt: "2025-02-15T12:00:00.000Z" }),
    makeEntry({ mediaId: 2, title: "Vinland Saga", score: 9.2, isFavorite: false, completedAt: "2025-06-10T12:00:00.000Z" }),
  ];

  const wrapped = computeShioriWrapped(library, [], 2025);
  assert.equal(wrapped.year, 2025);
  assert.equal(wrapped.titlesTracked, 2);
  assert.equal(wrapped.topTitles[0].mediaId, 1);
  assert.equal(wrapped.topStudio?.name, "Madhouse");
  assert.ok(wrapped.archetype.title.length > 0);
});

test("calendar-utils: timezone conversion distinguishes UTC and JST across midnight", () => {
  // 2026-04-05 16:30 UTC == 2026-04-06 01:30 JST (Asia/Tokyo)
  const dt = new Date("2026-04-05T16:30:00.000Z");
  assert.equal(formatDateKeyInTimezone(dt, "UTC"), "2026-04-05");
  assert.equal(formatDateKeyInTimezone(dt, "Asia/Tokyo"), "2026-04-06");
  assert.equal(formatTimeInTimezone(Math.floor(dt.getTime() / 1000), "Asia/Tokyo"), "01:30");

  const media: MediaItem = {
    id: 1001,
    type: "ANIME",
    format: "TV",
    status: "RELEASING",
    title: { romaji: "Test Show", english: "Test Show", native: null },
    coverImage: { extraLarge: "", large: "", color: null },
    bannerImage: null,
    description: null,
    episodes: 12,
    chapters: null,
    volumes: null,
    duration: 24,
    averageScore: 84,
    meanScore: 84,
    popularity: 1000,
    favourites: 100,
    season: "SPRING",
    seasonYear: 2026,
    startYear: 2026,
    genres: ["Action"],
    studio: "MAPPA",
    trailer: null,
    nextAiringEpisode: null,
    startDate: { year: 2026, month: 4, day: 1 },
  };

  const slot: AiringScheduleItem = {
    id: 900,
    episode: 4,
    airingAt: Math.floor(dt.getTime() / 1000),
    timeUntilAiring: 3600,
    media,
  };

  const grid = buildMonthCalendarGrid(2026, 3, [slot], [media], {
    timeZone: "Asia/Tokyo",
    today: dt,
  });
  assert.equal(grid.cells.length % 7, 0);
  const apr6 = grid.cells.find((c) => c.dateKey === "2026-04-06");
  const apr1 = grid.cells.find((c) => c.dateKey === "2026-04-01");
  assert.equal(apr6?.airingCount, 1);
  assert.equal(apr6?.isToday, true);
  assert.equal(apr1?.premiereCount, 1);

  // Monday -> Sunday weekly planning helpers
  const sundayParis = new Date("2026-12-13T15:30:00Z"); // Sunday 13 Dec 2026 16:30 CET
  assert.equal(getMondayDateKey(sundayParis, "Europe/Paris", 0), "2026-12-07");
  assert.equal(getMondayDateKey(sundayParis, "Europe/Paris", -1), "2026-11-30");
  assert.equal(getMondayDateKey(sundayParis, "Europe/Paris", 1), "2026-12-14");

  const week = buildMondayToSundayWeek({
    anchorDate: sundayParis,
    weekOffset: 0,
    timeZone: "Europe/Paris",
    locale: "fr-FR",
  });
  assert.equal(week.days.length, 7);
  assert.equal(week.mondayKey, "2026-12-07");
  assert.equal(week.sundayKey, "2026-12-13");
  assert.equal(week.days[0].weekdayUpper, "LUNDI");
  assert.equal(week.days[0].shortDate, "07/12");
  assert.equal(week.days[6].weekdayUpper, "DIMANCHE");
  assert.equal(week.days[6].isToday, true);
  assert.equal(week.days[5].isPastDay, true);

  // Authentic compact air time formatting
  const unixSample = Math.floor(new Date("2026-12-13T08:30:00Z").getTime() / 1000);
  assert.equal(formatCompactAirTime(unixSample, "Europe/Paris", "fr"), "09h30");
  assert.equal(formatCompactAirTime(unixSample, "Europe/Paris", "en"), "09:30");

  // Authentic episode label never fabricates "Saison 1" on unnumbered sequels
  const labels = { seasonLabel: "Saison", episodeLabel: "Épisode", epShortLabel: "Ép." };
  assert.equal(
    formatAuthenticEpisodeLabel(["Blue Box Season 2"], 10, labels),
    "Saison 2 · Ép. 10"
  );
  assert.equal(
    formatAuthenticEpisodeLabel(["The Apothecary Diaries 3rd Season"], 11, labels),
    "Saison 3 · Ép. 11"
  );
  assert.equal(
    formatAuthenticEpisodeLabel(["Tokyo Revengers: War of the Three Titans Arc"], 11, labels),
    "Épisode 11"
  );

  // Compact live countdown labels
  const cdLabels = {
    soon: "Bientôt",
    tomorrow: "Demain",
    inMinutes: (m: number) => `Dans ${m}m`,
    inHours: (h: number) => `Dans ${h}h`,
    inHoursMinutes: (h: number, m: string) => `Dans ${h}h${m}`,
    inDays: (d: number) => `Dans ${d}j`,
  };
  const baseMs = Date.UTC(2026, 11, 14, 17, 0, 0);
  const baseSec = Math.floor(baseMs / 1000);
  assert.equal(formatCompactCountdown(baseSec - 10, baseMs, cdLabels), null);
  assert.equal(formatCompactCountdown(baseSec + 30, baseMs, cdLabels), "Bientôt");
  assert.equal(formatCompactCountdown(baseSec + 45 * 60, baseMs, cdLabels), "Dans 45m");
  assert.equal(formatCompactCountdown(baseSec + 2 * 3600 + 15 * 60, baseMs, cdLabels), "Dans 2h15");
  assert.equal(formatCompactCountdown(baseSec + 3 * 3600, baseMs, cdLabels), "Dans 3h");
  assert.equal(formatCompactCountdown(baseSec + 30 * 3600, baseMs, cdLabels), "Demain");
  assert.equal(formatCompactCountdown(baseSec + 72 * 3600, baseMs, cdLabels), "Dans 3j");
});

test("affinity: computes common titles, shared favorites, and non-duplicate recommendations", () => {
  const viewerLibrary: LibraryEntry[] = [
    makeEntry({ mediaId: 10, title: "Frieren", score: 9.5, isFavorite: true, genres: ["Fantasy", "Drama"] }),
    makeEntry({ mediaId: 20, title: "Monster", score: 9.0, isFavorite: false, genres: ["Mystery", "Drama"] }),
  ];

  const targetProfile: PublicUserProfile = {
    id: "u-target",
    username: "sora_kyoto",
    displayName: "Sora",
    avatarUrl: null,
    avatarInitials: "SO",
    bio: "",
    accentColor: "#E5484D",
    isActivityPublic: true,
    joinedAt: "2025-01-01T00:00:00.000Z",
    favoriteStaff: [],
    favoriteMedia: [
      { mediaId: 10, type: "ANIME", title: "Frieren", coverImage: "", score: 9.5 },
      { mediaId: 30, type: "ANIME", title: "Mushishi", coverImage: "", score: 9.6 },
    ],
    libraryPreview: [
      { mediaId: 10, type: "ANIME", title: "Frieren", coverImage: "", score: 9.5, isFavorite: true, genres: ["Fantasy", "Drama"] },
      { mediaId: 20, type: "ANIME", title: "Monster", coverImage: "", score: 9.2, genres: ["Mystery", "Drama"] },
      { mediaId: 30, type: "ANIME", title: "Mushishi", coverImage: "", score: 9.6, isFavorite: true, genres: ["Fantasy", "Mystery"] },
    ],
    stats: {
      totalEntries: 3,
      animeCount: 3,
      mangaCount: 0,
      episodesWatched: 120,
      chaptersRead: 0,
      completedCount: 3,
      meanScore: 9.4,
    },
  };

  const result = computeProfileAffinity({
    viewerLibrary,
    viewerFavoriteStaff: [],
    targetProfile,
  });

  assert.equal(result.commonTitles.length, 2);
  assert.equal(result.sharedFavorites.length, 1);
  assert.equal(result.sharedFavorites[0].mediaId, 10);
  assert.ok(result.compatibilityPct >= 75, `Expected high affinity >= 75, got ${result.compatibilityPct}`);
  assert.ok(result.recommendationsFromTarget.some((r) => r.mediaId === 30));
  assert.ok(!result.recommendationsFromTarget.some((r) => r.mediaId === 10 || r.mediaId === 20));
});

test("badges & i18n: badge evaluation and language normalization behave deterministically", () => {
  const emptyMetrics = extractBadgeMetrics({
    library: [],
    favoriteStaff: [],
    profile: { avatarUrl: null },
    socialInteractionsCount: 0,
  });
  const emptyBadges = evaluateAllBadges(emptyMetrics, []);
  assert.equal(emptyBadges.filter((b) => b.unlocked).length, 0);

  const activeLibrary = [makeEntry({ status: "COMPLETED", progress: 28, score: 10 })];
  const activeMetrics = extractBadgeMetrics({
    library: activeLibrary,
    favoriteStaff: [],
    profile: { avatarUrl: "https://example.com/a.png" },
    socialInteractionsCount: 1,
  });
  const activeBadges = evaluateAllBadges(activeMetrics, []);
  assert.ok(activeBadges.some((b) => b.unlocked), "Expected at least one unlocked milestone badge");

  assert.equal(normalizeContentLanguage("fr"), "fr");
  assert.equal(normalizeContentLanguage("EN"), "en");
  assert.equal(normalizeContentLanguage("es"), "es");
  assert.equal(normalizeContentLanguage("invalid-lang"), "fr");
});

test("stress & missing data: 2,000-entry library stays fast, coherent & NaN-safe", () => {
  const genres = ["Action", "Drama", "Fantasy", "Sci-Fi", "Mystery", "Romance"];
  const statuses: LibraryEntry["status"][] = ["WATCHING", "COMPLETED", "ON_HOLD", "DROPPED", "PLAN_TO_WATCH"];
  const large: LibraryEntry[] = Array.from({ length: 2000 }, (_, idx) => {
    const i = idx + 1;
    const isManga = i % 3 === 0;
    const status = statuses[i % statuses.length];
    const totalUnits = i % 7 === 0 ? null : isManga ? 120 : 12;
    const progress =
      status === "COMPLETED" ? (totalUnits ?? 12) : status === "PLAN_TO_WATCH" ? 0 : (i % 10) + 1;
    return makeEntry({
      mediaId: 500000 + i,
      type: isManga ? "MANGA" : "ANIME",
      title: `Large Item #${i}`,
      status,
      progress,
      totalUnits,
      duration: isManga || i % 8 === 0 ? null : 24,
      score: status === "PLAN_TO_WATCH" || i % 5 === 0 ? null : Number((6 + (i % 41) * 0.1).toFixed(1)),
      isFavorite: i <= 40,
      genres: i % 13 === 0 ? [] : [genres[i % genres.length]],
      seasonYear: i % 17 === 0 ? null : 2010 + (i % 16),
      studio: i % 6 === 0 ? null : "Madhouse",
      updatedAt: i === 1 ? "invalid-date" : "2026-04-10T10:00:00.000Z",
    });
  });

  const analytics = computeLibraryAnalytics(large, [], new Date("2026-11-23T00:00:00.000Z"));
  assert.equal(analytics.totalTitles, 2000);
  assert.equal(analytics.favorites.length, 40);
  assert.ok(analytics.unknownDurationCount > 0);
  assert.ok(!Number.isNaN(analytics.totalHours));
  assert.ok(!Number.isNaN(analytics.completionRate));

  const filtered = filterAndSortLibrary(
    large,
    { ...DEFAULT_LIBRARY_FILTERS, genre: "Fantasy", scoreFilter: "8" },
    "SCORE"
  );
  assert.ok(filtered.length > 0);
  assert.equal(libraryToCsv(large).split("\n").length, 2001);
});

test("filter-persistence: round-trips Library and Discover filters cleanly via URL params", () => {
  const libState = {
    filters: {
      ...DEFAULT_LIBRARY_FILTERS,
      status: "WATCHING" as const,
      mediaType: "ANIME" as const,
      genre: "Action",
      year: "2024",
      season: "FALL",
      studio: "Madhouse",
      format: "TV",
      scoreFilter: "8" as const,
      progressFilter: "STARTED" as const,
      favoritesOnly: true,
      search: "frieren",
    },
    sortBy: "SCORE" as const,
    view: "list" as const,
    showAdvancedFilters: true,
  };
  const libParams = libraryStateToSearchParams(libState);
  const libRestored = searchParamsToLibraryState(libParams, { showAdvancedFilters: true });
  assert.deepEqual(libRestored.filters, libState.filters);
  assert.equal(libRestored.sortBy, "SCORE");
  assert.equal(libRestored.view, "list");
  assert.equal(libRestored.showAdvancedFilters, true);

  const discState = {
    ...DEFAULT_DISCOVER_STATE,
    type: "MANGA" as const,
    search: "berserk",
    selectedGenres: ["Action", "Drama"],
    selectedTags: ["Seinen"],
    year: "1989",
    format: "MANGA",
    minScore: "85",
    minUnits: "100",
    sort: "SCORE_DESC",
    hideInLibrary: true,
    showFilters: true,
  };
  const discParams = discoverStateToSearchParams(discState);
  const discRestored = searchParamsToDiscoverState(discParams);
  assert.equal(discRestored.type, "MANGA");
  assert.equal(discRestored.search, "berserk");
  assert.deepEqual(discRestored.selectedGenres, ["Action", "Drama"]);
  assert.deepEqual(discRestored.selectedTags, ["Seinen"]);
  assert.equal(discRestored.format, "MANGA");
  assert.equal(discRestored.minScore, "85");
  assert.equal(discRestored.minUnits, "100");
  assert.equal(discRestored.hideInLibrary, true);
  assert.equal(discRestored.showFilters, true);
});

test("mal-import: parses MyAnimeList Anime & Manga XML with CDATA, entities, dates, and volumes", () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <myanimelist>
    <myinfo>
      <user_name>kuro_shiori</user_name>
    </myinfo>
    <anime>
      <series_animedb_id>52991</series_animedb_id>
      <series_title><![CDATA[Sousou no Frieren & Beyond]]></series_title>
      <series_episodes>28</series_episodes>
      <my_watched_episodes>28</my_watched_episodes>
      <my_start_date>2024-01-10</my_start_date>
      <my_finish_date>2024-03-22</my_finish_date>
      <my_score>10</my_score>
      <my_status>Completed</my_status>
      <my_comments><![CDATA[Chef-d'oeuvre absolu]]></my_comments>
    </anime>
    <manga>
      <manga_mangadb_id>2</manga_mangadb_id>
      <manga_title>Berserk &amp; Co</manga_title>
      <manga_volumes>42</manga_volumes>
      <manga_chapters>376</manga_chapters>
      <my_read_volumes>18</my_read_volumes>
      <my_read_chapters>150</my_read_chapters>
      <my_start_date>0000-00-00</my_start_date>
      <my_finish_date>0000-00-00</my_finish_date>
      <my_score>0</my_score>
      <my_status>Reading</my_status>
      <my_comments></my_comments>
    </manga>
  </myanimelist>`;

  const parsed = parseMalXml(xml);
  assert.equal(parsed.username, "kuro_shiori");
  assert.equal(parsed.mediaType, "MIXED");
  assert.equal(parsed.items.length, 2);

  const anime = parsed.items[0];
  assert.equal(anime.malId, 52991);
  assert.equal(anime.type, "ANIME");
  assert.equal(anime.title, "Sousou no Frieren & Beyond");
  assert.equal(anime.status, "COMPLETED");
  assert.equal(anime.progress, 28);
  assert.equal(anime.score, 10);
  assert.equal(anime.startedAt, "2024-01-10");
  assert.equal(anime.completedAt, "2024-03-22");
  assert.equal(anime.notes, "Chef-d'oeuvre absolu");

  const manga = parsed.items[1];
  assert.equal(manga.malId, 2);
  assert.equal(manga.type, "MANGA");
  assert.equal(manga.title, "Berserk & Co");
  assert.equal(manga.status, "WATCHING");
  assert.equal(manga.progress, 150);
  assert.equal(manga.progressVolumes, 18);
  assert.equal(manga.totalVolumes, 42);
  assert.equal(manga.score, null);
  assert.equal(manga.startedAt, null);
});

test("client-cache: enforces TTL expiration and LRU eviction cleanly", () => {
  const backing = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => backing.get(k) ?? null,
    setItem: (k: string, v: string) => {
      backing.set(k, v);
    },
    removeItem: (k: string) => {
      backing.delete(k);
    },
  };

  const cache = new BoundedClientCache<string>({
    storageKey: "test_cache",
    maxEntries: 4,
    ttlMs: 5000,
    storage: mockStorage,
  });

  cache.set("a", "1", 1000);
  cache.set("b", "2", 1001);
  cache.set("c", "3", 1002);
  cache.set("d", "4", 1003);
  // Touch "a" so "b" becomes least recently used
  assert.equal(cache.get("a", 1010), "1");
  cache.set("e", "5", 1011);

  assert.equal(cache.size, 4);
  assert.equal(cache.get("b", 1020), null);
  assert.equal(cache.get("a", 1020), "1");
  assert.equal(cache.get("e", 1020), "5");
  // Expire after TTL
  assert.equal(cache.get("a", 7000), null);
});

test("affinity: surfaces shared genres, agreements, and score debates", () => {
  const viewerLibrary: LibraryEntry[] = [
    makeEntry({ mediaId: 10, title: "Frieren", score: 9.5, isFavorite: true, genres: ["Fantasy", "Drama"] }),
    makeEntry({ mediaId: 20, title: "Divisive Show", score: 9.0, isFavorite: false, genres: ["Action"] }),
  ];
  const targetProfile: PublicUserProfile = {
    id: "u-friend",
    username: "hana",
    displayName: "Hana",
    avatarUrl: null,
    avatarInitials: "HA",
    bio: "",
    accentColor: "#E5484D",
    isActivityPublic: true,
    joinedAt: "2025-01-01T00:00:00.000Z",
    favoriteStaff: [],
    favoriteMedia: [
      { mediaId: 10, type: "ANIME", title: "Frieren", coverImage: "", score: 9.5 },
    ],
    libraryPreview: [
      { mediaId: 10, type: "ANIME", title: "Frieren", coverImage: "", score: 9.5, isFavorite: true, genres: ["Fantasy", "Drama"] },
      { mediaId: 20, type: "ANIME", title: "Divisive Show", coverImage: "", score: 6.0, genres: ["Action"] },
    ],
    stats: {
      totalEntries: 2,
      animeCount: 2,
      mangaCount: 0,
      episodesWatched: 40,
      chaptersRead: 0,
      completedCount: 2,
      meanScore: 7.8,
    },
  };

  const aff = computeProfileAffinity({
    viewerLibrary,
    viewerFavoriteStaff: [],
    targetProfile,
  });

  assert.ok(aff.sharedGenres.some((g) => g.genre === "Fantasy"));
  assert.equal(aff.biggestAgreements[0]?.mediaId, 10);
  assert.equal(aff.biggestDebates[0]?.mediaId, 20);
  assert.equal(aff.biggestDebates[0]?.scoreDiff, 3);
});

test("streaming: prioritizes EU-working platforms, repairs legacy Crunchyroll/Netflix/Amazon URLs, and filters dead/geo-locked links", () => {
  const links = normalizeStreamingLinks(
    [
      // Geo-locked / dead / promo-channel links that must be dropped
      { id: 1, site: "Bilibili TV", url: "https://www.bilibili.tv/en/media/1", type: "STREAMING", isDisabled: false },
      { id: 2, site: "Hulu", url: "https://www.hulu.com/attack-on-titan", type: "STREAMING", isDisabled: false },
      { id: 3, site: "Tubi TV", url: "https://tubitv.com/series/1630/death_note", type: "STREAMING", isDisabled: false },
      { id: 4, site: "Wakanim", url: "https://www.wakanim.tv/fr/v2/catalogue/show/1", type: "STREAMING", isDisabled: false },
      { id: 5, site: "Netflix", url: "https://www.netflix.com/title/81215627", type: "STREAMING", notes: "IN", isDisabled: false },
      { id: 6, site: "YouTube", url: "https://www.youtube.com/@AniOneAsia", type: "STREAMING", notes: "Ani-One Asia", isDisabled: false },
      { id: 7, site: "Twitter", url: "https://twitter.com/anime", type: "SOCIAL", isDisabled: false },
      { id: 8, site: "Evil", url: "javascript:alert(1)", type: "STREAMING", isDisabled: false },
      // Valid & repairable links
      { id: 9, site: "Netflix", url: "http://www.netflix.com/watch/81726714", type: "STREAMING", isDisabled: false },
      { id: 10, site: "Crunchyroll", url: "http://www.crunchyroll.com/frieren", type: "STREAMING", isDisabled: false },
      { id: 11, site: "Amazon Prime Video", url: "https://www.amazon.com/Frieren/dp/B0EXAMPLE", type: "STREAMING", isDisabled: false },
    ],
    [{ site: "ADN", url: "https://animedigitalnetwork.fr/video/frieren" }],
    { title: "Frieren: Beyond Journey's End" }
  );

  assert.deepEqual(
    links.map((l) => l.site),
    ["Crunchyroll", "ADN", "Netflix", "Amazon Prime Video"]
  );
  // Legacy Crunchyroll slug repaired cleanly to FR search
  assert.equal(
    links[0].url,
    "https://www.crunchyroll.com/fr/search?q=Frieren%3A%20Beyond%20Journey's%20End"
  );
  assert.equal(links[0].isSearchFallback, true);
  // Old animedigitalnetwork.fr domain migrated to animationdigitalnetwork.com
  assert.equal(links[1].url, "https://animationdigitalnetwork.com/video/frieren");
  // Netflix /watch/<id> normalized to /title/<id>
  assert.equal(links[2].url, "https://www.netflix.com/title/81726714");
  // Amazon US dp link repaired to EU Prime Video search
  assert.equal(
    links[3].url,
    "https://www.primevideo.com/search?phrase=Frieren%3A%20Beyond%20Journey's%20End"
  );
  assert.equal(links[3].isSearchFallback, true);

  // Modern Crunchyroll /series/<ID> URL must stay direct (not search fallback)
  const modernCr = normalizeStreamingLinks(
    [
      {
        id: 20,
        site: "Crunchyroll",
        url: "https://crunchyroll.com/series/GG5H5XQX4/frieren-beyond-journeys-end",
        type: "STREAMING",
        isDisabled: false,
      },
    ],
    undefined,
    { title: "Frieren" }
  );
  assert.equal(
    modernCr[0].url,
    "https://www.crunchyroll.com/series/GG5H5XQX4/frieren-beyond-journeys-end"
  );
  assert.equal(modernCr[0].isSearchFallback, undefined);

  const frAnimeLinks = buildRegionalSearchLinks("Frieren", "ANIME");
  assert.equal(frAnimeLinks.length, 4);
  assert.ok(frAnimeLinks[0].url.includes("justwatch.com/fr"));

  const frMangaLinks = buildRegionalSearchLinks("One Piece", "MANGA");
  assert.equal(frMangaLinks.length, 3);
  assert.ok(frMangaLinks.some((l) => l.url.includes("mangas.io/catalogue")));
  assert.ok(!frMangaLinks.some((l) => l.url.includes("izneo.com/fr/search")));
});

test("ai-recommend: builds taste summary, strips streaming JSON cleanly, and excludes already-seen anime", () => {
  const summary = buildUserTasteSummary([
    {
      mediaId: 154587,
      type: "ANIME",
      title: "Frieren: Beyond Journey's End",
      status: "COMPLETED",
      score: 9.5,
      isFavorite: true,
      genres: ["Fantasy", "Drama"],
    },
    {
      mediaId: 19,
      type: "ANIME",
      title: "Monster",
      status: "COMPLETED",
      score: 9.0,
      isFavorite: false,
      genres: ["Mystery", "Psychological"],
    },
  ]);

  assert.equal(summary.favorites.length, 1);
  assert.equal(summary.topRated.length, 2);
  assert.ok(summary.seenIds.has(154587));
  assert.ok(summary.seenIds.has(19));

  const prompt = buildShioriSystemPrompt(summary, "Rita");
  assert.ok(prompt.includes("Frieren: Beyond Journey's End"));
  assert.ok(prompt.includes("Monster"));
  assert.ok(prompt.includes(AI_RECS_START));

  // Partial marker during streaming must never leak to display
  assert.equal(
    stripRecommendationsMarkerForDisplay("Voici mes conseils ! <<<SHIORI"),
    "Voici mes conseils ! "
  );

  const rawOutput = `Je te recommande ces deux pépites !\n${AI_RECS_START}[{"title":"Mushishi","reason":"Poétique et contemplatif","matchTag":"Fantasy"},{"title":"Pluto","reason":"Thriller psychologique magistral","matchTag":"Mystery"}]${AI_RECS_END}`;
  const parsed = extractAiRecommendationsBlock(rawOutput);
  assert.equal(parsed.cleanText, "Je te recommande ces deux pépites !");
  assert.equal(parsed.recommendations.length, 2);
  assert.equal(parsed.recommendations[0].title, "Mushishi");

  // Malformed marker emitted by Gemini (single `>` instead of `>>>`) must still parse & strip cleanly
  const malformedOutput = `Voici trois thrillers intenses !\n<<<SHIORI_RECS>[{"title":"ID:Invaded","reason":"Enquête mentale captivante","matchTag":"Thriller"},{"title":"Erased","reason":"Suspense haletant en 12 épisodes","matchTag":"Mystery"}]<<<END_SHIORI_RECS>>>`;
  const parsedMalformed = extractAiRecommendationsBlock(malformedOutput);
  assert.equal(parsedMalformed.cleanText, "Voici trois thrillers intenses !");
  assert.equal(parsedMalformed.recommendations.length, 2);
  assert.equal(parsedMalformed.recommendations[0].title, "ID:Invaded");
  assert.equal(
    stripRecommendationsMarkerForDisplay(malformedOutput),
    "Voici trois thrillers intenses !"
  );

  const makeMedia = (id: number, romaji: string): MediaItem => ({
    id,
    type: "ANIME",
    title: { romaji, english: romaji, native: null },
    coverImage: { extraLarge: "", large: "", color: null },
    bannerImage: null,
    description: null,
    format: "TV",
    status: "FINISHED",
    episodes: 12,
    chapters: null,
    volumes: null,
    duration: 24,
    season: null,
    seasonYear: 2023,
    startYear: 2023,
    averageScore: 86,
    meanScore: 86,
    popularity: 50000,
    favourites: 1000,
    genres: ["Fantasy"],
    studio: null,
    trailer: null,
    nextAiringEpisode: null,
  });

  const filtered = filterUnseenResolvedRecommendations(
    [
      { media: makeMedia(19, "Monster"), reason: "Déjà vu par ID" },
      { media: makeMedia(999999, "Frieren: Beyond Journey's End"), reason: "Déjà vu par titre" },
      { media: makeMedia(457, "Mushishi"), reason: "Inédit" },
    ],
    summary.seenIds,
    summary.seenNormalizedTitles
  );

  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].media.id, 457);

  assert.deepEqual(inferGenresFromPrompt("Un anime sombre et psychologique", ["Action"]), [
    "Horror",
    "Psychological",
  ]);

  // Large library (450+ entries), DROPPED exclusion & sequel/season franchise blocking
  const largeLib: Array<{
    mediaId: number;
    type: "ANIME";
    title: string;
    status: "COMPLETED" | "DROPPED";
    score: number;
    isFavorite: boolean;
    genres: string[];
  }> = Array.from({ length: 420 }, (_, i) => ({
    mediaId: 5000 + i,
    type: "ANIME",
    title: `Watched Series ${i + 1} Chronicle`,
    status: "COMPLETED",
    score: 8,
    isFavorite: false,
    genres: ["Action"],
  }));
  largeLib.push(
    {
      mediaId: 113415,
      type: "ANIME",
      title: "Jujutsu Kaisen",
      status: "DROPPED",
      score: 9, // even if stale high score exists, DROPPED must never enter topRated or recommendations
      isFavorite: false,
      genres: ["Action"],
    },
    {
      mediaId: 16498,
      type: "ANIME",
      title: "Attack on Titan",
      status: "COMPLETED",
      score: 9.5,
      isFavorite: true,
      genres: ["Action"],
    }
  );
  const largeSummary = buildUserTasteSummary(largeLib);
  assert.equal(largeSummary.seenIds.size, 422, "must not truncate libraries > 300 entries");
  assert.equal(largeSummary.seenTitles.length, 422, "must expose all 422 distinct seen titles to Gemini prompt");
  assert.equal(largeSummary.dropped.length, 1);
  assert.equal(largeSummary.dropped[0].mediaId, 113415);
  assert.ok(
    !largeSummary.topRated.some((t) => t.mediaId === 113415),
    "DROPPED anime must never enter topRated"
  );
  const largePrompt = buildShioriSystemPrompt(largeSummary, "Rita");
  assert.ok(largePrompt.includes("ANIMÉS ABANDONNÉS"));
  assert.ok(largePrompt.includes("Jujutsu Kaisen"));
  assert.ok(largePrompt.includes("Watched Series 420 Chronicle"));

  const unseenOnly = filterUnseenResolvedRecommendations(
    [
      { media: makeMedia(145064, "Jujutsu Kaisen 2nd Season"), reason: "Sequel of DROPPED show" },
      { media: makeMedia(110277, "Attack on Titan: The Final Season Part 2"), reason: "Sequel of COMPLETED show" },
      { media: makeMedia(123456, "Watched Series 420 Chronicle"), reason: "Tail entry > 300" },
      { media: makeMedia(20832, "Barakamon"), reason: "Truly unseen" },
    ],
    largeSummary.seenIds,
    largeSummary.seenNormalizedTitles,
    largeSummary.seenFranchiseKeys
  );
  assert.deepEqual(
    unseenOnly.map((x) => x.media.id),
    [20832],
    "sequels of seen/dropped franchises and entries beyond #300 must all be excluded"
  );
});

test("searchAliases & fuzzy-search: resolves FR titles/abbreviations and ranks typo/synonym matches first", () => {
  assert.equal(normalizeSearchText("L'Attaque des Titans : Saison 1"), "l attaque des titans saison 1");

  const snk = resolveSearchAlias("snk");
  assert.equal(snk.didExpand, true);
  assert.equal(snk.resolvedQuery, "Shingeki no Kyojin");

  const jjk = resolveSearchAlias("JJK");
  assert.equal(jjk.resolvedQuery, "Jujutsu Kaisen");

  const slimeFr = resolveSearchAlias("Moi quand je me réincarne en Slime");
  assert.equal(slimeFr.didExpand, true);
  assert.equal(slimeFr.resolvedQuery, "Tensei Shitara Slime Datta Ken");

  const aotFr = resolveSearchAlias("L'Attaque des Titans");
  assert.equal(aotFr.resolvedQuery, "Shingeki no Kyojin");

  const makeItem = (
    id: number,
    romaji: string,
    english: string | null,
    native: string | null,
    synonyms: string[]
  ): MediaItem => ({
    id,
    type: "ANIME",
    title: { romaji, english, native },
    synonyms,
    coverImage: { extraLarge: "", large: "", color: null },
    bannerImage: null,
    description: null,
    format: "TV",
    status: "FINISHED",
    episodes: 24,
    chapters: null,
    volumes: null,
    duration: 24,
    season: null,
    seasonYear: 2023,
    startYear: 2023,
    averageScore: 85,
    meanScore: 85,
    popularity: 100000,
    favourites: 5000,
    genres: ["Fantasy"],
    studio: "Madhouse",
    trailer: null,
    nextAiringEpisode: null,
  });

  const pool = [
    makeItem(1, "Bocchi the Rock!", "BOCCHI THE ROCK!", "ぼっち・ざ・ろっく！", []),
    makeItem(2, "Sousou no Frieren", "Frieren: Beyond Journey's End", "葬送のフリーレン", ["Frieren"]),
    makeItem(3, "Shingeki no Kyojin", "Attack on Titan", "進撃の巨人", ["AoT", "L'Attaque des Titans"]),
  ];

  // Typo tolerance: "frierne" -> Frieren first
  const typoRanked = rankMediaByFuzzySearch(pool, "frierne");
  assert.equal(typoRanked[0].id, 2);

  // Native Japanese search
  const jpRanked = rankMediaByFuzzySearch(pool, "進撃の巨人");
  assert.equal(jpRanked[0].id, 3);

  // Synonym match
  const synRanked = rankMediaByFuzzySearch(pool, "AoT");
  assert.equal(synRanked[0].id, 3);

  assert.ok(buildTypoFallbackQueries("frierne").includes("frier"));
});

test("genre-intensity: matches homonymous AniList tags case-insensitively and filters Discover minGenreRank", async () => {
  const tags = [
    { name: "drama", rank: 85, category: "Theme-Drama" },
    { name: "Romance", rank: 78, category: "Theme-Romance" },
    { name: "Cyberpunk", rank: 90, category: "Theme-Sci-Fi" },
  ];

  const badges = computeGenreIntensities(["Drama", "Romance", "Sci-Fi", "Sports"], tags);
  assert.equal(badges[0].intensity, 85);
  assert.equal(badges[0].source, "exact_tag");
  assert.equal(badges[1].intensity, 78);
  assert.equal(badges[1].source, "exact_tag");
  assert.equal(badges[2].intensity, 90);
  assert.equal(badges[2].source, "category_tag");
  assert.equal(badges[3].intensity, null);

  assert.equal(
    mediaMatchesMinGenreIntensity({ genres: ["Drama", "Romance"], tags }, ["Romance"], 70),
    true
  );
  assert.equal(
    mediaMatchesMinGenreIntensity({ genres: ["Drama", "Romance"], tags }, ["Romance"], 85),
    false
  );

  // Independent per-genre thresholds: Romance >= 80% AND Comedy >= 30%
  const multiTagsPass = [
    { name: "Romance", rank: 85, category: "Theme-Romance" },
    { name: "Comedy", rank: 45, category: "Theme-Comedy" },
  ];
  const multiTagsFailRomance = [
    { name: "Romance", rank: 75, category: "Theme-Romance" },
    { name: "Comedy", rank: 60, category: "Theme-Comedy" },
  ];
  const multiTagsFailComedy = [
    { name: "Romance", rank: 90, category: "Theme-Romance" },
    { name: "Comedy", rank: 20, category: "Theme-Comedy" },
  ];

  const thresholds = { Romance: 80, Comedy: 30 };
  assert.equal(
    mediaMatchesGenreMinRanks(
      { genres: ["Romance", "Comedy"], tags: multiTagsPass },
      ["Romance", "Comedy"],
      thresholds
    ),
    true
  );
  assert.equal(
    mediaMatchesGenreMinRanks(
      { genres: ["Romance", "Comedy"], tags: multiTagsFailRomance },
      ["Romance", "Comedy"],
      thresholds
    ),
    false
  );
  assert.equal(
    mediaMatchesGenreMinRanks(
      { genres: ["Romance", "Comedy"], tags: multiTagsFailComedy },
      ["Romance", "Comedy"],
      thresholds
    ),
    false
  );

  // Verify independent genreMinRanks round-trip via URL params (`genreRanks=Romance:80,Comedy:30`)
  const qs = discoverStateToSearchParams({
    ...DEFAULT_DISCOVER_STATE,
    selectedGenres: ["Romance", "Comedy"],
    genreMinRanks: { Romance: 80, Comedy: 30, Action: 90 },
  });
  assert.equal(qs.get("genreRanks"), "Romance:80,Comedy:30");
  const parsed = searchParamsToDiscoverState(qs);
  assert.deepEqual(parsed.genreMinRanks, { Romance: 80, Comedy: 30 });

  // Verify "Full [Genre]" focus exclusions (e.g. Full Romance excludes Action/Mecha/Fantasy,
  // while Full Romance + Fantasy preserves Fantasy!)
  const {
    FULL_GENRE_FOCUS_RANK,
    computeFocusedExcludedGenres,
    mediaMatchesFocusedDiscoverGenres,
  } = await import("../src/lib/genre-intensity.ts");

  const fullRomanceExcludes = computeFocusedExcludedGenres(["Romance"], {
    Romance: FULL_GENRE_FOCUS_RANK,
  });
  assert.ok(fullRomanceExcludes.includes("Action"));
  assert.ok(fullRomanceExcludes.includes("Mecha"));
  assert.ok(fullRomanceExcludes.includes("Fantasy"));
  assert.ok(!fullRomanceExcludes.includes("Comedy"));
  assert.ok(!fullRomanceExcludes.includes("Slice of Life"));

  // Explicitly pairing Full Romance + Fantasy must exempt Fantasy from exclusions
  const fullRomanceFantasyExcludes = computeFocusedExcludedGenres(["Romance", "Fantasy"], {
    Romance: FULL_GENRE_FOCUS_RANK,
    Fantasy: 0,
  });
  assert.ok(!fullRomanceFantasyExcludes.includes("Fantasy"));
  assert.ok(fullRomanceFantasyExcludes.includes("Action"));

  // School-only tag without real Romance tag must NOT fool Full Romance
  assert.equal(
    mediaMatchesFocusedDiscoverGenres(
      {
        genres: ["Romance", "Comedy"],
        tags: [
          { name: "School", rank: 95, category: "Setting-Scene" },
          { name: "Heterosexual", rank: 40, category: "Theme-Romance" },
        ],
      },
      ["Romance"],
      { Romance: FULL_GENRE_FOCUS_RANK }
    ),
    false
  );
  assert.equal(
    mediaMatchesFocusedDiscoverGenres(
      {
        genres: ["Romance", "Comedy", "Slice of Life"],
        tags: [{ name: "Heterosexual", rank: 84, category: "Theme-Romance" }],
      },
      ["Romance"],
      { Romance: FULL_GENRE_FOCUS_RANK }
    ),
    true
  );
});

test("season-timeline: reconstructs full chronological PREQUEL/SEQUEL chain and hides standalone titles", () => {
  const mkNode = (
    id: number,
    title: string,
    year: number,
    format: string,
    relations: { relationType: string; toId: number; toTitle: string; toYear: number; toFormat: string }[]
  ): RawRelationMediaNode => ({
    id,
    type: "ANIME",
    title: { romaji: title, english: title },
    coverImage: "",
    format,
    episodes: format === "MOVIE" ? 1 : 12,
    chapters: null,
    seasonYear: year,
    startDate: { year, month: 4, day: 1 },
    averageScore: 86,
    relations: relations.map((r) => ({
      relationType: r.relationType,
      node: {
        id: r.toId,
        type: "ANIME",
        title: { romaji: r.toTitle, english: r.toTitle },
        coverImage: "",
        format: r.toFormat,
        episodes: r.toFormat === "MOVIE" ? 1 : 12,
        chapters: null,
        seasonYear: r.toYear,
        startDate: { year: r.toYear, month: 4, day: 1 },
        averageScore: 86,
      },
    })),
  });

  const graph = new Map<number, RawRelationMediaNode>([
    [
      1,
      mkNode(1, "Example Anime", 2020, "TV", [
        { relationType: "SEQUEL", toId: 2, toTitle: "Example Anime Season 2", toYear: 2022, toFormat: "TV" },
      ]),
    ],
    [
      2,
      mkNode(2, "Example Anime Season 2", 2022, "TV", [
        { relationType: "PREQUEL", toId: 1, toTitle: "Example Anime", toYear: 2020, toFormat: "TV" },
        { relationType: "SEQUEL", toId: 3, toTitle: "Example Anime Season 3", toYear: 2024, toFormat: "TV" },
      ]),
    ],
    [
      3,
      mkNode(3, "Example Anime Season 3", 2024, "TV", [
        { relationType: "PREQUEL", toId: 2, toTitle: "Example Anime Season 2", toYear: 2022, toFormat: "TV" },
      ]),
    ],
  ]);

  // Viewing Season 2 should reconstruct S1 -> S2 -> S3 with prev=S1 and next=S3
  const res = buildSeasonChronology(2, graph);
  assert.deepEqual(
    res.timeline.map((t) => t.id),
    [1, 2, 3]
  );
  assert.equal(res.prevSeason?.id, 1);
  assert.equal(res.nextSeason?.id, 3);
  assert.equal(res.timeline[1].relationKind, "CURRENT");

  // OVAs and Movies released between Season 1 and Season 2 must NEVER interrupt S1 -> S2 -> S3 order
  const graphWithOvaAndMovie = new Map<number, RawRelationMediaNode>([
    [
      10,
      mkNode(10, "Solo Saga", 2024, "TV", [
        { relationType: "SEQUEL", toId: 11, toTitle: "Solo Saga Recap Film", toYear: 2024, toFormat: "MOVIE" },
        { relationType: "SEQUEL", toId: 12, toTitle: "Solo Saga OVA", toYear: 2024, toFormat: "OVA" },
      ]),
    ],
    [
      11,
      mkNode(11, "Solo Saga Recap Film", 2024, "MOVIE", [
        { relationType: "PREQUEL", toId: 10, toTitle: "Solo Saga", toYear: 2024, toFormat: "TV" },
        { relationType: "SEQUEL", toId: 13, toTitle: "Solo Saga Season 2", toYear: 2025, toFormat: "TV" },
      ]),
    ],
    [
      12,
      mkNode(12, "Solo Saga OVA", 2024, "OVA", [
        { relationType: "PREQUEL", toId: 10, toTitle: "Solo Saga", toYear: 2024, toFormat: "TV" },
      ]),
    ],
    [
      13,
      mkNode(13, "Solo Saga Season 2", 2025, "TV", [
        { relationType: "PREQUEL", toId: 11, toTitle: "Solo Saga Recap Film", toYear: 2024, toFormat: "MOVIE" },
        { relationType: "SEQUEL", toId: 14, toTitle: "Solo Saga Season 3", toYear: 2026, toFormat: "TV" },
      ]),
    ],
    [
      14,
      mkNode(14, "Solo Saga Season 3", 2026, "TV", [
        { relationType: "PREQUEL", toId: 13, toTitle: "Solo Saga Season 2", toYear: 2025, toFormat: "TV" },
      ]),
    ],
  ]);

  const ordered = buildSeasonChronology(10, graphWithOvaAndMovie);
  // Main seasons strictly first (S1 -> S2 -> S3), then Film, then OVA
  assert.deepEqual(
    ordered.timeline.map((t) => t.id),
    [10, 13, 14, 11, 12]
  );
  // Clicking "Saison suivante" on Season 1 jumps directly to Season 2 (13), NOT the Movie (11) or OVA (12)
  assert.equal(ordered.nextSeason?.id, 13);

  // Standalone anime should return empty timeline
  const standalone = new Map<number, RawRelationMediaNode>([
    [99, mkNode(99, "Standalone Gem", 2023, "MOVIE", [])],
  ]);
  const emptyRes = buildSeasonChronology(99, standalone);
  assert.equal(emptyRes.timeline.length, 0);
  assert.equal(emptyRes.prevSeason, null);
  assert.equal(emptyRes.nextSeason, null);
});

test("ai-chat-storage: saves, updates, extracts recommended covers, and deletes AI chats", () => {
  const recMedia: MediaItem = {
    id: 5114,
    type: "ANIME",
    title: { romaji: "Fullmetal Alchemist: Brotherhood", english: "Fullmetal Alchemist: Brotherhood", native: null },
    coverImage: { extraLarge: "https://example.com/fma.jpg", large: "https://example.com/fma.jpg", color: null },
    bannerImage: null,
    description: "Long description stripped on save",
    format: "TV",
    status: "FINISHED",
    episodes: 64,
    chapters: null,
    volumes: null,
    duration: 24,
    season: "SPRING",
    seasonYear: 2009,
    startYear: 2009,
    averageScore: 90,
    meanScore: 90,
    popularity: 500000,
    favourites: 100000,
    genres: ["Action", "Adventure"],
    studio: "Bones",
    trailer: null,
    nextAiringEpisode: null,
  };

  const msgs = [
    { id: "u1", role: "user" as const, content: "Un anime d'aventure culte pour ce week-end" },
    {
      id: "a1",
      role: "assistant" as const,
      content: "Je te conseille Fullmetal Alchemist: Brotherhood.",
      recommendations: [{ media: recMedia, reason: "Chef-d'œuvre absolu", matchTag: "Action" }],
    },
  ];

  assert.equal(deriveAiChatTitle(msgs), "Un anime d'aventure culte pour ce week-end");

  const first = upsertSavedAiChat([], { messages: msgs, nowIso: "2026-11-25T14:00:00.000Z" });
  assert.equal(first.list.length, 1);
  assert.equal(first.saved.recommendedCount, 1);
  assert.deepEqual(first.saved.previewCovers, ["https://example.com/fma.jpg"]);
  assert.equal(first.saved.messages[1].recommendations?.[0].media.description, null);

  // Updating existing saved chat keeps same id & updates messages without duplicating
  const updated = upsertSavedAiChat(first.list, {
    id: first.saved.id,
    messages: [...msgs, { id: "u2", role: "user", content: "Encore un autre ?" }],
    nowIso: "2026-11-25T14:05:00.000Z",
  });
  assert.equal(updated.list.length, 1);
  assert.equal(updated.saved.id, first.saved.id);
  assert.equal(updated.saved.messages.length, 3);

  const afterDelete = deleteSavedAiChat(updated.list, first.saved.id);
  assert.equal(afterDelete.length, 0);
});

test("ai-voice: resolves locales, merges voice transcripts, cleans markdown for TTS, and maps errors", () => {
  assert.equal(resolveSpeechLocale("fr"), "fr-FR");
  assert.equal(resolveSpeechLocale("en"), "en-US");
  assert.equal(resolveSpeechLocale("es"), "es-ES");
  assert.equal(resolveSpeechLocale("de"), "de-DE");
  assert.equal(resolveSpeechLocale("it"), "it-IT");
  assert.equal(resolveSpeechLocale("pt"), "pt-BR");
  assert.equal(resolveSpeechLocale("ja"), "ja-JP");
  assert.equal(resolveSpeechLocale(null), "fr-FR");

  assert.equal(
    mergeTranscriptWithDraft("", "conseille moi un anime sombre"),
    "conseille moi un anime sombre"
  );
  assert.equal(
    mergeTranscriptWithDraft("Je cherche", "un thriller court  en 12 épisodes"),
    "Je cherche un thriller court en 12 épisodes"
  );

  const cleaned = sanitizeTextForSpeech(
    "✨ Voici **Erased** et *Pluto* (`12 ép.`) !\n- Très intense\n<<<SHIORI_RECS>>>[{\"title\":\"Erased\"}]"
  );
  assert.ok(cleaned.includes("Voici Erased et Pluto (12 ép.) !"));
  assert.ok(!cleaned.includes("**"));
  assert.ok(!cleaned.includes("SHIORI_RECS"));

  assert.equal(getAudioFileExtension("audio/webm;codecs=opus"), "webm");
  assert.equal(getAudioFileExtension("audio/mp4"), "mp4");
  assert.equal(getAudioFileExtension("audio/ogg;codecs=opus"), "ogg");
  assert.equal(formatRecordingDuration(5), "0:05");
  assert.equal(formatRecordingDuration(72), "1:12");

  assert.ok(
    mapMediaDeviceErrorToFrench({ name: "NotAllowedError" }).includes("refusé ou bloqué")
  );
  assert.ok(
    mapMediaDeviceErrorToFrench({ name: "NotFoundError" }).includes("Aucun microphone détecté")
  );
  assert.ok(
    mapMediaDeviceErrorToFrench({ name: "NotReadableError" }).includes("autre application")
  );
  assert.ok(
    mapMediaDeviceErrorToFrench({ name: "SecurityError" }).includes("HTTPS")
  );
});

test("i18n & ui-translations: supports all 7 languages completely without missing keys", () => {
  const expectedLangs = ["fr", "en", "es", "de", "it", "pt", "ja"] as const;
  assert.deepEqual(
    CONTENT_LANGUAGES.map((l) => l.id),
    expectedLangs
  );

  assert.equal(normalizeContentLanguage("de-DE"), "de");
  assert.equal(normalizeContentLanguage("pt-BR"), "pt");
  assert.equal(normalizeContentLanguage("ja-JP"), "ja");
  assert.equal(normalizeContentLanguage("it-IT"), "it");
  assert.equal(normalizeContentLanguage("unknown-xx"), "fr");

  const frKeys = Object.keys(UI_TRANSLATIONS.fr).sort();
  assert.ok(frKeys.length >= 100, "Expected comprehensive UI translation dictionary");

  for (const lang of expectedLangs) {
    const dict = UI_TRANSLATIONS[lang];
    assert.deepEqual(Object.keys(dict).sort(), frKeys, `Keys mismatch for language ${lang}`);
    for (const key of frKeys) {
      const value = dict[key as keyof typeof dict];
      assert.equal(typeof value, "string", `Missing string for ${lang}.${key}`);
      assert.ok(value.trim().length > 0, `Empty translation for ${lang}.${key}`);
    }
  }

  assert.equal(translateUi("en", "nav.home"), "Home");
  assert.equal(translateUi("es", "nav.library"), "Biblioteca");
  assert.equal(translateUi("de", "nav.discover"), "Entdecken");
  assert.equal(translateUi("ja", "nav.community"), "コミュニティ");
  assert.equal(translateUi("pt", "nav.settings"), "Configurações");

  assert.equal(translateLibraryStatus("en", "WATCHING", "ANIME"), "Watching");
  assert.equal(translateLibraryStatus("en", "WATCHING", "MANGA"), "Reading");
  assert.equal(translateLibraryStatus("ja", "COMPLETED", "ANIME"), "完了");
  assert.equal(translateGenreName("fr", "Slice of Life"), "Tranche de vie");
  assert.equal(translateGenreName("ja", "Fantasy"), "ファンタジー");
  assert.equal(translateSeasonName("en", "SPRING"), "Spring");
  assert.equal(translateSeasonName("de", "WINTER"), "Winter");
  assert.equal(translateSeasonName("ja", "FALL"), "秋");
});

test("filter-persistence: mergeUniqueMediaItems deduplicates paginated pages and validates scroll TTL", () => {
  const page1 = [
    { id: 1, type: "ANIME", title: "Frieren" },
    { id: 2, type: "ANIME", title: "Jujutsu Kaisen" },
    { id: 3, type: "ANIME", title: "One Piece" },
  ];
  const page2 = [
    { id: 3, type: "ANIME", title: "One Piece" }, // shifted overlap between pages
    { id: 4, type: "ANIME", title: "Dandadan" },
    { id: 1, type: "MANGA", title: "Frieren Manga" }, // same numeric ID but different media type
  ];
  const merged = mergeUniqueMediaItems(page1, page2);
  assert.deepEqual(
    merged.map((m) => `${m.type}:${m.id}`),
    ["ANIME:1", "ANIME:2", "ANIME:3", "ANIME:4", "MANGA:1"]
  );

  const now = 1_700_000_000_000;
  assert.equal(isFreshScrollSnapshot({ scrollY: 1850, savedAt: now - 60_000 }, now), true);
  assert.equal(isFreshScrollSnapshot({ scrollY: 1850, savedAt: now - 20 * 60_000 }, now), false);
  assert.equal(isFreshScrollSnapshot({ scrollY: -10, savedAt: now }, now), false);
  assert.equal(isFreshScrollSnapshot(null, now), false);
});

test("manga-continuation: resolves verified Manga & Manhwa breakpoints, detects KR manhwa, and hides anime originals", () => {
  assert.ok(CURATED_CONTINUATION_COUNT >= 60, "Expected rich verified continuation catalog");

  // Frieren S1 -> ends Ch. 60, continue Ch. 61 (Vol. 7)
  const frieren = getCuratedMangaContinuation(154587, "fr");
  assert.ok(frieren);
  assert.equal(frieren.sourceKind, "MANGA");
  assert.equal(frieren.endedAtChapter, 60);
  assert.equal(frieren.continueAtChapter, 61);
  assert.equal(frieren.continueAtVolume, 7);
  assert.equal(frieren.verified, true);
  assert.equal(frieren.isFullyAdapted, false);

  // Solo Leveling S1 (Manhwa!) -> ends Ch. 45, continue Ch. 46
  const soloS1 = getCuratedMangaContinuation(151807, "en");
  assert.ok(soloS1);
  assert.equal(soloS1.sourceKind, "MANHWA");
  assert.equal(soloS1.endedAtChapter, 45);
  assert.equal(soloS1.continueAtChapter, 46);
  assert.ok(soloS1.note?.includes("46"));

  // FMA Brotherhood -> fully adapted
  const fmab = getCuratedMangaContinuation(5114, "fr");
  assert.ok(fmab);
  assert.equal(fmab.isFullyAdapted, true);
  assert.equal(fmab.continueAtChapter, null);

  // Source medium detection (JP Manga vs KR Manhwa vs CN Manhua vs Light Novel)
  assert.equal(
    detectSourceMediumKind("MANGA", {
      id: 1,
      type: "MANGA",
      title: "Solo Leveling",
      coverImage: "",
      format: "MANGA",
      averageScore: 86,
      countryOfOrigin: "KR",
    }),
    "MANHWA"
  );
  assert.equal(
    detectSourceMediumKind("MANGA", {
      id: 2,
      type: "MANGA",
      title: "Link Click",
      coverImage: "",
      format: "MANGA",
      averageScore: 85,
      countryOfOrigin: "CN",
    }),
    "MANHUA"
  );
  assert.equal(detectSourceMediumKind("LIGHT_NOVEL", null), "NOVEL");

  // Eligibility: shown for Manga/Manhwa/LN anime, hidden for pure Original anime or Manga pages
  assert.equal(
    shouldShowMangaContinuation({ id: 999999, type: "ANIME", source: "ORIGINAL", relations: [] }),
    false
  );
  assert.equal(
    shouldShowMangaContinuation({ id: 30002, type: "MANGA", source: "ORIGINAL", relations: [] }),
    false
  );
  assert.equal(
    shouldShowMangaContinuation({ id: 999998, type: "ANIME", source: "MANGA", relations: [] }),
    true
  );

  // Relation priority picks SOURCE non-novel Manga over side stories
  const picked = findSourceMangaRelation([
    {
      relationType: "SIDE_STORY",
      media: { id: 10, type: "ANIME", title: "OVA", coverImage: "", format: "OVA", averageScore: 70 },
    },
    {
      relationType: "SOURCE",
      media: { id: 20, type: "MANGA", title: "Source Manhwa", coverImage: "", format: "MANGA", averageScore: 88, countryOfOrigin: "KR" },
    },
  ]);
  assert.equal(picked?.id, 20);
});

test("admin-roles: resolveEffectiveRole honors ADMIN_EMAIL, ADMIN_ANILIST_ID, DB roles & rejects spoofing", () => {
  assert.equal(normalizeRole("creator"), "creator");
  assert.equal(normalizeRole("MODERATOR"), "moderator");
  assert.equal(normalizeRole("superadmin"), "user");
  assert.equal(normalizeRole(null), "user");

  // ADMIN_EMAIL match (case-insensitive, comma-separated)
  assert.equal(
    resolveEffectiveRole({
      dbRole: "user",
      email: "Founder@Shiori.app",
      adminEmailsEnv: "other@test.com, founder@shiori.app",
      adminAnilistIdsEnv: "",
    }),
    "creator"
  );

  // ADMIN_ANILIST_ID match
  assert.equal(
    resolveEffectiveRole({
      dbRole: "user",
      email: "user@example.com",
      anilistUserId: 987654,
      adminEmailsEnv: "",
      adminAnilistIdsEnv: "111, 987654",
    }),
    "creator"
  );

  // DB moderator role preserved when not in creator envs
  assert.equal(
    resolveEffectiveRole({
      dbRole: "moderator",
      email: "mod@example.com",
      anilistUserId: 42,
      adminEmailsEnv: "boss@shiori.app",
      adminAnilistIdsEnv: "99999",
    }),
    "moderator"
  );

  // SECURITY: a username or display name never grants a role
  assert.equal(
    resolveEffectiveRole({
      dbRole: "user",
      email: "someone@example.com",
      username: "6t79",
      displayName: "6t79",
      adminEmailsEnv: "",
      adminAnilistIdsEnv: "",
    }),
    "user"
  );
  assert.equal(
    resolveEffectiveRole({
      dbRole: "user",
      email: "someone@example.com",
      username: "enzolepg_63",
      displayName: "enzolepg 63",
      adminEmailsEnv: "",
      adminAnilistIdsEnv: "",
    }),
    "user"
  );
  assert.equal(
    resolveEffectiveRole({
      dbRole: "user",
      email: "someone@example.com",
      username: "Enzolepg63",
      displayName: "Enzo",
      adminEmailsEnv: "",
      adminAnilistIdsEnv: "",
    }),
    "user"
  );

  // Non-matching user stays 'user'
  assert.equal(
    resolveEffectiveRole({
      dbRole: "hacker",
      email: "guest@example.com",
      username: "random_otaku_63",
      displayName: "Random Otaku",
      anilistUserId: 123,
      adminEmailsEnv: "boss@shiori.app",
      adminAnilistIdsEnv: "99999",
    }),
    "user"
  );

  assert.equal(isCreatorRole("creator"), true);
  assert.equal(isCreatorRole("moderator"), false);
  assert.equal(isStaffRole("moderator"), true);
  assert.equal(isStaffRole("user"), false);
});

test("badges: grantOnly admin distinctions (Bêta-testeur, Supporter, VIP) require explicit grant", () => {
  assert.deepEqual([...ADMIN_GRANTABLE_BADGE_IDS], ["beta_tester", "supporter", "vip"]);

  const extremeMetrics = {
    completedAnimeCount: 2000,
    mangaCount: 500,
    episodesWatched: 50000,
    chaptersRead: 30000,
    moviesCompletedCount: 100,
    uniqueGenresCount: 25,
    totalLibraryCount: 2500,
    scoredCount: 1000,
    perfectScoresCount: 50,
    favoriteMediaCount: 40,
    favoriteStaffCount: 20,
    hasCustomAvatar: true,
    socialInteractionsCount: 500,
  };

  // Without explicit grant records, grantOnly badges MUST stay locked
  const withoutGrant = evaluateAllBadges(extremeMetrics, []);
  for (const id of ADMIN_GRANTABLE_BADGE_IDS) {
    const b = withoutGrant.find((x) => x.id === id);
    assert.ok(b, `Expected badge ${id}`);
    assert.equal(b.unlocked, false);
    assert.equal(b.progressPct, 0);
  }

  // With explicit grant record for supporter, only supporter unlocks
  const withSupporter = evaluateAllBadges(extremeMetrics, [
    { badgeId: "supporter", unlockedAt: "2026-11-26T12:00:00.000Z" },
  ]);
  assert.equal(withSupporter.find((x) => x.id === "supporter")?.unlocked, true);
  assert.equal(withSupporter.find((x) => x.id === "beta_tester")?.unlocked, false);
  assert.equal(withSupporter.find((x) => x.id === "vip")?.unlocked, false);
});

test("site-config: sanitizeSiteConfigInput blocks javascript: URLs and disables empty banners", () => {
  assert.equal(sanitizeCtaHref("/support"), "/support");
  assert.equal(sanitizeCtaHref("https://ko-fi.com/shiori"), "https://ko-fi.com/shiori");
  assert.equal(sanitizeCtaHref("javascript:alert(1)"), "");
  assert.equal(sanitizeCtaHref("//evil.example/phish"), "");

  // Empty announcement message forces enabled=false
  const emptyBanner = sanitizeSiteConfigInput(
    {
      announcement: {
        enabled: true,
        message: "   ",
        ctaHref: "javascript:alert(1)",
        tone: "gold",
      },
    },
    DEFAULT_SITE_CONFIG
  );
  assert.equal(emptyBanner.announcement.enabled, false);
  assert.equal(emptyBanner.announcement.ctaHref, "");

  // Valid banner + invalid Hero (without media snapshot) disables hero safely
  const validBanner = sanitizeSiteConfigInput(
    {
      announcement: {
        enabled: true,
        message: "Bienvenue sur Shiori !",
        ctaLabel: "Soutenir",
        ctaHref: "/support",
        tone: "crimson",
      },
      featuredHero: {
        enabled: true,
        mediaId: 154587,
        customTagline: "Sélection du créateur",
      },
    },
    DEFAULT_SITE_CONFIG,
    null
  );
  assert.equal(validBanner.announcement.enabled, true);
  assert.equal(validBanner.announcement.tone, "crimson");
  assert.equal(validBanner.featuredHero.enabled, false);
});

test("donation: resolveDonationLink classifies Ko-fi, Buy Me a Coffee, PayPal and rejects unsafe URLs", () => {
  assert.equal(resolveDonationLink("").configured, false);
  assert.equal(resolveDonationLink(undefined).configured, false);
  assert.equal(resolveDonationLink("javascript:alert(1)").configured, false);
  assert.equal(resolveDonationLink("not-a-url").configured, false);

  const kofi = resolveDonationLink("https://ko-fi.com/shiori_app");
  assert.equal(kofi.configured, true);
  assert.equal(kofi.platform, "kofi");
  assert.equal(kofi.platformLabel, "Ko-fi");

  const bmc = resolveDonationLink("https://buymeacoffee.com/shiori");
  assert.equal(bmc.configured, true);
  assert.equal(bmc.platform, "buymeacoffee");
  assert.equal(bmc.platformLabel, "Buy Me a Coffee");

  const paypal = resolveDonationLink("https://paypal.me/shioriproject");
  assert.equal(paypal.configured, true);
  assert.equal(paypal.platform, "paypal");
  assert.equal(paypal.platformLabel, "PayPal");
});

test("i18n UI_PHRASES: 100% of tr() literal keys exist in all 7 languages with intact placeholders and localized formatters", () => {
  const nonFrenchLangs = ["en", "es", "de", "it", "pt", "ja"] as const;
  const entries = Object.entries(UI_PHRASES);
  assert.ok(entries.length >= 1000, `Expected >= 1000 phrases, got ${entries.length}`);

  // 1. Every dictionary entry must have non-empty translations in all 6 non-French languages and preserve {placeholders}
  for (const [frKey, map] of entries) {
    const expectedVars = [...frKey.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]).sort();
    for (const lang of nonFrenchLangs) {
      const value = map[lang];
      assert.ok(
        typeof value === "string" && value.trim().length > 0,
        `Missing "${lang}" translation for "${frKey}"`
      );
      const gotVars = [...value.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]).sort();
      assert.deepEqual(
        gotVars,
        expectedVars,
        `Placeholder mismatch in "${lang}" for "${frKey}": expected ${JSON.stringify(expectedVars)}, got ${JSON.stringify(gotVars)}`
      );
    }
  }

  // 2. Scan every .ts/.tsx file under src/ and assert 100% of literal tr("...") keys exist in UI_PHRASES
  const srcRoot = path.resolve(process.cwd(), "src");
  const walkFiles = (dir: string, out: string[] = []): string[] => {
    for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, d.name);
      if (d.isDirectory()) walkFiles(full, out);
      else if (/\.(ts|tsx)$/.test(d.name)) out.push(full);
    }
    return out;
  };
  const missingKeys: string[] = [];
  for (const file of walkFiles(srcRoot)) {
    const content = fs.readFileSync(file, "utf8");
    const re = /\btr\(\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)')/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(content)) !== null) {
      const raw = match[1] !== undefined ? match[1] : match[2];
      const key = raw
        .replace(/\\"/g, '"')
        .replace(/\\'/g, "'")
        .replace(/\\n/g, "\n");
      if (!(key in UI_PHRASES)) {
        missingKeys.push(`${path.relative(srcRoot, file)} -> ${key}`);
      }
    }
  }
  assert.deepEqual(missingKeys, [], `Found tr() keys missing from UI_PHRASES: ${missingKeys.slice(0, 10).join("; ")}`);

  // 3. Spot-check QuickEditModal, Calendar, and formatters across EN and JA
  assert.equal(translatePhrase("en", "Ajouter à Shiori"), "Add to Shiori");
  assert.equal(translatePhrase("en", "Note personnelle"), "Personal score");
  assert.equal(translatePhrase("en", "Chef-d'œuvre"), "Masterpiece");
  assert.equal(translatePhrase("ja", "Ajouter à Shiori"), "Shioriに追加");
  assert.equal(translatePhrase("ja", "Enregistrer"), "保存");
  assert.equal(translatePhrase("en", "Place #{rank}", { rank: 2 }), "Rank #2");

  assert.equal(formatFormat("TV", "en"), "TV");
  assert.equal(formatFormat("MOVIE", "en"), "Movie");
  assert.equal(formatFormat("MOVIE", "ja"), "映画");
  assert.equal(formatMediaStatus("RELEASING", "en"), "Airing");
  assert.equal(formatMediaStatus("FINISHED", "ja"), "完結");
  assert.equal(formatSeason("WINTER", 2026, "en"), "Winter 2026");
  assert.equal(formatSeason("SPRING", 2026, "ja"), "2026年春");
  assert.equal(formatRelativeTime(new Date().toISOString(), "en"), "Just now");
  assert.equal(formatRelativeTime(new Date().toISOString(), "ja"), "たった今");
});

test("admin-grants-utils: overlays granted special badges, honors revocations, and protects Creator role", () => {
  const baseBadges = [
    { badgeId: "anime_10", unlockedAt: "2026-01-01T00:00:00.000Z" },
    { badgeId: "vip", unlockedAt: "2026-01-02T00:00:00.000Z" },
  ];
  const entry: AdminUserGrantEntry = {
    grantedBadges: [
      { badgeId: "beta_tester", unlockedAt: "2026-02-01T00:00:00.000Z" },
      { badgeId: "supporter", unlockedAt: "2026-02-02T00:00:00.000Z" },
    ],
    revokedBadgeIds: ["vip"],
    role: "moderator",
    updatedAt: "2026-02-02T00:00:00.000Z",
  };

  const merged = applyAdminGrantsToBadges(baseBadges, entry);
  const ids = merged.map((b) => b.badgeId);
  assert.ok(ids.includes("anime_10"), "normal unlocked badges are preserved");
  assert.ok(ids.includes("beta_tester"), "granted beta_tester persists");
  assert.ok(ids.includes("supporter"), "granted supporter persists");
  assert.ok(!ids.includes("vip"), "revoked special badge is removed");

  assert.equal(applyAdminGrantRole("user", entry), "moderator");
  assert.equal(
    applyAdminGrantRole("creator", { ...entry, role: "user" }),
    "creator",
    "creator role can never be downgraded by a ledger entry"
  );
  assert.equal(applyAdminGrantRole("user", undefined), "user");

  assert.deepEqual(extractSpecialBadgeIds(merged), ["beta_tester", "supporter"]);
  assert.deepEqual(extractSpecialBadgeIds(["vip", "anime_10", "beta_tester", "vip"]), [
    "beta_tester",
    "vip",
  ]);
});

test("manga-continuation: live airing episode sync dynamically advances ongoing anchors and calibrates personal progress", () => {
  // 1. resolveLatestAiredEpisode rolls forward immediately once nextAiringEpisode.airingAt passes nowMs
  const beforeAir = resolveLatestAiredEpisode({
    status: "RELEASING",
    episodes: 12,
    nextAiringEpisode: { episode: 8, airingAt: 2000 },
    nowMs: 1500 * 1000,
  });
  assert.equal(beforeAir, 7);

  const afterAir = resolveLatestAiredEpisode({
    status: "RELEASING",
    episodes: 12,
    nextAiringEpisode: { episode: 8, airingAt: 2000 },
    nowMs: 2100 * 1000,
  });
  assert.equal(afterAir, 8);

  // 2. Ongoing anchored series (One Piece #21) dynamically advances chapters when new episodes air
  const onePiece = getCuratedMangaContinuation(21, "fr");
  assert.ok(onePiece && onePiece.liveAnchor);
  const syncedOp = applyLiveEpisodeAdjustment(onePiece, {
    liveAiredEpisode: 1182,
    sourceTotalChapters: 1199,
    sourceTotalVolumes: 115,
  });
  assert.equal(syncedOp.liveSynced, true);
  assert.equal(syncedOp.syncedEpisode, 1182);
  assert.equal(syncedOp.endedAtChapter, 1152);
  assert.equal(syncedOp.continueAtChapter, 1153);
  assert.ok(
    syncedOp.endedAtVolume !== null &&
      syncedOp.continueAtVolume !== null &&
      syncedOp.continueAtVolume - syncedOp.endedAtVolume <= 1,
    "continue volume must remain consistent with ended volume"
  );
  assert.ok(syncedOp.coveredRange?.includes("1182"));

  // Regression guards for audited AniList IDs & chapters
  assert.equal(getCuratedMangaContinuation(153800, "fr")?.endedAtChapter, 115, "153800 is One-Punch Man S3");
  assert.equal(getCuratedMangaContinuation(153658, "fr")?.endedAtChapter, 325, "153658 is Haikyu Dumpster Battle");
  assert.equal(getCuratedMangaContinuation(158530, "fr"), null, "158530 (The Gene of AI) must not be mislabeled as Manhwa");
  assert.equal(getCuratedMangaContinuation(171018, "fr")?.endedAtChapter, 34, "Dandadan S1 ends at Ch. 34");
  assert.equal(getCuratedMangaContinuation(182255, "fr")?.endedAtChapter, 80, "Frieren S2 ends at Ch. 80");
  assert.equal(getCuratedMangaContinuation(172463, "fr")?.endedAtChapter, 181, "JJK S3P1 ends at Ch. 181");
  assert.equal(getCuratedMangaContinuation(178788, "fr")?.endedAtChapter, 156, "Demon Slayer Infinity Castle Movie 1 ends at Ch. 156");
  assert.equal(getCuratedMangaContinuation(162144, "fr")?.endedAtChapter, 40, "Doctor Elise manhwa ends at Ch. 40");

  // 3. Multi-season sequel (Solo Leveling S2 #176496, Ch. 46-110 over 13 eps) calibrates mid-season personal progress accurately
  const soloS2 = getCuratedMangaContinuation(176496, "fr");
  assert.ok(soloS2);
  const personalS2 = applyLiveEpisodeAdjustment(soloS2, {
    targetEpisode: 7,
    totalEpisodes: 13,
    sourceTotalChapters: 200,
  });
  assert.equal(personalS2.liveSynced, true);
  assert.equal(personalS2.syncedEpisode, 7);
  assert.equal(personalS2.endedAtChapter, 80);
  assert.equal(personalS2.continueAtChapter, 81);
});

test("mangaupdates-parser: resolves real MangaUpdates anime start/end strings across Manga, Manhwa, Movies & ongoing EP sync", () => {
  // 1. Live ongoing One Piece "(As of EP 1180)"
  const opSegs = parseMangaUpdatesField("Vol 113, Chap 1150 (As of EP 1180)");
  assert.equal(opSegs.length, 1);
  assert.equal(opSegs[0].volume, 113);
  assert.equal(opSegs[0].chapter, 1150);
  assert.equal(opSegs[0].asOfEpisode, 1180);

  const opResolved = resolveFromMangaUpdatesSeries(
    {
      title: "One Piece",
      type: "Manga",
      latestChapter: 1199,
      completed: false,
      animeStart: "Vol 1, Chap 1 (Chap 1 adapted in EP 4)",
      animeEnd: "Vol 113, Chap 1150 (As of EP 1180)",
    },
    { title: "ONE PIECE", status: "RELEASING", liveAiredEpisode: 1180 },
    "MANGA",
    "fr"
  );
  assert.ok(opResolved);
  assert.equal(opResolved.endedAtChapter, 1150);
  assert.equal(opResolved.continueAtChapter, 1151);
  assert.equal(opResolved.endedAtVolume, 113);
  assert.equal(opResolved.syncedEpisode, 1180);
  assert.equal(opResolved.liveAnchor?.anchorEpisode, 1180);

  // 2. Multi-season Frieren S2
  const frierenS2 = resolveFromMangaUpdatesSeries(
    {
      title: "Sousou no Frieren",
      type: "Manga",
      latestChapter: 147,
      completed: false,
      animeStart: "Vol 1, Chap 1 (S1) / Vol 7, Chap 61 (S2)",
      animeEnd: "Vol 7, Chap 60 (S1) / Vol 9, Chap 80 (S2)",
    },
    { title: "Frieren: Beyond Journey's End Season 2", status: "FINISHED", totalEpisodes: 10 },
    "MANGA",
    "fr"
  );
  assert.ok(frierenS2);
  assert.equal(frierenS2.endedAtChapter, 80);
  assert.equal(frierenS2.continueAtChapter, 81);
  assert.equal(frierenS2.endedAtVolume, 9);
  assert.equal(frierenS2.coveredRange, "Ch. 61 – 80");

  // 3. Manhwa Solo Leveling S2
  const slS2 = resolveFromMangaUpdatesSeries(
    {
      title: "Solo Leveling",
      type: "Manhwa",
      latestChapter: 201,
      completed: true,
      animeStart: "Chap 0 (S1) / Chap 46 (S2)",
      animeEnd: "Chap 45 (S1) / Chap 110 (S2)",
    },
    {
      title: "Solo Leveling Season 2 -Arise from the Shadow-",
      status: "FINISHED",
      totalEpisodes: 13,
      sourceTotalChapters: 200,
      sourceStatus: "FINISHED",
    },
    "MANHWA",
    "fr"
  );
  assert.ok(slS2);
  assert.equal(slS2.sourceKind, "MANHWA");
  assert.equal(slS2.endedAtChapter, 110);
  assert.equal(slS2.continueAtChapter, 111);
  assert.equal(slS2.isFullyAdapted, false);

  // 4. Demon Slayer Infinity Castle Movie 1
  const dsMovie = resolveFromMangaUpdatesSeries(
    {
      title: "Kimetsu no Yaiba",
      type: "Manga",
      latestChapter: 205,
      completed: true,
      animeStart:
        "Vol 1, Chap 1 (S1) / Vol 7, Chap 54 Page 5 (S2) / Vol 16, Chap 140 (Infinity Castle Movie 1)",
      animeEnd:
        "Vol 7, Chap 54 Page 4 (S1) / Vol 11, Chap 97 (S2) / Vol 18, Chap 156 (Infinity Castle Movie 1)",
    },
    {
      title: "Demon Slayer: Kimetsu no Yaiba Infinity Castle",
      format: "MOVIE",
      status: "FINISHED",
      sourceTotalChapters: 205,
      sourceStatus: "FINISHED",
    },
    "MANGA",
    "fr"
  );
  assert.ok(dsMovie);
  assert.equal(dsMovie.endedAtChapter, 156);
  assert.equal(dsMovie.continueAtChapter, 157);
  assert.equal(dsMovie.endedAtVolume, 18);

  // 5. Never misattribute S1/S2 ending to an unindexed Season 4!
  const unindexedS4 = resolveFromMangaUpdatesSeries(
    {
      title: "Some Series",
      type: "Manga",
      completed: false,
      animeStart: "Vol 1, Chap 1 (S1) / Vol 5, Chap 40 (S2)",
      animeEnd: "Vol 5, Chap 39 (S1) / Vol 10, Chap 80 (S2)",
    },
    { title: "Some Series Season 4", status: "RELEASING", liveAiredEpisode: 3 },
    "MANGA",
    "fr"
  );
  assert.equal(unindexedS4, null, "must return null instead of spoofing S1/S2 ending onto S4");
});

test("episode-ratings: normalizes IMDb IDs, builds safe IMDb URLs, sanitizes inputs & aggregates community scores", async () => {
  const {
    buildImdbUrls,
    computeEpisodeCommunityMap,
    getEpisodeScoreTier,
    normalizeImdbId,
    sanitizeEpisodeRatingInput,
  } = await import("../src/lib/episode-ratings.ts");

  assert.equal(normalizeImdbId(" tt22248376 "), "tt22248376");
  assert.equal(normalizeImdbId("TT0388629"), "tt0388629");
  assert.equal(normalizeImdbId("javascript:alert(1)"), null);
  assert.equal(normalizeImdbId("tt123"), null);

  const urls = buildImdbUrls("tt22248376", 1, "tt29368186");
  assert.equal(urls.imdbUrl, "https://www.imdb.com/title/tt22248376/");
  assert.equal(urls.imdbSeasonUrl, "https://www.imdb.com/title/tt22248376/episodes/?season=1");
  assert.equal(urls.imdbEpisodeUrl, "https://www.imdb.com/title/tt29368186/");

  const fallbackUrls = buildImdbUrls("tt22248376", 2, null);
  assert.equal(fallbackUrls.imdbEpisodeUrl, "https://www.imdb.com/title/tt22248376/episodes/?season=2");
  assert.equal(buildImdbUrls(null).imdbUrl, null);

  assert.equal(getEpisodeScoreTier(9.4).tier, "masterpiece");
  assert.equal(getEpisodeScoreTier(8.2).tier, "great");
  assert.equal(getEpisodeScoreTier(7.1).tier, "good");
  assert.equal(getEpisodeScoreTier(5.8).tier, "mixed");
  assert.equal(getEpisodeScoreTier(null).tier, "unrated");

  const invalid = sanitizeEpisodeRatingInput({ mediaId: 154587, episodeNumber: 10, score: 11 });
  assert.equal(invalid.ok, false);

  const valid = sanitizeEpisodeRatingInput({
    mediaId: 154587,
    episodeNumber: 10,
    score: 9.4,
    review: "  Aura, tue-toi. Chef-d'œuvre absolu !  ",
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.score, 9.5);
    assert.equal(valid.review, "Aura, tue-toi. Chef-d'œuvre absolu !");
  }

  const community = computeEpisodeCommunityMap(
    [
      {
        mediaId: 154587,
        episodeNumber: 10,
        userId: "u1",
        username: "ren",
        displayName: "Ren",
        avatarUrl: null,
        score: 10,
        review: "Incroyable épisode",
        updatedAt: "2026-03-01T10:00:00.000Z",
      },
      {
        mediaId: 154587,
        episodeNumber: 10,
        userId: "u2",
        username: "hana",
        displayName: "Hana",
        avatarUrl: null,
        score: 9,
        review: "",
        updatedAt: "2026-03-02T10:00:00.000Z",
      },
      {
        // Newer rating from u1 should replace older one
        mediaId: 154587,
        episodeNumber: 10,
        userId: "u1",
        username: "ren",
        displayName: "Ren",
        avatarUrl: null,
        score: 9.5,
        review: "Encore meilleur au rewatch !",
        updatedAt: "2026-03-03T10:00:00.000Z",
      },
    ],
    154587
  );

  assert.equal(community[10].count, 2);
  assert.equal(community[10].average, 9.3);
  assert.equal(community[10].recentReviews.length, 1);
  assert.equal(community[10].recentReviews[0].review, "Encore meilleur au rewatch !");

  // Verify official IMDb TSV chunk parser extracts real episodes & skips \N specials
  const { extractImdbEpisodesFromChunk } = await import("../src/lib/server/imdb-official.ts");
  const sampleTsv = Buffer.from(
    [
      "tconst\tparentTconst\tseasonNumber\tepisodeNumber",
      "tt44633293\ttt43613803\t1\t1",
      "tt52455529\ttt43613803\t1\t2",
      "tt99999999\ttt43613803\t\\N\t\\N",
      "tt11111111\ttt99999999\t1\t1",
    ].join("\n") + "\n",
    "utf8"
  );
  const parsedEps = extractImdbEpisodesFromChunk(sampleTsv, "tt43613803");
  assert.deepEqual(parsedEps, [
    { imdbEpisodeId: "tt44633293", season: 1, episode: 1 },
    { imdbEpisodeId: "tt52455529", season: 1, episode: 2 },
  ]);

  // Verify multi-source thumbnail normalization, blocked hotlink filtering & season extraction
  const { collectEpisodeThumbnails, extractSeasonNumberFromTitle } = await import(
    "../src/lib/episode-ratings.ts"
  );
  const thumbs = collectEpisodeThumbnails([
    "http://static.tvmaze.com/uploads/images/medium_landscape/1/1.jpg",
    "https://img1.ak.crunchyroll.com/i/spire1-tmb/blocked403.jpg",
    "https://static.tvmaze.com/uploads/images/medium_landscape/1/1.jpg",
    "https://episodes.metahub.space/tt1234567/1/1/w780.jpg",
    null,
    "javascript:alert(1)",
  ]);
  assert.equal(thumbs.thumbnail, "https://static.tvmaze.com/uploads/images/medium_landscape/1/1.jpg");
  assert.deepEqual(thumbs.thumbnailFallbacks, [
    "https://episodes.metahub.space/tt1234567/1/1/w780.jpg",
  ]);
  assert.equal(extractSeasonNumberFromTitle("Ranma 1/2 (2024) 3rd Season"), 3);
  assert.equal(extractSeasonNumberFromTitle("Jujutsu Kaisen Season 2"), 2);
  assert.equal(extractSeasonNumberFromTitle("Fool Night"), null);
});

test("library-utils: preserves fresh local +1 progress against stale cloud hydration & deduplicates entries", async () => {
  const { mergeLibraryWithPendingMutations, sanitizeLibraryEntries } = await import(
    "../src/lib/library-utils.ts"
  );

  const staleCloud: LibraryEntry[] = [
    makeEntry({
      mediaId: 154587,
      title: "Frieren",
      progress: 8,
      totalUnits: 28,
      status: "WATCHING",
      updatedAt: "2026-12-12T10:00:00.000Z",
    }),
    makeEntry({
      mediaId: 21,
      title: "One Piece",
      progress: 100,
      totalUnits: null,
      status: "WATCHING",
      updatedAt: "2026-12-12T10:00:00.000Z",
    }),
  ];

  // Duplicate entries with numeric/older timestamps collapse cleanly
  const deduped = sanitizeLibraryEntries([
    staleCloud[0],
    { ...staleCloud[0], progress: 9, updatedAt: "2026-12-12T10:05:00.000Z" },
  ]);
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].progress, 9);

  const fetchStartedAt = Date.parse("2026-12-12T10:04:00.000Z");
  const pending = new Map([
    [
      154587,
      {
        type: "upsert" as const,
        entry: { ...staleCloud[0], progress: 9, updatedAt: "2026-12-12T10:04:05.000Z" },
        mutatedAt: Date.parse("2026-12-12T10:04:05.000Z"),
      },
    ],
    [
      21,
      {
        type: "delete" as const,
        mediaId: 21,
        mutatedAt: Date.parse("2026-12-12T10:04:06.000Z"),
      },
    ],
  ]);

  const merged = mergeLibraryWithPendingMutations(staleCloud, pending, fetchStartedAt);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].mediaId, 154587);
  assert.equal(merged[0].progress, 9, "stale cloud fetch must never revert a recent local +1");
});

test("weekly-library: separates Anime, Weekly watched/unwatched by day, and Manga/Manhwa spaces cleanly", async () => {
  const {
    buildWeeklyLibraryRows,
    groupWeeklyLibraryByDay,
    isSeasonalWatchlistEntry,
    isWeeklyTrackedEntry,
    resolveLibrarySectionTab,
  } = await import("../src/lib/weekly-library.ts");

  assert.equal(resolveLibrarySectionTab(null, "ALL"), "anime");
  assert.equal(resolveLibrarySectionTab("weekly", "ALL"), "weekly");
  assert.equal(resolveLibrarySectionTab(null, "MANGA"), "manga");
  assert.equal(resolveLibrarySectionTab("manga", "ANIME"), "manga");

  // Strict weekly tracking predicate: ONLY WATCHING ANIME (never DROPPED, PLAN_TO_WATCH, ON_HOLD, COMPLETED, MANGA)
  assert.equal(isWeeklyTrackedEntry({ type: "ANIME", status: "WATCHING" }), true);
  assert.equal(isWeeklyTrackedEntry({ type: "ANIME", status: "DROPPED" }), false);
  assert.equal(isWeeklyTrackedEntry({ type: "ANIME", status: "PLAN_TO_WATCH" }), false);
  assert.equal(isWeeklyTrackedEntry({ type: "ANIME", status: "ON_HOLD" }), false);
  assert.equal(isWeeklyTrackedEntry({ type: "ANIME", status: "COMPLETED" }), false);
  assert.equal(isWeeklyTrackedEntry({ type: "MANGA", status: "WATCHING" }), false);

  // Seasonal upcoming preview watchlist includes WATCHING & PLAN_TO_WATCH, never DROPPED
  assert.equal(isSeasonalWatchlistEntry({ status: "WATCHING" }), true);
  assert.equal(isSeasonalWatchlistEntry({ status: "PLAN_TO_WATCH" }), true);
  assert.equal(isSeasonalWatchlistEntry({ status: "DROPPED" }), false);

  // URL round-trip preserves dedicated weekly & manga library tabs
  const weeklyParams = libraryStateToSearchParams({
    tab: "weekly",
    filters: { ...DEFAULT_LIBRARY_FILTERS, mediaType: "ANIME" },
    sortBy: "UPDATED",
    view: "grid",
    showAdvancedFilters: false,
  });
  assert.equal(weeklyParams.get("tab"), "weekly");
  const weeklyRestored = searchParamsToLibraryState(weeklyParams);
  assert.equal(weeklyRestored.tab, "weekly");

  // Reference time: Saturday 2026-12-12T12:00:00Z (Monday-first index = 5)
  const nowMs = Date.UTC(2026, 11, 12, 12, 0, 0);
  const satSec = Math.floor(Date.UTC(2026, 11, 12, 10, 0, 0) / 1000);
  const thuSec = Math.floor(Date.UTC(2026, 11, 10, 15, 0, 0) / 1000);

  const lib: LibraryEntry[] = [
    makeEntry({
      mediaId: 101,
      type: "ANIME",
      title: "Saturday Unwatched",
      status: "WATCHING",
      progress: 7,
      totalUnits: 12,
    }),
    makeEntry({
      mediaId: 102,
      type: "ANIME",
      title: "Thursday Caught Up",
      status: "WATCHING",
      progress: 9,
      totalUnits: 12,
    }),
    makeEntry({
      mediaId: 103,
      type: "MANGA",
      title: "Solo Leveling Manhwa",
      status: "WATCHING",
      progress: 50,
      totalUnits: 200,
    }),
    makeEntry({
      mediaId: 104,
      type: "ANIME",
      title: "Completed Show",
      status: "COMPLETED",
      progress: 24,
      totalUnits: 24,
    }),
    makeEntry({
      mediaId: 105,
      type: "ANIME",
      title: "Dropped Ongoing Show",
      status: "DROPPED",
      progress: 2,
      totalUnits: 12,
    }),
    makeEntry({
      mediaId: 106,
      type: "ANIME",
      title: "Plan To Watch Ongoing Show",
      status: "PLAN_TO_WATCH",
      progress: 0,
      totalUnits: 12,
    }),
    makeEntry({
      mediaId: 107,
      type: "ANIME",
      title: "On Hold Ongoing Show",
      status: "ON_HOLD",
      progress: 4,
      totalUnits: 12,
    }),
  ];

  const makeAiring = (mediaId: number, title: string, airedAt: number) => ({
    mediaId,
    title: { romaji: title, english: null, native: null },
    coverImage: { extraLarge: "", large: "", color: null },
    bannerImage: null,
    episodes: 12,
    averageScore: 80,
    format: "TV",
    studio: null,
    genres: [],
    latestAiredEpisode: 9,
    latestAiredAt: airedAt,
    nextAiringEpisode: { episode: 10, airingAt: airedAt + 7 * 86400, timeUntilAiring: 5 * 86400 },
  });

  const airingMap = new Map([
    [101, makeAiring(101, "Saturday Unwatched", satSec)],
    [102, makeAiring(102, "Thursday Caught Up", thuSec)],
    [105, makeAiring(105, "Dropped Ongoing Show", satSec)],
    [106, makeAiring(106, "Plan To Watch Ongoing Show", satSec)],
    [107, makeAiring(107, "On Hold Ongoing Show", satSec)],
  ]);

  const rows = buildWeeklyLibraryRows(lib, airingMap, nowMs);
  assert.equal(
    rows.length,
    2,
    "DROPPED, PLAN_TO_WATCH, ON_HOLD, COMPLETED, and MANGA must never appear in Weekly Anime views"
  );
  assert.equal(rows[0].entry.mediaId, 101, "Unwatched weekly anime must be prioritized first");
  assert.equal(rows[0].isUnwatched, true);
  assert.equal(rows[0].metrics.behindCount, 2);
  assert.equal(rows[1].entry.mediaId, 102);
  assert.equal(rows[1].isCaughtUp, true);

  const buckets = groupWeeklyLibraryByDay(rows, 5);
  assert.equal(buckets.length, 2);
  assert.equal(buckets[0].isToday, true, "Today's airing anime bucket appears first");
  assert.equal(buckets[0].unwatchedCount, 1);
  assert.equal(buckets[1].watchedCount, 1);
});

test("quick-progress: paginates strictly up to real-time aired or final episode (never infinite)", () => {
  const nowMs = Date.UTC(2026, 11, 13, 12, 0, 0);
  const futureSec = Math.floor(nowMs / 1000) + 3 * 86400;
  const pastSec = Math.floor(nowMs / 1000) - 3600;

  // Finished 12-ep or 36-ep series: stops strictly at 12 / 36, single page, no tabs
  const short12 = buildQuickProgressRanges({ totalUnits: 12, status: "FINISHED" });
  assert.equal(short12.effectiveTotal, 12);
  assert.equal(short12.ranges.length, 1);
  assert.equal(short12.ranges[0].label, "1–12");

  const exact36 = buildQuickProgressRanges({ totalUnits: 36, status: "FINISHED" });
  assert.equal(exact36.effectiveTotal, 36);
  assert.equal(exact36.ranges.length, 1);
  assert.equal(exact36.ranges[0].label, "1–36");

  // Finished 64-ep series (e.g. FMAB): 2 clean tabs (1–36 and 37–64), stops strictly at 64
  const fmab = buildQuickProgressRanges({ totalUnits: 64, status: "FINISHED", currentProgress: 48 });
  assert.equal(fmab.effectiveTotal, 64);
  assert.equal(fmab.ranges.length, 2);
  assert.deepEqual(fmab.ranges.map((r) => r.label), ["1–36", "37–64"]);
  assert.equal(getDefaultQuickProgressRangeIndex(fmab.ranges, 48), 1);

  // Currently airing 24-ep series where ep 13 airs in the future -> stops strictly at 12 in real time!
  const airing24 = buildQuickProgressRanges({
    totalUnits: 24,
    status: "RELEASING",
    nextAiringEpisode: { episode: 13, airingAt: futureSec },
    nowMs,
  });
  assert.equal(airing24.effectiveTotal, 12);
  assert.equal(airing24.isAiringCapped, true);
  assert.equal(airing24.ranges.length, 1);
  assert.equal(airing24.ranges[0].label, "1–12");

  // Real-time flip: once ep 13's airingAt has passed, ep 13 unlocks automatically!
  const airingJustDropped = buildQuickProgressRanges({
    totalUnits: 24,
    status: "RELEASING",
    nextAiringEpisode: { episode: 13, airingAt: pastSec },
    nowMs,
  });
  assert.equal(airingJustDropped.effectiveTotal, 13);
  assert.equal(airingJustDropped.ranges[0].label, "1–13");

  // Long ongoing series (e.g. Detective Conan ep 1224 airing next) -> stops strictly at 1223
  const ongoing = buildQuickProgressRanges({
    totalUnits: null,
    status: "RELEASING",
    nextAiringEpisode: { episode: 1224, airingAt: futureSec },
    currentProgress: 850,
    nowMs,
  });
  assert.equal(ongoing.effectiveTotal, 1223);
  assert.equal(ongoing.ranges[ongoing.ranges.length - 1].end, 1223);
  const idx850 = getDefaultQuickProgressRangeIndex(ongoing.ranges, 850);
  assert.equal(ongoing.ranges[idx850].start <= 850 && ongoing.ranges[idx850].end >= 850, true);

  // Not yet released anime -> 0 tiles (never fabricates episodes)
  const upcoming = buildQuickProgressRanges({ totalUnits: 12, status: "NOT_YET_RELEASED" });
  assert.equal(upcoming.effectiveTotal, 0);
  assert.equal(upcoming.ranges.length, 0);

  // Unknown total with no airing info & 0 progress -> 0 fabricated tiles
  const unknownManga = buildQuickProgressRanges({ totalUnits: null, status: "RELEASING", currentProgress: 0 });
  assert.equal(unknownManga.effectiveTotal, 0);
  assert.equal(unknownManga.ranges.length, 0);
});

test("ai-recommend: detects manhwa/manga intent across turns, verified AniList tags, multi-type recs & RAG grounding", () => {
  // 1. Typo-tolerant manhwa + reincarnation + combat + enemies-to-lovers prompt
  const exactUserPrompt =
    "je veux un manwha ou 2 perosnnes se reincarnent a chque fois et se combattent mais que ca devient du enemie to lover";
  const intent1 = detectRequestedMediaIntent(
    [{ role: "user", content: exactUserPrompt }],
    ["Comedy", "Action"]
  );
  assert.equal(intent1.medium, "MANHWA");
  assert.equal(intent1.anilistType, "MANGA");
  assert.equal(intent1.countryOfOrigin, "KR");
  assert.equal(intent1.excludeNovels, true);
  assert.ok(intent1.genres.includes("Romance"), `Expected Romance in ${intent1.genres}`);
  assert.ok(intent1.genres.includes("Action"), `Expected Action in ${intent1.genres}`);
  assert.ok(intent1.genres.includes("Fantasy"), `Expected Fantasy in ${intent1.genres}`);
  assert.deepEqual(inferVerifiedAniListTagsFromPrompt(exactUserPrompt), ["Reincarnation"]);

  // 2. Follow-up turn without repeating "manhwa" inherits MANHWA & extracts prior suggestions
  const multiTurn = [
    { role: "user", content: exactUserPrompt },
    {
      role: "assistant",
      content: "Je te recommande **Ending Maker** et **Dear Nemesis** pour ce trope !",
    },
    { role: "user", content: "propose m'en 2 autres encore plus sombres" },
  ];
  const intent2 = detectRequestedMediaIntent(multiTurn, ["Comedy"]);
  assert.equal(intent2.medium, "MANHWA");
  assert.equal(intent2.countryOfOrigin, "KR");

  const prevSuggested = extractPreviouslySuggestedTitles(multiTurn);
  assert.ok(prevSuggested.has("ending maker"));
  assert.ok(prevSuggested.has("dear nemesis"));

  // 3. Explicit medium switch in latest turn wins cleanly
  const intentSwitch = detectRequestedMediaIntent(
    [...multiTurn, { role: "user", content: "et maintenant plutôt un animé psychologique court ?" }],
    ["Comedy"]
  );
  assert.equal(intentSwitch.medium, "ANIME");
  assert.equal(intentSwitch.anilistType, "ANIME");
  assert.equal(intentSwitch.countryOfOrigin, null);
  assert.equal(intentSwitch.wantsShort, true);

  // 4. Multi-type structured recommendation block normalizes MANHWA/WEBTOON -> MANGA & preserves altTitle
  const parsed = extractAiRecommendationsBlock(
    `Voici deux pépites !\n${AI_RECS_START}[{"title":"Ending Maker","altTitle":"Ending Meikeo","type":"MANHWA","reason":"Rivalité en duo réincarné","matchTag":"Manhwa · Enemies to Lovers"},{"title":"Trapped","altTitle":"Olgami","type":"MANGA","reason":"Tension enemies-to-lovers intense","matchTag":"Manhwa · Thriller"}]${AI_RECS_END}`
  );
  assert.equal(parsed.cleanText, "Voici deux pépites !");
  assert.equal(parsed.recommendations.length, 2);
  assert.equal(parsed.recommendations[0].type, "MANGA");
  assert.equal(parsed.recommendations[0].altTitle, "Ending Meikeo");
  assert.equal(parsed.recommendations[1].altTitle, "Olgami");

  // 5. System prompt includes strict MANHWA directive & grounded AniList RAG candidates
  const summary = buildUserTasteSummary([
    {
      mediaId: 150170,
      type: "MANGA",
      title: "Solo Leveling",
      status: "COMPLETED",
      score: 9,
      isFavorite: true,
      genres: ["Action", "Fantasy"],
    },
  ]);
  const prompt = buildShioriSystemPrompt(summary, "Rita", "fr", {
    intent: intent1,
    groundedCandidates: [
      {
        id: 150832,
        type: "MANGA",
        countryOfOrigin: "KR",
        title: "Dear Nemesis",
        averageScore: 76,
        genres: ["Romance", "Fantasy"],
        topTags: ["Reincarnation", "Time Manipulation"],
        synopsisSnippet: "Two rivals regress in time and must confront each other again.",
      },
    ],
  });
  assert.ok(prompt.includes("MANHWA CORÉEN"), "System prompt must enforce Korean manhwa support");
  assert.ok(prompt.includes("Dear Nemesis"), "System prompt must inject grounded AniList candidates");
  assert.ok(prompt.includes("ZÉRO HALLUCINATION DE SYNOPSIS"));
});

test("resolveRealtimeEpisodeStatus & formatAuthenticEpisodeLabel: explicit aired vs final episode count", () => {
  const nowMs = Date.UTC(2026, 11, 21, 17, 0, 0);
  const futureSec = Math.floor(nowMs / 1000) + 3 * 86400;
  const pastSec = Math.floor(nowMs / 1000) - 3600;

  // Airing 12-ep anime BEFORE ep 10 airs -> currently at ep 9, ends at 12
  const airingBefore = resolveRealtimeEpisodeStatus({
    type: "ANIME",
    episodes: 12,
    status: "RELEASING",
    nextAiringEpisode: { episode: 10, airingAt: futureSec },
    nowMs,
  });
  assert.equal(airingBefore.isReleasing, true);
  assert.equal(airingBefore.isFinished, false);
  assert.equal(airingBefore.currentAiredEpisode, 9);
  assert.equal(airingBefore.totalEpisodes, 12);

  // Real-time flip AFTER ep 10 airingAt has passed -> currently at ep 10, ends at 12
  const airingAfter = resolveRealtimeEpisodeStatus({
    type: "ANIME",
    episodes: 12,
    status: "RELEASING",
    nextAiringEpisode: { episode: 10, airingAt: pastSec },
    nowMs,
  });
  assert.equal(airingAfter.isReleasing, true);
  assert.equal(airingAfter.currentAiredEpisode, 10);
  assert.equal(airingAfter.totalEpisodes, 12);

  // Ongoing anime with unknown total (e.g. Detective Conan)
  const ongoingUnknown = resolveRealtimeEpisodeStatus({
    type: "ANIME",
    episodes: null,
    status: "RELEASING",
    nextAiringEpisode: { episode: 1224, airingAt: futureSec },
    nowMs,
  });
  assert.equal(ongoingUnknown.isReleasing, true);
  assert.equal(ongoingUnknown.currentAiredEpisode, 1223);
  assert.equal(ongoingUnknown.totalEpisodes, null);

  // Finished 24-ep anime
  const finished = resolveRealtimeEpisodeStatus({
    type: "ANIME",
    episodes: 24,
    status: "FINISHED",
    nowMs,
  });
  assert.equal(finished.isFinished, true);
  assert.equal(finished.isReleasing, false);
  assert.equal(finished.currentAiredEpisode, 24);
  assert.equal(finished.totalEpisodes, 24);

  // Upcoming 12-ep anime
  const upcoming = resolveRealtimeEpisodeStatus({
    type: "ANIME",
    episodes: 12,
    status: "NOT_YET_RELEASED",
    nextAiringEpisode: { episode: 1, airingAt: futureSec },
    nowMs,
  });
  assert.equal(upcoming.isUpcoming, true);
  assert.equal(upcoming.currentAiredEpisode, 0);
  assert.equal(upcoming.totalEpisodes, 12);

  // latestAiredEpisodeOverride merges with Math.max and clamps to totalEpisodes
  const merged = resolveRealtimeEpisodeStatus({
    type: "ANIME",
    episodes: 12,
    status: "RELEASING",
    nextAiringEpisode: { episode: 10, airingAt: futureSec },
    latestAiredEpisodeOverride: 11,
    nowMs,
  });
  assert.equal(merged.currentAiredEpisode, 11);
  assert.equal(merged.totalEpisodes, 12);

  // MANGA returns all nulls/false
  const manga = resolveRealtimeEpisodeStatus({
    type: "MANGA",
    episodes: 12,
    status: "RELEASING",
    nowMs,
  });
  assert.equal(manga.totalEpisodes, null);
  assert.equal(manga.currentAiredEpisode, null);
  assert.equal(manga.isReleasing, false);

  // Calendar episode label formatting with and without totalEpisodes
  const labels = { seasonLabel: "Saison", episodeLabel: "Épisode", epShortLabel: "Ép." };
  assert.equal(
    formatAuthenticEpisodeLabel(["Fool Night"], 9, labels, 12),
    "Épisode 9/12"
  );
  assert.equal(
    formatAuthenticEpisodeLabel(["Blue Box Season 2"], 9, labels, 12),
    "Saison 2 · Ép. 9/12"
  );
  assert.equal(
    formatAuthenticEpisodeLabel(["One Piece"], 1150, labels, null),
    "Épisode 1150"
  );
});

test("community-ratings: applies objective MyAnimeList scores safely with separate Anime/Manga namespaces", () => {
  const malMap = new Map<string, MalCommunityScore>([
    [makeMalScoreKey("ANIME", 52991), { malId: 52991, type: "ANIME", score: 9.24 }],
    [makeMalScoreKey("ANIME", 1), { malId: 1, type: "ANIME", score: 8.75 }],
    [makeMalScoreKey("MANGA", 1), { malId: 1, type: "MANGA", score: 7.42 }],
    // Invalid / unrated 0 must never overwrite AniList score
    [makeMalScoreKey("ANIME", 65794), { malId: 65794, type: "ANIME", score: 0 }],
  ]);

  const enriched = applyMalScoresToMedia(
    [
      { type: "ANIME" as const, idMal: 52991, averageScore: 90, scoreSource: undefined, malScore: undefined, anilistScore: undefined },
      { type: "ANIME" as const, idMal: 1, averageScore: 86, scoreSource: undefined, malScore: undefined, anilistScore: undefined },
      { type: "MANGA" as const, idMal: 1, averageScore: 71, scoreSource: undefined, malScore: undefined, anilistScore: undefined },
      { type: "ANIME" as const, idMal: 65794, averageScore: 81, scoreSource: undefined, malScore: undefined, anilistScore: undefined },
      { type: "ANIME" as const, idMal: null, averageScore: 77, scoreSource: undefined, malScore: undefined, anilistScore: undefined },
    ],
    malMap
  );

  // Frieren: MAL 9.24 -> averageScore 92.4, preserves anilistScore 90
  assert.equal(enriched[0].scoreSource, "MAL");
  assert.equal(enriched[0].malScore, 9.24);
  assert.equal(enriched[0].averageScore, 92.4);
  assert.equal(enriched[0].anilistScore, 90);

  // Separate ANIME vs MANGA namespaces (MAL ID 1 must never collide)
  assert.equal(enriched[1].malScore, 8.75);
  assert.equal(enriched[1].averageScore, 87.5);
  assert.equal(enriched[2].malScore, 7.42);
  assert.equal(enriched[2].averageScore, 74.2);

  // Unrated MAL 0 safely falls back to AniList
  assert.equal(enriched[3].scoreSource, "ANILIST");
  assert.equal(enriched[3].malScore, null);
  assert.equal(enriched[3].averageScore, 81);

  // Missing MAL ID safely falls back to AniList
  assert.equal(enriched[4].scoreSource, "ANILIST");
  assert.equal(enriched[4].malScore, null);
  assert.equal(enriched[4].averageScore, 77);

  // Safe MyAnimeList URL builder
  assert.equal(buildMyAnimeListUrl("ANIME", 52991), "https://myanimelist.net/anime/52991");
  assert.equal(buildMyAnimeListUrl("MANGA", 2), "https://myanimelist.net/manga/2");
  assert.equal(buildMyAnimeListUrl("ANIME", null), null);
  assert.equal(buildMyAnimeListUrl("ANIME", -5), null);
});

test("content-warnings: simple binary Poitrine badge (shown ONLY when bare breasts confirmed, hidden otherwise)", () => {
  // 1. Explicit Hentai (Rx) -> Poitrine
  const hentai = resolveContentWarning({
    type: "ANIME",
    isAdult: true,
    malRating: "rx",
    malSensitiveGenres: ["Hentai"],
    genres: ["Hentai", "Romance"],
  });
  assert.ok(hentai);
  assert.equal(hentai.level, "POITRINE");
  assert.equal(hentai.badgeKey, "Poitrine");
  assert.equal(hentai.labelKey, "Poitrine");
  assert.equal(hentai.detailKey, "Poitrine visible dans cet animé.");
  assert.equal(hentai.malRatingBadge, "MAL : Rx");

  // 2. Erotica / AniList isAdult (e.g. Redo of Healer, Dark Summoner) -> Poitrine
  const erotica = resolveContentWarning({
    type: "ANIME",
    isAdult: false,
    malRating: "r_plus",
    malSensitiveGenres: ["Erotica"],
    genres: ["Comedy", "Ecchi", "Romance"],
  });
  assert.ok(erotica);
  assert.equal(erotica.level, "POITRINE");
  assert.equal(erotica.badgeKey, "Poitrine");
  assert.equal(erotica.hasExplicitBreastsOrNudity, true);

  // 3. Confirmed MAL R+ + Ecchi (e.g. High School DxD, Prison School, To LOVE-Ru) -> Poitrine + verified censored version
  const dxd = resolveContentWarning({
    type: "ANIME",
    idMal: 11617,
    malRating: "r_plus",
    malSensitiveGenres: ["Ecchi"],
    genres: ["Action", "Ecchi"],
    contentWarningFlags: extractContentWarningFlags([
      { name: "Nudity", rank: 93, category: "Cast-Traits", isAdult: false, isMediaSpoiler: false },
    ]),
  });
  assert.ok(dxd);
  assert.equal(dxd.level, "POITRINE");
  assert.equal(dxd.badgeKey, "Poitrine");
  assert.equal(dxd.malRatingBadge, "MAL : R+");
  assert.equal(dxd.hasCensoredVersion, true);

  // Unlisted R+ Ecchi anime must NOT guess a censored version
  const unlisted = resolveContentWarning({
    type: "ANIME",
    idMal: 9999999,
    malRating: "r_plus",
    malSensitiveGenres: ["Ecchi"],
    genres: ["Action", "Ecchi"],
  });
  assert.ok(unlisted);
  assert.equal(unlisted.hasCensoredVersion, false);

  // Manga sharing the same numeric MAL ID must NEVER match an anime censored-version entry
  const mangaSameId = resolveContentWarning({
    type: "MANGA",
    idMal: 11617,
    genres: ["Comedy", "Ecchi"],
    contentWarningFlags: extractContentWarningFlags([
      { name: "Nudity", rank: 78, category: "Cast-Traits", isAdult: false },
    ]),
  });
  assert.ok(mangaSameId);
  assert.equal(mangaSameId.hasCensoredVersion, false);

  // 4. Manga with strong AniList nudity + Ecchi (no MAL age rating) -> Poitrine
  const ecchiManga = resolveContentWarning({
    type: "MANGA",
    genres: ["Comedy", "Ecchi"],
    contentWarningFlags: extractContentWarningFlags([
      { name: "Nudity", rank: 78, category: "Cast-Traits", isAdult: false },
    ]),
  });
  assert.ok(ecchiManga);
  assert.equal(ecchiManga.level, "POITRINE");
  assert.equal(ecchiManga.badgeKey, "Poitrine");

  // 5. Everything else -> NULL (shows NOTHING at all!):
  // - Ecchi PG-13 (Kill la Kill, KonoSuba, Food Wars, My Dress-Up Darling, Magical Explorer)
  assert.equal(
    resolveContentWarning({
      type: "ANIME",
      malRating: "pg_13",
      malSensitiveGenres: ["Ecchi"],
      genres: ["Action", "Comedy", "Ecchi"],
      contentWarningFlags: extractContentWarningFlags([
        { name: "Nudity", rank: 85, category: "Cast-Traits", isAdult: false },
      ]),
    }),
    null
  );
  // - Ecchi R-17+ (Mushoku Tensei)
  assert.equal(
    resolveContentWarning({
      type: "ANIME",
      malRating: "r",
      malSensitiveGenres: ["Ecchi"],
      genres: ["Adventure", "Drama", "Ecchi", "Fantasy"],
    }),
    null
  );
  // - Pure gore R+ (Baki Hanma)
  assert.equal(
    resolveContentWarning({
      type: "ANIME",
      malRating: "r_plus",
      genres: ["Action", "Sports"],
    }),
    null
  );
  // - Apothecary Diaries (historical Prostitution tag)
  assert.equal(
    extractContentWarningFlags([
      { name: "Prostitution", rank: 80, category: "Sexual Content", isAdult: false },
    ]),
    undefined
  );
  // - Chainsaw Man (R-17+ Gore)
  assert.equal(
    resolveContentWarning({
      type: "ANIME",
      malRating: "r",
      genres: ["Action", "Drama", "Horror", "Supernatural"],
      contentWarningFlags: extractContentWarningFlags([
        { name: "Nudity", rank: 48, category: "Cast-Traits", isAdult: false },
      ]),
    }),
    null
  );
  // - Spoilers ignored
  assert.equal(
    extractContentWarningFlags([
      { name: "Nudity", rank: 90, isMediaSpoiler: true },
    ]),
    undefined
  );
});

test("discover-taxonomy: specific scenario presets are valid, unique & cover game/novel reincarnation", () => {
  assert.ok(SCENARIO_PRESETS.length >= 20);
  const seenIds = new Set<string>();
  for (const preset of SCENARIO_PRESETS) {
    assert.ok(!seenIds.has(preset.id), `duplicate scenario id: ${preset.id}`);
    seenIds.add(preset.id);
    assert.ok(preset.label.trim().length > 0);
    assert.ok(preset.hint && preset.hint.trim().length > 0);
    const totalFilters = (preset.presetGenres?.length ?? 0) + (preset.presetTags?.length ?? 0);
    assert.ok(totalFilters >= 1, `scenario ${preset.id} must specify at least 1 genre or tag`);
  }

  // Separate categories for Video Game reincarnation vs Novel reincarnation
  const gamePreset = SCENARIO_PRESETS.find((s) => s.id === "sc_isekai_game");
  assert.ok(gamePreset);
  assert.deepEqual(gamePreset.presetTags, ["Isekai", "Video Games"]);
  assert.ok(/jeu/i.test(gamePreset.label));
  assert.ok(!/roman/i.test(gamePreset.label));

  const novelPreset = SCENARIO_PRESETS.find((s) => s.id === "sc_isekai_novel");
  assert.ok(novelPreset);
  assert.deepEqual(novelPreset.presetTags, [VIRTUAL_NOVEL_REINC_TAG]);
  assert.ok(/roman/i.test(novelPreset.label));
  assert.ok(!/jeu/i.test(novelPreset.label));

  // Verify strict novel-reincarnation matcher rejects Vending Machine / Uncle from Another World / Shield Hero
  assert.equal(
    matchesNovelReincarnation({
      title: { english: "Reborn as a Vending Machine, I Now Wander the Dungeon", romaji: "Jidou Hanbaiki" },
      description: "After dying in a traffic accident, he is reincarnated as a modern vending machine in a fantasy dungeon.",
    }),
    false
  );
  assert.equal(
    matchesNovelReincarnation({
      title: { english: "Uncle from Another World", romaji: "Isekai Ojisan" },
      description: "After spending 17 years in a fantasy world, Takafumi's uncle wakes up from a coma obsessed with Sega.",
    }),
    false
  );
  assert.equal(
    matchesNovelReincarnation({
      title: { english: "The Rising of the Shield Hero", romaji: "Tate no Yuusha" },
      description: "Naofumi is summoned to another world as the Shield Hero and betrayed by his party.",
    }),
    false
  );
  // The credit line of a synopsis is not part of the story
  assert.equal(
    matchesNovelReincarnation({
      title: { english: "Timid Noble Girl", romaji: "Yowaki" },
      description: "She wakes up engaged to a cunning noble. (Source: Yen Press Light Novel)",
    }),
    false
  );
  assert.equal(
    matchesNovelReincarnation({
      title: { english: "Saga of Tanya the Evil", romaji: "Youjo Senki" },
      description: "The novel series centers on a young girl. An office worker, she was reborn as a little girl.",
    }),
    false
  );
  // Real novel reincarnation titles must PASS
  assert.equal(
    matchesNovelReincarnation({
      title: { english: "Omniscient Reader", romaji: "Jeonjijeok Dokja Sijeom" },
      description: "Dokja was an average office worker whose sole interest was reading his favorite web novel. Suddenly the novel becomes reality.",
    }),
    true
  );
  assert.equal(
    matchesNovelReincarnation({
      title: { english: "Villainess Level 99", romaji: "Akuyaku Reijou Level 99" },
      description: "A college student wakes up reincarnated as Yumiella, the hidden boss inside an otome game she played.",
    }),
    false
  );
  assert.equal(
    matchesNovelReincarnation({
      title: { english: "Not Your Typical Reincarnation Story", romaji: "I'm Not the Villainess" },
      description: "She finds herself possessed inside the body of the villainess of a romance fantasy novel.",
    }),
    true
  );

  const villainess = SCENARIO_PRESETS.find((s) => s.id === "sc_isekai_villainess");
  assert.ok(villainess);
  assert.deepEqual(villainess.presetTags, ["Isekai", "Villainess"]);

  // Balanced strict tag rank gate (55%) eliminates AniList 20%-45% noise while keeping rich results
  assert.equal(DEFAULT_STRICT_TAG_RANK, 55);
  assert.equal(
    mediaMatchesStrictTags(
      {
        tags: [
          { name: "Isekai", rank: 95 },
          { name: "Villainess", rank: 94 },
        ],
      },
      ["Isekai", "Villainess"]
    ),
    true
  );
  // Shield Hero (minor Villainess tag ~25%) must be rejected!
  assert.equal(
    mediaMatchesStrictTags(
      {
        tags: [
          { name: "Isekai", rank: 92 },
          { name: "Villainess", rank: 25 },
        ],
      },
      ["Isekai", "Villainess"]
    ),
    false
  );
  // Bunny Girl Senpai (minor Time Loop tag ~30%) must be rejected!
  assert.equal(
    mediaMatchesStrictTags(
      { tags: [{ name: "Time Loop", rank: 30 }] },
      ["Time Loop"]
    ),
    false
  );
  // Re:Zero (Time Loop 94%) must pass!
  assert.equal(
    mediaMatchesStrictTags(
      { tags: [{ name: "Time Loop", rank: 94 }] },
      ["Time Loop"]
    ),
    true
  );
  // Missing tag must be rejected
  assert.equal(
    mediaMatchesStrictTags(
      { tags: [{ name: "Isekai", rank: 90 }] },
      ["Isekai", "Reincarnation", "Video Games"]
    ),
    false
  );
});

test("sign-in: guest library merges into the account without losing either side", async () => {
  const { mergeGuestLibrary } = await import("../src/lib/library-utils.ts");
  const cloud = [
    makeEntry({ mediaId: 1, title: "Terminé", status: "COMPLETED", progress: 12, totalUnits: 12, score: 9, notes: "cloud" }),
    makeEntry({ mediaId: 2, title: "En retard", status: "WATCHING", progress: 3, totalUnits: 24, score: 8, notes: "garder" }),
  ];
  const guest = [
    makeEntry({ mediaId: 1, title: "Terminé", status: "PLAN_TO_WATCH", progress: 0, totalUnits: 12, score: null, notes: "" }),
    makeEntry({ mediaId: 2, title: "En retard", status: "WATCHING", progress: 7, totalUnits: 24, score: 5, notes: "" }),
    makeEntry({ mediaId: 3, title: "Nouveau", status: "WATCHING", progress: 1, totalUnits: 12 }),
  ];
  const { library, toUpload } = mergeGuestLibrary(cloud, guest);
  const byId = new Map(library.map((e) => [e.mediaId, e]));
  assert.equal(library.length, 3);
  assert.equal(byId.get(1)?.status, "COMPLETED", "a guest 'à voir' never downgrades a finished title");
  assert.equal(byId.get(2)?.progress, 7);
  assert.equal(byId.get(2)?.score, 8, "the account score wins");
  assert.equal(byId.get(2)?.notes, "garder");
  assert.deepEqual(toUpload.map((e) => e.mediaId).sort(), [2, 3]);
  assert.equal(mergeGuestLibrary([], guest).library.length, 3);
  assert.equal(mergeGuestLibrary(cloud, []).toUpload.length, 0);
});

test("cloud sync: pending changes are restored for their own account only", async () => {
  const { parsePendingMutations } = await import("../src/lib/library-utils.ts");
  const entry = makeEntry({ mediaId: 21, title: "One Piece", progress: 5 });
  const raw = JSON.stringify({
    userId: "a",
    items: [
      { type: "upsert", entry, mutatedAt: 1 },
      { type: "delete", mediaId: 7, mutatedAt: 2 },
      { type: "upsert", mutatedAt: 3 },
      null,
    ],
  });
  assert.deepEqual([...parsePendingMutations(raw, "a").keys()], [21, 7]);
  assert.equal(parsePendingMutations(raw, "b").size, 0);
  assert.equal(parsePendingMutations("{oops", "a").size, 0);
  assert.equal(parsePendingMutations(null, "a").size, 0);
});

test("profile sync: server-owned _shiori* stats survive", async () => {
  const { pickServerOwnedStats } = await import("../src/lib/library-utils.ts");
  assert.deepEqual(
    pickServerOwnedStats({ totalEntries: 3, _shioriEpisodeRatings: { a: 1 }, _shioriSiteConfig: 2 }),
    { _shioriEpisodeRatings: { a: 1 }, _shioriSiteConfig: 2 }
  );
  assert.deepEqual(pickServerOwnedStats(null), {});
});

test("wrapped share link: round-trips and rejects anything else", async () => {
  const { ARCHETYPE_KEYS, encodeWrappedShare, parseWrappedShare } = await import(
    "../src/lib/wrapped-share.ts"
  );
  const { computeShioriWrapped } = await import("../src/lib/stats.ts");
  const wrapped = computeShioriWrapped([
    makeEntry({ mediaId: 21, title: "One Piece", progress: 100, score: 8.5 }),
  ]);
  const share = parseWrappedShare(encodeWrappedShare(wrapped));
  assert.equal(share?.episodes, wrapped.episodesWatched);
  assert.equal(share?.meanScore, wrapped.meanScore);
  assert.equal(share?.archetype, wrapped.archetype.title);
  assert.deepEqual(share?.mediaIds, [21]);
  assert.ok(parseWrappedShare(encodeWrappedShare(computeShioriWrapped([]))), "an empty recap still parses");

  for (const bad of ["", "2026", "2026-1-1-1-999-curateur-", "2026-1-1-1-80-pirate-21", "2026-1-1-1-80-toString-21", "2026-1-1-1-80-curateur-1.2.3.4", "2026-1-1-1-80-curateur-<b>"]) {
    assert.equal(parseWrappedShare(bad), null, bad);
  }

  const statsSource = fs.readFileSync(path.resolve("src/lib/stats.ts"), "utf8");
  for (const title of Object.values(ARCHETYPE_KEYS)) {
    assert.ok(statsSource.includes(`title: "${title}"`), `unknown archetype: ${title}`);
  }
});

test("media SEO: title and description only state known facts", async () => {
  const { buildMediaSeo } = await import("../src/lib/media-seo.ts");
  const seo = buildMediaSeo({
    type: "ANIME",
    title: { romaji: "Sousou no Frieren", english: "Frieren", native: null },
    seasonYear: 2023,
    startYear: 2023,
    episodes: 28,
    chapters: null,
    status: "FINISHED",
    studio: null,
  });
  assert.equal(seo.name, "Frieren");
  assert.match(seo.description, /Animé, 2023, 28 épisodes\./);
  assert.doesNotMatch(seo.description, /null|undefined/);
});

test("cloud sync: decimal scores are rounded before reaching integer columns", async () => {
  const { toDbInteger } = await import("../src/lib/library-utils.ts");
  assert.equal(toDbInteger(67.4), 67);
  assert.equal(toDbInteger(12), 12);
  assert.equal(toDbInteger(0), 0);
  assert.equal(toDbInteger(null), null);
  assert.equal(toDbInteger(undefined), null);
  assert.equal(toDbInteger(Number.NaN), null);

  const sync = fs.readFileSync(path.join(process.cwd(), "src/lib/supabase/sync.ts"), "utf8");
  for (const column of ["total_units", "duration", "average_score", "total_volumes"]) {
    assert.match(sync, new RegExp(`${column}: toDbInteger\\(`));
  }
});

test("media opinions: reviews are cleaned and a bad AI answer is refused", () => {
  const long = "a".repeat(5000);
  const picked = pickReviews([{ score: 9, text: long }, { score: 9, text: long }, { score: 2, text: "court" }], 5);
  assert.equal(picked.length, 1);
  assert.ok(picked[0].text.length < 1800);
  const opinion = "Le combat final est superbe et la musique aussi.";
  assert.deepEqual(pickComments([`~!${opinion}!~ img220(https://x.y/z.png)`, opinion, "trop bien"], 9), [opinion]);
  assert.equal(parseOpinions("pas du JSON"), null);
  assert.equal(parseOpinions('{"verdict":"Bien","liked":[]}'), null);
  const ok = parseOpinions('```json\n{"verdict":"Bien","liked":["A",3],"spoiler":"null"}\n```');
  assert.deepEqual(ok?.liked, ["A"]);
  assert.deepEqual(parseQuotes('{"quotes":[{"n":2,"text":"Super"},{"n":"x","text":"Non"}]}'), [{ n: 2, text: "Super" }]);
  assert.equal(parseQuotes("pas du JSON"), null);
  const votes = [{ score: 30, amount: 10 }, { score: 60, amount: 10 }, { score: 90, amount: 80 }];
  const statuses = [{ status: "PLANNING", amount: 900 }, { status: "COMPLETED", amount: 95 }, { status: "DROPPED", amount: 5 }];
  assert.deepEqual(communityStats(votes, statuses), { votes: 100, liked: 80, mixed: 10, notLiked: 10, dropped: 5 });
  assert.equal(communityStats([{ score: 90, amount: 3 }], []), null);
  assert.equal(ok?.spoiler, null);
});

test("personal match: follows the library's tastes and stays silent when it knows too little", () => {
  const make = (mediaId: number, genre: string, score: number, isFavorite = false) =>
    ({ mediaId, title: `T${mediaId}`, genres: [genre], score, isFavorite, status: "COMPLETED" }) as LibraryEntry;
  const library = [1, 2, 3, 4].map((id) => make(id, "Thriller", 9, id === 1)).concat([5, 6, 7].map((id) => make(id, "Romance", 3)));
  const media = (genre: string, closeIds: number[] = []) => ({ id: 99, genres: [genre], closeIds, communityScore: 8 });
  const loved = computePersonalMatch(library, media("Thriller", [1]))!;
  const disliked = computePersonalMatch(library, media("Romance"))!;
  assert.ok(loved.percent >= 80 && disliked.percent < 60);
  assert.equal(loved.closeTo, "T1");
  assert.deepEqual(disliked.weakGenres, ["Romance"]);
  assert.equal(computePersonalMatch(library.slice(0, 3), media("Thriller")), null);
});

test("theme names: translated, and unknown or untranslated ones keep the AniList name", () => {
  assert.equal(tagName("School Club", "fr"), "Club scolaire");
  assert.equal(tagName("School Club", "ja"), "部活");
  assert.equal(tagName("School Club", "en"), "School Club");
  assert.equal(tagName("Isekai", "fr"), "Isekai");
  assert.equal(tagName("Brand New Theme", "fr"), "Brand New Theme");
});

test("reviews sent by a browser are checked before use", () => {
  assert.equal(cleanOpinionSource(null), null);
  assert.equal(cleanOpinionSource({ title: 3 }), null);
  const source = cleanOpinionSource({
    title: "Titre",
    idMal: "x",
    average: 99,
    reviews: [null, { score: 8, text: "a".repeat(5000) }, ...Array(50).fill({ score: 1, text: "b" })],
    headlines: [{ text: "Bien", author: "A", score: 7, url: "https://evil.example/" }],
    comments: "non",
  });
  assert.equal(source?.idMal, null);
  assert.equal(source?.average, 10);
  assert.equal(source?.reviews.length, 19);
  assert.equal(source?.reviews[0].text.length, 1750);
  assert.deepEqual([source?.headlines, source?.comments, source?.stats], [[], [], null]);
});

test("full genre: keeps light companions, refuses other kinds of stories", () => {
  const romance = otherMainGenres("Romance");
  assert.ok(romance.includes("Action") && romance.includes("Fantasy"));
  assert.ok(!romance.includes("Romance") && !romance.includes("Comedy"));
  assert.ok(!otherMainGenres("Horror").includes("Supernatural"));
});
