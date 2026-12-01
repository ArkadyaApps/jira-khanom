import AxeBuilder from "@axe-core/playwright";
import { test, expect, locales, paths } from "./fixtures";

for (const colorScheme of ["light", "dark"] as const) {
  for (const locale of locales) {
    for (const path of paths) {
      test(`/${locale}${path} passes WCAG A/AA (${colorScheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        await page.goto(`/${locale}${path}`);
        // Show scroll-revealed blocks so they are checked too.
        await page.evaluate(() =>
          document.querySelectorAll(".reveal").forEach((el) => {
            (el as HTMLElement).style.transition = "none";
            el.classList.add("in-view");
          }),
        );

        const { violations } = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze();

        expect(
          violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
        ).toEqual([]);
      });
    }
  }
}
