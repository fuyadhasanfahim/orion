import { prisma } from "../../lib/prisma.js";
import { clearPlatformSettingsCache, getPlatformSettings } from "../../lib/platform-settings.js";
import { PLAN_LIMITS, PAID_PLANS } from "../../lib/plans.js";
import type { UpdatePlatformSettingsInput } from "./platform.schema.js";

function toView(s: Awaited<ReturnType<typeof getPlatformSettings>>) {
    return {
        trialDays: s.trialDays,
        graceDays: s.graceDays,
        reminderDays: s.reminderDays,
        starterPrice: s.starterPrice.toFixed(2),
        professionalPrice: s.professionalPrice.toFixed(2),
        enterprisePrice: s.enterprisePrice.toFixed(2),
        bkashNumber: s.bkashNumber,
        bkashAccountType: s.bkashAccountType,
        paymentInstructions: s.paymentInstructions,
        supportPhone: s.supportPhone,
        supportEmail: s.supportEmail,
        announcement: s.announcement,
        allowSelfSignup: s.allowSelfSignup,
        updatedAt: s.updatedAt.toISOString(),
        // Read-only reference for the settings page.
        plans: PAID_PLANS.map((plan) => ({ plan, ...PLAN_LIMITS[plan] })),
    };
}

export async function readPlatformSettings() {
    return toView(await getPlatformSettings());
}

export async function updatePlatformSettings(adminId: string, input: UpdatePlatformSettingsInput) {
    const { bkashNumber, ...rest } = input;
    const saved = await prisma.platformSetting.upsert({
        where: { id: 1 },
        create: {},
        update: {
            ...rest,
            // Stored in the local 01XXXXXXXXX form hotels type into bKash.
            ...(bkashNumber !== undefined ? { bkashNumber: bkashNumber ? bkashNumber.slice(-11) : null } : {}),
            updatedById: adminId,
        },
    });
    clearPlatformSettingsCache();
    return toView(saved);
}
