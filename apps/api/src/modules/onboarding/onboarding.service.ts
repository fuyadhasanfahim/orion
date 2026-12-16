import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../core/errors.js";
import { getPlatformSettings } from "../../lib/platform-settings.js";
import { PLAN_LIMITS, exceedsLimit } from "../../lib/plans.js";
import { normalizeBangladeshPhone } from "../../lib/phone.js";
import { slugify } from "../platform/platform.service.js";
import type { CreateHotelInput, QuickRoomsInput } from "./onboarding.schema.js";
import { linkEmployeeAccount } from "../employees/employee.service.js";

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

    const organization = await prisma.$transaction(async (tx) => {
        const created = await tx.organization.create({
            data: {
                name: input.name,
                slug: slugify(input.name),
                city: input.city,
                address: input.address,
                phone: normalizeBangladeshPhone(input.phone),
                plan: "TRIAL",
                subscriptionStatus: "TRIALING",
                currentPeriodEnd: new Date(Date.now() + settings.trialDays * 86_400_000),
            },
        });
        const owner = await tx.organizationMembership.create({
            data: { organizationId: created.id, userId, role: "OWNER" },
            include: { user: { select: { name: true, email: true } } },
        });
        await linkEmployeeAccount(tx, owner, owner.user);
        return created;
    });
    return { organizationId: organization.id, trialEndsAt: organization.currentPeriodEnd?.toISOString() ?? null };
}

export async function addQuickRooms(organizationId: string, plan: keyof typeof PLAN_LIMITS, input: QuickRoomsInput) {
    const types = input.roomTypes.map((type) => {
        if ("rooms" in type) return type;
        const { roomCount, firstRoomNumber, ...metadata } = type;
        const rooms = Array.from({ length: roomCount }, (_, index) => {
            const number = firstRoomNumber + index;
            return { roomNumber: String(number), floor: Math.floor(number / 100) };
        });
        return { ...metadata, rooms };
    });
    const adding = types.reduce((sum, type) => sum + type.rooms.length, 0);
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

    const labels = new Set<string>();
    for (const { roomNumber } of types.flatMap((type) => type.rooms)) {
        if (labels.has(roomNumber)) throw new AppError(422, `Room ${roomNumber} appears twice. Use a unique label for each room.`);
        labels.add(roomNumber);
    }

    try {
        await prisma.$transaction(async (tx) => {
            for (const t of types) {
                const type = await tx.roomType.create({
                    data: { organizationId, name: t.name, capacity: t.capacity, basePrice: t.basePrice },
                });
                await tx.room.createMany({
                    data: t.rooms.map((room) => ({ ...room, organizationId, roomTypeId: type.id })),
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
