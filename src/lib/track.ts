import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export type TrackedEvent = "new_visitor" | "return_7d" | "list_add" | "signup" | "share";

const FIRST_VISIT_KEY = "shiori_first_visit_v1";
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Adds one to today's anonymous counter: no cookie, no identifier, nothing about the visitor.
 * shortcut: counters are open to anyone who calls the RPC, move behind a server route if abused.
 */
export function track(event: TrackedEvent) {
  if (["localhost", "127.0.0.1"].includes(window.location.hostname)) return;
  void getSupabaseBrowserClient()
    ?.rpc("track_event", { event_name: event })
    .then(undefined, () => {});
}

/** Counts a first visit, then the first return at least seven days later. */
export function trackVisit(hasExistingData: boolean) {
  try {
    const saved = localStorage.getItem(FIRST_VISIT_KEY);
    if (saved === null) {
      localStorage.setItem(FIRST_VISIT_KEY, hasExistingData ? "done" : String(Date.now()));
      if (!hasExistingData) track("new_visitor");
    } else if (saved !== "done" && Date.now() - Number(saved) >= WEEK_MS) {
      localStorage.setItem(FIRST_VISIT_KEY, "done");
      track("return_7d");
    }
  } catch {
    // storage unavailable: nothing is counted
  }
}
