import { expect, test } from "@playwright/test";

test("shows persisted fixtures, loads the next page, and opens demo attribution", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Latest.");
  await expect(page.getByText("Illustrative articles from fictional publications.")).toBeVisible();
  const articles = page.getByRole("article");
  await expect(articles).toHaveCount(6);

  const stored = await page.request.get("/api/v1/feed/latest");
  expect(stored.ok()).toBe(true);
  const { items } = await stored.json();
  expect(items).toHaveLength(11);
  await expect(articles.first().getByRole("heading")).toHaveText(items[0].headline);
  await expect(articles.first()).toContainText(items[0].source.name);
  await expect(articles.first().getByText("Demo", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Load more articles" }).click();
  await expect(articles).toHaveCount(11);
  await expect(articles.getByRole("heading")).toHaveText(items.map((item: { headline: string }) => item.headline));
  await expect(page.getByRole("button", { name: "Load more articles" })).toHaveCount(0);

  await articles.first().getByRole("link", { name: /Open demo source/ }).click();
  await expect(page).toHaveURL(new RegExp(items[0].originalUrl + "$"));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(items[0].headline);
  await expect(page.getByText(items[0].source.name, { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(items[0].headline);
  await page.getByRole("link", { name: "Back to Latest" }).click();
  await expect(articles).toHaveCount(6);
});

test("fits a mobile viewport and supports keyboard bypass navigation", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/");
  await expect(page.getByRole("article").first()).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test("shows a retryable failure and handles an empty catalog after retry", async ({ page }) => {
  let respondWithEmptyFeed = false;
  const firstResponse = Promise.withResolvers<void>();
  await page.route("**/api/v1/feed/latest?*", async (route) => {
    if (respondWithEmptyFeed) {
      await route.fulfill({ json: { items: [], nextCursor: null } });
      return;
    }
    await firstResponse.promise;
    await route.fulfill({ status: 503 });
  });
  await page.goto("/");
  await expect(page.getByRole("status")).toHaveText("Loading latest articles");
  firstResponse.resolve();
  await expect(page.getByRole("alert")).toHaveText("Latest articles are unavailable");
  respondWithEmptyFeed = true;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "No articles yet" })).toBeVisible();
});
