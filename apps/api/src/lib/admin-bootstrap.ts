import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint, sensitiveSessionMiddleware } from "better-auth/api";
import { deleteSessionCookie } from "better-auth/cookies";
import { z } from "zod";
import { lockedForSeconds, recordFailedSignIn } from "./login-protection.js";
import { prisma } from "./prisma.js";

const setupFinished = () => new APIError("CONFLICT", {
    code: "ADMIN_SETUP_COMPLETE",
    message: "Admin setup is already complete. Sign in again with your new password.",
});

export const adminBootstrap = {
    id: "admin-bootstrap",
    endpoints: {
        completeAdminBootstrap: createAuthEndpoint("/admin-bootstrap/change-password", {
            method: "POST",
            use: [sensitiveSessionMiddleware],
            body: z.object({
                currentPassword: z.string().min(1).max(128),
                newPassword: z.string().min(12).max(128)
                    .refine((value) => value.trim().length >= 12, "Use at least 12 characters."),
                confirmPassword: z.string().max(128),
            }).refine((values) => values.newPassword === values.confirmPassword, {
                message: "The new passwords must match.",
                path: ["confirmPassword"],
            }).refine((values) => values.currentPassword !== values.newPassword, {
                message: "Choose a different password from the temporary password.",
                path: ["newPassword"],
            }),
        }, async (ctx) => {
            const { user } = ctx.context.session;
            const accountOwner = await prisma.user.findUnique({
                where: { id: user.id },
                select: { platformRole: true, adminPasswordChangeRequired: true },
            });
            if (accountOwner?.platformRole !== "SUPER_ADMIN") {
                throw new APIError("FORBIDDEN", { message: "Admin access required." });
            }
            if (!accountOwner.adminPasswordChangeRequired) throw setupFinished();
            if (await lockedForSeconds(user.email)) {
                throw new APIError("TOO_MANY_REQUESTS", { message: "Too many attempts. Try again later." });
            }

            const { currentPassword, newPassword } = ctx.body;
            const account = await ctx.context.internalAdapter.findCredentialAccount(user.id);
            if (!account?.password || !await ctx.context.password.verify({ hash: account.password, password: currentPassword })) {
                await recordFailedSignIn(user.email);
                throw new APIError("BAD_REQUEST", { message: "The current password is incorrect." });
            }

            const hash = await ctx.context.password.hash(newPassword);
            await prisma.$transaction(async (tx) => {
                const updated = await tx.user.updateMany({
                    where: { id: user.id, platformRole: "SUPER_ADMIN", adminPasswordChangeRequired: true },
                    data: { adminPasswordChangeRequired: false },
                });
                if (!updated.count) throw setupFinished();

                const credential = await tx.account.updateMany({
                    where: { id: account.id, password: account.password },
                    data: { password: hash },
                });
                if (!credential.count) {
                    throw new APIError("CONFLICT", { message: "Your current password has changed. Try again." });
                }
            });

            await ctx.context.internalAdapter.deleteUserSessions(user.id);
            deleteSessionCookie(ctx);
            return ctx.json({ success: true });
        }),
    },
} satisfies BetterAuthPlugin;
