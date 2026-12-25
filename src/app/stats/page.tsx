"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import {
  AnimatedNumber,
  CINEMA_EASE,
} from "@/components/motion/MotionPrimitives";
import {
  Clock,
  Film,
  BookOpen,
  Star,
  Award,
  Heart,
  ExternalLink,
  BarChart3,
  Info,
  ArrowLeft,
  ArrowRight,
  Compass,
  LayoutGrid,
} from "lucide-react";
import { useShiori } from "@/context/ShioriContext";
import { StreakStrip } from "@/components/home/StreakStrip";
import { useTranslation } from "@/hooks/useTranslation";
import { computeLibraryAnalytics } from "@/lib/stats";
import { cn } from "@/lib/utils";
import type { LibraryStatus, MediaType } from "@/types/media";

const StatsCoreCharts = dynamic(
  () => import("@/components/stats/StatsChartsPanel").then((m) => m.StatsCoreCharts),
  {
    ssr: false,
    loading: () => (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 h-[268px] rounded-2xl card-surface animate-pulse" />
        <div className="lg:col-span-7 h-[268px] rounded-2xl card-surface animate-pulse" />
      </div>
    ),
  }
);

const STATUS_COLORS_HEX: Record<LibraryStatus, string> = {
  WATCHING: "#38BDF8",
  COMPLETED: "#34D399",
  ON_HOLD: "#FBBF24",
  DROPPED: "#F87171",
  PLAN_TO_WATCH: "#A78BFA",
};

type StatsViewTab = "overview" | "details";

