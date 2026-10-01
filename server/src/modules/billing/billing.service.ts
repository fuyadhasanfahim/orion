import { Prisma } from "../../generated/prisma/client.js";
import type { ReservationStatus } from "../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../core/errors.js";
import { todayBusinessDate } from "../../lib/business-date.js";
import { computeNights, formatCalendarDate } from "../reservations/reservation.service.js";
import type { CreateChargeInput, CreatePaymentInput } from "./billing.schema.js";
import type {
    Folio,
    FolioCharge,
    FolioLine,
    FolioPayment,
    FolioTotals,
    InvoiceDetail,
    InvoiceListItem,
    OpenFolioItem,
} from "./billing.types.js";

type Decimal = Prisma.Decimal;
const ZERO = new Prisma.Decimal(0);

// Stays that are billed for their nights. A cancelled or no-show booking has
// no room charge; a cancellation/no-show fee is posted as a normal charge.
const ROOM_BILLED_STATUSES: ReadonlySet<ReservationStatus> = new Set([
    "PENDING",
    "CONFIRMED",
    "CHECKED_IN",
    "CHECKED_OUT",
]);

// Invoices are final bills — not before the guest has arrived.
const NOT_YET_INVOICEABLE: ReadonlySet<ReservationStatus> = new Set(["PENDING", "CONFIRMED"]);

// ─── Money math ─────────────────────────────────────────────────────────────

