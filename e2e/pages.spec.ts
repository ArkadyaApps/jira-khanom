import { test, expect, locales, paths } from "./fixtures";

for (const locale of locales) {
  for (const path of paths) {
    test(`/${locale}${path} loads without errors or sideways scrolling`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));

      const response = await page.goto(`/${locale}${path}`);

      expect(response?.status()).toBe(200);
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.locator("h1").first()).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      expect(errors).toEqual([]);
    });
  }

  test(`reservation form works in ${locale}`, async ({ page }) => {
    await page.goto(`/${locale}/booking/`);
    // The form is a React island: wait until it is interactive.
    await expect(page.locator("astro-island[ssr]")).toHaveCount(0);

    await page.getByRole("button", { name: "Request reservation" }).click();
    await expect(page.getByText("Please enter your name.")).toBeVisible();
    await expect(page.getByText("Please enter a valid phone number.")).toBeVisible();

    await page.getByLabel("Your name").fill("Test Guest");
    await page.getByLabel("Phone (with country code)").fill("+66 80 000 0000");
    await page.getByRole("button", { name: "Request reservation" }).click();

    await expect(page.getByText("Thank you.")).toBeVisible();
  });
}

test("booking API rejects bad requests", async ({ request }) => {
  const invalid = await request.post("/api/booking", { data: { name: "x" } });
  expect(invalid.status()).toBe(400);

  const notJson = await request.post("/api/booking", {
    headers: { "content-type": "application/json" },
    data: "{nope",
  });
  expect(notJson.status()).toBe(400);

  expect((await request.get("/api/booking")).status()).toBe(404);
});

test("unknown addresses return 404", async ({ request }) => {
  expect((await request.get("/en/nothing-here/")).status()).toBe(404);
});
