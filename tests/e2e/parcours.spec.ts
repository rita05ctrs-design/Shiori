import { expect, test } from "@playwright/test";
import { LOGIN, ON_BREAK, TO_BE_CONTINUED, WANTED, pretendServices } from "./pretend";

test("se connecter, chercher, ouvrir une fiche, cocher un épisode, revenir", async ({ page, context }) => {
  const crashes: string[] = [];
  page.on("pageerror", (error) => crashes.push(error.message));
  const { saved } = await pretendServices(context);
  const member = page.locator("html[data-member]");
  const episode = page.locator("section", { hasText: "Où tu en es" }).getByRole("textbox");

  await test.step("se connecter, et le rester après un rechargement", async () => {
    await page.goto("/");
    await expect(page.locator('a[href^="/media/"]').first()).toBeVisible();
    await expect(member).toHaveCount(0);
    await page.locator(".nav-avatar").first().click();
    await page.getByRole("button", { name: "Se connecter", exact: true }).first().click();
    await page.getByPlaceholder("you@example.com").fill(LOGIN.email);
    await page.locator('input[type="password"]').fill(LOGIN.password);
    await page.locator('form button[type="submit"]').click();
    await expect(member).toHaveCount(1);
    await page.reload();
    await expect(member).toHaveCount(1);
  });

  await test.step("chercher", async () => {
    await page.goto("/discover");
    await page.locator('main input[type="text"]').first().fill("Phare");
    await expect(page.getByRole("link", { name: WANTED }).first()).toBeVisible();
    await expect(page.getByText("Une Autre Histoire")).toHaveCount(0);
  });

  await test.step("ouvrir la fiche", async () => {
    await page.getByRole("link", { name: WANTED }).first().click();
    await expect(page).toHaveURL(/\/media\/990001/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(WANTED);
  });

  await test.step("cocher un épisode, enregistré dans le compte", async () => {
    await expect(episode).toHaveValue("0");
    await page.getByRole("button", { name: "Un de plus" }).click();
    await expect(episode).toHaveValue("1");
    await expect.poll(() => saved.get(990001)?.progress, { timeout: 15_000 }).toBe(1);
  });

  await test.step("revenir sur sa recherche", async () => {
    await page.goBack();
    await expect(page).toHaveURL(/\/discover/);
    await expect(page.locator('main input[type="text"]').first()).toHaveValue("Phare");
    await expect(page.getByRole("link", { name: WANTED }).first()).toBeVisible();
  });

  await test.step("retrouver l'épisode coché plus tard", async () => {
    await page.goto("/media/990001");
    await expect(episode).toHaveValue("1");
  });

  expect(crashes).toEqual([]);
});

test("une erreur chez un visiteur est signalée, sans rien dire de lui", async ({ page, context }) => {
  await pretendServices(context);
  await page.goto("/calendar?ami=lea");
  const report = page.waitForRequest((request) => request.method() === "POST" && request.url().endsWith("/rpc/report_site_error"));
  await page.evaluate(() => void Promise.reject(new Error("panne de lea@mail.fr")));
  const sent = await report;
  expect(sent.postDataJSON()).toMatchObject({ p_kind: "script", p_page: "/calendar", p_message: "Error: panne de [e-mail]" });
  expect(sent.headers().authorization).toBeUndefined();
});

test("passer du planning aux épisodes et aux saisons", async ({ page, context }) => {
  await pretendServices(context);
  await page.goto("/calendar");
  const tabs = page.getByRole("navigation", { name: "Sorties" });
  await tabs.getByRole("link", { name: "Épisodes" }).click();
  await expect(page).toHaveURL(/\/episodes/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await tabs.getByRole("link", { name: "Saisons" }).click();
  await expect(page).toHaveURL(/\/calendar\?tab=seasons/);
  await expect(tabs.getByRole("button", { name: "Saisons" })).toHaveAttribute("aria-current", "page");
  // The titles are sorted under their month
  await expect(page.getByRole("heading", { level: 2, name: /^(\p{L}+ \d{4}|Date à confirmer) \d+$/u }).first()).toBeVisible();
  await tabs.getByRole("button", { name: "Planning" }).click();
  await expect(page).toHaveURL(/\/calendar$/);
});

test("les avis montrent les vrais votes même quand le résumé échoue, et on peut réessayer", async ({ page, context }) => {
  await pretendServices(context);
  let works = false;
  let sent = 0;
  await context.route("**/api/media-opinions**", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ status: 503, json: { data: null } });
    sent++;
    if (!works) return route.fulfill({ status: 502, json: { data: null } });
    const data = { verdict: "Les gens adorent.", liked: ["On veut la suite"], disliked: [], spoiler: null, stats: null, quotes: [], average: 8.4, idMal: null, malCount: 0, anilistCount: 5, commentCount: 0 };
    return route.fulfill({ json: { data } });
  });
  await page.goto("/media/990001");
  const opinions = page.locator("section", { hasText: "L'avis de la communauté" }).last();
  await expect(opinions.getByText("80 %", { exact: true })).toBeVisible();
  const again = opinions.getByRole("button", { name: "Réessayer" });
  await expect(again).toBeVisible();
  expect(sent).toBe(2);
  works = true;
  await again.click();
  await expect(opinions.getByText("Les gens adorent.")).toBeVisible();
});

