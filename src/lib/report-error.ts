/** `page`: the visitor saw the error screen. `script`: something failed on a page still displayed. */
export type SiteErrorKind = "page" | "script" | "server";

export interface SiteErrorRow {
  kind: SiteErrorKind;
  page: string;
  message: string;
  browser: string;
  count: number;
  last_seen_at: string;
}

/** Visitor offline, page left, AniList refusing (the site already copes): not faults of the site. */
const EXPECTED =
  /ResizeObserver loop|^Script error|abort|timed out|Failed to fetch(?! dynamically)|Load failed|NetworkError|NEXT_|AniList/i;

const REPEAT_MS = 60_000;
const sent = new Map<string, number>();

/** Keeps what explains the fault, removes what could tell something about the visitor. */
export function cleanErrorMessage(message: string): string {
  return message
    .replace(/\b[a-z][a-z-]*:\/\/\S+/gi, "[adresse]")
    .replace(/\S+@\S+/g, "[e-mail]")
    .replace(/"[^"]*"?/g, '"…"')
    .replace(/[\w-]{32,}/g, "…")
    .replace(/\d{4,}/g, "…")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
}

/** `/media/123?x=1` becomes `/media/…`: the section, never the title or the member. */
export function pageSection(path: string): string {
  const parts = path.split(/[?#]/)[0].split("/").filter(Boolean);
  const kept = parts[0] === "api" ? 2 : 1;
  return `/${parts.slice(0, kept).join("/")}${parts.length > kept ? "/…" : ""}`;
}

export function browserFamily(agent: string): string {
  const device = /iphone|ipad/i.test(agent) ? "iPhone" : /android/i.test(agent) ? "Android" : "PC";
  const name = /Edg/.test(agent)
    ? "Edge"
    : /Firefox|FxiOS/.test(agent)
      ? "Firefox"
      : /Chrome|CriOS/.test(agent)
        ? "Chrome"
        : /Safari/.test(agent)
          ? "Safari"
          : "?";
  return `${name} · ${device}`;
}

/** Adds one to an anonymous counter. Sent without the visitor's session, and never throws. */
export function reportError(kind: SiteErrorKind, error: unknown, path: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (process.env.NODE_ENV !== "production" || !url || !key) return;

  const { name = "Error", message = "", stack = "" } =
    error instanceof Error ? error : { message: typeof error === "string" ? error : "" };
  const full = `${name}: ${message}`;
  if (!message || /-extension:\/\//.test(stack) || (kind !== "page" && EXPECTED.test(full))) return;

  const report = {
    p_kind: kind,
    p_page: pageSection(path),
    p_message: cleanErrorMessage(full),
    p_browser: kind === "server" ? "" : browserFamily(navigator.userAgent),
  };
  const id = JSON.stringify(report);
  if (Date.now() - (sent.get(id) ?? 0) < REPEAT_MS) return;
  if (sent.size >= 50) sent.clear();
  sent.set(id, Date.now());

  fetch(`${url}/rest/v1/rpc/report_site_error`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: key },
    body: id,
    keepalive: true,
  }).catch(() => {});
}
