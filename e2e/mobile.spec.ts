import { test, expect, locales } from "./fixtures";
import type { Locator, Page } from "@playwright/test";

// Phone sizes inside a browser with its address bar showing. 360x665 is the
// screen from the owner's report.
const PHONES = [
  { width: 320, height: 568 },
  { width: 360, height: 665 },
  { width: 390, height: 750 },
];

// Website hours: Monday closed, Tuesday 10:00–22:00 (Bangkok time).
const OPEN = new Date("2026-12-01T12:00:00+07:00");
const CLOSED = new Date("2026-11-30T12:00:00+07:00");

type Box = { x: number; y: number; width: number; height: number };

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();
  if (!box) throw new Error("element has no box");
  return box;
}

const overlap = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

async function expectApart(a: Locator, b: Locator): Promise<void> {
  expect(overlap(await boxOf(a), await boxOf(b))).toBe(false);
}

const menuButton = (page: Page) => page.locator(".nav-float summary");
const languageButton = (page: Page) => page.locator("div.fixed:has(astro-island)");
const whatsappFloat = (page: Page) => page.locator("body > a.fixed[aria-label='WhatsApp']");
const hero = (page: Page) => page.getByRole("region", { name: "Bottega Jira", exact: true });
const heroButtons = (page: Page) => hero(page).locator("a.btn-primary, a.btn-ghost");
const scrollCue = (page: Page) => hero(page).locator("a[href='#about']");

/** Waits until a scroll-revealed block has stopped sliding into place. */
async function settled(page: Page, selector: string): Promise<void> {
  await page.waitForFunction((target) => {
    const block = document.querySelector(target)?.closest(".reveal") ??
      document.querySelector(`${target} .reveal`);
    if (!block) return false;
    const { transform, opacity } = getComputedStyle(block);
    return opacity === "1" && (transform === "none" || transform === "matrix(1, 0, 0, 1, 0, 0)");
  }, selector);
}

for (const viewport of PHONES) {
  test.describe(`${viewport.width}x${viewport.height} phone`, () => {
    test.skip(({ isMobile }) => !isMobile, "phone layout only");
    test.use({ viewport });

    for (const locale of locales) {
      for (const [state, time] of [["open", OPEN], ["closed", CLOSED]] as const) {
        test(`home first screen has nothing on top of anything (${locale}, ${state})`, async ({ page }) => {
          await page.emulateMedia({ reducedMotion: "reduce" });
          await page.clock.setFixedTime(time);
          await page.goto(`/${locale}/`);

          const pill = hero(page).locator(".status-pill");
          await expect(pill).toBeVisible();
          await expectApart(pill, menuButton(page));
          await expectApart(pill, languageButton(page));
          const pillBox = await boxOf(pill);
          expect(pillBox.x).toBeGreaterThanOrEqual(0);
          expect(pillBox.x + pillBox.width).toBeLessThanOrEqual(viewport.width);

          await expect(heroButtons(page)).toHaveCount(2);
          for (const button of await heroButtons(page).all()) {
            await expectApart(button, scrollCue(page));
            await expectApart(button, whatsappFloat(page));
            const box = await boxOf(button);
            expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
          }
        });
      }
    }

    test("View hours shows the whole hours heading", async ({ page }) => {
      await page.clock.setFixedTime(OPEN);
      await page.goto("/en/");

      await hero(page).getByRole("link", { name: "View hours" }).tap();
      await settled(page, "section#hours");

      const eyebrow = page.locator("section#hours .eyebrow");
      await expect(eyebrow).toBeInViewport();
      const heading = await boxOf(eyebrow);
      const menu = await boxOf(menuButton(page));
      expect(heading.y).toBeGreaterThan(menu.y + menu.height);
    });

    test("the scroll cue lands below the floating buttons", async ({ page }) => {
      await page.goto("/en/");

      await scrollCue(page).tap();
      await settled(page, "section#about");

      const heading = await boxOf(page.locator("section#about .eyebrow"));
      const menu = await boxOf(menuButton(page));
      expect(heading.y).toBeGreaterThan(menu.y + menu.height);
    });

    test("the booking form is not covered by the WhatsApp button", async ({ page }) => {
      await page.goto("/en/booking/");

      await expect(whatsappFloat(page)).toBeHidden();
      await expect(page.getByRole("link", { name: "Message us on WhatsApp" })).toBeVisible();
    });
  });
}

test("the hours anchor exists once", async ({ page }) => {
  await page.goto("/en/");

  await expect(page.locator("#hours")).toHaveCount(1);
});

test("the WhatsApp button stays on the other pages", async ({ page }) => {
  for (const path of ["/en/", "/en/menu/", "/en/contact/"]) {
    await page.goto(path);
    await expect(whatsappFloat(page)).toBeVisible();
  }
});

test("hover styling applies to a mouse and never sticks after a tap", async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/en/");
  const button = hero(page).getByRole("link", { name: "View hours" });
  const border = () => button.evaluate((el) => getComputedStyle(el).borderTopColor);
  const resting = await border();

  await button.hover();
  // Longer than the 0.2s colour transition.
  await page.waitForTimeout(400);

  if (isMobile) expect(await border()).toBe(resting);
  else expect(await border()).not.toBe(resting);
});
