import AxeBuilder from "@axe-core/playwright";
import { test, expect, locales } from "./fixtures";
import type { Page } from "@playwright/test";

// Website hours: Monday closed, Tuesday to Sunday 10:00–22:00, Bangkok time.
// 30 November 2026 is a Monday, 1 December a Tuesday, 4 December a Friday.
const TUESDAY_NOON = "2026-12-01T12:00:00";
const bangkok = (local: string): Date => new Date(`${local}+07:00`);

/** Opens the form at a given Bangkok time and records WhatsApp openings. */
async function openForm(page: Page, local = TUESDAY_NOON, locale = "en"): Promise<string[]> {
  const opened: string[] = [];
  // "204 No Content" keeps the browser on the page, so it can still be inspected.
  await page.route("https://wa.me/**", (route) => {
    opened.push(route.request().url());
    return route.fulfill({ status: 204 });
  });
  await page.clock.setFixedTime(bangkok(local));
  await page.goto(`/${locale}/booking/`);
  // The form is a React island. Hydration alone is too early: the date and times
  // are filled in afterwards, and only then is the button enabled.
  await expect(page.locator("form button[type='submit']")).toBeEnabled();
  return opened;
}

const submit = (page: Page) => page.locator("form button[type='submit']").click();
const timeOptions = (page: Page) => page.locator("#time option");

for (const locale of locales) {
  test(`sends the reservation to the restaurant's WhatsApp (${locale})`, async ({ page }) => {
    const opened = await openForm(page, TUESDAY_NOON, locale);

    await page.locator("#name").fill("Anna");
    await page.locator("#partySize").selectOption("2");
    await page.locator("#date").fill("2026-12-04");
    await page.locator("#time").selectOption("19:30");
    await page.locator("#notes").fill("By the window & quiet #2 😊");
    await submit(page);

    await expect.poll(() => opened.length).toBe(1);
    const url = new URL(opened[0]);
    expect(url.pathname).toBe("/66902490306");
    // Always English, so the restaurant reads the same message.
    expect(url.searchParams.get("text")).toBe(
      [
        "Hello Bottega Jira, I would like to reserve a table.",
        "Name: Anna",
        "Guests: 2",
        "Date: Friday 4 December 2026",
        "Time: 19:30",
        "Notes: By the window & quiet #2 😊",
      ].join("\n"),
    );
    await expect(page.getByTestId("whatsapp-again")).toHaveAttribute("href", opened[0]);
  });
}

test("says the table is not booked until the restaurant replies", async ({ page }) => {
  await openForm(page);
  await page.locator("#name").fill("Anna");
  await submit(page);

  await expect(page.getByText("Press send in WhatsApp. Your table is booked once we reply.")).toBeVisible();
});

test("leaves out empty notes", async ({ page }) => {
  const opened = await openForm(page);
  await page.locator("#name").fill("Anna");
  await page.locator("#notes").fill("   ");
  await submit(page);

  await expect.poll(() => opened.length).toBe(1);
  expect(new URL(opened[0]).searchParams.get("text")).not.toContain("Notes");
});

test("lets the guest go back and change the details", async ({ page }) => {
  await openForm(page);
  await page.locator("#name").fill("Anna");
  await submit(page);

  await page.getByRole("button", { name: "Change details" }).click();

  await expect(page.locator("#name")).toHaveValue("Anna");
});

test("shows the whole date", async ({ page }) => {
  await openForm(page);

  // A native date field needs about 170px to show day, month, year and its icon.
  const box = await page.locator("#date").boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(170);
  // Without this the browser draws a black calendar icon on the dark field.
  await expect(page.locator("#date")).toHaveCSS("color-scheme", "dark");
});

test("asks for neither phone nor email", async ({ page }) => {
  await openForm(page);

  await expect(page.locator("#phone, #email")).toHaveCount(0);
});

test("offers times from opening to one hour before closing", async ({ page }) => {
  await openForm(page);
  await page.locator("#date").fill("2026-12-04");

  await expect(timeOptions(page)).toHaveCount(23);
  await expect(timeOptions(page).first()).toHaveText("10:00");
  await expect(timeOptions(page).last()).toHaveText("21:00");
});

