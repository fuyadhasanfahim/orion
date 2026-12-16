import { listWindow, type ListPage } from "../../core/pagination.js";
import { Prisma } from "../../generated/prisma/client.js";
import type { PaymentMethod } from "../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../core/errors.js";
import { getPlatformSettings } from "../../lib/platform-settings.js";
import { subscriptionState } from "../../lib/subscription.js";
import { PAID_PLANS, PLAN_LIMITS, amountDue, billedMonths, planPrice, type PaidPlan } from "../../lib/plans.js";
import {
    dhakaDate,
    emailMany,
    escapeHtml,
    hotelOwners,
    orionEmail,
    superAdminEmails,
    taka,
} from "../../lib/notify.js";
import type { SubmitPaymentRequestInput } from "./subscription.schema.js";

// Subscription money, manual for now: a hotel sends the fee by bKash (or
// Nagad/Rocket/bank) and submits the TrxID; a Super Admin checks it against
// the account statement and approves, which records a SubscriptionPayment and
// extends the subscription. When the bKash gateway goes live, its IPN handler
// calls applySubscriptionPayment the same way approval does.

const money = (d: Prisma.Decimal | number) => new Prisma.Decimal(d).toFixed(2);

/** TrxIDs are matched trimmed, without inner spaces, upper-case. */
export function normalizeReference(reference: string): string {
    return reference.replace(/\s+/g, "").toUpperCase();
}

const DUPLICATE_REFERENCE = "This transaction ID has already been used for an Orion payment.";

/** Rejects a TrxID that already backs a recorded payment or a live request. */
export async function assertReferenceUnused(
    db: Prisma.TransactionClient,
    method: PaymentMethod,
    reference: string,
    exceptRequestId?: string,
): Promise<void> {
    const [payment, request] = await Promise.all([
        db.subscriptionPayment.findFirst({ where: { method, reference }, select: { id: true } }),
        db.subscriptionPaymentRequest.findFirst({
            where: { method, reference, status: { not: "REJECTED" }, ...(exceptRequestId ? { id: { not: exceptRequestId } } : {}) },
            select: { id: true },
        }),
    ]);
    if (payment || request) throw new AppError(409, DUPLICATE_REFERENCE, true, "DUPLICATE_REFERENCE");
}

/** Maps the partial unique indexes to the same friendly 409 (race backstop). */
export function rethrowDuplicateReference(err: unknown): never {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        throw new AppError(409, DUPLICATE_REFERENCE, true, "DUPLICATE_REFERENCE");
    }
    throw err;
}

function addMonths(date: Date, months: number): Date {
    const next = new Date(date);
    next.setUTCMonth(next.getUTCMonth() + months);
    return next;
}

export interface ApplyPaymentInput {
    amount: string;
    method: PaymentMethod;
    months: number;
    reference: string | null;
    note: string | null;
    recordedById: string;
    // Switch the hotel to this plan at this monthly fee (payment requests);
    // omitted = keep the plan (a TRIAL hotel moves to STARTER).
    plan?: PaidPlan;
    monthlyFee?: string;
    // The request being approved — it legitimately holds the same TrxID.
    fromRequestId?: string;
}

/**
 * Records a payment and extends the subscription by `months` from the current
 * period end — or from now, if that already lapsed. Must run in a transaction.
 */
export async function applySubscriptionPayment(
    tx: Prisma.TransactionClient,
    organizationId: string,
    input: ApplyPaymentInput,
): Promise<{ paymentId: string; periodEnd: Date }> {
    await tx.$queryRaw`SELECT id FROM organization WHERE id = ${organizationId} FOR UPDATE`;
    const org = await tx.organization.findUnique({ where: { id: organizationId } });
    if (!org) throw new AppError(404, "Organization not found");
    if (input.reference) await assertReferenceUnused(tx, input.method, input.reference, input.fromRequestId);

    const now = new Date();
    const periodStart = org.currentPeriodEnd && org.currentPeriodEnd > now ? org.currentPeriodEnd : now;
    const periodEnd = addMonths(periodStart, input.months);
    const payment = await tx.subscriptionPayment
        .create({
            data: {
                organizationId,
                amount: input.amount,
                method: input.method,
                reference: input.reference,
                note: input.note,
                months: input.months,
                periodStart,
                periodEnd,
                recordedById: input.recordedById,
            },
        })
        .catch(rethrowDuplicateReference);
    await tx.organization.update({
        where: { id: organizationId },
        data: {
            currentPeriodEnd: periodEnd,
            subscriptionStatus: "ACTIVE",
            ...(input.plan
                ? { plan: input.plan, monthlyFee: input.monthlyFee }
                : org.plan === "TRIAL"
                  ? { plan: "STARTER" }
                  : {}),
        },
    });
    return { paymentId: payment.id, periodEnd };
}

