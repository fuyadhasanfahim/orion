import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import type { UpdateHotelSettingsInput } from "./settings.schema.js";

export interface HotelSettings {
    name: string;
    city: string;
    address: string;
    phone: string | null;
    email: string | null;
    vatRegistrationNo: string | null;
    // Percentages as decimal strings, e.g. "15.00".
    vatRate: string;
    serviceChargeRate: string;
    checkInTime: string;
    checkOutTime: string;
}

const SETTINGS_SELECT = {
    name: true,
    city: true,
    address: true,
    phone: true,
    email: true,
    vatRegistrationNo: true,
    vatRate: true,
    serviceChargeRate: true,
    checkInTime: true,
    checkOutTime: true,
} satisfies Prisma.OrganizationSelect;

function toSettings(
    org: Prisma.OrganizationGetPayload<{ select: typeof SETTINGS_SELECT }>,
): HotelSettings {
    return {
        ...org,
        vatRate: org.vatRate.toFixed(2),
        serviceChargeRate: org.serviceChargeRate.toFixed(2),
    };
}

export async function getHotelSettings(organizationId: string): Promise<HotelSettings> {
    const org = await prisma.organization.findUniqueOrThrow({
        where: { id: organizationId },
        select: SETTINGS_SELECT,
    });
    return toSettings(org);
}

// Rate changes apply to folios not yet invoiced; issued invoices keep the
// rates they snapshotted.
export async function updateHotelSettings(
    organizationId: string,
    input: UpdateHotelSettingsInput,
): Promise<HotelSettings> {
    const org = await prisma.organization.update({
        where: { id: organizationId },
        data: input,
        select: SETTINGS_SELECT,
    });
    return toSettings(org);
}
