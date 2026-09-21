import { Router } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import {
    requireTenantContext,
    requireTenantMutationAccess,
} from "../../middlewares/require-tenant-context.js";
import {
    listRoomsHandler,
    getRoomHandler,
    createRoomHandler,
    updateRoomHandler,
    deleteRoomHandler,
} from "./room.controller.js";

export const roomRoutes: Router = Router();

roomRoutes.use(requireSession, requireTenantContext);

roomRoutes.get("/", listRoomsHandler);
roomRoutes.get("/:id", getRoomHandler);
roomRoutes.post("/", requireTenantMutationAccess, createRoomHandler);
roomRoutes.patch("/:id", requireTenantMutationAccess, updateRoomHandler);
roomRoutes.delete("/:id", requireTenantMutationAccess, deleteRoomHandler);
