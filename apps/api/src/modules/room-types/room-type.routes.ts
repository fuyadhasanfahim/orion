import { Router } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import {
    requireTenantContext,
    requireTenantMutationAccess,
} from "../../middlewares/require-tenant-context.js";
import {
    listRoomTypesHandler,
    getRoomTypeHandler,
    createRoomTypeHandler,
    updateRoomTypeHandler,
    deleteRoomTypeHandler,
} from "./room-type.controller.js";

export const roomTypeRoutes: Router = Router();

roomTypeRoutes.use(requireSession, requireTenantContext);

roomTypeRoutes.get("/", listRoomTypesHandler);
roomTypeRoutes.get("/:id", getRoomTypeHandler);
roomTypeRoutes.post("/", requireTenantMutationAccess, createRoomTypeHandler);
roomTypeRoutes.patch("/:id", requireTenantMutationAccess, updateRoomTypeHandler);
roomTypeRoutes.delete("/:id", requireTenantMutationAccess, deleteRoomTypeHandler);
