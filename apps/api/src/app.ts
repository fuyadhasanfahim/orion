import express, { type Application, type Request, type Response } from "express";
import cors from "cors";
import helmet from "helmet";
import { toNodeHandler } from "better-auth/node";
import { env, frontendOrigins } from "./config/env.js";
import { auth } from "./lib/auth.js";
import { prisma } from "./lib/prisma.js";
import { redis } from "./lib/redis.js";
import { requestLogger } from "./middlewares/request-logger.js";
import { notFoundHandler } from "./middlewares/not-found.js";
import { errorHandler } from "./middlewares/error-handler.js";
import { invitationRoutes } from "./modules/invitations/invitation.routes.js";
import { platformRoutes } from "./modules/platform/platform.routes.js";
import { tenantRoutes } from "./modules/tenant/tenant.routes.js";
import { passwordResetOtpRoutes } from "./modules/password-reset-otp/password-reset-otp.routes.js";
import { roomTypeRoutes } from "./modules/room-types/room-type.routes.js";
import { roomRoutes } from "./modules/rooms/room.routes.js";
import { reservationRoutes } from "./modules/reservations/reservation.routes.js";
import { guestRoutes } from "./modules/guests/guest.routes.js";
import { housekeepingRoutes } from "./modules/housekeeping/housekeeping.routes.js";
import { staffRoutes } from "./modules/staff/staff.routes.js";
import { billingRoutes } from "./modules/billing/billing.routes.js";
import { settingsRoutes } from "./modules/settings/settings.routes.js";
import { statsRoutes } from "./modules/stats/stats.routes.js";
import { permissionsRoutes } from "./modules/permissions/permissions.routes.js";
import { reportsRoutes } from "./modules/reports/reports.routes.js";
import { ratePlanRoutes } from "./modules/rate-plans/rate-plan.routes.js";
import { taskRoutes } from "./modules/tasks/task.routes.js";
import { companyRoutes } from "./modules/companies/company.routes.js";
import { shiftRoutes } from "./modules/shifts/shift.routes.js";
import { notificationRoutes } from "./modules/notifications/notification.routes.js";
import { subscriptionRoutes } from "./modules/subscription/subscription.routes.js";
import { onboardingRoutes } from "./modules/onboarding/onboarding.routes.js";
import { publicRoutes } from "./modules/public/public.routes.js";
import { apiRateLimit } from "./middlewares/rate-limit.js";

export function createApp(): Application {
    const app: Application = express();

    // Behind Nginx/Cloudflare: use X-Forwarded-For for req.ip (rate limits, logs).
    app.set("trust proxy", env.TRUST_PROXY);
    app.use(helmet());
    app.use(cors({ origin: frontendOrigins, credentials: true }));

    // Better Auth reads the raw request stream itself, so its handler must be
    // mounted before express.json() consumes the body.
    app.all("/api/auth/*splat", toNodeHandler(auth));

    app.use(express.json({ limit: "100kb" }));
    app.use(requestLogger);

    // Liveness: the process is up. Readiness: it can actually serve requests.
    app.get("/health", (_req: Request, res: Response) => {
        res.status(200).json({ status: "ok", uptime: process.uptime() });
    });
    app.get("/ready", async (_req: Request, res: Response) => {
        // ioredis queues commands while disconnected, so cap each check or a
        // dead Redis makes the probe hang instead of failing.
        const timeout = () => new Promise((_, reject) => setTimeout(reject, 2000).unref());
        const [db, cache] = await Promise.allSettled([
            Promise.race([prisma.$queryRaw`SELECT 1`, timeout()]),
            Promise.race([redis.ping(), timeout()]),
        ]);
        const checks = { db: db.status === "fulfilled", redis: cache.status === "fulfilled" };
        const ok = checks.db && checks.redis;
        res.status(ok ? 200 : 503).json({ status: ok ? "ok" : "unavailable", checks });
    });

    app.use("/api", apiRateLimit);
    app.use("/api/invitations", invitationRoutes);
    app.use("/api/platform", platformRoutes);
    app.use("/api/tenant", tenantRoutes);
    app.use("/api/password-reset-otp", passwordResetOtpRoutes);
    app.use("/api/room-types", roomTypeRoutes);
    app.use("/api/rooms", roomRoutes);
    app.use("/api/reservations", reservationRoutes);
    app.use("/api/guests", guestRoutes);
    app.use("/api/housekeeping", housekeepingRoutes);
    app.use("/api/staff", staffRoutes);
    app.use("/api/billing", billingRoutes);
    app.use("/api/settings", settingsRoutes);
    app.use("/api/stats", statsRoutes);
    app.use("/api/permissions", permissionsRoutes);
    app.use("/api/reports", reportsRoutes);
    app.use("/api/rate-plans", ratePlanRoutes);
    app.use("/api/tasks", taskRoutes);
    app.use("/api/companies", companyRoutes);
    app.use("/api/shifts", shiftRoutes);
    app.use("/api/notifications", notificationRoutes);
    app.use("/api/subscription", subscriptionRoutes);
    app.use("/api/onboarding", onboardingRoutes);
    app.use("/api/public", publicRoutes);

    app.use(notFoundHandler);
    app.use(errorHandler);

    return app;
}
