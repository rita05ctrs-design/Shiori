import React from "react";
import type { Metadata } from "next";
import { fetchSeasonalCalendarData, fetchWeeklySchedule } from "@/lib/anilist";
import { getMondayDateKey } from "@/lib/calendar-utils";
import { orCatalog } from "@/lib/server/or-catalog";
import { CalendarClient } from "@/components/calendar/CalendarClient";

export const revalidate = 180;

export const metadata: Metadata = {
  title: "Calendrier des sorties d'animés",
  description:
    "Jour et heure de sortie des épisodes de la semaine, convertis à ton heure locale, et programme des saisons d'animés.",
  alternates: { canonical: "/calendar" },
};

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const now = new Date();
  const initialMondayKey = getMondayDateKey(now, "UTC", 0);
  // Five seasons weigh three times more than the week: sent with the page only when it opens on them
  const wantsSeasons = (await searchParams).tab === "seasons";
  const [{ data: schedule, dataAt }, seasons] = await Promise.all([
    orCatalog(`week:${initialMondayKey}`, (strict) =>
      fetchWeeklySchedule({ weekOffset: 0, mondayKey: initialMondayKey, strict })
    ),
    wantsSeasons ? orCatalog("seasons", fetchSeasonalCalendarData) : null,
  ]);

  return (
    <CalendarClient
      initialSchedule={schedule}
      initialMondayKey={initialMondayKey}
      initialSeasons={seasons}
      renderedAtMs={now.getTime()}
      dataAt={dataAt}
    />
  );
}
