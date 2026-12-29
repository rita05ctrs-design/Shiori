import React from "react";
import type { Metadata } from "next";
import { fetchWeeklyEpisodeTrackerSchedule } from "@/lib/anilist";
import { orCatalog } from "@/lib/server/or-catalog";
import { WeeklyEpisodeTracker } from "@/components/episodes/WeeklyEpisodeTracker";

export const revalidate = 180;

export const metadata: Metadata = {
  title: "Épisodes de la Semaine",
  description:
    "Coche en 1 clic Oui ou Non pour chaque épisode d'anime sorti cette semaine, avec suivi des épisodes en retard et synchronisation AniList automatique.",
  alternates: { canonical: "/episodes" },
};

export default async function EpisodesPage() {
  const { data, dataAt } = await orCatalog("episodes", fetchWeeklyEpisodeTrackerSchedule);
  return <WeeklyEpisodeTracker initialSchedule={data} dataAt={dataAt} renderedAtMs={Date.now()} />;
}
