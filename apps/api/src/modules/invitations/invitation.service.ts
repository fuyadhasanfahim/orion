import { randomBytes, createHash, createHmac, timingSafeEqual } from "node:crypto";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import { redis } from "../../lib/redis.js";
import { sendMail } from "../../lib/mailer.js";
import { renderInvitationEmail } from "../../emails/invitation-email.js";
import { env } from "../../config/env.js";
import { AppError } from "../../core/errors.js";
import { auth } from "../../lib/auth.js";
import { APIError } from "better-auth/api";
import type { InvitationStatus, TenantRole } from "../../generated/prisma/enums.js";
import type { InvitationType, InvitationValidation } from "./invitation.types.js";
import type { SetupTenantInvitationInput } from "./invitation.schema.js";
import { linkEmployeeAccount } from "../employees/employee.service.js";

const RESEND_COOLDOWN_SECONDS = 60;

function hashToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
}

// The one place a raw token is minted — both a brand-new invitation
// (sendInvitation) and a resend (resendInvitationToken) go through this, so
// there is exactly one token-generation mechanism, never a second one.
function generateInvitationToken(): { token: string; tokenHash: string } {
    const token = randomBytes(32).toString("base64url");
    return { token, tokenHash: hashToken(token) };
}

// The emailed token stays hashed. A signed copy link is bound to the same
// invitation and current token hash, so resend rotates both links together.
function copySignature(id: string, tokenHash: string): string {
    return createHmac("sha256", env.BETTER_AUTH_SECRET)
        .update(`orion.staff-invitation-copy:${id}:${tokenHash}`)
        .digest("base64url");
}

export function staffInvitationUrl(invitation: { id: string; tokenHash: string }): string {
    const token = `copy.${invitation.id}.${copySignature(invitation.id, invitation.tokenHash)}`;
    return `${env.FRONTEND_URL}/invitation?token=${encodeURIComponent(token)}`;
}

async function findInvitationByToken(token: string) {
    const copy = /^copy\.([a-z0-9]{1,40})\.([A-Za-z0-9_-]{43})$/.exec(token);
    const invitation = await prisma.invitation.findUnique({
        where: copy ? { id: copy[1] } : { tokenHash: hashToken(token) },
        include: { organization: { select: { name: true } } },
    });
    if (!copy) return invitation;
    if (!invitation || invitation.type !== "TENANT_MEMBER") return null;
    const expected = Buffer.from(copySignature(invitation.id, invitation.tokenHash));
    return timingSafeEqual(expected, Buffer.from(copy[2]!)) ? invitation : null;
}

function cooldownKey(email: string): string {
    return `invitation:cooldown:${email}`;
}

export interface TenantInvitationOptions {
    organizationId: string;
    role: TenantRole;
    organizationName: string;
}

export async function sendInvitation(
    email: string,
    invitedBy: string,
    type: InvitationType,
    tenant?: TenantInvitationOptions,
): Promise<void> {
    const onCooldown = await redis.get(cooldownKey(email));
    if (onCooldown) {
        throw new AppError(
            429,
            "An invitation was already sent recently — please wait before resending",
        );
    }

    const { token, tokenHash } = generateInvitationToken();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + env.INVITATION_TOKEN_TTL_HOURS * 60 * 60 * 1000);

    await prisma.$transaction(async (tx) => {
        if (tenant) {
            await tx.invitation.updateMany({
                where: { email, type, organizationId: tenant.organizationId, status: "PENDING", expiresAt: { lt: now } },
                data: { status: "EXPIRED" },
            });
        }
        // Scoped by organizationId when present (TENANT_MEMBER) — without
        // this, inviting the same email into a *different* organization
        // would silently revoke another organization's still-pending
        // invitation for that email, a cross-tenant leak. PLATFORM_OWNER
        // has no organizationId, so this is an unscoped no-op for it,
        // exactly matching the prior behavior.
        await tx.invitation.updateMany({
            where: {
                email,
                type,
                status: "PENDING",
                ...(tenant ? { organizationId: tenant.organizationId } : {}),
            },
            data: { status: "REVOKED" },
        });
        await tx.invitation.create({
            data: {
                email,
                tokenHash,
                type,
                invitedBy,
                expiresAt,
                ...(tenant ? { organizationId: tenant.organizationId, role: tenant.role } : {}),
            },
        });
    });

    await redis.set(cooldownKey(email), "1", "EX", RESEND_COOLDOWN_SECONDS);

    const invitationUrl = `${env.FRONTEND_URL}/invitation?token=${encodeURIComponent(token)}`;
    const html = await renderInvitationEmail({
        email,
        invitationUrl,
        expiresAt,
        type,
        organizationName: tenant?.organizationName,
        role: tenant?.role,
    });
    const subject =
        type === "PLATFORM_OWNER"
            ? "You're invited to Orion as a hotel owner"
            : tenant
              ? `You're invited to join ${tenant.organizationName} on Orion`
              : "You're invited to Orion";

    await sendMail({ to: email, subject, html });
}

