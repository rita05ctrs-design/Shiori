import { defineConfig, devices } from "@playwright/test";

const PORT = 3197;

export default defineConfig({
  testDir: "tests/e2e",
  // The longest path takes 20 s when the computer is busy
  timeout: 60_000,
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // One retry: a slow machine must not block a release, a real fault fails twice
  retries: process.env.CI ? 1 : 0,
  // The default 5 s is too short when the machine is busy: the page arrives, only later
  expect: { timeout: 15_000 },
  reporter: "list",
  use: { baseURL: `http://localhost:${PORT}`, locale: "fr-FR", trace: "retain-on-failure" },
  projects: [
    { name: "pc", use: { ...devices["Desktop Chrome"] } },
    { name: "telephone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `node tests/e2e/run-site.mjs ${PORT}`,
    url: `http://localhost:${PORT}/confidentialite`,
    timeout: 300_000,
    // Faster while writing a test: start the site once with `node tests/e2e/run-site.mjs 3197`
    reuseExistingServer: !process.env.CI,
  },
});
