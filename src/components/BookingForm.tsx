import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { siteConfig } from "@/config/site";
import {
  availableSlots,
  bookingMessage,
  firstBookableDate,
  preferredSlot,
  restaurantNow,
  whatsappUrl,
  type LocalNow,
} from "@/lib/booking";
import { BookingSchema, type BookingInput } from "@/lib/validations/booking";
import { useTranslations, type Locale } from "@/i18n/utils";

interface Props {
  locale: Locale;
}

const PARTY_OPTIONS = Array.from({ length: 12 }, (_, i) => i + 1);

const currentTime = (): LocalNow => restaurantNow(siteConfig.timezone, new Date());

export default function BookingForm({ locale }: Props) {
  const t = useTranslations(locale);
  // Set in the browser only: the page is prerendered, so a date computed during
  // the build would be frozen on the build day.
  const [now, setNow] = useState<LocalNow | null>(null);
  const [sentUrl, setSentUrl] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<BookingInput>({
    resolver: zodResolver(BookingSchema),
    defaultValues: { name: "", partySize: 2, date: "", time: "", notes: "" },
  });

  const date = watch("date");
  const slots = now && date ? availableSlots(date, siteConfig.hours, now) : [];

  useEffect(() => {
    const today = currentTime();
    setNow(today);
    setValue("date", firstBookableDate(siteConfig.hours, today));
  }, [setValue]);

  // Runs after the time options are on screen, and keeps the guest's choice
  // when the new day still offers it.
  useEffect(() => {
    if (slots.length === 0) return;
    const chosen = getValues("time");
    setValue("time", slots.includes(chosen) ? chosen : preferredSlot(slots));
  }, [date, now, getValues, setValue]);

  function onSubmit(booking: BookingInput): void {
    const url = whatsappUrl(siteConfig.contact.whatsapp, bookingMessage(siteConfig.name, booking));
    setSentUrl(url);
    // Same tab: a new window opened after validation can be blocked.
    window.location.assign(url);
  }

  return (
    <>
      {sentUrl && (
        <div className="panel p-10 text-center" role="status">
          <p className="display italic text-3xl text-[var(--color-gold-soft)] mb-4">
            {t("booking.successTitle")}
          </p>
          <p className="text-[var(--color-fg-muted)]">{t("booking.successBody")}</p>
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <a className="btn-primary" href={sentUrl} data-testid="whatsapp-again">
              {t("booking.openAgain")}
            </a>
            <button type="button" className="btn-ghost" onClick={() => setSentUrl(null)}>
              {t("booking.edit")}
            </button>
          </div>
        </div>
      )}

      {/* Stays mounted so "change details" returns to what was typed. */}
      <form
        onSubmit={handleSubmit(onSubmit, () => setNow(currentTime()))}
        className={sentUrl ? "hidden" : "panel p-8 md:p-10 space-y-6"}
        noValidate
      >
        <div>
          <label className="field-label" htmlFor="name">
            {t("booking.name")}
          </label>
          <input id="name" className="field-input" autoComplete="name" {...register("name")} />
          {errors.name && <span className="field-error">{t(errors.name.message ?? "")}</span>}
        </div>

        {/* The date has its own row: a third of the panel cuts the year off. */}
        <div className="grid grid-cols-2 gap-6">
          <div className="col-span-2">
            <label className="field-label" htmlFor="date">
              {t("booking.date")}
            </label>
            <input
              id="date"
              type="date"
              min={now?.date}
              className="field-input"
              {...register("date")}
            />
            {errors.date && <span className="field-error">{t(errors.date.message ?? "")}</span>}
          </div>
          <div>
            <label className="field-label" htmlFor="partySize">
              {t("booking.partySize")}
            </label>
            <select
              id="partySize"
              className="field-input"
              {...register("partySize", { valueAsNumber: true })}
            >
              {PARTY_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            {errors.partySize && (
              <span className="field-error">{t(errors.partySize.message ?? "")}</span>
            )}
          </div>
          <div>
            <label className="field-label" htmlFor="time">
              {t("booking.time")}
            </label>
            <select id="time" className="field-input" {...register("time")}>
              {slots.map((slot) => (
                <option key={slot} value={slot}>
                  {slot}
                </option>
              ))}
            </select>
            {errors.time && <span className="field-error">{t(errors.time.message ?? "")}</span>}
          </div>
        </div>

        <div>
          <label className="field-label" htmlFor="notes">
            {t("booking.notes")}
          </label>
          <textarea id="notes" rows={3} className="field-input resize-none" {...register("notes")} />
          {errors.notes && <span className="field-error">{t(errors.notes.message ?? "")}</span>}
        </div>

        <div className="pt-2 flex justify-center">
          <button type="submit" disabled={!now} className="btn-primary">
            {t("booking.submit")}
          </button>
        </div>
      </form>
    </>
  );
}