function round2(value: Decimal): Decimal {
    return value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

function money(value: Decimal): string {
    return value.toFixed(2);
}

function sum(values: Decimal[]): Decimal {
    return values.reduce((acc, v) => acc.plus(v), ZERO);
}

// Service charge on the subtotal; VAT on subtotal + service charge (NBR
// treats the service charge as part of the taxable value). Each rounded to
// the paisa, half-up, so the printed lines always add up to the total.
export function computeTotals(
    subtotal: Decimal,
    serviceChargeRate: Decimal,
    vatRate: Decimal,
): { serviceCharge: Decimal; vatAmount: Decimal; total: Decimal } {
    const serviceCharge = round2(subtotal.times(serviceChargeRate).dividedBy(100));
    const vatAmount = round2(subtotal.plus(serviceCharge).times(vatRate).dividedBy(100));
    return { serviceCharge, vatAmount, total: subtotal.plus(serviceCharge).plus(vatAmount) };
}

// ─── Loading ────────────────────────────────────────────────────────────────

const USER_NAME = { select: { name: true } } as const;

const FOLIO_INCLUDE = {
    room: { select: { roomNumber: true, roomType: { select: { name: true } } } },
    organization: { select: { vatRate: true, serviceChargeRate: true } },
    charges: {
        orderBy: { createdAt: "asc" },
        include: { postedBy: USER_NAME, voidedBy: USER_NAME },
    },
    payments: {
        orderBy: { receivedAt: "asc" },
        include: { receivedBy: USER_NAME, voidedBy: USER_NAME },
    },
    invoice: true,
} satisfies Prisma.ReservationInclude;

type FolioReservation = Prisma.ReservationGetPayload<{ include: typeof FOLIO_INCLUDE }>;
type PaymentRow = FolioReservation["payments"][number];

function voidInfo(row: {
    voidedAt: Date | null;
    voidReason: string | null;
    voidedBy: { name: string } | null;
}): FolioCharge["voided"] {
    if (!row.voidedAt) return null;
    return {
        at: row.voidedAt.toISOString(),
        by: row.voidedBy?.name ?? "",
        reason: row.voidReason ?? "",
    };
}

function toFolioPayment(p: PaymentRow): FolioPayment {
    return {
        id: p.id,
        type: p.type,
        method: p.method,
        amount: money(p.amount),
        reference: p.reference,
        note: p.note,
        receivedBy: p.receivedBy.name,
        receivedAt: p.receivedAt.toISOString(),
        voided: voidInfo(p),
    };
}

function netPayments(payments: { type: string; amount: Decimal; voidedAt: Date | null }[]) {
    const active = payments.filter((p) => !p.voidedAt);
    const paid = sum(active.filter((p) => p.type === "PAYMENT").map((p) => p.amount));
    const refunded = sum(active.filter((p) => p.type === "REFUND").map((p) => p.amount));
    return { paid, refunded };
}

function roomLine(r: FolioReservation): FolioLine {
    const nights = ROOM_BILLED_STATUSES.has(r.status)
        ? computeNights(r.checkInDate, r.checkOutDate)
        : 0;
    return {
        // Stay dates are on the folio/invoice header; the line just says what was sold.
        description: `Room ${r.room.roomNumber} · ${r.room.roomType.name} · ${nights === 1 ? "1 night" : `${nights} nights`}`,
        quantity: nights,
        unitPrice: money(r.nightlyRate),
        amount: money(r.nightlyRate.times(nights)),
    };
}

// The one rule for "can this stay be invoiced now?" — shown in the UI as the
// reason the button is disabled, and enforced by issueInvoice.
function invoiceBlockedReason(r: FolioReservation, invoiceLineCount: number): string | null {
    if (r.invoice) return `Already invoiced as ${r.invoice.number}.`;
    if (NOT_YET_INVOICEABLE.has(r.status)) {
        return "The final invoice can be issued once the guest has checked in. Advance payments can be recorded now.";
    }
    if (invoiceLineCount === 0) return "There's nothing to invoice on this stay yet.";
    return null;
}

function invoiceLines(room: FolioLine, charges: FolioCharge[]): FolioLine[] {
    return [
        ...(room.quantity > 0 ? [room] : []),
        ...charges
            .filter((c) => !c.voided)
            .map((c) => ({
                description: c.description,
                quantity: c.quantity,
                unitPrice: c.unitPrice,
                amount: c.amount,
            })),
    ];
}

function buildFolioBase(r: FolioReservation): Folio {
    const room = roomLine(r);
    const activeCharges = r.charges.filter((c) => !c.voidedAt);
    const { paid, refunded } = netPayments(r.payments);

    // An issued invoice is the source of truth for what the stay costs;
    // before that, totals are live against the hotel's current rates.
    let totals: Omit<FolioTotals, "paid" | "refunded" | "balance">;
    let total: Decimal;
    if (r.invoice) {
        total = r.invoice.total;
        totals = {
            subtotal: money(r.invoice.subtotal),
            serviceChargeRate: money(r.invoice.serviceChargeRate),
            serviceCharge: money(r.invoice.serviceCharge),
            vatRate: money(r.invoice.vatRate),
            vatAmount: money(r.invoice.vatAmount),
            total: money(r.invoice.total),
        };
    } else {
        const subtotal = new Prisma.Decimal(room.amount).plus(
            sum(activeCharges.map((c) => c.amount)),
        );
        const { serviceChargeRate, vatRate } = r.organization;
        const computed = computeTotals(subtotal, serviceChargeRate, vatRate);
        total = computed.total;
        totals = {
            subtotal: money(subtotal),
            serviceChargeRate: money(serviceChargeRate),
            serviceCharge: money(computed.serviceCharge),
            vatRate: money(vatRate),
            vatAmount: money(computed.vatAmount),
            total: money(computed.total),
        };
    }

    return {
        reservation: {
            id: r.id,
            status: r.status,
            guestName: r.guestName,
            roomNumber: r.room.roomNumber,
            checkInDate: formatCalendarDate(r.checkInDate),
            checkOutDate: formatCalendarDate(r.checkOutDate),
        },
        roomCharge: room,
        charges: r.charges.map((c) => ({
            id: c.id,
            category: c.category,
            description: c.description,
            quantity: c.quantity,
            unitPrice: money(c.unitPrice),
            amount: money(c.amount),
            serviceDate: formatCalendarDate(c.serviceDate),
            postedBy: c.postedBy.name,
            createdAt: c.createdAt.toISOString(),
            voided: voidInfo(c),
        })),
        payments: r.payments.map(toFolioPayment),
        totals: {
            ...totals,
            paid: money(paid),
            refunded: money(refunded),
            balance: money(total.minus(paid).plus(refunded)),
        },
        invoice: r.invoice
            ? {
                  id: r.invoice.id,
                  number: r.invoice.number,
                  issuedAt: r.invoice.issuedAt.toISOString(),
              }
            : null,
        locked: r.invoice !== null,
        invoiceBlockedReason: null, // filled in below, needs the mapped charges
    };
}

// Loaded as a few sequential queries rather than one include: inside an
// interactive transaction, Prisma's pg adapter runs an include of 3+
// relations concurrently on the single transaction client (a pg deprecation
// that becomes an error in pg@9). Each query here includes at most two.
function buildFolio(r: FolioReservation): Folio {
    const folio = buildFolioBase(r);
    folio.invoiceBlockedReason = invoiceBlockedReason(
        r,
        invoiceLines(folio.roomCharge, folio.charges).length,
    );
    return folio;
}

async function loadFolioReservation(
    db: Prisma.TransactionClient,
    organizationId: string,
    reservationId: string,
): Promise<FolioReservation> {
    const { room, organization, charges, payments } = FOLIO_INCLUDE;
    const base = await db.reservation.findFirst({
        where: { id: reservationId, organizationId },
        include: { room, organization },
    });
    if (!base) throw new AppError(404, "Reservation not found");
    return {
        ...base,
        invoice: await db.invoice.findUnique({ where: { reservationId } }),
        charges: await db.folioCharge.findMany({ where: { reservationId }, ...charges }),
        payments: await db.payment.findMany({ where: { reservationId }, ...payments }),
    };
}

// Serializes every money write on one reservation (charges, payments,
// voids, invoice issue) so e.g. a charge can't slip in between the invoice's
// snapshot and its commit, and refund limits see a consistent balance.
async function lockReservation(
    tx: Prisma.TransactionClient,
    organizationId: string,
    reservationId: string,
): Promise<void> {
    const rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM reservation
        WHERE id = ${reservationId} AND "organizationId" = ${organizationId}
        FOR UPDATE`;
    if (rows.length === 0) throw new AppError(404, "Reservation not found");
}

function assertNotInvoiced(invoice: { number: string } | null): void {
    if (invoice) {
        throw new AppError(
            409,
            `Invoice ${invoice.number} has been issued — charges on this stay are locked.`,
        );
    }
}

// ─── Folio ──────────────────────────────────────────────────────────────────

export async function getFolio(organizationId: string, reservationId: string): Promise<Folio> {
    return buildFolio(await loadFolioReservation(prisma, organizationId, reservationId));
}

export async function postCharge(
    organizationId: string,
    reservationId: string,
    userId: string,
    input: CreateChargeInput,
): Promise<Folio> {
    return prisma.$transaction(async (tx) => {
        await lockReservation(tx, organizationId, reservationId);
        const invoice = await tx.invoice.findUnique({ where: { reservationId } });
        assertNotInvoiced(invoice);

        const unitPrice = new Prisma.Decimal(input.unitPrice);
        await tx.folioCharge.create({
            data: {
                organizationId,
                reservationId,
                category: input.category,
                description: input.description,
                quantity: input.quantity,
                unitPrice,
                amount: unitPrice.times(input.quantity),
                serviceDate: new Date(`${input.serviceDate ?? todayBusinessDate()}T00:00:00.000Z`),
                postedById: userId,
            },
        });
        return buildFolio(await loadFolioReservation(tx, organizationId, reservationId));
    });
}

export async function voidCharge(
    organizationId: string,
    reservationId: string,
    chargeId: string,
    userId: string,
    reason: string,
): Promise<Folio> {
    return prisma.$transaction(async (tx) => {
        await lockReservation(tx, organizationId, reservationId);
        assertNotInvoiced(await tx.invoice.findUnique({ where: { reservationId } }));

        const charge = await tx.folioCharge.findFirst({
            where: { id: chargeId, reservationId, organizationId },
        });
        if (!charge) throw new AppError(404, "Charge not found");
        if (charge.voidedAt) throw new AppError(409, "This charge is already voided.");

        await tx.folioCharge.update({
            where: { id: chargeId },
            data: { voidedAt: new Date(), voidedById: userId, voidReason: reason },
        });
        return buildFolio(await loadFolioReservation(tx, organizationId, reservationId));
    });
}

// Payments stay open after the invoice — settling the balance is exactly
// what happens then.
export async function recordPayment(
    organizationId: string,
    reservationId: string,
    userId: string,
    input: CreatePaymentInput,
): Promise<Folio> {
    return prisma.$transaction(async (tx) => {
        await lockReservation(tx, organizationId, reservationId);
        const amount = new Prisma.Decimal(input.amount);

        if (input.type === "REFUND") {
            const payments = await tx.payment.findMany({ where: { reservationId } });
            const { paid, refunded } = netPayments(payments);
            const refundable = paid.minus(refunded);
            if (amount.greaterThan(refundable)) {
                throw new AppError(
                    409,
                    `Can't refund more than has been received (৳${money(refundable)} refundable).`,
                );
            }
        }

        await tx.payment.create({
            data: {
                organizationId,
                reservationId,
                type: input.type,
                method: input.method,
                amount,
                reference: input.reference || null,
                note: input.note || null,
                receivedById: userId,
            },
        });
        return buildFolio(await loadFolioReservation(tx, organizationId, reservationId));
    });
}

