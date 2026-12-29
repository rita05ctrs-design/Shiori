import { NextResponse } from "next/server";
import { fetchSeasonalCalendarData } from "@/lib/anilist";
import { orCatalog } from "@/lib/server/or-catalog";

/** The seasons tab, fetched once the calendar is on screen. */
export async function GET() {
  return NextResponse.json(await orCatalog("seasons", fetchSeasonalCalendarData));
}
