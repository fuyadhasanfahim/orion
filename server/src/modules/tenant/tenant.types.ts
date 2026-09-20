import type { TenantRole } from "../../generated/prisma/enums.js";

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
    access: { mode: "TENANT"; role: TenantRole } | { mode: "PLATFORM_VIEW"; role: "SUPER_ADMIN" };
}
