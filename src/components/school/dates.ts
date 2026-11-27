/**
 * Date helpers for the education module. The center works in Asia/Almaty (UTC+5, no DST),
 * so "today", month boundaries and form values are all computed in that zone.
 */
const TZ = "Asia/Almaty";
const OFFSET = "+05:00";

/** "YYYY-MM-DD" for the given instant in Almaty. */
export function almatyDate(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** "YYYY-MM-DDTHH:mm" for <input type="datetime-local">, in Almaty. */
export function almatyDateTimeInput(d: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

/** Converts a datetime-local value (interpreted in Almaty) to an ISO string with offset. */
export function almatyInputToIso(value: string): string {
  return `${value.length === 16 ? `${value}:00` : value}${OFFSET}`;
}

/** Start of a calendar day in Almaty as ISO. */
export function dayStartIso(date: string): string {
  return `${date}T00:00:00${OFFSET}`;
}

/** End of a calendar day in Almaty as ISO. */
export function dayEndIso(date: string): string {
  return `${date}T23:59:59.999${OFFSET}`;
}

/** First day of the month containing `date` (YYYY-MM-DD), shifted by `monthsBack` months. */
export function monthStart(date: string, monthsBack = 0): string {
  const [y, m] = date.split("-").map(Number);
  const idx = y * 12 + (m - 1) - monthsBack;
  const year = Math.floor(idx / 12);
  const month = (idx % 12) + 1;
  return `${year}-${String(month).padStart(2, "0")}-01`;
}

export const isIsoDate = (s: string | undefined | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
