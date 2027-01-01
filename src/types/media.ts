export type MediaType = "ANIME" | "MANGA";

export type ScoreSource = "MAL" | "ANILIST";

export type MalContentRating = "g" | "pg" | "pg_13" | "r" | "r_plus" | "rx";

export type LibraryStatus =
  | "WATCHING"
  | "COMPLETED"
  | "ON_HOLD"
  | "DROPPED"
  | "PLAN_TO_WATCH";

export interface MediaTitle {
  romaji: string;
  english: string | null;
  native: string | null;
}

export interface MediaCoverImage {
  extraLarge: string;
  large: string;
  color: string | null;
}

export interface NextAiringEpisode {
  airingAt: number;
  timeUntilAiring: number;
  episode: number;
}

export interface StreamingLink {
  id: number;
  site: string;
  url: string;
  icon: string | null;
  color: string | null;
  language: string | null;
  notes: string | null;
  isSearchFallback?: boolean;
}

export interface MediaItem {
  id: number;
  idMal?: number | null;
  type: MediaType;
  countryOfOrigin?: string | null;
  title: MediaTitle;
  synonyms?: string[];
  coverImage: MediaCoverImage;
  bannerImage: string | null;
  description: string | null;
  format: string | null;
  status: string | null;
  episodes: number | null;
  chapters: number | null;
  volumes: number | null;
  duration: number | null;
  season: string | null;
  seasonYear: number | null;
  startYear: number | null;
  startDate?: {
    year: number | null;
    month: number | null;
    day: number | null;
  } | null;
  averageScore: number | null;
  meanScore: number | null;
  scoreSource?: ScoreSource;
  malScore?: number | null;
  anilistScore?: number | null;
  popularity: number | null;
  favourites: number | null;
  genres: string[];
  tags?: { name: string; rank: number; category?: string }[];
  isAdult?: boolean;
  malRating?: MalContentRating | null;
  malSensitiveGenres?: string[];
  contentWarningFlags?: {
    nudityRank: number | null;
    visualSexualTags: string[];
  };
  studio: string | null;
  trailer: {
    id: string;
    site: string;
  } | null;
  nextAiringEpisode: NextAiringEpisode | null;
  streamingLinks?: StreamingLink[];
}

export interface CharacterEdge {
  id: number;
  role: string;
  name: string;
  image: string;
  voiceActor?: {
    name: string;
    image: string;
    language: string;
  } | null;
}

export interface MediaRelation {
  relationType: string;
  media: {
    id: number;
    type: MediaType;
    title: string;
    coverImage: string;
    format: string | null;
    averageScore: number | null;
    countryOfOrigin?: string | null;
    chapters?: number | null;
    volumes?: number | null;
    status?: string | null;
    startDate?: { year?: number | null; month?: number | null; day?: number | null } | null;
  };
}

export interface ScoreDistributionItem {
  score: number;
  amount: number;
}

export interface SeasonTimelineEntry {
  id: number;
  type: MediaType;
  title: string;
  shortLabel: string;
  format: string | null;
  episodes: number | null;
  chapters: number | null;
  seasonYear: number | null;
  startDate: {
    year: number | null;
    month: number | null;
    day: number | null;
  } | null;
  coverImage: string;
  averageScore: number | null;
  relationKind: "CURRENT" | "MAIN_CHAIN" | "MOVIE" | "SIDE_STORY";
}

export interface MediaDetail extends MediaItem {
  source: string | null;
  countryOfOrigin: string | null;
  hashtag: string | null;
  siteUrl: string | null;
  studios: string[];
  tags: { name: string; rank: number; category?: string }[];
  genreIntensities?: {
    genre: string;
    intensity: number | null;
    source: "exact_tag" | "category_tag" | "none";
  }[];
  characters: CharacterEdge[];
  relations: MediaRelation[];
  seasonTimeline?: SeasonTimelineEntry[];
  prevSeason?: SeasonTimelineEntry | null;
  nextSeason?: SeasonTimelineEntry | null;
  recommendations: MediaItem[];
  scoreDistribution: ScoreDistributionItem[];
  streamingEpisodes: {
    title: string;
    thumbnail: string;
    url: string;
    site: string;
  }[];
}

export interface AiringScheduleItem {
  id: number;
  airingAt: number;
  episode: number;
  timeUntilAiring: number;
  media: MediaItem;
}

