import { Router } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import {
    requireTenantContext,
    requireSettingsWrite,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
import { updateHotelSettingsSchema } from "./settings.schema.js";
import { getHotelSettings, updateHotelSettings } from "./settings.service.js";
import { logActivity } from "../../lib/activity.js";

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
        const saved = await updateHotelSettings(organizationId, input);
        const LABELS: Record<string, string> = {
            vatRate: "VAT",
            serviceChargeRate: "service charge",
            vatRegistrationNo: "BIN",
            checkInTime: "check-in time",
            checkOutTime: "check-out time",
            notifyGuestEmail: "guest email confirmations",
            notifyGuestSms: "guest SMS confirmations",
        };
        await logActivity(req, {
            action: "settings.updated",
            category: "settings",
            summary: `Updated hotel settings (${Object.keys(input)
                .map((k) => LABELS[k] ?? k)
                .join(", ")})`,
            metadata: input,
        });
        res.status(200).json(saved);
    } catch (err) {
        next(err);
    }
});
