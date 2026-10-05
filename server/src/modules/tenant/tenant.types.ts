import type { TenantRole } from "../../generated/prisma/enums.js";
import type { Permission } from "../../lib/permissions.js";
import type { SubscriptionState } from "../../lib/subscription.js";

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
    // `permissions` are the effective permission keys (lib/permissions.ts) —
    // what every requirePermission gate and the UI's show/hide checks use.
    access:
        | { mode: "TENANT"; role: TenantRole; permissions: Permission[] }
        | { mode: "PLATFORM_VIEW"; role: "SUPER_ADMIN"; permissions: Permission[] };
    // Every hotel this user works at (for the switcher); empty in platform view.
    hotels: { id: string; name: string; role: TenantRole }[];
    subscription: SubscriptionState;
    // False until the owner finishes (or skips) the setup wizard.
    onboarded: boolean;
    // Platform-wide notices and who to call (Super Admin → Settings).
    platform: { announcement: string | null; supportPhone: string | null; supportEmail: string | null };
}