export interface LibraryEntry {
  mediaId: number;
  type: MediaType;
  title: string;
  nativeTitle?: string | null;
  coverImage: string;
  bannerImage: string | null;
  totalUnits: number | null; // episodes for ANIME, chapters for MANGA
  totalVolumes?: number | null; // volumes/tomes for MANGA
  duration: number | null; // minutes per ep
  genres: string[];
  studio: string | null;
  format: string | null;
  season?: string | null;
  seasonYear: number | null;
  averageScore: number | null;
  status: LibraryStatus;
  progress: number;
  progressVolumes?: number; // read volumes/tomes for MANGA
  rewatches?: number; // times watched or read again
  score: number | null; // 0 to 10 (0.5 step)
  isFavorite: boolean;
  notes: string;
  updatedAt: string;
  startedAt?: string | null;
  completedAt?: string | null;
}

export interface NotificationPrefs {
  airingAlerts: boolean;
  weeklyDigest: boolean;
  milestones: boolean;
  recommendations: boolean;
}

export type AmbianceEffect =
  | "sakura"
  | "momiji"
  | "snow"
  | "fireflies"
  | "rain"
  | "stars"
  | "none";

export type AmbianceDensity = "subtle" | "balanced" | "immersive";
export type AmbianceSpeed = "slow" | "normal" | "brisk";

export interface AmbianceSettings {
  effect: AmbianceEffect;
  density: AmbianceDensity;
  speed: AmbianceSpeed;
}

export type SurfaceAtmosphere =
  | "obsidian"
  | "oled"
  | "midnight"
  | "velvet"
  | "slate"
  | "tinted";

export type GlowIntensity = "off" | "subtle" | "vibrant";
export type CornerStyle = "sharp" | "editorial" | "soft";

export interface ThemeSettings {
  presetId: string;
  accentColor: string;
  secondaryColor: string;
  surface: SurfaceAtmosphere;
  glow: GlowIntensity;
  corners: CornerStyle;
  syncParticles: boolean;
}

export interface FavoriteVoiceActor {
  id: number;
  name: string;
  nativeName: string | null;
  image: string;
  language: string | null;
  siteUrl: string | null;
  notableRoles?: { name: string; mediaTitle?: string | null }[];
}

export type ContentLanguage = "fr" | "en" | "es" | "de" | "it" | "pt" | "ja";

export type PosterSize = "compact" | "normal" | "large";
export type LibraryDensity = "compact" | "comfortable";
export type MotionPreference = "system" | "full" | "reduced";

export interface DisplayPreferences {
  posterSize: PosterSize;
  libraryDensity: LibraryDensity;
  motion: MotionPreference;
}

export type HomeSectionId =
  | "hero"
  | "trending_season"
  | "weekly_episodes"
  | "recommendations"
  | "catalog_rails"
  | "favorites_shelf"
  | "stats_strip"
  | "mood_roulette"
  | "recent_activity"
  | "community_pulse";

export interface HomeSectionPreference {
  id: HomeSectionId;
  visible: boolean;
}

export interface CustomCollection {
  id: string;
  name: string;
  description: string;
  color: string;
  mediaIds: number[];
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SharedPublicCollection {
  id: string;
  name: string;
  description: string;
  color: string;
  items: PublicProfileMediaSummary[];
}

export type ReportTargetType = "profile" | "activity" | "comment" | "message";
export type ReportReason = "spam" | "harassment" | "inappropriate" | "spoiler" | "other";

export interface EpisodeCommentItem {
  id: string;
  userId: string;
  username: string | null;
  displayName: string;
  avatarUrl: string | null;
  body: string;
  createdAt: string;
}

export interface UserBlockRecord {
  id: string;
  blockerId: string;
  blockedId: string;
  blockedUsername: string;
  blockedDisplayName: string;
  blockedAvatarUrl: string | null;
  createdAt: string;
}

export interface ContentReportRecord {
  id: string;
  reporterId: string;
  targetType: ReportTargetType;
  targetId: string;
  targetUserId?: string | null;
  reason: ReportReason;
  details: string;
  createdAt: string;
}

export type UserRole = "user" | "moderator" | "creator";

export type SpecialBadgeId = "beta_tester" | "supporter" | "vip";

export interface SiteAnnouncement {
  enabled: boolean;
  message: string;
  ctaLabel?: string;
  ctaHref?: string;
  tone: "gold" | "crimson" | "info";
}

export interface FeaturedHeroConfig {
  enabled: boolean;
  mediaId: number | null;
  customTagline?: string;
  media?: MediaItem | null;
}

export interface SiteConfig {
  announcement: SiteAnnouncement;
  featuredHero: FeaturedHeroConfig;
  updatedAt: string;
  updatedBy?: string | null;
}

export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  email: string;
  bio: string;
  avatarInitials: string;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  accentColor: string;
  role?: UserRole;
  isActivityPublic?: boolean;
  preferredLanguage?: ContentLanguage;
  mode: "local" | "account" | "supabase";
  notificationPrefs: NotificationPrefs;
  joinedAt: string;
}

