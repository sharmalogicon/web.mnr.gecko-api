/** Formatters for API values. Times show in the depot's zone; money in its own currency. */

const parts = (iso: string, timeZone: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone, ...options }).format(new Date(iso));
const DAY: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short", year: "numeric" };
const CLOCK: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit", hourCycle: "h23" };
const valid = (iso: string | null | undefined): iso is string => !!iso && !Number.isNaN(Date.parse(iso));

/** A date-only value (`2026-12-01`) is a calendar day: no zone moves it. */
export function formatDate(value: string | null | undefined, timeZone: string): string {
  if (!valid(value)) return "—";
  return parts(value, /^\d{4}-\d{2}-\d{2}$/.test(value) ? "UTC" : timeZone, DAY);
}

export function formatTime(value: string | null | undefined, timeZone: string): string {
  return valid(value) ? parts(value, timeZone, CLOCK) : "—";
}

export function formatDateTime(value: string | null | undefined, timeZone: string): string {
  return valid(value) ? `${formatDate(value, timeZone)} ${formatTime(value, timeZone)}` : "—";
}

/** `1,234.50 THB`: the code comes from the record, never assumed. */
export function formatMoney(amount: number | null | undefined, currencyCode: string | null | undefined): string {
  if (amount === null || amount === undefined) return "—";
  const code = currencyCode?.trim().toUpperCase() ?? "";
  let digits = 2;
  if (/^[A-Z]{3}$/.test(code))
    digits = new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions().maximumFractionDigits ?? 2;
  const text = amount.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return code ? `${text} ${code}` : text;
}

/** Container number as searched: upper case, no spaces or dashes. No format or check-digit rule (decision 15). */
export const normalizeContainerNo = (value: string) => value.toUpperCase().replace(/[\s-]/g, "");
