import type { BrowserContext, Route } from "@playwright/test";

const USER = { id: "11111111-1111-4111-8111-111111111111", email: "lecteur@shiori.test" };
export const LOGIN = { email: USER.email, password: "mot-de-passe-de-test" };

const title = (id: number, name: string) => ({
  id,
  idMal: null,
  type: "ANIME",
  title: { romaji: name, english: name, native: name },
  synonyms: [],
  coverImage: { extraLarge: "/icon.png", large: "/icon.png", color: null },
  description: `${name}, a quiet story.`,
  format: "TV",
  status: "FINISHED",
  episodes: 12,
  duration: 24,
  season: "SPRING",
  seasonYear: 2024,
  startDate: { year: 2024, month: 4, day: 1 },
  averageScore: 84,
  meanScore: 84,
  popularity: 90_000,
  favourites: 900,
  genres: ["Drama"],
  isAdult: false,
  tags: [],
  studios: { nodes: [{ name: "Studio Test" }] },
  staff: { edges: [] },
  externalLinks: [],
  stats: { scoreDistribution: [{ score: 90, amount: 80 }, { score: 30, amount: 20 }], statusDistribution: [] },
});

/** Titles that the built-in backup list does not have: seeing them proves the search really ran. */
export const WANTED = "Le Phare des Tests";
export const ON_BREAK = "La Pause des Fêtes";
export const TO_BE_CONTINUED = "La Suite Plus Tard";
const TITLES = [
  title(990001, WANTED),
  title(990002, "Une Autre Histoire"),
  {
    ...title(990005, ON_BREAK),
    genres: ["Sports"],
    status: "RELEASING",
    episodes: 24,
    nextAiringEpisode: { episode: 13, airingAt: Math.floor(Date.now() / 1000) + 10 * 86_400, timeUntilAiring: 10 * 86_400 },
  },
  {
    ...title(990003, TO_BE_CONTINUED),
    genres: ["Sports"],
    relations: {
      edges: [
        {
          relationType: "SEQUEL",
          node: { ...title(990004, "La Suite"), status: "NOT_YET_RELEASED", startDate: { year: 2099, month: 4, day: null } },
        },
      ],
    },
  },
];

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*",
};
const answer = (route: Route, json: unknown, status = 200) =>
  route.request().method() === "OPTIONS"
    ? route.fulfill({ status: 204, headers: cors })
    : route.fulfill({ status, headers: cors, json });

function anilist(body: { query: string; variables?: Record<string, unknown> }) {
  const { query, variables = {} } = body;
  if (/\bMedia\(/.test(query)) return { Media: TITLES.find((t) => t.id === variables.id) ?? null };
  const ids = variables.ids as number[] | undefined;
  const wanted = String(variables.search ?? "").toLowerCase();
  const media = TITLES.filter((t) => (ids ? ids.includes(t.id) : t.title.romaji.toLowerCase().includes(wanted)));
  const page = {
    pageInfo: { total: media.length, currentPage: 1, lastPage: 1, hasNextPage: false },
    media,
    airingSchedules: [],
  };
  const names = [...query.matchAll(/(?:(\w+)\s*:\s*)?\bPage\s*\(/g)].map((found) => found[1] ?? "Page");
  return Object.fromEntries(names.map((name) => [name, page]));
}

/** A pretend AniList and a pretend account database, for this browser only. */
export async function pretendServices(context: BrowserContext) {
  const saved = new Map<number, Record<string, unknown>>();

  await context.route("https://graphql.anilist.co/**", (route) => {
    const body = route.request().postDataJSON();
    return answer(route, body ? { data: anilist(body) } : {});
  });

  await context.route("https://shiori-test.invalid/**", (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const method = request.method();
    const user = { ...USER, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: { display_name: "Lecteur" }, created_at: "2024-01-01T00:00:00Z" };

    if (method === "OPTIONS") return answer(route, {});
    if (pathname === "/auth/v1/token") {
      const given = request.postDataJSON();
      if (given.email !== LOGIN.email || given.password !== LOGIN.password) {
        return answer(route, { error_code: "invalid_credentials", msg: "Invalid login credentials" }, 400);
      }
      const expires = Math.floor(Date.now() / 1000) + 3600;
      const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
      const token = `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: USER.id, exp: expires, role: "authenticated" })}.${part({})}`;
      return answer(route, { access_token: token, token_type: "bearer", expires_in: 3600, expires_at: expires, refresh_token: "test", user });
    }
    if (pathname === "/auth/v1/user") return answer(route, user);
    if (pathname === "/rest/v1/library_entries") {
      if (method === "POST") for (const row of [request.postDataJSON()].flat()) saved.set(row.media_id, row);
      return answer(route, method === "GET" ? [...saved.values()] : [], method === "POST" ? 201 : 200);
    }
    const one = request.headers().accept?.includes("pgrst.object");
    if (one && pathname === "/rest/v1/profiles") {
      return answer(route, { id: USER.id, username: "lecteur", display_name: "Lecteur", role: "user" });
    }
    return one ? answer(route, { code: "PGRST116", message: "no rows" }, 406) : answer(route, []);
  });

  return { saved };
}
