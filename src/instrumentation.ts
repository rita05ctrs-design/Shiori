/** Render's free plan sleeps after 15 minutes without a visit: the site visits itself. */
export function register() {
  const url = process.env.RENDER_EXTERNAL_URL;
  if (!url || process.env.NEXT_RUNTIME !== "nodejs") return;

  setInterval(() => {
    // shortcut: 3 h of sleep a night, because every free site of the account shares 750 h a month;
    // .github/workflows/wake.yml wakes this one up in the morning
    const hour = new Date().getUTCHours();
    if (hour >= 2 && hour < 5) return;
    fetch(`${url}/robots.txt`, { cache: "no-store", signal: AbortSignal.timeout(20_000) }).catch(() => {});
  }, 10 * 60 * 1000);

  // Says in the logs why AniList refuses this server, if it does
  for (const headers of [{}, { "User-Agent": `Shiori/1.0 (+${url})` }]) {
    fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", ...headers },
      body: JSON.stringify({ query: "{ Media(id: 1535) { id } }" }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    })
      .then(async (res) =>
        console.log("[anilist-check]", Object.keys(headers).length, res.status, res.headers.get("server"),
          (await res.text()).replace(/\s+/g, " ").slice(0, 400))
      )
      .catch((err) => console.log("[anilist-check]", String(err)));
  }
}
