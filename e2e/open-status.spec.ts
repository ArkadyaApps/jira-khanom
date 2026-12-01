import { test, expect } from "./fixtures";
import type { Page } from "@playwright/test";

// Website hours: Monday closed, Tuesday to Sunday 10:00–22:00, Bangkok time.
// 30 November 2026 is a Monday, 1 December 2026 a Tuesday.
const bangkok = (local: string): Date => new Date(`${local}+07:00`);

const hero = (page: Page) => page.getByRole("region", { name: "Bottega Jira", exact: true });
const hours = (page: Page) => page.locator("section#hours");

async function openAt(page: Page, local: string): Promise<void> {
  await page.clock.setFixedTime(bangkok(local));
  await page.goto("/en/");
}

test("says closed on the weekly closing day", async ({ page }) => {
  await openAt(page, "2026-11-30T12:00:00");

  await expect(hero(page).getByText("Closed today")).toBeVisible();
  await expect(hours(page).getByText("Closed today")).toBeVisible();
  await expect(hours(page).locator("[aria-current='date']")).toContainText("Monday");
});

test("says open during opening hours", async ({ page }) => {
  await openAt(page, "2026-12-01T12:00:00");

  await expect(hero(page).getByText("Open now")).toBeVisible();
  await expect(hours(page).getByText("Open this evening")).toBeVisible();
  await expect(hours(page).locator("[aria-current='date']")).toContainText("Tuesday");
  await expect(page.getByText("Closed today")).toHaveCount(0);
});

test("says it opens later before opening time", async ({ page }) => {
  await openAt(page, "2026-12-01T08:00:00");

  await expect(hero(page).getByText("Opens today")).toBeVisible();
  await expect(hero(page)).toContainText("10:00 – 22:00");
  await expect(hero(page).getByText("Open now")).toHaveCount(0);
});

test("says closed now after closing time", async ({ page }) => {
  await openAt(page, "2026-12-01T22:00:00");

  await expect(hero(page).getByText("Closed now")).toBeVisible();
  await expect(hours(page).getByText("Closed now")).toBeVisible();
});

test("changes status while the page stays open", async ({ page }) => {
  await page.clock.install({ time: bangkok("2026-12-01T21:59:00") });
  await page.goto("/en/");
  await expect(hero(page).getByText("Open now")).toBeVisible();

  await page.clock.fastForward("02:00");

  await expect(hero(page).getByText("Closed now")).toBeVisible();
});

test.describe("visitor in another time zone", () => {
  test.use({ timezoneId: "America/New_York" });

  test("uses the restaurant's day, not the visitor's", async ({ page }) => {
    // Tuesday morning in Khanom is still Monday evening in New York.
    await openAt(page, "2026-12-01T08:00:00");

    await expect(hero(page).getByText("Opens today")).toBeVisible();
    await expect(hours(page).locator("[aria-current='date']")).toContainText("Tuesday");
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("makes no claim about today", async ({ page }) => {
    await page.goto("/en/");

    for (const claim of ["Closed today", "Closed now", "Open now", "Open this evening"]) {
      await expect(page.getByText(claim, { exact: true }).filter({ visible: true })).toHaveCount(0);
    }
    await expect(hours(page)).toContainText("Tuesday");
  });

  test("keeps today's status out of the HTML text", async ({ request }) => {
    const html = await (await request.get("/en/")).text();
    const text = html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]*>/g, " ");

    expect(text).not.toMatch(/Closed today|Closed now|Open now|Open this evening/);
  });
});