export async function voidPayment(
    organizationId: string,
    reservationId: string,
    paymentId: string,
    userId: string,
    reason: string,
): Promise<Folio> {
    return prisma.$transaction(async (tx) => {
        await lockReservation(tx, organizationId, reservationId);
        const payments = await tx.payment.findMany({ where: { reservationId } });
        const payment = payments.find(
            (p) => p.id === paymentId && p.organizationId === organizationId,
        );
        if (!payment) throw new AppError(404, "Payment not found");
        if (payment.voidedAt) throw new AppError(409, "This payment is already voided.");

        // Voiding a payment that was partly refunded would leave more refunded
        // than received — the refund has to be voided first.
        if (payment.type === "PAYMENT") {
            const { paid, refunded } = netPayments(payments.filter((p) => p.id !== paymentId));
            if (refunded.greaterThan(paid)) {
                throw new AppError(
                    409,
                    "Refunds on this stay exceed what would remain paid. Void the refund first.",
                );
            }
        }

        await tx.payment.update({
            where: { id: paymentId },
            data: { voidedAt: new Date(), voidedById: userId, voidReason: reason },
        });
        return buildFolio(await loadFolioReservation(tx, organizationId, reservationId));
    });
}

// ─── Invoices ───────────────────────────────────────────────────────────────

