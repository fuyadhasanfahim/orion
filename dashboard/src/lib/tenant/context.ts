import { cache } from "react";
import { serverApiUrl } from "@/lib/api/server-url";
import { cookies } from "next/headers";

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

export interface TenantContext {
  user: { id: string; name: string; email: string };
  organization: {
    id: string;
    name: string;
    slug: string;
    country: string;
    currency: string;
    timezone: string;
    city: string;
    address: string;
  };
  // `permissions`: effective permission keys from the server
  // (server/src/lib/permissions.ts) — what every show/hide check uses.
  access:
    | { mode: "TENANT"; role: string; permissions: string[] }
    | { mode: "PLATFORM_VIEW"; role: "SUPER_ADMIN"; permissions: string[] };
  /** Every hotel this user works at (switcher); empty in platform view. */
  hotels: { id: string; name: string; role: string }[];
  subscription: SubscriptionState;
  /** False until the owner finishes (or skips) the setup wizard. */
  onboarded: boolean;
  platform: { announcement: string | null; supportPhone: string | null; supportEmail: string | null };
}

// Cached per request (React `cache`) so layout + page can both call this
// without doubling the network round trip to the Express backend. Mirrors
// `getServerSession` in @/lib/auth/session — same cookie-forwarding pattern.
// Returns null whenever the user has no organization membership (403) or
// isn't authenticated — never fabricates a fallback organization.
export const getTenantContext = cache(async (): Promise<TenantContext | null> => {
  const apiUrl = serverApiUrl();
  if (!apiUrl) return null;

  const cookieStore = await cookies();

  try {
    const res = await fetch(`${apiUrl}/api/tenant/context`, {
      headers: { cookie: cookieStore.toString() },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data: unknown = await res.json();
    if (!data || typeof data !== "object" || !("organization" in data)) return null;
    return data as TenantContext;
  } catch {
    return null;
  }
});
