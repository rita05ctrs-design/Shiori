import { expect, test } from "@playwright/test";
import { LOGIN, WANTED, pretendServices } from "./pretend";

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
  await tabs.getByRole("button", { name: "Planning" }).click();
  await expect(page).toHaveURL(/\/calendar$/);
});
