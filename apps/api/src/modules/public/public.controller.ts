import { Controller, Get, Res } from "@nestjs/common";
import type { Response } from "express";
import { getPlatformSettings } from "../../lib/platform-settings.js";

@Controller("api/public")
export class PublicController {
    @Get("config")
    async getConfig(@Res({ passthrough: true }) res: Response) {
        const s = await getPlatformSettings();
        res.set("Cache-Control", "public, max-age=60");
        return {
            allowSelfSignup: s.allowSelfSignup,
            trialDays: s.trialDays,
            supportPhone: s.supportPhone,
            supportEmail: s.supportEmail,
        };
    }
}
