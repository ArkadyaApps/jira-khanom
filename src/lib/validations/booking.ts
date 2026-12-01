import { z } from "zod";
import { siteConfig } from "@/config/site";
import { availableSlots, restaurantNow, timeSlots, type LocalNow } from "@/lib/booking";

const now = (): LocalNow => restaurantNow(siteConfig.timezone, new Date());

/** Why a day cannot be booked, or null when it can. */
function dateProblem(date: string): string | null {
  const today = now();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "validation.date";
  if (date < today.date) return "validation.pastDate";
  if (timeSlots(date, siteConfig.hours).length === 0) return "validation.closedDay";
  if (availableSlots(date, siteConfig.hours, today).length === 0) return "validation.noTimesLeft";
  return null;
}

export const BookingSchema = z
  .object({
    name: z.string().trim().min(2, "validation.name").max(80, "validation.name"),
    partySize: z.coerce.number().int().min(1, "validation.partySize").max(20, "validation.partySize"),
    date: z.string().superRefine((date, ctx) => {
      const message = dateProblem(date);
      if (message) ctx.addIssue({ code: z.ZodIssueCode.custom, message });
    }),
    time: z.string(),
    notes: z.string().trim().max(500, "validation.notes"),
  })
  .superRefine(({ date, time }, ctx) => {
    // A bad date already has its own message.
    if (dateProblem(date)) return;
    if (!availableSlots(date, siteConfig.hours, now()).includes(time)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["time"], message: "validation.time" });
    }
  });

export type BookingInput = z.infer<typeof BookingSchema>;
