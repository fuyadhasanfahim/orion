import { Prisma } from "../../generated/prisma/client.js";
import type { RoomStatus } from "../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../core/errors.js";
import type { CreateRoomInput, UpdateRoomInput } from "./room.schema.js";
import type { RoomListItem } from "./room.types.js";

// Housekeeping status transitions this foundation allows — see schema.prisma
// for why OCCUPIED is deliberately not a Room status. Kept small and
// explicit rather than derived, so a future Housekeeping module can extend
// it deliberately instead of inheriting implicit behavior.
const ROOM_STATUS_TRANSITIONS: Record<RoomStatus, ReadonlySet<RoomStatus>> = {
    CLEAN: new Set(["DIRTY", "OUT_OF_SERVICE", "INSPECTED"]),
    DIRTY: new Set(["CLEANING", "OUT_OF_SERVICE"]),
    CLEANING: new Set(["CLEAN", "DIRTY", "OUT_OF_SERVICE", "INSPECTED"]),
    INSPECTED: new Set(["CLEAN", "DIRTY", "OUT_OF_SERVICE"]),
    OUT_OF_SERVICE: new Set(["CLEAN", "DIRTY"]),
};

const WITH_ROOM_TYPE = {
    roomType: { select: { id: true, name: true, capacity: true, basePrice: true } },
};

type RoomWithType = Prisma.RoomGetPayload<{ include: typeof WITH_ROOM_TYPE }>;

function toListItem(room: RoomWithType): RoomListItem {
    return {
        id: room.id,
        roomNumber: room.roomNumber,
        floor: room.floor,
        roomTypeId: room.roomTypeId,
        status: room.status,
        roomType: {
            id: room.roomType.id,
            name: room.roomType.name,
            capacity: room.roomType.capacity,
            basePrice: room.roomType.basePrice.toString(),
        },
        createdAt: room.createdAt.toISOString(),
        updatedAt: room.updatedAt.toISOString(),
    };
}

function toFriendlyError(err: unknown, roomNumber: string): unknown {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        return new AppError(409, `Room "${roomNumber}" already exists.`);
    }
    return err;
}

export async function listRooms(organizationId: string): Promise<RoomListItem[]> {
    const rooms = await prisma.room.findMany({
        where: { organizationId },
        include: WITH_ROOM_TYPE,
        orderBy: [{ floor: "asc" }, { roomNumber: "asc" }],
        take: 1000,
    });
    return rooms.map(toListItem);
}

async function findOwnedRoom(organizationId: string, id: string): Promise<RoomWithType> {
    const room = await prisma.room.findFirst({
        where: { id, organizationId },
        include: WITH_ROOM_TYPE,
    });
    if (!room) throw new AppError(404, "Room not found");
    return room;
}

export async function getRoom(organizationId: string, id: string): Promise<RoomListItem> {
    return toListItem(await findOwnedRoom(organizationId, id));
}

// The one place a Room's roomTypeId is trusted from — cross-tenant
// assignment (Hotel A room -> Hotel B room type) fails the same way a
// nonexistent id would, never leaking that the other tenant's row exists.
async function assertRoomTypeInOrganization(
    organizationId: string,
    roomTypeId: string,
): Promise<void> {
    const roomType = await prisma.roomType.findFirst({
        where: { id: roomTypeId, organizationId },
        select: { id: true },
    });
    if (!roomType) throw new AppError(404, "Room type not found");
}

export async function createRoom(
    organizationId: string,
    input: CreateRoomInput,
): Promise<RoomListItem> {
    await assertRoomTypeInOrganization(organizationId, input.roomTypeId);

    try {
        const room = await prisma.room.create({
            data: {
                organizationId,
                roomTypeId: input.roomTypeId,
                roomNumber: input.roomNumber,
                floor: input.floor,
            },
            include: WITH_ROOM_TYPE,
        });
        return toListItem(room);
    } catch (err) {
        throw toFriendlyError(err, input.roomNumber);
    }
}

export async function updateRoom(
    organizationId: string,
    id: string,
    input: UpdateRoomInput,
): Promise<RoomListItem> {
    const existing = await findOwnedRoom(organizationId, id);

    if (input.roomTypeId !== undefined) {
        await assertRoomTypeInOrganization(organizationId, input.roomTypeId);
    }

    const data: Prisma.RoomUpdateInput = {};
    if (input.roomTypeId !== undefined) data.roomType = { connect: { id: input.roomTypeId } };
    if (input.roomNumber !== undefined) data.roomNumber = input.roomNumber;
    if (input.floor !== undefined) data.floor = input.floor;

    try {
        const room = await prisma.room.update({ where: { id }, data, include: WITH_ROOM_TYPE });
        return toListItem(room);
    } catch (err) {
        throw toFriendlyError(err, input.roomNumber ?? existing.roomNumber);
    }
}

export async function updateRoomStatus(
    organizationId: string,
    id: string,
    status: RoomStatus,
): Promise<RoomListItem> {
    return prisma.$transaction(async (tx) => {
        // Same room-row lock reservation check-in/out takes, so a status
        // change can't interleave with a check-in reading this room's status.
        await tx.$queryRaw`SELECT id FROM room WHERE id = ${id} AND "organizationId" = ${organizationId} FOR UPDATE`;

        const existing = await tx.room.findFirst({ where: { id, organizationId } });
        if (!existing) throw new AppError(404, "Room not found");

        if (!ROOM_STATUS_TRANSITIONS[existing.status].has(status)) {
            throw new AppError(
                409,
                `Room status cannot transition from ${existing.status} to ${status}.`,
            );
        }

        // Taking a room out of service under an in-house guest would strand
        // them — they must be checked out (or moved) first. Future bookings
        // don't block this: check-in refuses OUT_OF_SERVICE rooms, which
        // surfaces them for a room move when the guest actually arrives.
        if (status === "OUT_OF_SERVICE") {
            const occupant = await tx.reservation.findFirst({
                where: { roomId: id, status: "CHECKED_IN" },
                select: { guestName: true },
            });
            if (occupant) {
                throw new AppError(
                    409,
                    `Room ${existing.roomNumber} is occupied by ${occupant.guestName}. Check the guest out before taking the room out of service.`,
                );
            }
        }

        const room = await tx.room.update({
            where: { id },
            data: { status },
            include: WITH_ROOM_TYPE,
        });
        return toListItem(room);
    });
}

export async function deleteRoom(organizationId: string, id: string): Promise<void> {
    const room = await findOwnedRoom(organizationId, id);
    // Any reservation — even cancelled or checked-out — is history that
    // references this room (FK is ON DELETE RESTRICT); refuse up front with
    // a clear message rather than surfacing the raw FK violation.
    const reservationCount = await prisma.reservation.count({ where: { roomId: id } });
    if (reservationCount > 0) {
        throw new AppError(
            409,
            `Room ${room.roomNumber} has reservation history and can't be deleted. Mark it out of service instead.`,
        );
    }
    await prisma.room.delete({ where: { id } });
}
