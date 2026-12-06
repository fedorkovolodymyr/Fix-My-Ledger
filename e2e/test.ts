import { test as base, chromium, expect, type Page } from "@playwright/test";

const CDP_URL = process.env.MOLI_CDP_URL ?? process.env.PLAYWRIGHT_CDP_URL;

/**
 * Shared Playwright test fixture.
 * Connects to a running Moli instance (`moli serve --layout`) over CDP when
 * MOLI_CDP_URL / PLAYWRIGHT_CDP_URL is set; otherwise uses Playwright's bundled browser.
 */
export const test = base.extend<{ page: Page }>({
  page: async ({ page: defaultPage, viewport }, providePage) => {
    if (!CDP_URL) {
      await providePage(defaultPage);
      return;
    }

    const browser = await chromium.connectOverCDP(CDP_URL);
    const context = browser.contexts()[0] ?? (await browser.newContext());
    const page = await context.newPage();

    if (viewport) {
      await page.setViewportSize(viewport);
    }

    try {
      await providePage(page);
    } finally {
      await page.close();
      await browser.close();
    }
  },
});

export { expect };