export async function issueInvoice(
    organizationId: string,
    reservationId: string,
    userId: string,
): Promise<Folio> {
    return prisma.$transaction(async (tx) => {
        await lockReservation(tx, organizationId, reservationId);
        const r = await loadFolioReservation(tx, organizationId, reservationId);
        const folio = buildFolio(r);
        if (folio.invoiceBlockedReason) throw new AppError(409, folio.invoiceBlockedReason);
        const lines = invoiceLines(folio.roomCharge, folio.charges);

        // Atomic UPDATE holds the organization row lock until commit, so two
        // hotels' clerks never race to the same number and numbers stay
        // gap-free (a rolled-back issue rolls the counter back too).
        const { invoiceSequence } = await tx.organization.update({
            where: { id: organizationId },
            data: { invoiceSequence: { increment: 1 } },
            select: { invoiceSequence: true },
        });
        const year = todayBusinessDate().slice(0, 4);
        const number = `INV-${year}-${String(invoiceSequence).padStart(5, "0")}`;

        await tx.invoice.create({
            data: {
                organizationId,
                reservationId,
                number,
                issuedById: userId,
                guestName: r.guestName,
                guestPhone: r.guestPhone,
                guestEmail: r.guestEmail,
                roomNumber: r.room.roomNumber,
                checkInDate: r.checkInDate,
                checkOutDate: r.checkOutDate,
                subtotal: folio.totals.subtotal,
                serviceChargeRate: folio.totals.serviceChargeRate,
                serviceCharge: folio.totals.serviceCharge,
                vatRate: folio.totals.vatRate,
                vatAmount: folio.totals.vatAmount,
                total: folio.totals.total,
                lines: {
                    create: lines.map((line, index) => ({ position: index + 1, ...line })),
                },
            },
        });
        return buildFolio(await loadFolioReservation(tx, organizationId, reservationId));
    });
}

