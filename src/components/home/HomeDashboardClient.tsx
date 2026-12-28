"use client";

import React, { useMemo, useState } from "react";
import { useFreshData } from "@/lib/use-fresh-data";
import Link from "next/link";
import {
  Activity,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CalendarDays,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  Heart,
  Library,
  PlayCircle,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from "lucide-react";
import { useShiori } from "@/context/ShioriContext";
import { useTranslation } from "@/hooks/useTranslation";
import { HeroShowcase } from "@/components/media/HeroShowcase";
import { StarterPicker, StarterSchedule } from "@/components/home/HomeStarter";
import { StreakStrip } from "@/components/home/StreakStrip";
import { HomeWelcome } from "@/components/home/HomeWelcome";
import { HomeWeeklyCheckStrip } from "@/components/episodes/HomeWeeklyCheckStrip";
import { PersonalizedRecommendationsSection } from "@/components/media/PersonalizedRecommendationsSection";
import { HomeMoodAndRouletteSection } from "@/components/home/HomeMoodAndRouletteSection";
import { HomeCommunityPulseSection } from "@/components/home/HomeCommunityPulseSection";
import { MediaRail } from "@/components/media/MediaRail";
import { RevealSection } from "@/components/motion/MotionPrimitives";
import { computeLibraryAnalytics } from "@/lib/stats";
import { cn } from "@/lib/utils";
import type { HomeData } from "@/lib/anilist";
import type { HomeSectionId, MediaItem } from "@/types/media";

const SECTION_LABELS: Record<HomeSectionId, { title: string; hint: string }> = {
  hero: { title: "À la une", hint: "Affiche principale en haut de l'accueil" },
  trending_season: {
    title: "Tendances de la saison",
    hint: "Les animés les plus suivis en ce moment",
  },
  weekly_episodes: {
    title: "Sorties de la semaine",
    hint: "Carrousel 2:3 des animés diffusés cette semaine",
  },
  recommendations: {
    title: "Recommandés pour toi",
    hint: "Suggestions personnalisées hors bibliothèque",
  },
  catalog_rails: {
    title: "Sélection Manga",
    hint: "Les mangas incontournables du catalogue",
  },
  favorites_shelf: {
    title: "Mes favoris",
    hint: "Accès direct à tes coups de cœur",
  },
  stats_strip: {
    title: "Résumé rapide",
    hint: "En cours, favoris, terminés et note moyenne",
  },
  mood_roulette: {
    title: "Envies & Roulette",
    hint: "Choisir selon ton humeur",
  },
  recent_activity: {
    title: "Activité récente",
    hint: "Tes dernières mises à jour",
  },
  community_pulse: {
    title: "Communauté",
    hint: "Activité récente des membres",
  },
};

interface HomeDashboardClientProps {
  data: HomeData;
  dataAt: number;
  surprisePool: MediaItem[];
  featuredHero?: {
    mediaId: number;
    customTagline?: string;
  } | null;
}

const loadHome = () => import("@/lib/anilist").then((m) => m.fetchHomeData(true));

export function HomeDashboardClient({
  data: initialData,
  dataAt,
  surprisePool,
  featuredHero,
}: HomeDashboardClientProps) {
  const fresh = useFreshData(initialData, dataAt, loadHome);
  const data = useMemo(() => {
    const pinned = featuredHero && initialData.hero[0];
    return pinned
      ? { ...fresh, hero: [pinned, ...fresh.hero.filter((m) => m.id !== pinned.id)] }
      : fresh;
  }, [fresh, featuredHero, initialData]);
  const { t, tr, locale, tRelativeTime } = useTranslation();
  const {
    library,
    orderedFavorites,
    activity,
    homeSections,
    toggleHomeSection,
    moveHomeSection,
    resetHomeSections,
    setCommandOpen,
    hydrated,
  } = useShiori();
  const [customizing, setCustomizing] = useState(false);
  // Newcomer steps: choosing titles, then the titles just added
  const [starter, setStarter] = useState<"picking" | MediaItem[] | null>(null);
  const starterItems = useMemo(() => {
    const airing = data.airingToday
      .map((slot) => slot.media)
      .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
    const all = [...data.trending, ...airing, ...data.popular].filter(
      (m, i, list) =>
        m.status !== "NOT_YET_RELEASED" && list.findIndex((other) => other.id === m.id) === i
    );
    // Titles with a known next episode first: that date is what the next step shows
    return [
      ...all.filter((m) => m.nextAiringEpisode),
      ...all.filter((m) => !m.nextAiringEpisode),
    ].slice(0, 18);
  }, [data.trending, data.airingToday, data.popular]);

  const stats = useMemo(
    () => computeLibraryAnalytics(library, activity),
    [library, activity]
  );

  // Deduplicated 2:3 vertical-poster MediaItems for "Sorties de la semaine" carousel
  const weeklyReleaseItems = useMemo<MediaItem[]>(() => {
    const seen = new Set<number>();
    const out: MediaItem[] = [];
    for (const slot of data.airingToday) {
      if (!slot.media || seen.has(slot.media.id)) continue;
      seen.add(slot.media.id);
      out.push(slot.media);
      if (out.length >= 16) break;
    }
    return out.length > 0 ? out : data.popular.slice(0, 12);
  }, [data.airingToday, data.popular]);

  const heroVisible = homeSections.find((s) => s.id === "hero")?.visible ?? true;
  const nonHeroSections = homeSections.filter((s) => s.id !== "hero");
  const watchingTotal = library.filter((e) => e.status === "WATCHING").length;

  const renderSection = (id: HomeSectionId) => {
    switch (id) {
      case "trending_season":
        return (
          <MediaRail
            key="trending_season"
            eyebrow={t("home.trendingEyebrow")}
            title={t("home.trendingTitle")}
            subtitle={t("home.trendingSub")}
            href="/discover?sort=TRENDING_DESC&type=ANIME"
            items={data.trending}
          />
        );

      case "weekly_episodes":
        return (
          <MediaRail
            key="weekly_episodes"
            eyebrow={t("home.weeklyEyebrow")}
            title={t("home.weeklyTitle")}
            subtitle={t("home.weeklySub")}
            href="/episodes"
            items={weeklyReleaseItems}
          />
        );

      case "recommendations":
        if (!hydrated) return null;
        // Too few titles to claim anything about the visitor's taste
        if (library.length < 3) {
          return (
            <MediaRail
              key="recommendations"
              title={tr("Pour bien commencer")}
              subtitle={tr("Les plus populaires. Ajoute 3 titres pour avoir des suggestions à ton goût.")}
              href="/discover?sort=POPULARITY_DESC&type=ANIME"
              items={data.popular.filter((m) => !library.some((e) => e.mediaId === m.id))}
            />
          );
        }
        return <PersonalizedRecommendationsSection key="recommendations" />;

      case "catalog_rails":
        return (
          <MediaRail
            key="catalog_rails"
            eyebrow={t("home.mangaEyebrow")}
            title={t("home.mangaTitle")}
            subtitle={t("home.mangaSub")}
            href="/discover?sort=SCORE_DESC&type=MANGA"
            items={data.manga}
          />
        );

      case "stats_strip":
        return (
          <RevealSection key="stats_strip">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Link
                href="/library?status=WATCHING"
                className="p-4 rounded-2xl card-surface border border-white/[0.08] hover:border-sky-400/40 transition-colors flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-xs text-[#8D92A6]">{t("home.inProgress")}</p>
                  <p className="text-2xl font-bold font-mono text-white mt-0.5">
                    {watchingTotal}
                  </p>
                  <p className="text-[11px] text-[#7A7F94] mt-0.5">
                    {stats.totalEpisodes.toLocaleString(locale)} {t("common.epShort")} ·{" "}
                    {stats.totalChapters.toLocaleString(locale)} {t("common.chShort")}
                  </p>
                </div>
                <PlayCircle className="w-5 h-5 text-sky-400 shrink-0" />
              </Link>

              <Link
                href="/library?favorites=1"
                className="p-4 rounded-2xl card-surface border border-white/[0.08] hover:border-rose-400/40 transition-colors flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-xs text-[#8D92A6]">{t("footer.myFavorites")}</p>
                  <p className="text-2xl font-bold font-mono text-white mt-0.5">
                    {orderedFavorites.length}
                  </p>
                  <p className="text-[11px] text-[#7A7F94] mt-0.5">
                    {t("home.seeSelection")}
                  </p>
                </div>
                <Heart className="w-5 h-5 text-rose-400 fill-current shrink-0" />
              </Link>

              <Link
                href="/library?status=COMPLETED"
                className="p-4 rounded-2xl card-surface border border-white/[0.08] hover:border-emerald-400/40 transition-colors flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-xs text-[#8D92A6]">{t("home.completed")}</p>
                  <p className="text-2xl font-bold font-mono text-emerald-300 mt-0.5">
                    {stats.completedCount}
                  </p>
                  <p className="text-[11px] text-[#7A7F94] mt-0.5">
                    {stats.totalDays} {t("home.estimatedDays")}
                  </p>
                </div>
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              </Link>

              <Link
                href="/stats"
                className="p-4 rounded-2xl card-surface border border-white/[0.08] hover:border-kinpaku/40 transition-colors flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-xs text-[#8D92A6]">{tr("Note moyenne")}</p>
                  <p className="text-2xl font-bold font-mono text-kinpaku mt-0.5">
                    {stats.meanScore !== null ? `${stats.meanScore.toFixed(1)}/10` : "—"}
                  </p>
                  <p className="text-[11px] text-[#7A7F94] mt-0.5">
                    {tr("Voir les statistiques →")}
                  </p>
                </div>
                <Star className="w-5 h-5 text-kinpaku fill-current shrink-0" />
              </Link>
            </div>
          </RevealSection>
        );

      case "favorites_shelf":
        if (orderedFavorites.length === 0) return null;
        return (
          <RevealSection key="favorites_shelf" className="space-y-4">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#F4F3EE]">
                  {tr("Mes favoris")}
                </h2>
                <p className="text-xs text-[#8A8FA4] mt-0.5">
                  {tr("Tes titres coups de cœur en accès direct")}
                </p>
              </div>
              <Link
                href="/library?favorites=1"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B8BCCB] hover:text-white transition-colors shrink-0"
              >
                <span>{tr("Tout voir ({n})", { n: orderedFavorites.length })}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
              {orderedFavorites.slice(0, 6).map((fav, idx) => (
                <Link
                  key={fav.mediaId}
                  href={`/media/${fav.mediaId}`}
                  className="group space-y-1.5"
                >
                  <div className="relative aspect-[2/3] rounded-xl overflow-hidden border border-white/10 group-hover:border-accent/60 transition-all bg-[#121521]">
                    <img
                      src={fav.coverImage}
                      alt={fav.title}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-obsidian/90 border border-white/15 font-mono text-[10px] font-bold text-kinpaku">
                      #{idx + 1}
                    </span>
                    {fav.score !== null && (
                      <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 font-mono text-[10px] text-[#F0B95B]">
                        ★ {fav.score.toFixed(1)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-medium text-[#DCDFE9] group-hover:text-white truncate">
                    {fav.title}
                  </p>
                </Link>
              ))}
            </div>
          </RevealSection>
        );

      case "mood_roulette":
        return <HomeMoodAndRouletteSection key="mood_roulette" surprisePool={surprisePool} />;

      case "recent_activity":
        if (activity.length === 0) return null;
        return (
          <RevealSection
            key="recent_activity"
            className="rounded-2xl card-surface border border-white/[0.08] p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-accent" />
                <span>{tr("Activité récente")}</span>
              </h2>
              <Link
                href="/stats"
                className="text-xs text-[#9A9EAE] hover:text-white transition-colors"
              >
                {tr("Statistiques →")}
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {activity.slice(0, 6).map((ev) => (
                <Link
                  key={ev.id}
                  href={`/media/${ev.mediaId}`}
                  className="flex items-center gap-3 p-2.5 rounded-xl bg-obsidian/65 border border-white/[0.06] hover:border-white/[0.15] transition-colors"
                >
                  <img
                    src={ev.coverImage}
                    alt={ev.mediaTitle}
                    loading="lazy"
                    decoding="async"
                    className="w-9 h-12 rounded-lg object-cover shrink-0 border border-white/10"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#F4F3EE] truncate">
                      {ev.mediaTitle}
                    </p>
                    <p className="text-[11px] text-[#9A9EAE] truncate mt-0.5">{ev.action}</p>
                    <p suppressHydrationWarning className="text-[10px] font-mono text-[#6E7387] mt-0.5">
                      {tRelativeTime(ev.createdAt)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </RevealSection>
        );

      case "community_pulse":
        return <HomeCommunityPulseSection key="community_pulse" />;

      default:
        return null;
    }
  };

  return (
    <div className="pb-24 md:pb-12">
      {/* Until the list is read from storage both are rendered, and CSS shows the right one:
          <html data-returning> is set before first paint (see THEME_BOOT_SCRIPT) */}
      {Array.isArray(starter) ? (
        <StarterSchedule items={starter} onClose={() => setStarter(null)} />
      ) : hydrated && starter === "picking" && library.length === 0 ? (
        <StarterPicker items={starterItems} onDone={setStarter} />
      ) : !hydrated || library.length === 0 ? (
        <HomeWelcome items={data.trending} onStart={() => setStarter("picking")} />
      ) : (
        <h1 className="sr-only">Shiori</h1>
      )}

      {/* Compact Cinematic Hero Showcase */}
      {hydrated && (library.length === 0 || Array.isArray(starter)) ? null : heroVisible ? (
        <div className={hydrated ? undefined : "home-hero-pending"}>
          <HeroShowcase items={data.hero} featuredHero={featuredHero} />
        </div>
      ) : (
        <div className="pt-[calc(5rem+env(safe-area-inset-top))] sm:pt-24" />
      )}

      {/* Horizontal 2:3 Poster Carousels directly beneath Hero (plus compact collapsible mobile episode bar) */}
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 mt-4 sm:mt-6">
        <StreakStrip className="mb-3 md:mb-10" />

        {/* Quick access on phones only: on a computer the top bar already shows the same four links */}
        <div className="md:hidden mb-5 sm:mb-7 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="shrink-0 flex items-center gap-2.5 h-12 px-4 rounded-2xl bg-white/[0.045] hover:bg-white/[0.08] border border-white/[0.1] hover:border-white/[0.18] text-left text-xs sm:text-sm text-[#9A9EAE] hover:text-white transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4 text-accent-soft shrink-0" />
            <span className="truncate">{tr("Rechercher un animé ou manga...")}</span>
          </button>

          <div className="grid grid-cols-3 items-center gap-2 shrink-0">
            <Link
              href="/discover"
              className="inline-flex items-center justify-center gap-1.5 h-11 px-3.5 rounded-2xl bg-white/[0.045] hover:bg-white/[0.09] border border-white/[0.09] text-xs font-semibold text-[#E6E7EE] hover:text-white transition-colors"
            >
              <Compass className="w-3.5 h-3.5 text-accent-soft shrink-0" />
              <span className="truncate">{tr("Catalogue")}</span>
            </Link>
            <Link
              href="/calendar"
              className="inline-flex items-center justify-center gap-1.5 h-11 px-3.5 rounded-2xl bg-white/[0.045] hover:bg-white/[0.09] border border-white/[0.09] text-xs font-semibold text-[#E6E7EE] hover:text-white transition-colors"
            >
              <CalendarDays className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="truncate">{tr("Planning")}</span>
            </Link>
            <Link
              href="/library"
              className="inline-flex items-center justify-center gap-1.5 h-11 px-3.5 rounded-2xl bg-white/[0.045] hover:bg-white/[0.09] border border-white/[0.09] text-xs font-semibold text-[#E6E7EE] hover:text-white transition-colors"
            >
              <Library className="w-3.5 h-3.5 text-[#F0B95B] shrink-0" />
              <span className="truncate">{tr("Ma liste")}</span>
              {library.length > 0 && (
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-full bg-white/[0.08] text-[#D4D7E4]">
                  {library.length}
                </span>
              )}
            </Link>
          </div>
        </div>

        {/* Mobile-only compact collapsible Today & Week Episode Check-In (PC keeps unobstructed cinema flow + top navbar quick drawer) */}
        <div className="md:hidden mb-6">
          <HomeWeeklyCheckStrip airingSlots={data.airingToday} />
        </div>

        <div className="space-y-9 sm:space-y-12">
          {nonHeroSections
            .filter((s) => s.visible)
            .map((s) => renderSection(s.id))}

          {/* Discreet Home Customization Control at the bottom */}
        <div className="pt-2 flex flex-col items-end gap-4">
          <button
            type="button"
            onClick={() => setCustomizing((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-medium transition-all cursor-pointer",
              customizing
                ? "bg-accent/20 border-accent/50 text-accent-soft"
                : "bg-white/[0.04] hover:bg-white/[0.09] border-white/[0.08] text-[#9A9EAE] hover:text-white"
            )}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>
              {customizing ? t("common.close") : t("home.customize")}
            </span>
          </button>

          {customizing && (
            <div className="w-full rounded-2xl card-surface border border-accent/35 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm sm:text-base font-semibold text-white">
                    {tr("Afficher, masquer ou réordonner les sections")}
                  </h3>
                  <p className="text-xs text-[#858A9E]">
                    {tr("Active les sections secondaires si tu souhaites un accueil plus détaillé.")}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={resetHomeSections}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.09] text-xs font-medium text-[#D6D9E6] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{tr("Par défaut")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomizing(false)}
                    aria-label={t("common.close")}
                    className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.14] flex items-center justify-center text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {homeSections.map((sec, idx) => {
                  const meta = SECTION_LABELS[sec.id];
                  if (!meta) return null;
                  const labelTitle = tr(meta.title);
                  const labelHint = tr(meta.hint);
                  return (
                    <div
                      key={sec.id}
                      className={cn(
                        "px-3 py-2.5 rounded-xl border flex items-center justify-between gap-2 transition-colors",
                        sec.visible
                          ? "bg-obsidian/80 border-white/[0.1]"
                          : "bg-obsidian/40 border-white/[0.05] opacity-65"
                      )}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">
                          {labelTitle}
                        </p>
                        <p className="text-[11px] text-[#858A9E] truncate">{labelHint}</p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveHomeSection(sec.id, "up")}
                          aria-label={`↑ ${labelTitle}`}
                          className="w-7 h-7 rounded-lg bg-white/[0.05] hover:bg-white/[0.14] disabled:opacity-30 flex items-center justify-center text-white cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === homeSections.length - 1}
                          onClick={() => moveHomeSection(sec.id, "down")}
                          aria-label={`↓ ${labelTitle}`}
                          className="w-7 h-7 rounded-lg bg-white/[0.05] hover:bg-white/[0.14] disabled:opacity-30 flex items-center justify-center text-white cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleHomeSection(sec.id)}
                          aria-label={labelTitle}
                          className={cn(
                            "h-7 px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer",
                            sec.visible
                              ? "bg-emerald-500/15 border-emerald-400/35 text-emerald-300"
                              : "bg-white/[0.05] border-white/[0.1] text-[#8E93A6]"
                          )}
                        >
                          {sec.visible ? (
                            <Eye className="w-3.5 h-3.5" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
        </div>
      </div>
    </div>
  );
}
