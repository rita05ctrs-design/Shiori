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

export default async function CalendarPage() {
  const now = new Date();
  const initialMondayKey = getMondayDateKey(now, "UTC", 0);
  const {
    data: [schedule, seasons],
    dataAt,
  } = await orCatalog((strict) =>
    Promise.all([
      fetchWeeklySchedule({ weekOffset: 0, mondayKey: initialMondayKey, strict }),
      fetchSeasonalCalendarData(strict),
    ])
  );

  return (
    <CalendarClient
      initialSchedule={schedule}
      initialMondayKey={initialMondayKey}
      seasons={seasons}
      dataAt={dataAt}
      renderedAtMs={now.getTime()}
    />
  );
}
