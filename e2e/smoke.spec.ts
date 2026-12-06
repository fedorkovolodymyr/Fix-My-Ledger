import { expect, test } from "@playwright/test";

test("home page renders cleanly with zero horizontal overflow", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Fix-My-Ledger" })).toBeVisible();

  const hasHorizontalOverflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth > document.documentElement.clientWidth;
  });
  expect(hasHorizontalOverflow).toBe(false);
});

test("health endpoint responds with ok status", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.ok()).toBe(true);

  const body = (await response.json()) as { status: string; db: string };
  expect(body.status).toBe("ok");
  expect(["connected", "unconfigured"]).toContain(body.db);
});
