import { Controller, Get, Post, Req, Res, HttpCode } from "@nestjs/common";
import type { Request, Response } from "express";
import { UseRequestGuards } from "../../core/request-guards.js";
import { requireSession, type AuthedRequest } from "../../middlewares/require-session.js";
import { publicRateLimit } from "../../middlewares/rate-limit.js";
import { sendInvitationSchema, setupTenantInvitationSchema } from "./invitation.schema.js";
import {
    sendInvitation,
    validateInvitation,
    acceptInvitation,
    setupTenantInvitation,
} from "./invitation.service.js";
import { AppError } from "../../core/errors.js";
import { setActiveHotelCookie } from "../../lib/platform-view-cookie.js";

@Controller("api/invitations")
export class InvitationController {
    @Post()
    @UseRequestGuards(requireSession)
    async sendInvitation(@Req() req: Request) {
        const { email } = sendInvitationSchema.parse(req.body);
        const { userId } = (req as AuthedRequest).session;
        // Reached via the tenant "Invite user" form — reserved for staff
        // invitations. TENANT_MEMBER acceptance isn't implemented yet.
        await sendInvitation(email, userId, "TENANT_MEMBER");
        return { message: "Invitation sent" };
    }

    @Get(":token")
    @UseRequestGuards(publicRateLimit)
    async validateInvitation(@Req() req: Request) {
        const token = req.params.token;
        if (typeof token !== "string" || !token)
            throw new AppError(400, "Missing invitation token");
        const result = await validateInvitation(token);
        return result;
    }

    @Post(":token/accept")
    @HttpCode(200)
    @UseRequestGuards(requireSession)
    async acceptInvitation(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
        const token = req.params.token;
        if (typeof token !== "string" || !token)
            throw new AppError(400, "Missing invitation token");
        const { userId, userEmail } = (req as AuthedRequest).session;
        const { organizationId } = await acceptInvitation(token, userEmail, userId);
        // Someone who already works elsewhere lands in the hotel they just joined.
        if (organizationId) setActiveHotelCookie(res, userId, organizationId);
        return { message: "Invitation accepted" };
    }

    // Deliberately public (no requireSession) — this is what creates the
    // session for a brand-new invited staff member.
    @Post(":token/setup")
    @HttpCode(200)
    @UseRequestGuards(publicRateLimit)
    async setupTenantInvitation(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
        const token = req.params.token;
        if (typeof token !== "string" || !token)
            throw new AppError(400, "Missing invitation token");
        const input = setupTenantInvitationSchema.parse(req.body);
        const { setCookies } = await setupTenantInvitation(token, input);
        if (setCookies.length > 0) res.setHeader("Set-Cookie", setCookies);
        return { message: "Account created" };
    }
}
