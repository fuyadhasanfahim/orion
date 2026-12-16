import { optionalListPage } from "../../core/pagination.js";
import { Controller, Get, Post, Patch, Req, Res, HttpCode } from "@nestjs/common";
import type { Request, Response } from "express";
import { UseRequestGuards } from "../../core/request-guards.js";
import { type AuthedRequest, requireSession } from "../../middlewares/require-session.js";
import {
    getPlatformBilling,
    listPlatformActivity,
    listSubscriptions,
    listUsers,
    recordSubscriptionPayment,
    updateSubscription,
} from "./platform-admin.service.js";
import { readPlatformSettings, updatePlatformSettings } from "./platform-settings.service.js";
import { getPlatformSettings } from "../../lib/platform-settings.js";
import { prisma } from "../../lib/prisma.js";
import {
    approvePaymentRequest,
    listPaymentRequestsPage,
    rejectPaymentRequest,
} from "../subscription/subscription.service.js";
import {
    approvePaymentRequestSchema,
    paymentRequestIdParamSchema,
    paymentRequestListQuerySchema,
    rejectPaymentRequestSchema,
} from "../subscription/subscription.schema.js";
import {
    updatePlatformSettingsSchema,
    organizationIdParamSchema,
    platformActivityQuerySchema,
    recordSubscriptionPaymentSchema,
    updateSubscriptionSchema,
    userListQuerySchema,
    sendOwnerInvitationSchema,
    createOrganizationSchema,
    invitationIdParamSchema,
    editOwnerInvitationSchema,
} from "./platform.schema.js";
import { requireSuperAdmin } from "../../middlewares/require-super-admin.js";
import {
    sendOwnerInvitation,
    listOwnerInvitations,
    editOwnerInvitation,
    reinviteOwner,
    createOrganizationForInvitedOwner,
    listOrganizations,
    getOrganizationDetail,
    getPlatformSummary,
    assertOrganizationExists,
} from "./platform.service.js";
import {
    setPlatformViewCookie,
    clearPlatformViewCookie,
    setActiveHotelCookie,
} from "../../lib/platform-view-cookie.js";

@Controller("api/platform")
export class PlatformController {
    @Post("invitations")
    @UseRequestGuards(requireSession, requireSuperAdmin)
    async sendOwnerInvitation(@Req() req: Request) {
        const { email } = sendOwnerInvitationSchema.parse(req.body);
        const { userId } = (req as AuthedRequest).session;
        await sendOwnerInvitation(email, userId);
        return { message: "Invitation sent" };
    }

    @Get("invitations")
    @UseRequestGuards(requireSession, requireSuperAdmin)
    async listOwnerInvitations() {
        const invitations = await listOwnerInvitations();
        return { invitations };
    }

    @Patch("invitations/:invitationId")
    @UseRequestGuards(requireSession, requireSuperAdmin)
    async editOwnerInvitation(@Req() req: Request) {
        const { invitationId } = invitationIdParamSchema.parse(req.params);
        const { email } = editOwnerInvitationSchema.parse(req.body);
        const { userId } = (req as AuthedRequest).session;
        await editOwnerInvitation(invitationId, email, userId);
        return { message: "Invitation updated" };
    }

    @Post("invitations/:invitationId/reinvite")
    @HttpCode(200)
    @UseRequestGuards(requireSession, requireSuperAdmin)
    async reinviteOwner(@Req() req: Request) {
        const { invitationId } = invitationIdParamSchema.parse(req.params);
        const { userId } = (req as AuthedRequest).session;
        await reinviteOwner(invitationId, userId);
        return { message: "Invitation resent" };
    }

    // Any authenticated user may call this — authorization comes from owning a
    // valid, PENDING PLATFORM_OWNER invitation for their own email, verified
    // inside the service, not from a role check here.
    @Post("organizations")
    @UseRequestGuards(requireSession)
    async createOrganization(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
        const input = createOrganizationSchema.parse(req.body);
        const { userId, userEmail } = (req as AuthedRequest).session;
        const result = await createOrganizationForInvitedOwner(userId, userEmail, input);
        // An owner opening a second hotel starts working in the new one.
        setActiveHotelCookie(res, userId, result.organizationId);
        return result;
    }

    @Get("summary")
    @UseRequestGuards(requireSession, requireSuperAdmin)
    async getPlatformSummary() {
        const summary = await getPlatformSummary();
        return summary;
    }

    @Get("organizations")
    @UseRequestGuards(requireSession, requireSuperAdmin)
    async listOrganizations() {
        const organizations = await listOrganizations();
        return { organizations };
    }

    @Get("organizations/:organizationId")
    @UseRequestGuards(requireSession, requireSuperAdmin)
    async getOrganization(@Req() req: Request) {
        const { organizationId } = organizationIdParamSchema.parse(req.params);
        const detail = await getOrganizationDetail(organizationId);
        return detail;
    }

    @Post("organizations/:organizationId/view")
    @HttpCode(200)
    @UseRequestGuards(requireSession, requireSuperAdmin)
    async viewOrganization(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
        const { organizationId } = organizationIdParamSchema.parse(req.params);
        await assertOrganizationExists(organizationId);
        const { userId } = (req as AuthedRequest).session;
        setPlatformViewCookie(res, userId, organizationId);
        return { organizationId };
    }