// The single expiration rule this codebase has: a PENDING row past its
// expiresAt is expired, even before anything has written EXPIRED to the
// database (validateInvitation only flips the DB lazily, on read of that
// specific token). Any read path that needs to *display* status — like the
// Staff Invitation Directory — reuses this instead of re-deriving its own
// notion of "expired".
export function deriveInvitationStatus(invitation: {
    status: InvitationStatus;
    expiresAt: Date;
}): InvitationStatus {
    if (invitation.status === "PENDING" && invitation.expiresAt < new Date()) return "EXPIRED";
    return invitation.status;
}

export async function validateInvitation(token: string): Promise<InvitationValidation> {
    const invitation = await findInvitationByToken(token);

    if (!invitation) return { valid: false, reason: "invalid" };
    if (invitation.status === "REVOKED") return { valid: false, reason: "revoked" };
    if (invitation.status === "ACCEPTED") return { valid: false, reason: "accepted" };

    if (invitation.expiresAt < new Date()) {
        if (invitation.status === "PENDING") {
            await prisma.invitation.updateMany({
                where: { id: invitation.id, tokenHash: invitation.tokenHash, status: "PENDING", expiresAt: { lt: new Date() } },
                data: { status: "EXPIRED" },
            });
        }
        return { valid: false, reason: "expired" };
    }

    // Lets the frontend send an existing account to sign-in instead of
    // create-account (Better Auth signUp would otherwise just reject the
    // duplicate email with no way forward for that person).
    const existingUser = await prisma.user.findUnique({
        where: { email: invitation.email },
        select: { id: true },
    });

    return {
        valid: true,
        email: invitation.email,
        expiresAt: invitation.expiresAt.toISOString(),
        type: invitation.type,
        hasAccount: existingUser !== null,
        ...(invitation.role ? { role: invitation.role } : {}),
        ...(invitation.organization ? { organizationName: invitation.organization.name } : {}),
    };
}

export async function acceptInvitation(
    token: string,
    acceptedByEmail: string,
    acceptedByUserId: string,
): Promise<{ organizationId: string | null }> {
    const invitation = await findInvitationByToken(token);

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

    if (invitation.type === "TENANT_MEMBER") {
        if (!invitation.organizationId || !invitation.role) {
            // Should be unreachable (sendInvitation always sets both for
            // TENANT_MEMBER) — defensive, not a normal-path error.
            throw new AppError(400, "This invitation is missing organization details");
        }
        const organizationId = invitation.organizationId;
        const role = invitation.role;

        await prisma.$transaction(async (tx) => {
            // Guard against a double-accept race: only flips PENDING ->
            // ACCEPTED once, same pattern as the OWNER/LEGACY path below and
            // as the platform-owner org+membership transaction (see
            // platform.service.ts) — everything in this transaction rolls
            // back together if the flip loses the race.
            const result = await tx.invitation.updateMany({
                where: { id: invitation.id, tokenHash: invitation.tokenHash, role: invitation.role, status: "PENDING", expiresAt: { gte: new Date() } },
                data: { status: "ACCEPTED", acceptedAt: new Date() },
            });
            if (result.count === 0) {
                throw new AppError(400, "This invitation has already been used");
            }

            // Idempotent: a retried accept call (e.g. a duplicate tab) after
            // membership already exists is a no-op, not an error — the
            // status flip above is what actually gates this from running
            // twice in a genuine race.
            const membership = await tx.organizationMembership.upsert({
                where: { userId_organizationId: { userId: acceptedByUserId, organizationId } },
                update: {},
                create: { userId: acceptedByUserId, organizationId, role },
                include: { user: { select: { name: true, email: true } } },
            });
            await linkEmployeeAccount(tx, membership, membership.user);
        });
        return { organizationId };
    }

    // LEGACY / any other type: existing behavior unchanged.
    const result = await prisma.invitation.updateMany({
        where: { id: invitation.id, tokenHash: invitation.tokenHash, role: invitation.role, status: "PENDING", expiresAt: { gte: new Date() } },
        data: { status: "ACCEPTED", acceptedAt: new Date() },
    });
    if (result.count === 0) {
        throw new AppError(400, "This invitation has already been used");
    }
    return { organizationId: null };
}

