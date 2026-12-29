import test from "node:test";
import assert from "node:assert/strict";
import { browserFamily, cleanErrorMessage, pageSection, reportError } from "../src/lib/report-error.ts";

Object.assign(process.env, {
  NODE_ENV: "production",
  NEXT_PUBLIC_SUPABASE_URL: "https://db.test",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "public",
});
let bodies: Array<Record<string, string>> = [];
globalThis.fetch = (async (_url: string, init: RequestInit) => {
  bodies.push(JSON.parse(String(init.body)));
  return new Response();
}) as typeof fetch;

test("what could identify a visitor is removed, what explains the fault stays", () => {
  assert.equal(
    cleanErrorMessage("TypeError: Cannot read properties of undefined (reading 'title')"),
    "TypeError: Cannot read properties of undefined (reading 'title')"
  );
  const cleaned = cleanErrorMessage(
    `Bad "salut Léa" for lea@mail.fr at https://x.test/profile/lea?token=1 id 123456 ${"a1".repeat(20)} "coupé`
  );
  for (const secret of ["Léa", "lea", "token", "123456", "a1a1", "coupé"]) {
    assert.ok(!cleaned.includes(secret), `${secret} in ${cleaned}`);
  }
  assert.ok(cleanErrorMessage("mot ".repeat(200)).length <= 200);
  assert.equal(pageSection("/profile/lea?x=1"), "/profile/…");
  assert.equal(pageSection("/api/user/lea"), "/api/user/…");
  assert.equal(pageSection("/"), "/");
  assert.equal(browserFamily("Mozilla/5.0 (iPhone; CPU) Version/18 Mobile Safari/604"), "Safari · iPhone");
});

test("a repeated error is sent once a minute, expected refusals never", () => {
  bodies = [];
  reportError("server", new Error("boum"), "/media/12");
  reportError("server", new Error("boum"), "/media/13");
  reportError("server", new Error("AniList HTTP 403"), "/media/12");
  reportError("script", new TypeError("Failed to fetch"), "/");
  reportError("script", undefined, "/");
  assert.deepEqual(bodies, [
    { p_kind: "server", p_page: "/media/…", p_message: "Error: boum", p_browser: "" },
  ]);

  // The visitor saw the error screen: always worth knowing
  reportError("page", new Error("AniList HTTP 403"), "/media/12");
  assert.equal(bodies.length, 2);
});
