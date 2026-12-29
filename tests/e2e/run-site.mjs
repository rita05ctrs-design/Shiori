// Builds and starts the site with a pretend database, and a server that AniList refuses (as on Render).
// Nothing here can reach the real accounts: the address does not exist and outside calls are cut.
import { spawn, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import path from "node:path";

const next = path.resolve("node_modules/next/dist/bin/next");
const offline = pathToFileURL(path.resolve("tests/e2e/offline.mjs")).href;
const env = {
  ...process.env,
  NODE_OPTIONS: `--import ${offline}`,
  NEXT_TELEMETRY_DISABLED: "1",
  NEXT_PUBLIC_SUPABASE_URL: "https://shiori-test.invalid",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-key",
  SUPABASE_SERVICE_ROLE_KEY: "",
  GEMINI_API_KEY: "",
};

const build = spawnSync(process.execPath, [next, "build"], { env, stdio: "inherit" });
if (build.status !== 0) process.exit(build.status ?? 1);
const site = spawn(process.execPath, [next, "start", "-p", process.argv[2]], { env, stdio: "inherit" });
site.on("exit", (code) => process.exit(code ?? 1));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => site.kill());
