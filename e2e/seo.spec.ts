import { test, expect, locales, paths } from "./fixtures";

const SITE = "https://jira.arkadya.tech";

for (const locale of locales) {
  for (const path of paths) {
    test(`/${locale}${path} names ${SITE} as its address`, async ({ page }) => {
      await page.goto(`/${locale}${path}`);

      const url = `${SITE}/${locale}${path}`;
      await expect(page.locator("link[rel='canonical']")).toHaveAttribute("href", url);
      await expect(page.locator("meta[property='og:url']")).toHaveAttribute("content", url);
      await expect(page.locator("meta[property='og:image']")).toHaveAttribute(
        "content",
        `${SITE}/images/og.png`,
      );
      for (const alternate of locales) {
        await expect(page.locator(`link[hreflang='${alternate}']`)).toHaveAttribute(
          "href",
          `${SITE}/${alternate}${path}`,
        );
      }
      const jsonLd = await page.locator("script[type='application/ld+json']").textContent();
      expect(jsonLd).toContain(`"url":"${SITE}/"`);
      expect(await page.content()).not.toContain("pages.dev");
    });
  }
}

test("robots.txt points at the sitemap on the live domain", async ({ request }) => {
  const body = await (await request.get("/robots.txt")).text();

  expect(body).toContain(`Sitemap: ${SITE}/sitemap-index.xml`);
});

test("sitemap lists only live-domain addresses", async ({ request }) => {
  for (const file of ["/sitemap-index.xml", "/sitemap-0.xml"]) {
    const body = await (await request.get(file)).text();
    const locs = [...body.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);

    expect(locs.length).toBeGreaterThan(0);
    for (const loc of locs) expect(loc.startsWith(`${SITE}/`)).toBe(true);
  }
});

for (const file of ["/llms.txt", "/llms-full.txt"]) {
  test(`${file} links to the live domain`, async ({ request }) => {
    const body = await (await request.get(file)).text();

    expect(body).toContain(`${SITE}/en/`);
    expect(body).not.toContain("pages.dev");
  });
}
