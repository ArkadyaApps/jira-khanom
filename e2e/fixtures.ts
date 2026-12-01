import { test as base, expect } from "@playwright/test";

export const locales = ["en", "fr", "th"] as const;
export const paths = ["/", "/menu/", "/booking/", "/contact/"] as const;

/** Every test runs offline apart from the local server (no fonts, maps or feeds). */
export const test = base.extend({
  context: async ({ context }, use) => {
    await context.route(
      (url) => url.hostname !== "127.0.0.1",
      (route) => route.abort(),
    );
    await use(context);
  },
});

export { expect };