// ─── Hotel side ─────────────────────────────────────────────────────────────

async function usage(organizationId: string) {
    const [rooms, staff, invites] = await Promise.all([
        prisma.room.count({ where: { organizationId } }),
        prisma.organizationMembership.count({ where: { organizationId, role: { not: "OWNER" } } }),
        prisma.invitation.count({
            where: { organizationId, type: "TENANT_MEMBER", status: "PENDING", expiresAt: { gt: new Date() } },
        }),
    ]);
    return { rooms, staff: staff + invites };
}

export { usage as subscriptionUsage };

function requestItem(r: Prisma.SubscriptionPaymentRequestGetPayload<{ include: { submittedBy: { select: { name: true } } } }>) {
    return {
        id: r.id,
        plan: r.plan,
        months: r.months,
        amount: money(r.amount),
        method: r.method,
        reference: r.reference,
        senderNumber: r.senderNumber,
        note: r.note,
        status: r.status,
        submittedBy: r.submittedBy.name,
        submittedAt: r.submittedAt.toISOString(),
        reviewedAt: r.reviewedAt?.toISOString() ?? null,
        reviewNote: r.reviewNote,
    };
}

export async function getHotelSubscription(
    organizationId: string,
    requestPage?: ListPage,
    paymentPage?: ListPage,
) {
    const settings = await getPlatformSettings();
    const org = await prisma.organization.findUniqueOrThrow({ where: { id: organizationId } });
    const [current, requests, payments, pending] = await Promise.all([
        usage(organizationId),
        listWindow(requestPage, 20, (window) => prisma.subscriptionPaymentRequest.findMany({
            where: { organizationId },
            orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
            include: { submittedBy: { select: { name: true } } },
            ...window,
        }), () => prisma.subscriptionPaymentRequest.count({ where: { organizationId } })),
        listWindow(paymentPage, 20, (window) => prisma.subscriptionPayment.findMany({
            where: { organizationId },
            orderBy: [{ paidAt: "desc" }, { id: "desc" }],
            ...window,
        }), () => prisma.subscriptionPayment.count({ where: { organizationId } })),
        requestPage ? prisma.subscriptionPaymentRequest.findFirst({
            where: { organizationId, status: "PENDING" },
            include: { submittedBy: { select: { name: true } } },
        }) : undefined,
    ]);
    return {
        state: subscriptionState(org, settings),
        monthlyFee: money(org.monthlyFee),
        usage: current,
        limits: { maxRooms: PLAN_LIMITS[org.plan].maxRooms, maxStaff: PLAN_LIMITS[org.plan].maxStaff },
        plans: PAID_PLANS.map((plan) => ({
            plan,
            label: PLAN_LIMITS[plan].label,
            monthlyPrice: money(planPrice(plan, settings)),
            maxRooms: PLAN_LIMITS[plan].maxRooms,
            maxStaff: PLAN_LIMITS[plan].maxStaff,
            highlights: PLAN_LIMITS[plan].highlights,
        })),
        payTo: {
            bkashNumber: settings.bkashNumber,
            bkashAccountType: settings.bkashAccountType,
            instructions: settings.paymentInstructions,
            supportPhone: settings.supportPhone,
            supportEmail: settings.supportEmail,
        },
        requestPagination: requests.pagination,
        paymentPagination: payments.pagination,
        pendingRequest: requestPage ? (pending ? requestItem(pending) : null) : undefined,
        requests: requests.rows.map(requestItem),
        payments: payments.rows.map((p) => ({
            id: p.id,
            amount: money(p.amount),
            method: p.method,
            reference: p.reference,
            months: p.months,
            periodStart: p.periodStart.toISOString(),
            periodEnd: p.periodEnd.toISOString(),
            paidAt: p.paidAt.toISOString(),
        })),
    };
}

