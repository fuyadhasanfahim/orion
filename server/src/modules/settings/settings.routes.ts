import { Router } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import {
    requireTenantContext,
    requireSettingsWrite,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
import { updateHotelSettingsSchema } from "./settings.schema.js";
import { getHotelSettings, updateHotelSettings } from "./settings.service.js";

export const settingsRoutes: Router = Router();

settingsRoutes.use(requireSession, requireTenantContext);

// Readable by every member (the front desk needs check-in/out times and
// rates); only OWNER/ADMIN change them.
settingsRoutes.get("/hotel", async (req, res, next) => {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        res.status(200).json(await getHotelSettings(organizationId));
    } catch (err) {
        next(err);
    }
});

settingsRoutes.patch("/hotel", requireSettingsWrite, async (req, res, next) => {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const input = updateHotelSettingsSchema.parse(req.body);
        res.status(200).json(await updateHotelSettings(organizationId, input));
    } catch (err) {
        next(err);
    }
});
