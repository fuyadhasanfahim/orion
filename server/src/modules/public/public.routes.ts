import { Router } from "express";
import { getPlatformSettings } from "../../lib/platform-settings.js";

// What the signed-out pages need to know (sign-up open? how long is the
// trial? who to call). Nothing private.
export const publicRoutes: Router = Router();

publicRoutes.get("/config", async (_req, res, next) => {
    try {
        const s = await getPlatformSettings();
        res.set("Cache-Control", "public, max-age=60");
        res.status(200).json({
            allowSelfSignup: s.allowSelfSignup,
            trialDays: s.trialDays,
            supportPhone: s.supportPhone,
            supportEmail: s.supportEmail,
        });
    } catch (err) {
        next(err);
    }
});