export async function submitPaymentRequest(
    organizationId: string,
    userId: string,
    input: SubmitPaymentRequestInput,
) {
    const reference = normalizeReference(input.reference);
    const created = await prisma.$transaction(async (tx) => {
        // Serializes a hotel's submissions so "one pending at a time" holds.
        await tx.$queryRaw`SELECT id FROM organization WHERE id = ${organizationId} FOR UPDATE`;
        const pending = await tx.subscriptionPaymentRequest.findFirst({
            where: { organizationId, status: "PENDING" },
            select: { id: true },
        });
        if (pending) {
            throw new AppError(409, "A payment is already waiting for review. We'll confirm it shortly — or withdraw it to submit a corrected one.");
        }
        await assertReferenceUnused(tx, input.method, reference);
        return tx.subscriptionPaymentRequest
            .create({
                data: {
                    organizationId,
                    plan: input.plan,
                    months: input.months,
                    amount: input.amount,
                    method: input.method,
                    reference,
                    senderNumber: input.senderNumber || null,
                    note: input.note || null,
                    submittedById: userId,
                },
                include: { submittedBy: { select: { name: true } }, organization: { select: { name: true } } },
            })
            .catch(rethrowDuplicateReference);
    });

    const settings = await getPlatformSettings();
    const expected = amountDue(planPrice(created.plan as PaidPlan, settings), created.months);
    const mismatch = Number(created.amount) !== expected;
    emailMany(
        await superAdminEmails(),
        `Payment to verify: ${created.organization.name} — ${taka(created.amount.toString())}`,
        orionEmail(
            "A hotel submitted a subscription payment",
            `<p><b>${escapeHtml(created.organization.name)}</b> says they paid <b>${taka(created.amount.toString())}</b> by ${created.method} for ${PLAN_LIMITS[created.plan].label}, ${created.months} month(s).</p>
<p>TrxID: <b>${escapeHtml(created.reference)}</b>${created.senderNumber ? `<br/>From: ${escapeHtml(created.senderNumber)}` : ""}<br/>Submitted by: ${escapeHtml(created.submittedBy.name)}</p>
${mismatch ? `<p style="color:#b91c1c">Expected ${taka(expected)} for this plan — check the amount before approving.</p>` : ""}
<p>Match it against the bKash statement, then approve or reject it.</p>`,
            { label: "Review payment", path: "/admin/subscriptions", app: "admin" },
        ),
    );
    return requestItem(created);
}

export async function withdrawPaymentRequest(organizationId: string, requestId: string, userId: string) {
    const result = await prisma.subscriptionPaymentRequest.updateMany({
        where: { id: requestId, organizationId, status: "PENDING" },
        data: { status: "REJECTED", reviewNote: "Withdrawn by the hotel", reviewedAt: new Date(), reviewedById: userId },
    });
    if (result.count === 0) throw new AppError(404, "No pending payment to withdraw");
}

// ─── Super Admin side ───────────────────────────────────────────────────────

type RequestStatus = "PENDING" | "APPROVED" | "REJECTED";

export async function listPaymentRequests(status?: RequestStatus) {
    return (await listPaymentRequestsPage(status)).requests;
}

export async function listPaymentRequestsPage(status: RequestStatus | undefined, page?: ListPage) {
    const settings = await getPlatformSettings();
    const where = status ? { status } : {};
    const { rows, pagination } = await listWindow(page, 200, (window) => prisma.subscriptionPaymentRequest.findMany({
        where,
        orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
        ...window,
        include: {
            submittedBy: { select: { name: true } },
            reviewedBy: { select: { name: true } },
            organization: { select: { id: true, name: true, plan: true, currentPeriodEnd: true } },
        },
    }), () => prisma.subscriptionPaymentRequest.count({ where }));
    const requests = rows.map((r) => {
        const expected = amountDue(planPrice(r.plan as PaidPlan, settings), r.months);
        return {
            ...requestItem(r),
            organization: {
                id: r.organization.id,
                name: r.organization.name,
                plan: r.organization.plan,
                currentPeriodEnd: r.organization.currentPeriodEnd?.toISOString() ?? null,
            },
            expectedAmount: money(expected),
            amountMatches: Number(r.amount) === expected,
            reviewedBy: r.reviewedBy?.name ?? null,
        };
    });
    const pendingCount = page
        ? status === "PENDING"
            ? pagination?.total
            : await prisma.subscriptionPaymentRequest.count({ where: { status: "PENDING" } })
        : undefined;
    return { requests, pagination, pendingCount };
}

