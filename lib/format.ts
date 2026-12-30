import type { Locale } from "@/content/levels";

export function intlLocale(locale: Locale | string): string {
  return locale === "fa" || locale === "FA" ? "fa-IR" : "en-US";
}

export function formatNumber(value: number | null | undefined, locale: Locale | string, options?: Intl.NumberFormatOptions): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat(intlLocale(locale), options).format(value);
}

/** Formats dates with the Persian calendar for fa and Gregorian for en. Time zone is Tehran. */
export function formatDate(value: Date | string | null | undefined, locale: Locale | string, options: Intl.DateTimeFormatOptions = {}): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const isFa = locale === "fa" || locale === "FA";
  return new Intl.DateTimeFormat(isFa ? "fa-IR-u-ca-persian-nu-arabext" : "en-GB", {
    calendar: isFa ? "persian" : "gregory",
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: isFa ? "long" : "short",
    day: "numeric",
    ...options,
  }).format(date);
}

export function formatDateTime(value: Date | string | null | undefined, locale: Locale | string): string {
  return formatDate(value, locale, { hour: "2-digit", minute: "2-digit", hour12: false });
}

export function formatTime(value: Date | string | null | undefined, locale: Locale | string): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(intlLocale(locale), { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit", hour12: false }).format(date);
}

/** Money is stored as integer Rial. Toman is shown for readability. */
export function formatMoney(rial: number | null | undefined, locale: Locale | string): string {
  if (rial === null || rial === undefined) return locale === "fa" ? "اعلام توسط آموزشگاه" : "Announced by the academy";
  const toman = Math.round(rial / 10);
  const formatted = new Intl.NumberFormat(intlLocale(locale)).format(toman);
  return locale === "fa" ? `${formatted} تومان` : `${formatted} Toman`;
}

/** Raw toman integer for forms (stored value is Rial). */
export const rialToToman = (rial: number) => Math.round(rial / 10);
export const tomanToRial = (toman: number) => Math.round(toman * 10);

export function relativeTime(value: Date | string, locale: Locale | string): string {
  const date = value instanceof Date ? value : new Date(value);
  const diff = date.getTime() - Date.now();
  const minutes = Math.round(diff / 60000);
  const formatter = new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: "auto" });
  if (Math.abs(minutes) < 60) return formatter.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return formatter.format(hours, "hour");
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 30) return formatter.format(days, "day");
  return formatDate(date, locale);
}

export function toIsoDateInput(value: Date = new Date()): string {
  const offset = value.getTime() - value.getTimezoneOffset() * 60000;
  return new Date(offset).toISOString().slice(0, 10);
}

export function toDateTimeInput(value: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}T${pad(value.getHours())}:${pad(value.getMinutes())}`;
}

export function fullName(user: { firstName: string; lastName: string }) {
  return `${user.firstName} ${user.lastName}`.trim();
}

export function minutesToTime(minute: number): string {
  const h = Math.floor(minute / 60) % 24;
  const m = minute % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export const WEEKDAYS_FA = ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"];
export const WEEKDAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