    @Post("view/exit")
    @HttpCode(200)
    @UseRequestGuards(requireSession, requireSuperAdmin)
    exitOrganizationView(@Res({ passthrough: true }) res: Response) {
        clearPlatformViewCookie(res);
        return { ok: true };
    }

    @Get("users")
    @UseRequestGuards(requireSession, requireSuperAdmin)
    listUsers(@Req() req: Request) {
        return listUsers(userListQuerySchema.parse(req.query));
    }

    @Get("subscriptions")
    @UseRequestGuards(requireSession, requireSuperAdmin)
    async listSubscriptions() {
        return { subscriptions: await listSubscriptions() };
    }

    @Patch("organizations/:organizationId/subscription")
    @UseRequestGuards(requireSession, requireSuperAdmin)
    async updateSubscription(@Req() req: Request) {
        const { userId, userName } = (req as AuthedRequest).session;
        const adminUser = { id: userId, name: userName };
        const { organizationId } = organizationIdParamSchema.parse(req.params);
        await updateSubscription(
            organizationId,
            adminUser,
            updateSubscriptionSchema.parse(req.body),
        );
        return { ok: true };
    }

    @Post("organizations/:organizationId/subscription/payments")
    @HttpCode(200)
    @UseRequestGuards(requireSession, requireSuperAdmin)
    recordSubscriptionPayment(@Req() req: Request) {
        const { userId, userName } = (req as AuthedRequest).session;
        const adminUser = { id: userId, name: userName };
        return recordSubscriptionPayment(
            organizationIdParamSchema.parse(req.params).organizationId,
            adminUser,
            recordSubscriptionPaymentSchema.parse(req.body),
        );
    }

    @Get("billing")
    @UseRequestGuards(requireSession, requireSuperAdmin)
    getPlatformBilling(@Req() req: Request) {
        return getPlatformBilling(optionalListPage(req.query));
    }

    @Get("activity")
    @UseRequestGuards(requireSession, requireSuperAdmin)
    listPlatformActivity(@Req() req: Request) {
        return listPlatformActivity(platformActivityQuerySchema.parse(req.query));
    }

    // ─── Hotel payment requests (manual bKash) and platform settings ───────────
    @Get("payment-requests")
    @UseRequestGuards(requireSession, requireSuperAdmin)
    async listPaymentRequests(@Req() req: Request) {
        const status = paymentRequestListQuerySchema.parse(req.query).status;
        return listPaymentRequestsPage(status, optionalListPage(req.query));
    }

    @Post("payment-requests/:id/approve")
    @HttpCode(200)
    @UseRequestGuards(requireSession, requireSuperAdmin)
    approvePaymentRequest(@Req() req: Request) {
        const { userId, userName } = (req as AuthedRequest).session;
        const adminUser = { id: userId, name: userName };
        return approvePaymentRequest(
            paymentRequestIdParamSchema.parse(req.params).id,
            adminUser,
            approvePaymentRequestSchema.parse(req.body ?? {}),
        );
    }

    @Post("payment-requests/:id/reject")
    @HttpCode(200)
    @UseRequestGuards(requireSession, requireSuperAdmin)
    async rejectPaymentRequest(@Req() req: Request) {
        const { userId, userName } = (req as AuthedRequest).session;
        const adminUser = { id: userId, name: userName };
        await rejectPaymentRequest(
            paymentRequestIdParamSchema.parse(req.params).id,
            adminUser,
            rejectPaymentRequestSchema.parse(req.body).reason,
        );
        return { ok: true };
    }

    @Get("settings")
    @UseRequestGuards(requireSession, requireSuperAdmin)
    readPlatformSettings() {
        return readPlatformSettings();
    }

    @Patch("settings")
    @UseRequestGuards(requireSession, requireSuperAdmin)
    updatePlatformSettings(@Req() req: Request) {
        const { userId, userName } = (req as AuthedRequest).session;
        const adminUser = { id: userId, name: userName };
        return updatePlatformSettings(adminUser.id, updatePlatformSettingsSchema.parse(req.body));
    }

    // The Super Admin's bell: payments waiting for a look, hotels about to lose
    // access. Same shape as the hotel bell (/api/notifications).
    @Get("notifications")
    @UseRequestGuards(requireSession, requireSuperAdmin)
    async listPlatformAlerts() {
        const settings = await getPlatformSettings();
        const now = new Date();
        const [pending, lapsed] = await Promise.all([
            prisma.subscriptionPaymentRequest.count({ where: { status: "PENDING" } }),
            prisma.organization.count({
                where: {
                    subscriptionStatus: { not: "CANCELLED" },
                    currentPeriodEnd: {
                        lt: now,
                        gt: new Date(now.getTime() - settings.graceDays * 86_400_000),
                    },
                },
            }),
        ]);
        const alerts = [
            pending > 0 && {
                id: `payment-requests:${pending}`,
                severity: "warning",
                title: `${pending} payment${pending === 1 ? "" : "s"} to verify`,
                detail: "Hotels submitted bKash transaction IDs — check them against the statement.",
                href: "/admin/subscriptions",
            },
            lapsed > 0 && {
                id: `lapsed:${now.toISOString().slice(0, 10)}:${lapsed}`,
                severity: "info",
                title: `${lapsed} hotel${lapsed === 1 ? "" : "s"} in the grace period`,
                detail: "Their subscription ended; they go read-only when grace runs out.",
                href: "/admin/subscriptions",
            },
        ].filter(Boolean);
        return { alerts };
    }
}
