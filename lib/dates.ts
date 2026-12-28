import { format } from "date-fns";

/*
 * Subscription dates are calendar dates ("YYYY-MM-DD") in Asia/Colombo.
 * They are displayed as-is, never shifted through a timezone.
 */

const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** "2026-11-19" → local Date at midnight of that calendar day (no TZ shift). */
export const calendarDateToDate = (value: string): Date | null => {
  const match = CALENDAR_DATE.exec(value);
  if (!match) return null;
  const [, y, m, d] = match;
  return new Date(Number(y), Number(m) - 1, Number(d));
};

/** True for a real calendar date like "2026-02-28" (not "2026-02-30"). */
export const isValidCalendarDate = (value: string): boolean => {
  const date = calendarDateToDate(value);
  return date !== null && dateToCalendarDate(date) === value;
};

/** Local Date → "YYYY-MM-DD" using its calendar fields. */
export const dateToCalendarDate = (date: Date): string =>
  format(date, "yyyy-MM-dd");

/** "2026-11-19" → "19 Nov 2026". Falls back to the raw value. */
export const formatCalendarDate = (value: string | null | undefined) => {
  if (!value) return "—";
  const date = calendarDateToDate(value);
  return date ? format(date, "dd MMM yyyy") : value;
};

/** "2026-11-19" → "2026-11-18". */
export const dayBefore = (value: string): string => {
  const date = calendarDateToDate(value);
  if (!date) return value;
  date.setDate(date.getDate() - 1);
  return dateToCalendarDate(date);
};

/** Today's calendar date in Asia/Colombo, "YYYY-MM-DD". */
export const todayInColombo = (): string =>
  // en-CA formats as YYYY-MM-DD.
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

/** The current time in Asia/Colombo, "HH:mm" (24-hour). */
export const timeNowInColombo = (): string =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Colombo",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date());

/** Local Date → value for <input type="datetime-local"> ("yyyy-MM-ddTHH:mm"). */
export const toDateTimeLocal = (date: Date): string =>
  format(date, "yyyy-MM-dd'T'HH:mm");

/** ISO date-time → local "dd MMM yyyy, HH:mm". */
export const formatDateTime = (iso: string | null | undefined) =>
  iso ? format(new Date(iso), "dd MMM yyyy, HH:mm") : "—";

/** ISO date-time → local "dd MMM yyyy". */
export const formatDate = (iso: string | null | undefined) =>
  iso ? format(new Date(iso), "dd MMM yyyy") : "—";

/** Days in an inclusive calendar range (NaN when a date is invalid). */
export const rangeDays = (from: string, to: string): number => {
  const a = calendarDateToDate(from);
  const b = calendarDateToDate(to);
  if (!a || !b) return Number.NaN;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1;
};

/** Null when the range is usable (both dates, in order, at most `maxDays`). */
export const dateRangeIssue = (from: string, to: string, maxDays: number): string | null => {
  const days = rangeDays(from, to);
  if (Number.isNaN(days)) return "Enter both dates";
  if (days < 1) return "The end must be on or after the start";
  if (days > maxDays) return `Choose at most ${maxDays} days`;
  return null;
};
