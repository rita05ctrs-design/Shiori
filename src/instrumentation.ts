import type { Instrumentation } from "next";
import { reportError } from "@/lib/report-error";

export const onRequestError: Instrumentation.onRequestError = (error, request) =>
  reportError("server", error, request.path);

/** Render's free plan sleeps after 15 minutes without a visit: the site visits itself. */
export function register() {
  const url = process.env.RENDER_EXTERNAL_URL;
  if (!url || process.env.NEXT_RUNTIME !== "nodejs") return;

  setInterval(() => {
    // shortcut: 3 h of sleep a night, because every free site of the account shares 750 h a month;
    // the database job shiori-keep-awake wakes this one up in the morning
    const hour = new Date().getUTCHours();
    if (hour >= 2 && hour < 5) return;
    fetch(`${url}/robots.txt`, { cache: "no-store", signal: AbortSignal.timeout(20_000) }).catch(() => {});
  }, 10 * 60 * 1000);
}