export interface PublicProfileMediaSummary {
  mediaId: number;
  type: MediaType;
  title: string;
  coverImage: string;
  score: number | null;
}

export interface PublicProfileLibraryItem extends PublicProfileMediaSummary {
  status?: LibraryStatus;
  isFavorite?: boolean;
  genres?: string[];
}

export interface PublicProfileStatsSummary {
  totalEntries: number;
  animeCount: number;
  mangaCount: number;
  episodesWatched: number;
  chaptersRead: number;
  completedCount: number;
  meanScore: number | null;
}

export type BadgeRarity = "bronze" | "silver" | "gold" | "legendary" | "mythic";
export type BadgeCategory = "anime" | "manga" | "milestone" | "critic" | "social";

export interface UnlockedBadgeRecord {
  badgeId: string;
  unlockedAt: string;
}

export interface EvaluatedBadge {
  id: string;
  title: string;
  description: string;
  category: BadgeCategory;
  rarity: BadgeRarity;
  iconKey: string;
  current: number;
  target: number;
  unitLabel: string;
  unlocked: boolean;
  unlockedAt: string | null;
  progressPct: number;
}

export interface PublicUserProfile {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  bannerUrl?: string | null;
  avatarInitials: string;
  bio: string;
  accentColor: string;
  role?: UserRole;
  isActivityPublic: boolean;
  joinedAt: string;
  favoriteStaff: FavoriteVoiceActor[];
  favoriteMedia: PublicProfileMediaSummary[];
  libraryPreview?: PublicProfileLibraryItem[];
  sharedCollections?: SharedPublicCollection[];
  stats: PublicProfileStatsSummary;
  unlockedBadges?: UnlockedBadgeRecord[];
  pinnedBadges?: string[];
  socialInteractionsCount?: number;
  source?: "supabase" | "local" | "community";
}

export type CommunityActivityKind =
  | "FAVORITE_MEDIA"
  | "FAVORITE_STAFF"
  | "COMPLETED"
  | "SCORED"
  | "BADGE_UNLOCKED"
  | "UPDATE";

export interface ActivityCommentItem {
  id: string;
  activityId: string;
  userId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatarUrl: string | null;
  authorAccentColor?: string;
  authorRole?: UserRole;
  authorSpecialBadges?: SpecialBadgeId[];
  body: string;
  createdAt: string;
}

export interface CommunityActivityItem {
  id: string;
  userId: string;
  actorUsername: string;
  actorDisplayName: string;
  actorAvatarUrl: string | null;
  actorAccentColor?: string;
  actorRole?: UserRole;
  actorSpecialBadges?: SpecialBadgeId[];
  actorPinnedBadges?: string[];
  kind: CommunityActivityKind;
  mediaId: number;
  mediaTitle: string;
  mediaType: MediaType | "STAFF" | "BADGE";
  coverImage: string | null;
  action: string;
  score?: number | null;
  badgeId?: string | null;
  badgeRarity?: BadgeRarity | null;
  isPublic: boolean;
  createdAt: string;
  likes: string[]; // user IDs who liked
  comments: ActivityCommentItem[];
}

export interface DirectMessageItem {
  id: string;
  senderId: string;
  recipientId: string;
  senderUsername: string;
  senderDisplayName: string;
  senderAvatarUrl: string | null;
  recipientUsername: string;
  recipientDisplayName: string;
  recipientAvatarUrl: string | null;
  body: string;
  isRead: boolean;
  createdAt: string;
}

