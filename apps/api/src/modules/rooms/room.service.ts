import { listWindow, type ListPage } from "../../core/pagination.js";
import { Prisma } from "../../generated/prisma/client.js";
import type { RoomStatus } from "../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../core/errors.js";
import { todayBusinessDate } from "../../lib/business-date.js";
import type { CreateRoomBlockInput, CreateRoomInput, UpdateRoomInput } from "./room.schema.js";
import type { RoomBlockItem, RoomListItem } from "./room.types.js";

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
type RoomBlockRow = Prisma.RoomBlockGetPayload<object>;

// Same convention as reservations: DATE columns are UTC-midnight Dates.
function parseCalendarDate(value: string): Date {
    return new Date(`${value}T00:00:00.000Z`);
}

function toBlockItem(block: RoomBlockRow): RoomBlockItem {
    return {
        id: block.id,
        roomId: block.roomId,
        startDate: block.startDate.toISOString().slice(0, 10),
        endDate: block.endDate.toISOString().slice(0, 10),
        reason: block.reason,
        createdAt: block.createdAt.toISOString(),
    };
}

// Blocks covering the business date, keyed by room — one query for a whole
// room list rather than one per room.
async function activeBlocksByRoom(roomIds: string[]): Promise<Map<string, RoomBlockItem>> {
    if (roomIds.length === 0) return new Map();
    const today = parseCalendarDate(todayBusinessDate());
    const blocks = await prisma.roomBlock.findMany({
        where: { roomId: { in: roomIds }, startDate: { lte: today }, endDate: { gt: today } },
    });
    return new Map(blocks.map((block) => [block.roomId, toBlockItem(block)]));
}

async function withActiveBlock(room: RoomWithType): Promise<RoomListItem> {
    const blocks = await activeBlocksByRoom([room.id]);
    return toListItem(room, blocks.get(room.id) ?? null);
}

function toListItem(room: RoomWithType, activeBlock: RoomBlockItem | null = null): RoomListItem {
    return {
        id: room.id,
        roomNumber: room.roomNumber,
        floor: room.floor,
        roomTypeId: room.roomTypeId,
        status: room.status,
        activeBlock,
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
    return (await listRoomsPage(organizationId)).rows;
}

export async function listRoomsPage(organizationId: string, page?: ListPage) {
    const where = { organizationId };
    const { rows: rooms, pagination } = await listWindow(page, 1000, (window) =>
        prisma.room.findMany({
            where,
            include: WITH_ROOM_TYPE,
            orderBy: [{ floor: "asc" }, { roomNumber: "asc" }],
            ...window,
        }), () => prisma.room.count({ where }));
    const blocks = await activeBlocksByRoom(rooms.map((room) => room.id));
    const rows = rooms.map((room) => toListItem(room, blocks.get(room.id) ?? null));
    return { rows, pagination };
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
    return withActiveBlock(await findOwnedRoom(organizationId, id));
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
        return withActiveBlock(room);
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
        return withActiveBlock(room);
    });
}

export async function deleteRoom(
    organizationId: string,
    id: string,
): Promise<{ roomNumber: string }> {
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
    return { roomNumber: room.roomNumber };
}

// Current and upcoming maintenance windows (already-ended ones are history
// nobody acts on, so they're left out).
export async function listRoomBlocks(
    organizationId: string,
    roomId: string,
): Promise<RoomBlockItem[]> {
    await findOwnedRoom(organizationId, roomId);
    const today = parseCalendarDate(todayBusinessDate());
    const blocks = await prisma.roomBlock.findMany({
        where: { roomId, endDate: { gt: today } },
        orderBy: { startDate: "asc" },
    });
    return blocks.map(toBlockItem);
}

export async function createRoomBlock(
    organizationId: string,
    roomId: string,
    input: CreateRoomBlockInput,
): Promise<RoomBlockItem> {
    if (input.endDate <= todayBusinessDate()) {
        throw new AppError(422, "A maintenance block must end after today.");
    }
    const startDate = parseCalendarDate(input.startDate);
    const endDate = parseCalendarDate(input.endDate);

    return prisma.$transaction(async (tx) => {
        // Same room-row lock reservation create/update takes, so a booking
        // and a block for the same room can't both pass their overlap check.
        await tx.$queryRaw`SELECT id FROM room WHERE id = ${roomId} AND "organizationId" = ${organizationId} FOR UPDATE`;
        const room = await tx.room.findFirst({ where: { id: roomId, organizationId } });
        if (!room) throw new AppError(404, "Room not found");

        // Never silently strand a guest: bookings in the window must be moved
        // or cancelled first, so the conflict names them.
        const bookings = await tx.reservation.findMany({
            where: {
                roomId,
                status: { in: ["PENDING", "CONFIRMED", "CHECKED_IN"] },
                checkInDate: { lt: endDate },
                checkOutDate: { gt: startDate },
            },
            select: { guestName: true, checkInDate: true, checkOutDate: true },
            orderBy: { checkInDate: "asc" },
            take: 4,
        });
        if (bookings.length > 0) {
            const shown = bookings
                .slice(0, 3)
                .map(
                    (b) =>
                        `${b.guestName} (${b.checkInDate.toISOString().slice(0, 10)} → ${b.checkOutDate.toISOString().slice(0, 10)})`,
                )
                .join(", ");
            const more = bookings.length > 3 ? " and more" : "";
            throw new AppError(
                409,
                `Room ${room.roomNumber} has bookings in that period: ${shown}${more}. Move or cancel them first.`,
            );
        }

        const overlapping = await tx.roomBlock.findFirst({
            where: { roomId, startDate: { lt: endDate }, endDate: { gt: startDate } },
            select: { id: true },
        });
        if (overlapping) {
            throw new AppError(
                409,
                `Room ${room.roomNumber} already has a maintenance block in that period.`,
            );
        }

        const block = await tx.roomBlock.create({
            data: { organizationId, roomId, startDate, endDate, reason: input.reason },
        });
        return toBlockItem(block);
    });
}

// Ending maintenance early (or cancelling it) — always safe, it only frees dates.
export async function deleteRoomBlock(
    organizationId: string,
    roomId: string,
    blockId: string,
): Promise<{ roomNumber: string; reason: string }> {
    const block = await prisma.roomBlock.findFirst({
        where: { id: blockId, roomId, organizationId },
        include: { room: { select: { roomNumber: true } } },
    });
    if (!block) throw new AppError(404, "Maintenance block not found");
    await prisma.roomBlock.delete({ where: { id: blockId } });
    return { roomNumber: block.room.roomNumber, reason: block.reason };
}
