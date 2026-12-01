// Reservation rules and the WhatsApp message. Dates are "YYYY-MM-DD" and times
// "HH:MM", always read in the restaurant's time zone.
import type { DayKey, SiteConfig } from "@/config/types";

type Hours = SiteConfig["hours"];

export type LocalNow = { date: string; time: string };

export type BookingDetails = {
  name: string;
  partySize: number;
  date: string;
  time: string;
  notes: string;
};

const SLOT_MINUTES = 30;
const LAST_BOOKING_BEFORE_CLOSE_MINUTES = 60;
const USUAL_TIME = "19:30";

const WEEK: DayKey[] = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

function parts(format: Intl.DateTimeFormat, date: Date): (type: Intl.DateTimeFormatPartTypes) => string {
  const list = format.formatToParts(date);
  return (type) => list.find((p) => p.type === type)?.value ?? "";
}

/** A calendar day as a UTC instant, so no time zone can shift it. */
const asUtc = (date: string): Date => new Date(`${date}T00:00:00Z`);

const toMinutes = (time: string): number => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};

const toTime = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

export function restaurantNow(timeZone: string, now: Date): LocalNow {
  const part = parts(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }),
    now,
  );
  return {
    date: `${part("year")}-${part("month")}-${part("day")}`,
    time: `${part("hour")}:${part("minute")}`,
  };
}

/** Every bookable time on that weekday, ignoring the current time. */
export function timeSlots(date: string, hours: Hours): string[] {
  const day = WEEK[asUtc(date).getUTCDay()];
  const opening = day ? hours[day] : null;
  if (!opening) return [];

  const slots: string[] = [];
  const last = toMinutes(opening.close) - LAST_BOOKING_BEFORE_CLOSE_MINUTES;
  for (let m = toMinutes(opening.open); m <= last; m += SLOT_MINUTES) slots.push(toTime(m));
  return slots;
}

/** Times that can still be booked. */
export function availableSlots(date: string, hours: Hours, now: LocalNow): string[] {
  if (date < now.date) return [];
  const slots = timeSlots(date, hours);
  return date === now.date ? slots.filter((slot) => slot > now.time) : slots;
}

export function firstBookableDate(hours: Hours, now: LocalNow): string {
  const day = asUtc(now.date);
  for (let i = 0; i < 14; i++) {
    const date = day.toISOString().slice(0, 10);
    if (availableSlots(date, hours, now).length > 0) return date;
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return now.date;
}

export function preferredSlot(slots: string[]): string {
  return slots.includes(USUAL_TIME) ? USUAL_TIME : (slots[0] ?? "");
}

/** Always English, whatever the guest's language: the restaurant reads it. */
export function bookingMessage(restaurant: string, booking: BookingDetails): string {
  const part = parts(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "UTC",
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }),
    asUtc(booking.date),
  );
  return [
    `Hello ${restaurant}, I would like to reserve a table.`,
    `Name: ${booking.name}`,
    `Guests: ${booking.partySize}`,
    `Date: ${part("weekday")} ${part("day")} ${part("month")} ${part("year")}`,
    `Time: ${booking.time}`,
    ...(booking.notes ? [`Notes: ${booking.notes}`] : []),
  ].join("\n");
}

export function whatsappUrl(phone: string, text: string): string {
  return `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}
