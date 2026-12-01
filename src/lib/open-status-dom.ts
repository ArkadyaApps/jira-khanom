// Fills the elements that describe today:
//   [data-open-status]  JSON of [label, detail] per state; "{hours}" is replaced
//   [data-day]          weekday rows; today's row gets aria-current="date"
import { siteConfig } from "@/config/site";
import { getOpenStatus, type OpenState } from "@/lib/open-status";

type StatusTexts = Record<OpenState, [label: string, detail: string]>;

function render(): void {
  const { day, state } = getOpenStatus(siteConfig.hours, siteConfig.timezone, new Date());
  const slot = siteConfig.hours[day];
  const hours = slot ? `${slot.open} – ${slot.close}` : "";

  document.querySelectorAll<HTMLElement>("[data-open-status]").forEach((el) => {
    const texts = JSON.parse(el.dataset.openStatus ?? "{}") as StatusTexts;
    const [label, detail] = texts[state];
    const labelEl = el.querySelector("[data-status-label]");
    const detailEl = el.querySelector("[data-status-detail]");
    if (labelEl) labelEl.textContent = label;
    if (detailEl) detailEl.textContent = detail.replace("{hours}", hours);
    el.dataset.state = state;
    el.classList.remove("invisible");
  });

  document.querySelectorAll<HTMLElement>("[data-day]").forEach((row) => {
    if (row.dataset.day === day) row.setAttribute("aria-current", "date");
    else row.removeAttribute("aria-current");
  });
}

export function initOpenStatus(): void {
  if (!document.querySelector("[data-open-status], [data-day]")) return;
  render();
  // Keeps a tab left open correct across opening, closing and midnight.
  setInterval(render, 30_000);
}