export default function StatsPage() {
  const { library, activity, anilistStats } = useShiori();
  const { t, tr, tStatus, tGenre, locale } = useTranslation();
  const [scope, setScope] = useState<"ALL" | MediaType>("ALL");
  const [activeTab, setActiveTab] = useState<StatsViewTab>("overview");

  const entries = useMemo(
    () => library.filter((e) => (scope === "ALL" ? true : e.type === scope)),
    [library, scope]
  );

  const metrics = useMemo(() => {
    const analytics = computeLibraryAnalytics(entries, activity);
    const statuses: LibraryStatus[] = [
      "WATCHING",
      "COMPLETED",
      "PLAN_TO_WATCH",
      "ON_HOLD",
      "DROPPED",
    ];
    const statusData = statuses
      .map((s) => ({
        status: s,
        name: tStatus(s, scope === "MANGA" ? "MANGA" : "ANIME"),
        value: analytics.statusCounts[s] ?? 0,
        color: STATUS_COLORS_HEX[s],
      }))
      .filter((d) => d.value > 0);

    return {
      ...analytics,
      statusData,
    };
  }, [entries, activity, scope, tStatus]);

  const maxGenreCount = Math.max(1, ...metrics.topGenres.map((g) => g.count));

  return (
    <div className="pt-[calc(5rem+env(safe-area-inset-top))] sm:pt-24 pb-24 md:pb-16 max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
      {/* Clear Header + Back link + Scope Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <Link
            href="/library"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9A9EAE] hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{tr("Ma liste")}</span>
          </Link>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-gradient-editorial">
            {t("stats.title")}
          </h1>
          <p className="text-sm text-[#8A8FA4]">{t("stats.subtitle")}</p>
          <Link
            href="/wrapped"
            className="inline-flex items-center gap-1.5 py-1 text-sm font-semibold text-accent-soft hover:text-white transition-colors"
          >
            <span>{tr("Voir mon bilan de l'année")}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {/* Scope Switcher: Global / Animes / Mangas */}
        {library.length > 0 && (
          <div className="inline-flex items-center p-1 rounded-full bg-white/[0.04] border border-white/[0.08] self-start sm:self-auto">
            {[
              { id: "ALL", label: tr("Global") },
              { id: "ANIME", label: tr("Animes") },
              { id: "MANGA", label: tr("Mangas") },
            ].map((tabItem) => {
              const active = scope === tabItem.id;
              return (
                <button
                  key={tabItem.id}
                  type="button"
                  onClick={() => setScope(tabItem.id as "ALL" | MediaType)}
                  className={cn(
                    "relative px-4 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer",
                    active ? "text-white" : "text-[#9A9EAE] hover:text-white"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="stats-scope-pill"
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                      className="absolute inset-0 rounded-full bg-accent shadow-[0_6px_18px_rgb(var(--shiori-accent-rgb)/0.35)]"
                    />
                  )}
                  <span className="relative z-10">{tabItem.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Friendly Empty State for Newcomers */}
      {library.length === 0 ? (
        <div className="rounded-3xl card-surface border border-white/[0.1] p-8 sm:p-12 text-center space-y-5 max-w-xl mx-auto">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-accent/15 border border-accent/35 flex items-center justify-center">
            <BarChart3 className="w-7 h-7 text-accent-soft" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-semibold text-white">
              {tr("Aucune statistique pour le moment")}
            </h2>
            <p className="text-sm text-[#9A9EAE] leading-relaxed">
              {tr(
                "Ajoutez quelques animés ou mangas à votre bibliothèque pour voir automatiquement votre temps passé, vos genres préférés et vos notes."
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link
              href="/discover"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-fg text-sm font-semibold shadow-accent transition-all"
            >
              <Compass className="w-4 h-4" />
              <span>{tr("Explorer le catalogue")}</span>
            </Link>
            <Link
              href="/library"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-sm font-medium text-white transition-colors"
            >
              <span>{tr("Ma liste")}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Ultra-simple 2-Tab Switcher: Résumé / Graphiques */}
          <div
            role="tablist"
            aria-label={t("stats.title")}
            className="flex items-center gap-1.5 p-1 rounded-2xl bg-white/[0.04] border border-white/[0.08] w-full sm:w-fit"
          >
            {(
              [
                { id: "overview", label: tr("Résumé"), icon: LayoutGrid },
                { id: "details", label: tr("Graphiques"), icon: BarChart3 },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer",
                    active
                      ? "bg-white/[0.12] text-white border border-white/[0.16] shadow-sm"
                      : "text-[#9A9EAE] hover:text-white border border-transparent"
                  )}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: RÉSUMÉ (Essential numbers, status bars & top genres) */}
          {activeTab === "overview" && (
            <div className="space-y-6">
              <StreakStrip />
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
                <div className="rounded-2xl card-surface p-4 sm:p-5">
                  <div className="flex items-center justify-between text-[#858A9E]">
                    <span className="text-xs font-medium">{tr("Titres suivis")}</span>
                    <Film className="w-4 h-4 text-accent" />
                  </div>
                  <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono text-white">
                    <AnimatedNumber value={metrics.totalTitles} />
                  </p>
                  <p className="mt-1 text-xs text-[#7A7F94]">
                    {tr("{n} terminés · {pct}%", {
                      n: metrics.completedCount,
                      pct: metrics.completionRate,
                    })}
                  </p>
                </div>

                <div className="rounded-2xl card-surface p-4 sm:p-5">
                  <div className="flex items-center justify-between text-[#858A9E]">
                    <span className="text-xs font-medium">
                      {scope === "MANGA" ? tr("Chapitres lus") : tr("Épisodes & Chapitres")}
                    </span>
                    <BookOpen className="w-4 h-4 text-violet-400" />
                  </div>
                  <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono text-white">
                    <AnimatedNumber
                      value={scope === "MANGA" ? metrics.totalChapters : metrics.totalEpisodes}
                    />
                  </p>
                  <p className="mt-1 text-xs text-[#7A7F94]">
                    {scope === "MANGA"
                      ? tr("{n} mangas lus", { n: metrics.mangaRead })
                      : scope === "ANIME"
                        ? tr("{watching} en cours · {completed} terminés", {
                            watching: metrics.animeWatching,
                            completed: metrics.animeCompleted,
                          })
                        : tr("{n} chapitres lus", {
                            n: metrics.totalChapters.toLocaleString(locale),
                          })}
                  </p>
                </div>

                <div className="rounded-2xl card-surface p-4 sm:p-5">
                  <div className="flex items-center justify-between text-[#858A9E]">
                    <span className="text-xs font-medium">{tr("Temps passé")}</span>
                    <Clock className="w-4 h-4 text-sky-400" />
                  </div>
                  <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono text-white">
                    <AnimatedNumber value={metrics.totalDays} decimals={1} formatLocale={false} />
                    <span className="text-base font-normal text-[#858A9E] ml-1">{tr("j")}</span>
                  </p>
                  <p className="mt-1 text-xs text-[#7A7F94]">
                    {tr("{n} heures", { n: metrics.totalHours.toLocaleString(locale) })}
                  </p>
                </div>

                <div className="rounded-2xl card-surface p-4 sm:p-5">
                  <div className="flex items-center justify-between text-[#858A9E]">
                    <span className="text-xs font-medium">{tr("Note moyenne")}</span>
                    <Star className="w-4 h-4 text-[#F0B95B] fill-[#F0B95B]" />
                  </div>
                  <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono text-[#F0B95B]">
                    {metrics.meanScore !== null ? (
                      <AnimatedNumber value={metrics.meanScore} decimals={2} formatLocale={false} />
                    ) : (
                      "—"
                    )}
                  </p>
                  <p className="mt-1 text-xs text-[#7A7F94]">
                    {tr("Sur {n} titres notés", { n: metrics.scoredCount })}
                  </p>
                </div>
              </div>

              {metrics.statusData.length > 0 && (
                <div className="rounded-2xl card-surface p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-semibold text-white">
                      {tr("Répartition par statut")}
                    </h2>
                    <Link
                      href="/library"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#B8BCCB] hover:text-white transition-colors"
                    >
                      <span>{tr("Ma liste")}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>

                  <div className="h-3 rounded-full bg-white/[0.06] overflow-hidden flex gap-0.5">
                    {metrics.statusData.map((item) => {
                      const pct =
                        metrics.totalTitles > 0 ? (item.value / metrics.totalTitles) * 100 : 0;
                      return (
                        <div
                          key={item.status}
                          title={`${item.name}: ${item.value}`}
                          style={{ width: `${pct}%`, backgroundColor: item.color }}
                          className="h-full first:rounded-l-full last:rounded-r-full transition-all duration-300"
                        />
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                    {metrics.statusData.map((d) => (
                      <Link
                        key={d.status}
                        href={`/library?status=${d.status}`}
                        className="px-3.5 py-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.07] hover:border-white/[0.16] flex items-center justify-between gap-2 transition-colors group"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: d.color }}
                          />
                          <span className="text-xs text-[#D2D5E2] group-hover:text-white truncate">
                            {d.name}
                          </span>
                        </div>
                        <span className="font-mono text-sm font-bold text-white shrink-0">
                          {d.value}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-2xl card-surface p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-base font-semibold text-white">{tr("Genres préférés")}</h2>
                  {metrics.favorites.length > 0 && (
                    <Link
                      href="/library?favorites=1"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B8BCCB] hover:text-white transition-colors"
                    >
                      <Heart className="w-3.5 h-3.5 text-rose-400 fill-current" />
                      <span>{tr("Voir mes {n} favoris", { n: metrics.favorites.length })}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>

                {metrics.topGenres.length === 0 ? (
                  <p className="text-sm text-[#7D8296]">
                    {tr(
                      "Ajoutez quelques œuvres à votre bibliothèque pour découvrir vos genres préférés."
                    )}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3.5">
                    {metrics.topGenres.slice(0, 6).map((g, i) => {
                      const pct = Math.round((g.count / maxGenreCount) * 100);
                      return (
                        <div key={g.genre} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <Link
                              href={`/discover?genre=${encodeURIComponent(g.genre)}`}
                              className="font-medium text-[#ECEBE6] hover:text-accent-hover transition-colors flex items-center gap-2"
                            >
                              <span className="font-mono text-[10px] text-[#6E7387]">
                                0{i + 1}
                              </span>
                              <span>{tGenre(g.genre)}</span>
                            </Link>
                            <div className="flex items-center gap-2.5 font-mono text-[11px]">
                              {g.avgScore !== null && (
                                <span className="text-[#F0B95B]">★ {g.avgScore.toFixed(1)}</span>
                              )}
                              <span className="text-[#9A9EAE]">
                                {tr("{n} titres", { n: g.count })}
                              </span>
                            </div>
                          </div>
                          <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                            <motion.div
                              initial={{ scaleX: 0 }}
                              whileInView={{ scaleX: 1 }}
                              viewport={{ once: true, amount: 0.4 }}
                              transition={{ duration: 0.5, delay: i * 0.04, ease: CINEMA_EASE }}
                              style={{ width: `${pct}%`, transformOrigin: "left center" }}
                              className="h-full rounded-full bg-gradient-to-r from-accent to-[#F0B95B]"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: GRAPHIQUES & ANILIST */}
          {activeTab === "details" && (
            <div className="space-y-6">
              <StatsCoreCharts
                statusData={metrics.statusData}
                scoreBuckets={metrics.scoreBuckets}
              />

              {metrics.topStudios.length > 0 && (
                <div className="rounded-2xl card-surface p-5 sm:p-6 space-y-4">
                  <h3 className="text-base font-semibold text-white flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#F0B95B]" />
                    <span>{tr("Studios & Auteurs les plus suivis")}</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {metrics.topStudios.map((s) => (
                      <div
                        key={s.name}
                        className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.06] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#F4F3EE] truncate">{s.name}</p>
                          <p className="text-[11px] text-[#7D8296] font-mono mt-0.5">
                            {tr("{n} œuvres", { n: s.count })}
                          </p>
                        </div>
                        {s.avgScore !== null && (
                          <span className="font-mono text-xs text-[#F0B95B] shrink-0">
                            ★ {s.avgScore.toFixed(1)}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Imported AniList Summary (Preserved!) */}
              {anilistStats && (
                <div className="rounded-2xl card-surface border-sky-500/20 p-5 sm:p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {anilistStats.anilistAvatarUrl && (
                        <img
                          src={anilistStats.anilistAvatarUrl}
                          alt={anilistStats.anilistUsername}
                          className="w-9 h-9 rounded-full object-cover border border-sky-400/35 shrink-0"
                        />
                      )}
                      <div>
                        <h3 className="text-sm font-semibold text-white">
                          {tr("Résumé importé depuis AniList (@{user})", {
                            user: anilistStats.anilistUsername,
                          })}
                        </h3>
                        <p className="text-xs text-[#858A9E]">
                          {tr(
                            "Chiffres globaux issus de votre dernier import AniList (peut inclure des révisions)."
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      {anilistStats.anilistSiteUrl && (
                        <a
                          href={anilistStats.anilistSiteUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300"
                        >
                          <span>{tr("Voir sur AniList")}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      <Link
                        href="/settings#anilist-import"
                        className="px-3 py-1 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-[#D6D9E6] hover:text-white transition-colors"
                      >
                        {tr("Actualiser")}
                      </Link>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                      <p className="text-[11px] text-[#858A9E]">{tr("Animes AniList")}</p>
                      <p className="text-lg font-bold font-mono text-white mt-0.5">
                        {anilistStats.anime.count.toLocaleString(locale)}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                      <p className="text-[11px] text-[#858A9E]">{tr("Épisodes (AniList)")}</p>
                      <p className="text-lg font-bold font-mono text-sky-300 mt-0.5">
                        {anilistStats.anime.episodesWatched.toLocaleString(locale)}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                      <p className="text-[11px] text-[#858A9E]">{tr("Mangas AniList")}</p>
                      <p className="text-lg font-bold font-mono text-white mt-0.5">
                        {anilistStats.manga.count.toLocaleString(locale)}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                      <p className="text-[11px] text-[#858A9E]">{tr("Chapitres (AniList)")}</p>
                      <p className="text-lg font-bold font-mono text-violet-300 mt-0.5">
                        {anilistStats.manga.chaptersRead.toLocaleString(locale)}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {metrics.unknownDurationCount > 0 && (
                <p className="text-[11.5px] text-[#8A8FA4] flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>
                    {tr("Durée estimée à 24 min/épisode pour {n} animés sans durée renseignée.", {
                      n: metrics.unknownDurationCount,
                    })}
                  </span>
                </p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
