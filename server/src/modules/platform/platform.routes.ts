import { Router, type NextFunction, type Request, type Response } from "express";
import type { AuthedRequest } from "../../middlewares/require-session.js";
import {
    getPlatformBilling,
    listPlatformActivity,
    listSubscriptions,
    listUsers,
    recordSubscriptionPayment,
    updateSubscription,
} from "./platform-admin.service.js";
import {
    organizationIdParamSchema,
    platformActivityQuerySchema,
    recordSubscriptionPaymentSchema,
    updateSubscriptionSchema,
    userListQuerySchema,
} from "./platform.schema.js";
import { requireSession } from "../../middlewares/require-session.js";
import { requireSuperAdmin } from "../../middlewares/require-super-admin.js";
import {
    sendOwnerInvitationHandler,
    listOwnerInvitationsHandler,
    editOwnerInvitationHandler,
    reinviteOwnerHandler,
    createOrganizationHandler,
    listOrganizationsHandler,
    getOrganizationHandler,
    getPlatformSummaryHandler,
    viewOrganizationHandler,
    exitOrganizationViewHandler,
} from "./platform.controller.js";

export const platformRoutes: Router = Router();

platformRoutes.post("/invitations", requireSession, requireSuperAdmin, sendOwnerInvitationHandler);
platformRoutes.get("/invitations", requireSession, requireSuperAdmin, listOwnerInvitationsHandler);
platformRoutes.patch(
    "/invitations/:invitationId",
    requireSession,
    requireSuperAdmin,
    editOwnerInvitationHandler,
);
platformRoutes.post(
    "/invitations/:invitationId/reinvite",
    requireSession,
    requireSuperAdmin,
    reinviteOwnerHandler,
);

// Any authenticated user may call this — authorization comes from owning a
// valid, PENDING PLATFORM_OWNER invitation for their own email, verified
// inside the service, not from a role check here.
platformRoutes.post("/organizations", requireSession, createOrganizationHandler);

platformRoutes.get("/summary", requireSession, requireSuperAdmin, getPlatformSummaryHandler);

platformRoutes.get("/organizations", requireSession, requireSuperAdmin, listOrganizationsHandler);
platformRoutes.get(
    "/organizations/:organizationId",
    requireSession,
    requireSuperAdmin,
    getOrganizationHandler,
);
platformRoutes.post(
    "/organizations/:organizationId/view",
    requireSession,
    requireSuperAdmin,
    viewOrganizationHandler,
);
platformRoutes.post("/view/exit", requireSession, requireSuperAdmin, exitOrganizationViewHandler);

// ─── Users, subscriptions, platform billing, activity ───────────────────────

function admin(run: (req: Request, adminUser: { id: string; name: string }) => Promise<unknown>) {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            const { userId, userName } = (req as AuthedRequest).session;
            res.status(200).json(await run(req, { id: userId, name: userName }));
        } catch (err) {
            next(err);
        }
    };
}

platformRoutes.get(
    "/users",
    requireSession,
    requireSuperAdmin,
    admin((req) => listUsers(userListQuerySchema.parse(req.query))),
);
platformRoutes.get(
    "/subscriptions",
    requireSession,
    requireSuperAdmin,
    admin(async () => ({ subscriptions: await listSubscriptions() })),
);
platformRoutes.patch(
    "/organizations/:organizationId/subscription",
    requireSession,
    requireSuperAdmin,
    admin(async (req, adminUser) => {
        const { organizationId } = organizationIdParamSchema.parse(req.params);
        await updateSubscription(
            organizationId,
            adminUser,
            updateSubscriptionSchema.parse(req.body),
        );
        return { ok: true };
    }),
);
platformRoutes.post(
    "/organizations/:organizationId/subscription/payments",
    requireSession,
    requireSuperAdmin,
    admin((req, adminUser) =>
        recordSubscriptionPayment(
            organizationIdParamSchema.parse(req.params).organizationId,
            adminUser,
            recordSubscriptionPaymentSchema.parse(req.body),
        ),
    ),
);
platformRoutes.get(
    "/billing",
    requireSession,
    requireSuperAdmin,
    admin(() => getPlatformBilling()),
);
platformRoutes.get(
    "/activity",
    requireSession,
    requireSuperAdmin,
    admin((req) => listPlatformActivity(platformActivityQuerySchema.parse(req.query))),
);