// Stays with billing activity not yet invoiced: everyone in house or checked
// out, plus any earlier stay that already has a charge or (advance) payment.
export async function listOpenFolios(organizationId: string): Promise<OpenFolioItem[]> {
    const { room, organization, charges: chargesArgs, payments: paymentsArgs } = FOLIO_INCLUDE;
    const reservations = await prisma.reservation.findMany({
        where: {
            organizationId,
            invoice: null,
            OR: [
                { status: { in: ["CHECKED_IN", "CHECKED_OUT"] } },
                { charges: { some: {} } },
                { payments: { some: {} } },
            ],
        },
        include: { room, organization },
        orderBy: { checkInDate: "desc" },
        take: 500,
    });
    const ids = reservations.map((r) => r.id);
    const [charges, payments] = await Promise.all([
        prisma.folioCharge.findMany({ where: { reservationId: { in: ids } }, ...chargesArgs }),
        prisma.payment.findMany({ where: { reservationId: { in: ids } }, ...paymentsArgs }),
    ]);

    return reservations.map((r) => {
        const folio = buildFolio({
            ...r,
            invoice: null,
            charges: charges.filter((c) => c.reservationId === r.id),
            payments: payments.filter((p) => p.reservationId === r.id),
        });
        const { total, paid, refunded, balance } = folio.totals;
        return {
            reservationId: r.id,
            status: r.status,
            guestName: r.guestName,
            roomNumber: folio.reservation.roomNumber,
            checkInDate: folio.reservation.checkInDate,
            checkOutDate: folio.reservation.checkOutDate,
            total,
            paid: money(new Prisma.Decimal(paid).minus(refunded)),
            balance,
            invoiceBlockedReason: folio.invoiceBlockedReason,
        };
    });
}

export async function listInvoices(organizationId: string): Promise<InvoiceListItem[]> {
    const invoices = await prisma.invoice.findMany({
        where: { organizationId },
        include: {
            reservation: {
                select: { payments: { select: { type: true, amount: true, voidedAt: true } } },
            },
        },
        orderBy: { issuedAt: "desc" },
        take: 500,
    });
    return invoices.map((inv) => {
        const { paid, refunded } = netPayments(inv.reservation.payments);
        const net = paid.minus(refunded);
        return {
            id: inv.id,
            number: inv.number,
            issuedAt: inv.issuedAt.toISOString(),
            reservationId: inv.reservationId,
            guestName: inv.guestName,
            roomNumber: inv.roomNumber,
            total: money(inv.total),
            paid: money(net),
            balance: money(inv.total.minus(net)),
        };
    });
}

export async function getInvoice(organizationId: string, id: string): Promise<InvoiceDetail> {
    const inv = await prisma.invoice.findFirst({
        where: { id, organizationId },
        include: {
            lines: { orderBy: { position: "asc" } },
            issuedBy: USER_NAME,
            organization: {
                select: {
                    name: true,
                    address: true,
                    city: true,
                    phone: true,
                    email: true,
                    vatRegistrationNo: true,
                },
            },
            reservation: {
                select: {
                    payments: {
                        orderBy: { receivedAt: "asc" },
                        include: { receivedBy: USER_NAME, voidedBy: USER_NAME },
                    },
                },
            },
        },
    });
    if (!inv) throw new AppError(404, "Invoice not found");

    const { paid, refunded } = netPayments(inv.reservation.payments);
    return {
        id: inv.id,
        number: inv.number,
        issuedAt: inv.issuedAt.toISOString(),
        reservationId: inv.reservationId,
        issuedBy: inv.issuedBy.name,
        hotel: inv.organization,
        guest: { name: inv.guestName, phone: inv.guestPhone, email: inv.guestEmail },
        roomNumber: inv.roomNumber,
        checkInDate: formatCalendarDate(inv.checkInDate),
        checkOutDate: formatCalendarDate(inv.checkOutDate),
        lines: inv.lines.map((l) => ({
            description: l.description,
            quantity: l.quantity,
            unitPrice: money(l.unitPrice),
            amount: money(l.amount),
        })),
        totals: {
            subtotal: money(inv.subtotal),
            serviceChargeRate: money(inv.serviceChargeRate),
            serviceCharge: money(inv.serviceCharge),
            vatRate: money(inv.vatRate),
            vatAmount: money(inv.vatAmount),
            total: money(inv.total),
            paid: money(paid),
            refunded: money(refunded),
            balance: money(inv.total.minus(paid).plus(refunded)),
        },
        // Voided payments stay off the printed invoice.
        payments: inv.reservation.payments.filter((p) => !p.voidedAt).map(toFolioPayment),
    };
}
