// Today's opening status. Pages are prerendered, so this must run in the
// visitor's browser: anything computed at build time is frozen on the build day.
import type { DayKey, SiteConfig } from "@/config/types";

export type OpenState = "closed-day" | "before-open" | "open" | "after-close";

export type OpenStatus = {
  day: DayKey;
  state: OpenState;
};

/** Day and time are read in the restaurant's time zone, not the visitor's. */
export function getOpenStatus(
  hours: SiteConfig["hours"],
  timeZone: string,
  now: Date,
): OpenStatus {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((p) => p.type === type)?.value ?? "";

  const day = part("weekday").toLowerCase() as DayKey;
  const slot = hours[day];
  if (!slot) return { day, state: "closed-day" };

  const time = `${part("hour")}:${part("minute")}`;
  if (time < slot.open) return { day, state: "before-open" };
  return { day, state: time < slot.close ? "open" : "after-close" };
}
