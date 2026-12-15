import type { SubscriptionPlan, SubscriptionStatus } from "../generated/prisma/enums.js";

// One place that turns a hotel's stored subscription into "what may it do
// right now". Used by the tenant gate (requireTenantContext), the dashboard
// banner, the notification bell, the reminder job and the Super Admin views.
//
//   paid/trial period ─► ending soon (last `reminderDays`) ─► period end
//   ─► grace (`graceDays`, still full access, loud warnings)
//   ─► read-only (view and export, no new bookings/payments)
//   CANCELLED (set by the Super Admin) ─► locked: only the subscription page.

const DAY_MS = 86_400_000;

export type SubscriptionAccess = "full" | "read_only" | "locked";
export type SubscriptionPhase = "trial" | "active" | "ending_soon" | "grace" | "expired" | "cancelled";

export interface SubscriptionState {
    plan: SubscriptionPlan;
    status: SubscriptionStatus;
    phase: SubscriptionPhase;
    access: SubscriptionAccess;
    periodEnd: string | null;
    graceEndsAt: string | null;
    // Whole days until the period ends; negative once it has.
    daysLeft: number | null;
}

export interface SubscriptionRules {
    graceDays: number;
    reminderDays: number;
}

/** A lapsed paid/trial period reads as PAST_DUE; cancelled stays cancelled. */
export function effectiveStatus(
    status: SubscriptionStatus,
    currentPeriodEnd: Date | null,
    now: Date = new Date(),
): SubscriptionStatus {
    if (status === "CANCELLED") return status;
    if (currentPeriodEnd && currentPeriodEnd < now) return "PAST_DUE";
    return status;
}

export function subscriptionState(
    org: { plan: SubscriptionPlan; subscriptionStatus: SubscriptionStatus; currentPeriodEnd: Date | null },
    rules: SubscriptionRules,
    now: Date = new Date(),
): SubscriptionState {
    const end = org.currentPeriodEnd;
    const graceEnd = end ? new Date(end.getTime() + rules.graceDays * DAY_MS) : null;
    const base = {
        plan: org.plan,
        status: effectiveStatus(org.subscriptionStatus, end, now),
        periodEnd: end?.toISOString() ?? null,
        graceEndsAt: graceEnd?.toISOString() ?? null,
        daysLeft: end ? Math.ceil((end.getTime() - now.getTime()) / DAY_MS) : null,
    };

    if (org.subscriptionStatus === "CANCELLED") return { ...base, phase: "cancelled", access: "locked" };
    if (!end || !graceEnd) {
        return { ...base, phase: org.subscriptionStatus === "TRIALING" ? "trial" : "active", access: "full" };
    }
    if (now <= end) {
        const phase =
            base.daysLeft !== null && base.daysLeft <= rules.reminderDays
                ? "ending_soon"
                : org.subscriptionStatus === "TRIALING"
                  ? "trial"
                  : "active";
        return { ...base, phase, access: "full" };
    }
    if (now <= graceEnd) return { ...base, phase: "grace", access: "full" };
    return { ...base, phase: "expired", access: "read_only" };
}

/** Whether a request with this HTTP method is allowed at this access level. */
export function allowsRequest(access: SubscriptionAccess, method: string): boolean {
    if (access === "full") return true;
    if (access === "locked") return false;
    return method === "GET" || method === "HEAD" || method === "OPTIONS";
}
