import { Controller, Get, Post, Req, Res, HttpCode } from "@nestjs/common";
import type { Request, Response } from "express";
import { UseRequestGuards } from "../../core/request-guards.js";
import { requireSession, type AuthedRequest } from "../../middlewares/require-session.js";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../core/errors.js";
import { getTenantContext } from "./tenant.service.js";
import { setActiveHotelCookie } from "../../lib/platform-view-cookie.js";
import { tenantContextParams } from "../../middlewares/require-tenant-context.js";
const switchSchema = z.object({ organizationId: z.string().min(1) });

@Controller("api/tenant")
export class TenantController {
    @Get("context")
    @UseRequestGuards(requireSession)
    async getTenantContext(@Req() req: Request) {
        return await getTenantContext(tenantContextParams(req));
    }

    @Post("switch")
    @HttpCode(200)
    @UseRequestGuards(requireSession)
    async switchHotel(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
        const { userId } = (req as AuthedRequest).session;
        const { organizationId } = switchSchema.parse(req.body);
        const membership = await prisma.organizationMembership.findUnique({
            where: { userId_organizationId: { userId, organizationId } },
            select: { id: true },
        });
        // Same answer whether the hotel doesn't exist or isn't theirs.
        if (!membership) throw new AppError(404, "Hotel not found");
        setActiveHotelCookie(res, userId, organizationId);
        return { organizationId };
    }
}