export type FriendshipStatus = "PENDING" | "ACCEPTED";
export type FriendRelationState =
  | "NONE"
  | "PENDING_OUTGOING"
  | "PENDING_INCOMING"
  | "FRIENDS";

export interface FriendshipRecord {
  id: string;
  requesterId: string;
  requesterUsername: string;
  requesterDisplayName: string;
  requesterAvatarUrl: string | null;
  addresseeId: string;
  addresseeUsername: string;
  addresseeDisplayName: string;
  addresseeAvatarUrl: string | null;
  status: FriendshipStatus;
  createdAt: string;
}

export interface FriendRequestWithProfile {
  friendship: FriendshipRecord;
  user: PublicUserProfile;
}

export interface PersonalizedRecommendation {
  media: MediaItem;
  reason: string;
  reasonKind: "similar" | "genre";
  sourceTitle?: string;
  sourceId?: number;
  matchedTag?: string;
}

export interface ShioriNotification {
  id: string;
  kind:
    | "AIRING"
    | "MILESTONE"
    | "RECOMMENDATION"
    | "SYSTEM"
    | "FRIEND_REQUEST"
    | "MESSAGE"
    | "SOCIAL"
    | "BADGE";
  title: string;
  body: string;
  mediaId?: number;
  coverImage?: string;
  href?: string;
  actorId?: string;
  actorUsername?: string;
  actorDisplayName?: string;
  actorAvatarUrl?: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface ActivityEvent {
  id: string;
  mediaId: number;
  mediaTitle: string;
  mediaType: MediaType;
  coverImage: string;
  action: string;
  createdAt: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: "default" | "success" | "info" | "warning";
  coverImage?: string;
  status?: LibraryStatus;
  mediaId?: number;
  celebrate?: boolean;
  durationMs?: number;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export interface AniListGenreStat {
  genre: string;
  count: number;
  meanScore: number;
  minutesWatched?: number;
  chaptersRead?: number;
}

export interface AniListStatusStat {
  status: string;
  count: number;
  meanScore: number;
  minutesWatched?: number;
  chaptersRead?: number;
}

export interface AniListFormatStat {
  format: string;
  count: number;
  meanScore: number;
  minutesWatched?: number;
  chaptersRead?: number;
}

export interface AniListScoreStat {
  score: number;
  count: number;
}

export interface AniListAnimeStatistics {
  count: number;
  meanScore: number;
  standardDeviation: number;
  minutesWatched: number;
  episodesWatched: number;
  genres: AniListGenreStat[];
  statuses: AniListStatusStat[];
  formats: AniListFormatStat[];
  scores: AniListScoreStat[];
}

export interface AniListMangaStatistics {
  count: number;
  meanScore: number;
  standardDeviation: number;
  chaptersRead: number;
  volumesRead: number;
  genres: AniListGenreStat[];
  statuses: AniListStatusStat[];
  formats: AniListFormatStat[];
  scores: AniListScoreStat[];
}

export interface AniListUserStatsSnapshot {
  anilistUsername: string;
  anilistUserId: number | null;
  anilistAvatarUrl: string | null;
  anilistBannerUrl: string | null;
  anilistSiteUrl: string | null;
  anime: AniListAnimeStatistics;
  manga: AniListMangaStatistics;
  syncedAt: string;
}

export interface AniListImportResponse {
  user: {
    id: number;
    name: string;
    avatarUrl: string | null;
    bannerUrl: string | null;
    siteUrl: string | null;
  };
  entries: LibraryEntry[];
  counts: {
    anime: number;
    manga: number;
    favorites: number;
    total: number;
  };
  statistics: AniListUserStatsSnapshot;
  supabaseSync: {
    authenticated: boolean;
    entriesSaved: number;
    statsSaved: boolean;
    error?: string;
  };
}

export interface AniListConnectionStatus {
  configured: boolean;
  connected: boolean;
  storage: "supabase" | "account" | "cookie" | null;
  redirectUri: string;
  user: {
    id: number;
    name: string;
    avatarUrl: string | null;
    siteUrl: string | null;
  } | null;
  connectedAt: string | null;
  expiresAt: string | null;
}

export interface AniListSyncEvent {
  ok: boolean;
  title: string;
  action: "save" | "delete" | "favorite";
  detail: string;
  at: string;
}