// Re-sends an existing invitation IN PLACE: a fresh token/tokenHash (via the
// same generateInvitationToken used for a brand-new invite), a refreshed
// expiration, and the same emailed template — never a second Invitation
// row. The old token stops working immediately, because acceptance/
// validation only ever look the row up by tokenHash, and that hash just
// changed. Callers (staff.service.ts) are responsible for authorization,
// tenant ownership, and deciding *which* statuses are eligible — this only
// enforces the one rule that's universal regardless of caller: the existing
// resend cooldown.
export async function resendInvitationToken(invitation: {
    id: string;
    email: string;
    type: InvitationType;
    organizationId: string | null;
    role: TenantRole | null;
    tokenHash: string;
}): Promise<void> {
    const onCooldown = await redis.get(cooldownKey(invitation.email));
    if (onCooldown) {
        throw new AppError(
            429,
            "An invitation was already sent recently — please wait before resending",
        );
    }

    const { token, tokenHash } = generateInvitationToken();
    const expiresAt = new Date(Date.now() + env.INVITATION_TOKEN_TTL_HOURS * 60 * 60 * 1000);

    // Resets status to PENDING regardless of the prior state (PENDING,
    // EXPIRED, or REVOKED are all the states a resend can start from —
    // ACCEPTED is rejected before this is ever called) — this is what makes
    // "revoke -> resend" produce a valid invitation again without a second
    // row, per the invitation directory's resend contract.
    const updated = await prisma.invitation.updateMany({
        where: { id: invitation.id, tokenHash: invitation.tokenHash, role: invitation.role, status: { not: "ACCEPTED" } },
        data: { tokenHash, expiresAt, status: "PENDING" },
    });
    if (!updated.count) throw new AppError(409, "This invitation changed. Refresh and try again.");

    await redis.set(cooldownKey(invitation.email), "1", "EX", RESEND_COOLDOWN_SECONDS);

    const organizationName = invitation.organizationId
        ? (
              await prisma.organization.findUnique({
                  where: { id: invitation.organizationId },
                  select: { name: true },
              })
          )?.name
        : undefined;

    const invitationUrl = `${env.FRONTEND_URL}/invitation?token=${encodeURIComponent(token)}`;
    const html = await renderInvitationEmail({
        email: invitation.email,
        invitationUrl,
        expiresAt,
        type: invitation.type,
        organizationName,
        role: invitation.role ?? undefined,
    });
    const subject =
        invitation.type === "PLATFORM_OWNER"
            ? "You're invited to Orion as a hotel owner"
            : organizationName
              ? `You're invited to join ${organizationName} on Orion`
              : "You're invited to Orion";

    await sendMail({ to: invitation.email, subject, html });
}

// PENDING -> REVOKED only. Uses the same PENDING+not-yet-expired condition
// as the directory's PENDING filter (buildInvitationStatusFilter in
// staff.service.ts) so a lazily-expired row can't be revoked — it's already
// expired, not pending. Flipping status alone is enough to invalidate the
// token: validateInvitation/acceptInvitation both reject a REVOKED row.
export async function revokeInvitationById(invitationId: string): Promise<void> {
    const result = await prisma.invitation.updateMany({
        where: { id: invitationId, status: "PENDING", expiresAt: { gte: new Date() } },
        data: { status: "REVOKED" },
    });
    if (result.count === 0) {
        throw new AppError(409, "Only a pending invitation can be revoked");
    }
}

// REVOKED -> permanently removed. The status condition is part of the same
// atomic query, not a separate read-then-check, so this can't race a
// concurrent status change. Deleting an Invitation row never touches User/
// OrganizationMembership/Organization — there's no relation from Invitation
// to any of them that Prisma could cascade through.
export async function deleteInvitationById(invitationId: string): Promise<void> {
    const result = await prisma.invitation.deleteMany({
        where: { id: invitationId, status: "REVOKED" },
    });
    if (result.count === 0) {
        throw new AppError(409, "Only a revoked invitation can be deleted");
    }
}

