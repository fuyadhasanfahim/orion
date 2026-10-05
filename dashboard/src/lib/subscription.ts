import type { SubscriptionPlan, SubscriptionState } from "@/lib/tenant/context";

export const PLAN_LABEL: Record<SubscriptionPlan, string> = {
  TRIAL: "Free trial",
  STARTER: "Starter",
  PROFESSIONAL: "Professional",
  ENTERPRISE: "Enterprise",
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function formatDay(iso: string | null): string {
  return iso
    ? new Date(iso).toLocaleDateString("en-GB", { timeZone: "Asia/Dhaka", day: "numeric", month: "short", year: "numeric" })
    : "—";
}

/** The one-line banner for this state, or null when there's nothing to say. */
export function subscriptionNotice(
  s: SubscriptionState,
): { tone: "info" | "warning" | "destructive"; title: string; detail: string } | null {
  const trial = s.status === "TRIALING" || s.plan === "TRIAL";
  const what = trial ? "Your free trial" : "Your Orion subscription";
  switch (s.phase) {
    case "ending_soon":
      return {
        tone: "warning",
        title: `${what} ends in ${plural(Math.max(s.daysLeft ?? 0, 0), "day")} (${formatDay(s.periodEnd)}).`,
        detail: "Pay by bKash from the Subscription page to keep going without a break.",
      };
    case "grace":
      return {
        tone: "destructive",
        title: `${what} has ended.`,
        detail: `Everything keeps working until ${formatDay(s.graceEndsAt)}, then Orion becomes read-only. Renew now.`,
      };
    case "expired":
      return {
        tone: "destructive",
        title: "Orion is read-only for your hotel.",
        detail: "You can see everything but can't take bookings or payments until the subscription is renewed.",
      };
    case "cancelled":
      return {
        tone: "destructive",
        title: "This hotel's Orion subscription is cancelled.",
        detail: "Renew it to get access back.",
      };
    default:
      return null;
  }
}