export async function approvePaymentRequest(
    requestId: string,
    admin: { id: string; name: string },
    input: { amount?: string; note?: string },
) {
    const settings = await getPlatformSettings();
    const { request, periodEnd } = await prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<{ id: string }[]>`
            SELECT id FROM subscription_payment_request WHERE id = ${requestId} AND status = 'PENDING' FOR UPDATE`;
        if (locked.length === 0) throw new AppError(409, "This payment was already reviewed or withdrawn.");
        const request = await tx.subscriptionPaymentRequest.findUniqueOrThrow({
            where: { id: requestId },
            include: { organization: { select: { name: true } } },
        });
        const plan = request.plan as PaidPlan;
        const { paymentId, periodEnd } = await applySubscriptionPayment(tx, request.organizationId, {
            amount: input.amount ?? request.amount.toFixed(2),
            method: request.method,
            months: request.months,
            reference: request.reference,
            fromRequestId: request.id,
            note: input.note || `Approved payment request (${billedMonths(request.months)} billed month(s))`,
            recordedById: admin.id,
            plan,
            monthlyFee: money(planPrice(plan, settings)),
        });
        await tx.subscriptionPaymentRequest.update({
            where: { id: requestId },
            data: {
                status: "APPROVED",
                reviewedById: admin.id,
                reviewedAt: new Date(),
                reviewNote: input.note || null,
                subscriptionPaymentId: paymentId,
            },
        });
        await tx.activityLog.create({
            data: {
                organizationId: request.organizationId,
                actorId: admin.id,
                actorName: `${admin.name} (Orion)`,
                action: "subscription.payment",
                category: "settings",
                entityId: request.organizationId,
                summary: `Orion subscription paid: ${taka(input.amount ?? request.amount.toString())} for ${PLAN_LIMITS[plan].label}, ${request.months} month(s) (TrxID ${request.reference})`,
            },
        });
        return { request, periodEnd };
    });

    emailMany(
        (await hotelOwners(request.organizationId)).map((o) => o.email),
        "Your Orion payment is confirmed",
        orionEmail(
            "Payment confirmed — thank you!",
            `<p>We received your payment for <b>${escapeHtml(request.organization.name)}</b> (TrxID ${escapeHtml(request.reference)}).</p>
<p>Plan: <b>${PLAN_LIMITS[request.plan].label}</b><br/>Active until: <b>${dhakaDate(periodEnd)}</b></p>`,
            { label: "Open Orion", path: "/dashboard" },
        ),
    );
    return { periodEnd: periodEnd.toISOString() };
}

export async function rejectPaymentRequest(requestId: string, admin: { id: string; name: string }, reason: string) {
    const request = await prisma.subscriptionPaymentRequest.findUnique({
        where: { id: requestId },
        include: { organization: { select: { name: true } } },
    });
    const result = await prisma.subscriptionPaymentRequest.updateMany({
        where: { id: requestId, status: "PENDING" },
        data: { status: "REJECTED", reviewedById: admin.id, reviewedAt: new Date(), reviewNote: reason },
    });
    if (!request || result.count === 0) throw new AppError(409, "This payment was already reviewed or withdrawn.");

    emailMany(
        (await hotelOwners(request.organizationId)).map((o) => o.email),
        "We couldn't confirm your Orion payment",
        orionEmail(
            "We couldn't confirm your payment",
            `<p>The payment you submitted for <b>${escapeHtml(request.organization.name)}</b> (TrxID ${escapeHtml(request.reference)}) couldn't be verified.</p>
<p>Reason: ${escapeHtml(reason)}</p><p>Please check the transaction ID and submit it again, or contact Orion support.</p>`,
            { label: "Open subscription", path: "/subscription" },
        ),
    );
}