function friendlyAuthError(err: unknown): AppError {
    // Better Auth's own APIError already carries a clean, user-facing
    // message (e.g. "Password too short") — surfaced as-is, never a raw
    // stack trace.
    if (err instanceof APIError) {
        return new AppError(
            err.statusCode ?? 400,
            err.body?.message ?? "Couldn't create your account.",
        );
    }
    // A concurrent duplicate submission can lose the pre-check race and hit
    // the DB's own @@unique([email]) constraint instead — same friendly
    // message as the pre-check, not a raw Prisma error.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        return new AppError(
            409,
            "An account already exists for this email. Please sign in to accept this invitation instead.",
        );
    }
    return new AppError(500, "Couldn't create your account. Please try again.");
}

// The full new-tenant-staff acceptance flow in one call: validates the
// invitation, then creates the account directly on Better Auth's own
// internal user/credential primitives (auth.$context — the exact
// createUser/linkAccount/password.hash functions the public
// /sign-up/email endpoint itself calls internally; see sign-up.mjs).
// Deliberately NOT auth.api.signUpEmail: with this project's
// requireEmailVerification + emailOTP(overrideDefaultEmailVerification)
// config, that public endpoint unconditionally emails a verification OTP —
// exactly the redundant step an invitation link (already proof of email
// ownership) makes unnecessary. Normal self-serve signup is untouched: it
// still goes through auth.api.signUpEmail and still gets that OTP.
// Never our own password hashing — ctx.password.hash is Better Auth's own.
// emailVerified is set true here, server-side, only after the invitation
// token above has already been validated — never a client-supplied value.
// Finally reuses acceptInvitation for the membership/ACCEPTED transition
// (identical atomicity guarantees as every other TENANT_MEMBER acceptance),
// then signs the new user in so the response carries a real session.
export async function setupTenantInvitation(
    token: string,
    input: SetupTenantInvitationInput,
): Promise<{ setCookies: string[] }> {
    const invitation = await findInvitationByToken(token);

    if (!invitation || invitation.status !== "PENDING" || invitation.expiresAt < new Date()) {
        throw new AppError(400, "This invitation is no longer valid");
    }
    if (invitation.type !== "TENANT_MEMBER") {
        throw new AppError(400, "This invitation must be completed through a different flow");
    }
    if (!invitation.organizationId || !invitation.role) {
        // Should be unreachable — sendInvitation always sets both together
        // for TENANT_MEMBER. Defensive, not a normal-path error.
        throw new AppError(400, "This invitation is missing organization details");
    }

    const existingUser = await prisma.user.findUnique({
        where: { email: invitation.email },
        select: { id: true },
    });
    if (existingUser) {
        throw new AppError(
            409,
            "An account already exists for this email. Please sign in to accept this invitation instead.",
        );
    }

    const authContext = await auth.$context;

    // Same length rule auth.api.signUpEmail itself enforces (read from the
    // live config, not hardcoded) — bypassing the public endpoint means
    // bypassing its own length check too, so it has to be re-applied here.
    const { minPasswordLength, maxPasswordLength } = authContext.password.config;
    if (input.password.length < minPasswordLength) {
        throw new AppError(400, `Password must be at least ${minPasswordLength} characters`);
    }
    if (input.password.length > maxPasswordLength) {
        throw new AppError(400, `Password must be at most ${maxPasswordLength} characters`);
    }

    let createdUserId: string;
    try {
        const passwordHash = await authContext.password.hash(input.password);
        const createdUser = await authContext.internalAdapter.createUser(
            { email: invitation.email, name: input.name, emailVerified: true },
            { method: "email-password" },
        );
        await authContext.internalAdapter.linkAccount({
            userId: createdUser.id,
            providerId: "credential",
            accountId: createdUser.id,
            password: passwordHash,
        });
        createdUserId = createdUser.id;
    } catch (err) {
        throw friendlyAuthError(err);
    }

    // Same atomic PENDING -> ACCEPTED + OrganizationMembership upsert every
    // other TENANT_MEMBER acceptance goes through — organizationId/role
    // come only from the invitation record.
    await acceptInvitation(token, invitation.email, createdUserId);

    // Safe to sign in immediately: emailVerified was already set true
    // above, so requireEmailVerification's block in signInEmail never
    // triggers — no /verify-email detour for this brand-new account.
    let signInResponse: Response;
    try {
        signInResponse = await auth.api.signInEmail({
            body: { email: invitation.email, password: input.password },
            asResponse: true,
        });
    } catch (err) {
        throw friendlyAuthError(err);
    }

    return { setCookies: signInResponse.headers.getSetCookie() };
}
