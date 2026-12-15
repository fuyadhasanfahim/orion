import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../core/errors.js";
import { getPlatformSettings } from "../../lib/platform-settings.js";
import { PLAN_LIMITS, exceedsLimit } from "../../lib/plans.js";
import { normalizeBangladeshPhone } from "../../lib/phone.js";
import { slugify } from "../platform/platform.service.js";
import type { CreateHotelInput, QuickRoomsInput } from "./onboarding.schema.js";

// Self-serve setup for someone who signed up on their own (no Super Admin
// invitation): create the hotel on a free trial, add rooms in one go, finish.
// Invited owners create their hotel through /api/platform/organizations and
// then continue with the same rooms/complete steps.

export async function createSelfServeHotel(userId: string, platformRole: string, input: CreateHotelInput) {
    if (platformRole === "SUPER_ADMIN") throw new AppError(403, "Super Admin accounts can't own a hotel");
    const settings = await getPlatformSettings();
    if (!settings.allowSelfSignup) {
        throw new AppError(403, "New hotels are by invitation only right now. Contact Orion to get started.", true, "SELF_SIGNUP_CLOSED");
    }
    // One free trial per person: an owner adds more hotels through Orion.
    const owned = await prisma.organizationMembership.count({ where: { userId, role: "OWNER" } });
    if (owned > 0) throw new AppError(409, "You already own a hotel on Orion. Contact Orion support to add another one.");

    const organization = await prisma.organization.create({
        data: {
            name: input.name,
            slug: slugify(input.name),
            city: input.city,
            address: input.address,
            phone: normalizeBangladeshPhone(input.phone),
            plan: "TRIAL",
            subscriptionStatus: "TRIALING",
            currentPeriodEnd: new Date(Date.now() + settings.trialDays * 86_400_000),
            memberships: { create: { userId, role: "OWNER" } },
        },
    });
    return { organizationId: organization.id, trialEndsAt: organization.currentPeriodEnd?.toISOString() ?? null };
}

export async function addQuickRooms(organizationId: string, plan: keyof typeof PLAN_LIMITS, input: QuickRoomsInput) {
    const adding = input.roomTypes.reduce((sum, t) => sum + t.roomCount, 0);
    const existing = await prisma.room.count({ where: { organizationId } });
    const limit = exceedsLimit(PLAN_LIMITS[plan].maxRooms, existing, adding);
    if (limit !== null) {
        throw new AppError(
            403,
            `Your plan allows up to ${limit} rooms (you'd have ${existing + adding}). Add fewer now, or upgrade from the Subscription page.`,
            true,
            "PLAN_LIMIT_REACHED",
        );
    }

    const numbers = input.roomTypes.flatMap((t) =>
        Array.from({ length: t.roomCount }, (_, i) => String(t.firstRoomNumber + i)),
    );
    const clash = numbers.find((n, i) => numbers.indexOf(n) !== i);
    if (clash) throw new AppError(422, `Room ${clash} appears twice — give each room type its own number range.`);

    try {
        await prisma.$transaction(async (tx) => {
            for (const t of input.roomTypes) {
                const type = await tx.roomType.create({
                    data: { organizationId, name: t.name, capacity: t.capacity, basePrice: t.basePrice },
                });
                await tx.room.createMany({
                    data: Array.from({ length: t.roomCount }, (_, i) => {
                        const number = t.firstRoomNumber + i;
                        return {
                            organizationId,
                            roomTypeId: type.id,
                            roomNumber: String(number),
                            // 101 → floor 1, 1205 → floor 12; small numbers are ground floor.
                            floor: number >= 100 ? Math.floor(number / 100) : 0,
                        };
                    }),
                });
            }
        });
    } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
            throw new AppError(409, "A room type with that name or a room with one of those numbers already exists.");
        }
        throw err;
    }
    return { roomTypes: input.roomTypes.length, rooms: adding };
}

export async function completeOnboarding(organizationId: string) {
    await prisma.organization.updateMany({
        where: { id: organizationId, onboardedAt: null },
        data: { onboardedAt: new Date() },
    });
}
