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
