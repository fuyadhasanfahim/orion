import { formatBDT } from "@orion/shared/format-currency";

export const RATE_PLANS_QUERY_KEY = ["rate-plans"] as const;

export type RatePlanKind = "SEASONAL" | "WEEKEND" | "CORPORATE";

export interface RatePlan {
  id: string;
  name: string;
  kind: RatePlanKind;
  roomTypeId: string | null;
  roomTypeName: string | null;
  startDate: string | null;
  endDate: string | null;
  weekdays: number[];
  adjustment: "PERCENT" | "FIXED";
  value: string;
  active: boolean;
}

export const KIND_LABEL: Record<RatePlanKind, string> = {
  SEASONAL: "Season",
  WEEKEND: "Weekend",
  CORPORATE: "Corporate",
};

export const KIND_HINT: Record<RatePlanKind, string> = {
  SEASONAL: "Applies by itself to nights inside its dates.",
  WEEKEND: "Applies by itself to the nights of the week you pick.",
  CORPORATE: "Only when picked on a booking (a company's agreed rate).",
};

// 0 = Sunday, matching the server. The Bangladesh weekend is Fri + Sat.
export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "+20%", "−15%" or "৳8,000/night". */
export function describeAdjustment(plan: Pick<RatePlan, "adjustment" | "value">): string {
  const n = Number(plan.value);
  if (plan.adjustment === "FIXED") return `${formatBDT(plan.value)}/night`;
  return `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}%`;
}
