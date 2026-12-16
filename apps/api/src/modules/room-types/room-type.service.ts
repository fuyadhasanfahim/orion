import { listWindow, type ListPage } from "../../core/pagination.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../core/errors.js";
import type { CreateRoomTypeInput, UpdateRoomTypeInput } from "./room-type.schema.js";
import type { RoomTypeListItem } from "./room-type.types.js";

const WITH_ROOM_COUNT = { _count: { select: { rooms: true } } };

type RoomTypeWithCount = Prisma.RoomTypeGetPayload<{ include: typeof WITH_ROOM_COUNT }>;

function toListItem(roomType: RoomTypeWithCount): RoomTypeListItem {
    return {
        id: roomType.id,
        name: roomType.name,
        description: roomType.description,
        capacity: roomType.capacity,
        basePrice: roomType.basePrice.toString(),
        roomCount: roomType._count.rooms,
        createdAt: roomType.createdAt.toISOString(),
        updatedAt: roomType.updatedAt.toISOString(),
    };
}

// A unique-name collision surfaces as Postgres error P2002 — translate it
// into the same clear, expected business error instead of the generic
// "Database request failed" the shared error handler would otherwise send.
function toFriendlyError(err: unknown, name: string): unknown {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        return new AppError(409, `A room type named "${name}" already exists.`);
    }
    return err;
}

export async function listRoomTypes(organizationId: string): Promise<RoomTypeListItem[]> {
    return (await listRoomTypesPage(organizationId)).rows;
}

export async function listRoomTypesPage(organizationId: string, page?: ListPage) {
    const where = { organizationId };
    const { rows: roomTypes, pagination } = await listWindow(page, 500, (window) =>
        prisma.roomType.findMany({
            where,
            include: WITH_ROOM_COUNT,
            orderBy: { name: "asc" },
            ...window,
        }), () => prisma.roomType.count({ where }));
    const rows = roomTypes.map(toListItem);
    return { rows, pagination };
}

// Scoped to organizationId in the query itself — a RoomType id from another
// tenant simply doesn't match and yields the same 404 as a nonexistent id,
// never leaking that the record exists elsewhere.
async function findOwnedRoomType(organizationId: string, id: string): Promise<RoomTypeWithCount> {
    const roomType = await prisma.roomType.findFirst({
        where: { id, organizationId },
        include: WITH_ROOM_COUNT,
    });
    if (!roomType) throw new AppError(404, "Room type not found");
    return roomType;
}

export async function getRoomType(organizationId: string, id: string): Promise<RoomTypeListItem> {
    return toListItem(await findOwnedRoomType(organizationId, id));
}

export async function createRoomType(
    organizationId: string,
    input: CreateRoomTypeInput,
): Promise<RoomTypeListItem> {
    try {
        const roomType = await prisma.roomType.create({
            data: {
                organizationId,
                name: input.name,
                description: input.description || null,
                capacity: input.capacity,
                basePrice: input.basePrice,
            },
            include: WITH_ROOM_COUNT,
        });
        return toListItem(roomType);
    } catch (err) {
        throw toFriendlyError(err, input.name);
    }
}

export async function updateRoomType(
    organizationId: string,
    id: string,
    input: UpdateRoomTypeInput,
): Promise<RoomTypeListItem> {
    const existing = await findOwnedRoomType(organizationId, id);

    const data: Prisma.RoomTypeUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.description !== undefined) data.description = input.description || null;
    if (input.capacity !== undefined) data.capacity = input.capacity;
    if (input.basePrice !== undefined) data.basePrice = input.basePrice;

    try {
        const roomType = await prisma.roomType.update({
            where: { id },
            data,
            include: WITH_ROOM_COUNT,
        });
        return toListItem(roomType);
    } catch (err) {
        throw toFriendlyError(err, input.name ?? existing.name);
    }
}

export async function deleteRoomType(
    organizationId: string,
    id: string,
): Promise<{ name: string }> {
    const roomType = await findOwnedRoomType(organizationId, id);
    if (roomType._count.rooms > 0) {
        throw new AppError(409, "Cannot delete this room type while rooms are assigned to it.");
    }
    await prisma.roomType.delete({ where: { id } });
    return { name: roomType.name };
}
