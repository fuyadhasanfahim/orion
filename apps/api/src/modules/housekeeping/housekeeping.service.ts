import { listWindow, type ListPage } from "../../core/pagination.js";
import type { RoomStatus } from "../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import type { HousekeepingStatusFilter } from "./housekeeping.schema.js";
import type { HousekeepingRoomItem } from "./housekeeping.types.js";

// The statuses that most commonly need staff attention — the default view
// when no filter is given, per the Housekeeping page's brief. CLEAN rooms
// are never hidden from the backend, only from this default.
const ATTENTION_STATUSES: RoomStatus[] = ["DIRTY", "CLEANING", "INSPECTED"];

export async function listHousekeepingRooms(
    organizationId: string,
    statusFilter: HousekeepingStatusFilter | undefined,
): Promise<HousekeepingRoomItem[]> {
    return (await listHousekeepingRoomsPage(organizationId, statusFilter)).rows;
}

export async function listHousekeepingRoomsPage(organizationId: string, statusFilter: HousekeepingStatusFilter | undefined, page?: ListPage) {
    const statusWhere =
        statusFilter === undefined
            ? { status: { in: ATTENTION_STATUSES } }
            : statusFilter === "ALL"
              ? {}
              : { status: statusFilter };

    const where = { organizationId, ...statusWhere };
    const { rows: rooms, pagination } = await listWindow(page, 1000, (window) =>
        prisma.room.findMany({
            where,
            include: { roomType: { select: { id: true, name: true } } },
            orderBy: [{ floor: "asc" }, { roomNumber: "asc" }],
            ...window,
        }), () => prisma.room.count({ where }));
    if (rooms.length === 0) return { rows: [], pagination };

    // A room is occupied when it has a reservation currently in the
    // CHECKED_IN state — that status alone represents "active stay right
    // now" since check-out is a manual action, not a date rollover (see
    // reservation.service.ts's lifecycle transitions).
    const checkedIn = await prisma.reservation.findMany({
        where: {
            organizationId,
            roomId: { in: rooms.map((room) => room.id) },
            status: "CHECKED_IN",
        },
        select: { roomId: true },
    });
    const occupiedRoomIds = new Set(checkedIn.map((r) => r.roomId));

    const rows = rooms.map((room) => ({
        room: {
            id: room.id,
            roomNumber: room.roomNumber,
            floor: room.floor,
            status: room.status,
            roomType: room.roomType,
        },
        occupancy: { occupied: occupiedRoomIds.has(room.id) },
    }));
    return { rows, pagination };
}