test("offers only later times for today", async ({ page }) => {
  await openForm(page);

  await expect(page.locator("#date")).toHaveValue("2026-12-01");
  await expect(timeOptions(page).first()).toHaveText("12:30");
  await expect(page.locator("#time")).toHaveValue("19:30");
});

test("starts on the next day after the last time has passed", async ({ page }) => {
  const opened = await openForm(page, "2026-12-01T21:30:00");

  await expect(page.locator("#date")).toHaveValue("2026-12-02");
  await page.locator("#name").fill("Anna");
  await page.locator("#date").fill("2026-12-01");
  await submit(page);

  await expect(page.getByText("No times left today. Please choose another day.")).toBeVisible();
  expect(opened).toEqual([]);
});

test("skips the closing day", async ({ page }) => {
  await openForm(page, "2026-11-30T12:00:00");

  await expect(page.locator("#date")).toHaveValue("2026-12-01");
});

test("refuses a Monday", async ({ page }) => {
  const opened = await openForm(page);
  await page.locator("#name").fill("Anna");
  await page.locator("#date").fill("2026-12-07");
  await submit(page);

  await expect(page.getByText("We are closed that day. Please choose another day.")).toBeVisible();
  await expect(page.getByText("Please choose a time.")).toHaveCount(0);
  expect(opened).toEqual([]);
});

test("refuses a past day", async ({ page }) => {
  const opened = await openForm(page);
  await page.locator("#name").fill("Anna");
  await page.locator("#date").fill("2026-11-29");
  await submit(page);

  await expect(page.getByText("Please choose today or a later day.")).toBeVisible();
  expect(opened).toEqual([]);
});

test("refuses a time that passed while the form was open", async ({ page }) => {
  const opened = await openForm(page);
  await page.locator("#name").fill("Anna");
  await page.locator("#time").selectOption("12:30");
  await page.clock.setFixedTime(bangkok("2026-12-01T13:00:00"));
  await submit(page);

  await expect(page.getByText("Please choose a time.")).toBeVisible();
  expect(opened).toEqual([]);
});

test("requires a name and explains notes that are too long", async ({ page }) => {
  const opened = await openForm(page);
  await page.locator("#notes").fill("a".repeat(501));
  await submit(page);

  await expect(page.getByText("Please enter your name.")).toBeVisible();
  await expect(page.getByText("Please keep this under 500 characters.")).toBeVisible();
  expect(opened).toEqual([]);

  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .include("form")
    .analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
});

test.describe("visitor in another time zone", () => {
  test.use({ timezoneId: "America/New_York" });

  test("uses the restaurant's date", async ({ page }) => {
    // Tuesday morning in Khanom is still Monday evening in New York.
    await openForm(page, "2026-12-01T08:00:00");

    await expect(page.locator("#date")).toHaveValue("2026-12-01");
    await expect(page.locator("#date")).toHaveAttribute("min", "2026-12-01");
    await expect(timeOptions(page).first()).toHaveText("10:00");
  });
});

test("keeps the earliest date current long after the site was built", async ({ page }) => {
  await openForm(page, "2027-03-02T12:00:00");

  await expect(page.locator("#date")).toHaveAttribute("min", "2027-03-02");
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("still offers WhatsApp and the phone number", async ({ page }) => {
    await page.goto("/en/booking/");

    const call = page.getByRole("link", { name: "+66 90 249 0306" }).first();
    await expect(call).toBeVisible();
    await expect(page.locator("main a[href^='https://wa.me/66902490306']").first()).toBeVisible();
    await expect(page.locator("main a[href='tel:+66902490306']")).toBeVisible();
  });
});

test("saves nothing on the website", async ({ page, request }) => {
  const calls: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/")) calls.push(r.url());
  });
  const opened = await openForm(page);
  await page.locator("#name").fill("Anna");
  await submit(page);

  await expect.poll(() => opened.length).toBe(1);
  expect(calls).toEqual([]);
  expect((await request.post("/api/booking", { data: {} })).status()).toBe(404);
});

test("tells AI assistants how booking works", async ({ request }) => {
  const body = await (await request.get("/llms-full.txt")).text();

  expect(body).toContain("sends them to the restaurant on WhatsApp");
  expect(body).not.toContain("phone, party size");
});