test("une fiche connue montre son titre sans attendre AniList", async ({ page, context }) => {
  await pretendServices(context);
  await context.route("https://graphql.anilist.co/**", () => {});
  await page.goto("/media/1535");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Death Note");
  // Its summary is prepared: it does not wait for AniList either
  await expect(page.getByText(/Résumé IA de/)).toBeVisible();
});

test("le planning s'ouvre directement sur la saison du lien", async ({ page, context }) => {
  await pretendServices(context);
  await page.goto("/calendar?tab=seasons&season=ANNOUNCED");
  await expect(page.getByText("Annoncés").first()).toBeVisible();
  await expect(page).toHaveURL(/season=ANNOUNCED/);
});

test("un titre sans recommandation en propose du même genre", async ({ page, context }) => {
  await pretendServices(context);
  await page.goto("/media/990001");
  const heading = page.getByRole("heading", { name: /Recommandations similaires/ });
  await heading.scrollIntoViewIfNeeded();
  const similar = page.locator("section, div", { has: heading }).last();
  await expect(similar.getByRole("link", { name: "Une Autre Histoire" }).first()).toBeVisible();
  await expect(similar.getByRole("link", { name: WANTED })).toHaveCount(0);
});

test("un animé terminé dont la suite est annoncée passe tout seul dans « Suite à venir »", async ({ page, context }) => {
  await pretendServices(context);
  await page.goto("/media/990003");
  await page.getByRole("button", { name: "Terminé", exact: true }).first().click();
  await expect(page.getByRole("button", { name: "Suite à venir · avril 2099" })).toBeVisible();

  await page.goto("/library");
  const card = page.locator("main").getByRole("link", { name: TO_BE_CONTINUED }).first();
  await page.getByRole("button", { name: /^Suite à venir\s*1$/ }).click();
  await expect(card).toBeVisible();
  await page.getByRole("button", { name: /^Terminé\s*\d+$/ }).click();
  await expect(card).toHaveCount(0);
});

test("un animé en pause quitte les listes à cocher une fois tout vu", async ({ page, context }, info) => {
  await pretendServices(context);
  const main = page.locator("main");
  const setEpisode = async (n: string) => {
    await page.goto("/media/990005");
    const episode = page.locator("section", { hasText: "Où tu en es" }).getByRole("textbox");
    await episode.fill(n);
    await episode.press("Enter");
    await expect(episode).toHaveValue(n);
  };
  const listed = async (count: number) => {
    await page.goto("/episodes", { waitUntil: "networkidle" });
    if (info.project.name === "pc") {
      await page.locator("header").getByRole("button", { name: "Épisodes", exact: false }).first().click();
      await expect(page.locator("header").getByRole("link", { name: ON_BREAK }).last()).toHaveCount(count);
      if (count === 0) await expect(page.locator("header").getByText("Tout est à jour", { exact: true })).toBeVisible();
    }
    await expect(main.getByText(ON_BREAK).first()).toHaveCount(count);
  };

  await setEpisode("11");
  await listed(1);
  await setEpisode("12");
  await listed(0);
  await page.goto("/library");
  await expect(main.getByText(ON_BREAK).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /^\+1 ép/ })).toBeDisabled();
});
