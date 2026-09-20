import { randomBytes, createHash } from "node:crypto";
import { prisma } from "../../lib/prisma.js";
import { redis } from "../../lib/redis.js";
import { sendMail } from "../../lib/mailer.js";
import { renderInvitationEmail } from "../../emails/invitation-email.js";
import { env } from "../../config/env.js";
import { AppError } from "../../core/errors.js";
import type { InvitationType, InvitationValidation } from "./invitation.types.js";

const RESEND_COOLDOWN_SECONDS = 60;

function hashToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
}

function cooldownKey(email: string): string {
    return `invitation:cooldown:${email}`;
}

export async function sendInvitation(
    email: string,
    invitedBy: string,
    type: InvitationType,
): Promise<void> {
    const onCooldown = await redis.get(cooldownKey(email));
    if (onCooldown) {
        throw new AppError(
            429,
            "An invitation was already sent recently — please wait before resending",
        );
    }

    const token = randomBytes(32).toString("base64url");
    const tokenHash = hashToken(token);
    const expiresAt = new Date(Date.now() + env.INVITATION_TOKEN_TTL_HOURS * 60 * 60 * 1000);

    await prisma.$transaction(async (tx) => {
        await tx.invitation.updateMany({
            where: { email, type, status: "PENDING" },
            data: { status: "REVOKED" },
        });
        await tx.invitation.create({
            data: { email, tokenHash, type, invitedBy, expiresAt },
        });
    });

    await redis.set(cooldownKey(email), "1", "EX", RESEND_COOLDOWN_SECONDS);

    const invitationUrl = `${env.FRONTEND_URL}/invitation?token=${encodeURIComponent(token)}`;
    const html = await renderInvitationEmail({ email, invitationUrl, expiresAt, type });
    const subject =
        type === "PLATFORM_OWNER"
            ? "You're invited to Orion as a hotel owner"
            : "You're invited to Orion";

    await sendMail({ to: email, subject, html });
}

export async function validateInvitation(token: string): Promise<InvitationValidation> {
    const invitation = await prisma.invitation.findUnique({
        where: { tokenHash: hashToken(token) },
    });

    if (!invitation) return { valid: false, reason: "invalid" };
    if (invitation.status === "REVOKED") return { valid: false, reason: "revoked" };
    if (invitation.status === "ACCEPTED") return { valid: false, reason: "accepted" };

    if (invitation.expiresAt < new Date()) {
        if (invitation.status === "PENDING") {
            await prisma.invitation.update({
                where: { id: invitation.id },
                data: { status: "EXPIRED" },
            });
        }
        return { valid: false, reason: "expired" };
    }

    return {
        valid: true,
        email: invitation.email,
        expiresAt: invitation.expiresAt.toISOString(),
        type: invitation.type,
    };
}

export async function acceptInvitation(token: string, acceptedByEmail: string): Promise<void> {
    const invitation = await prisma.invitation.findUnique({
        where: { tokenHash: hashToken(token) },
    });

    if (!invitation || invitation.status !== "PENDING" || invitation.expiresAt < new Date()) {
        throw new AppError(400, "This invitation is no longer valid");
    }
    if (invitation.email !== acceptedByEmail) {
        throw new AppError(400, "This invitation was issued for a different email address");
    }
    if (invitation.type === "PLATFORM_OWNER") {
        // Platform owner invitations are only accepted atomically alongside
        // organization + membership creation — see the platform module.
        throw new AppError(400, "This invitation must be completed through hotel onboarding");
    }

    // Guard against a double-accept race: only flips PENDING -> ACCEPTED once.
    const result = await prisma.invitation.updateMany({
        where: { id: invitation.id, status: "PENDING" },
        data: { status: "ACCEPTED", acceptedAt: new Date() },
    });
    if (result.count === 0) {
        throw new AppError(400, "This invitation has already been used");
    }
}
