import type { SubscriptionPlan } from "../generated/prisma/enums.js";

// What each Orion plan includes. Prices live in PlatformSetting (the Super
// Admin edits them); limits and features are product decisions and live here.
// Sized for Bangladeshi hotels: Starter fits a guesthouse or small hotel,
// Professional a typical city/resort hotel, Enterprise chains and big resorts.
// TRIAL shows the Professional experience so owners see what they'd buy.

export type PlanFeature = "ratePlans" | "cityLedger";

export interface PlanLimits {
    label: string;
    // null = unlimited
    maxRooms: number | null;
    // Staff besides the owner, counting pending invitations.
    maxStaff: number | null;
    features: readonly PlanFeature[];
    highlights: readonly string[];
}

export const PLAN_LIMITS: Record<SubscriptionPlan, PlanLimits> = {
    TRIAL: {
        label: "Free trial",
        maxRooms: 30,
        maxStaff: 10,
        features: ["ratePlans", "cityLedger"],
        highlights: ["Everything in Professional", "Up to 30 rooms and 10 staff while you try it"],
    },
    STARTER: {
        label: "Starter",
        maxRooms: 15,
        maxStaff: 5,
        features: [],
        highlights: [
            "Up to 15 rooms, 5 staff",
            "Front desk, housekeeping, billing and VAT invoices",
            "Reports and shift close",
        ],
    },
    PROFESSIONAL: {
        label: "Professional",
        maxRooms: 60,
        maxStaff: 25,
        features: ["ratePlans", "cityLedger"],
        highlights: [
            "Up to 60 rooms, 25 staff",
            "Seasonal, weekend and corporate rate plans",
            "Company accounts (city ledger)",
        ],
    },
    ENTERPRISE: {
        label: "Enterprise",
        maxRooms: null,
        maxStaff: null,
        features: ["ratePlans", "cityLedger"],
        highlights: ["Unlimited rooms and staff", "Everything in Professional", "Priority support"],
    },
};

export const PAID_PLANS = ["STARTER", "PROFESSIONAL", "ENTERPRISE"] as const satisfies readonly SubscriptionPlan[];
export type PaidPlan = (typeof PAID_PLANS)[number];

export const FEATURE_LABEL: Record<PlanFeature, string> = {
    ratePlans: "Rate plans",
    cityLedger: "Company accounts",
};

export function planHasFeature(plan: SubscriptionPlan, feature: PlanFeature): boolean {
    return PLAN_LIMITS[plan].features.includes(feature);
}

/** Null when `current + adding` fits the plan, else the limit that's hit. */
export function exceedsLimit(limit: number | null, current: number, adding = 1): number | null {
    return limit !== null && current + adding > limit ? limit : null;
}

// Paying a year up front earns two free months: 12 months are billed as 10.
export function billedMonths(months: number): number {
    return months >= 12 ? months - 2 * Math.floor(months / 12) : months;
}

export function planPrice(
    plan: PaidPlan,
    prices: { starterPrice: { toString(): string }; professionalPrice: { toString(): string }; enterprisePrice: { toString(): string } },
): number {
    const price =
        plan === "STARTER" ? prices.starterPrice : plan === "PROFESSIONAL" ? prices.professionalPrice : prices.enterprisePrice;
    return Number(price.toString());
}

/** What a hotel owes for `months` of `plan` at the given monthly price. */
export function amountDue(monthlyPrice: number, months: number): number {
    return Math.round(monthlyPrice * billedMonths(months) * 100) / 100;
}
