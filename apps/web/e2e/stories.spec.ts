import { expect, test } from "@playwright/test";

test("compares fixture coverage and counts the syndicated copy under its origin", async ({ page }) => {
  await page.goto("/");
  const lead = page.getByRole("article").first();
  await expect(lead.getByText("Civic life")).toBeVisible();
  await lead.getByRole("link", { name: /View story/ }).click();
  await expect(page).toHaveURL(/\/stories\/[0-9a-f-]+$/);
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText("After-hours study desks are drawing a different crowd");
  await expect(page.getByText("Headline from Field Notes Journal")).toBeVisible();
  await expect(page.getByRole("list", { name: "Coverage totals" })).toContainText("3 publications");
  await expect(page.getByRole("list", { name: "Coverage totals" })).toContainText("2 known reporting origins");
  const coverage = page.getByRole("region", { name: "Compare coverage" });
  await expect(coverage.getByRole("article")).toHaveCount(3);
  await expect(coverage.getByText("Syndicated from The Civic Ledger")).toBeVisible();
  const timeline = page.getByRole("region", { name: "Coverage timeline" });
  await expect(timeline.getByRole("listitem")).toHaveCount(3);
  await timeline.getByRole("link", { name: "The Evening Signal" }).click();
  await expect(coverage.getByRole("article").filter({ hasText: "Syndicated from" })).toBeFocused();

  await page.setViewportSize({ width: 360, height: 820 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await page.reload();
  await expect(heading).toHaveText("After-hours study desks are drawing a different crowd");
  await page.getByRole("link", { name: "Back to Stories" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Stories.");
  await expect(page.getByRole("link", { name: /After-hours study desks/ })).toBeVisible();
});
