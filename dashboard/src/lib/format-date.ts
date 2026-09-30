import { formatInTimeZone } from "date-fns-tz";
import { MARKET_TIMEZONE } from "@/lib/onboarding-data/data";

/**
 * Renders a timestamp in Orion's business timezone, not the viewer's browser
 * timezone — the two are never mixed for Admin-facing date/time fields.
 * e.g. "September 20th, 2026 10:52 PM"
 */
export function formatDateTime(iso: string): string {
  return formatInTimeZone(new Date(iso), MARKET_TIMEZONE, "PPP p");
}

const CALENDAR_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/**
 * Renders a plain calendar date (YYYY-MM-DD, e.g. a reservation stay date)
 * as "21 Sep 2026" — pure string math, no `Date`/timezone conversion, so a
 * viewer's browser timezone can never shift it to the wrong day.
 */
export function formatCalendarDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return `${day} ${CALENDAR_MONTHS[month - 1]} ${year}`;
}

/**
 * Today's calendar date (YYYY-MM-DD) in Orion's business timezone — the same
 * "today" the server uses for check-in and maintenance-block rules, so the
 * UI never disagrees with it because of the viewer's browser timezone.
 */
export function todayBusinessDate(): string {
  return formatInTimeZone(new Date(), MARKET_TIMEZONE, "yyyy-MM-dd");
}
