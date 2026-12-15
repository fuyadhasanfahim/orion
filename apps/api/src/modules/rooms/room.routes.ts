import { requireRoomCapacity } from "../../middlewares/require-plan.js";
import { Router } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import {
    requireTenantContext,
    requireTenantMutationAccess,
    requireRoomStatusAccess,
} from "../../middlewares/require-tenant-context.js";
import {
    listRoomsHandler,
    getRoomHandler,
    createRoomHandler,
    updateRoomHandler,
    updateRoomStatusHandler,
    deleteRoomHandler,
    listRoomBlocksHandler,
    createRoomBlockHandler,
    deleteRoomBlockHandler,
} from "./room.controller.js";

export const roomRoutes: Router = Router();

roomRoutes.use(requireSession, requireTenantContext);

roomRoutes.get("/", listRoomsHandler);
roomRoutes.get("/:id", getRoomHandler);
roomRoutes.post("/", requireTenantMutationAccess, requireRoomCapacity, createRoomHandler);
roomRoutes.patch("/:id", requireTenantMutationAccess, updateRoomHandler);
// Dedicated endpoint rather than allowing status through the generic PATCH
// above — keeps the transition matrix (room.service.ts) as the only path
// that can ever change status.
roomRoutes.patch("/:id/status", requireRoomStatusAccess, updateRoomStatusHandler);
roomRoutes.delete("/:id", requireTenantMutationAccess, deleteRoomHandler);
// Scheduled maintenance windows. Same inventory-mutation roles as room
// status: taking a room out of the bookable pool is an inventory decision.
roomRoutes.get("/:id/blocks", listRoomBlocksHandler);
roomRoutes.post("/:id/blocks", requireTenantMutationAccess, createRoomBlockHandler);
roomRoutes.delete("/:id/blocks/:blockId", requireTenantMutationAccess, deleteRoomBlockHandler);
