export type SubscriptionPlan = "TRIAL" | "STARTER" | "PROFESSIONAL" | "ENTERPRISE";
export type SubscriptionStatus = "TRIALING" | "ACTIVE" | "PAST_DUE" | "CANCELLED";

/** Mirrors server/src/lib/subscription.ts — the server decides, this displays. */
export interface SubscriptionState {
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  phase: "trial" | "active" | "ending_soon" | "grace" | "expired" | "cancelled";
  access: "full" | "read_only" | "locked";
  periodEnd: string | null;
  graceEndsAt: string | null;
  daysLeft: number | null;
}
