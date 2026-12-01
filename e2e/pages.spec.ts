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
}

test("unknown addresses return 404", async ({ request }) => {
  expect((await request.get("/en/nothing-here/")).status()).toBe(404);
});
