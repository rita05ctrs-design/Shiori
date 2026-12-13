import React from "react";
import { fetchWeeklySchedule } from "@/lib/anilist";
import { getMondayDateKey } from "@/lib/calendar-utils";
import { CalendarClient } from "@/components/calendar/CalendarClient";

export const revalidate = 180;

export default async function CalendarPage() {
  const now = new Date();
  const initialMondayKey = getMondayDateKey(now, "UTC", 0);
  const schedule = await fetchWeeklySchedule({ weekOffset: 0, mondayKey: initialMondayKey });

  return (
    <CalendarClient
      initialSchedule={schedule}
      initialMondayKey={initialMondayKey}
      renderedAtMs={now.getTime()}
    />
  );
}
