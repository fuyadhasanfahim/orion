import { listWindow, type ListPage } from "../../core/pagination.js";
import { Prisma } from "../../generated/prisma/client.js";
import type { ReservationStatus } from "../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../core/errors.js";
import { todayBusinessDate } from "../../lib/business-date.js";
import { formatCalendarDate } from "../reservations/reservation.service.js";
import { addBusinessDays } from "../../lib/business-date.js";
import type { CreateChargeInput, CreatePaymentInput, DiscountInput } from "./billing.schema.js";
import { chargeCompanyAccount } from "../companies/company.service.js";
import { renderInvoiceEmail } from "../../emails/guest-emails.js";
import { sendMail } from "../../lib/mailer.js";
import type {
    Folio,
    FolioCharge,
    FolioLine,
    FolioPayment,
    FolioTotals,
    InvoiceDetail,
    InvoiceListItem,
    OpenFolioItem,
    PaymentReceipt,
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
} satisfies Prisma.ReservationInclude;

// The stay plus its *active* invoice (a voided invoice no longer bills it).
type FolioReservation = Prisma.ReservationGetPayload<{ include: typeof FOLIO_INCLUDE }> & {
    invoice: Prisma.InvoiceGetPayload<object> | null;
};

/** The stay's current (non-voided) invoice, if any. */
export function findActiveInvoice(db: Prisma.TransactionClient, reservationId: string) {
    return db.invoice.findFirst({ where: { reservationId, voidedAt: null } });
}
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
        companyId: p.companyId,
        amount: money(p.amount),
        receiptNumber: p.receiptNumber,
        reference: p.reference,
        note: p.note,
        receivedBy: p.receivedBy.name,
        receivedAt: p.receivedAt.toISOString(),
        voided: voidInfo(p),
    };
}

function netPayments(
    payments: { type: string; method?: string; amount: Decimal; voidedAt: Date | null }[],
) {
    const active = payments.filter((p) => !p.voidedAt);
    const paid = sum(active.filter((p) => p.type === "PAYMENT").map((p) => p.amount));
    const refunded = sum(active.filter((p) => p.type === "REFUND").map((p) => p.amount));
    // Money actually received — what a refund can give back. A city-ledger
    // transfer settles the folio but put no money in the drawer.
    const received = sum(
        active
            .filter((p) => p.type === "PAYMENT" && p.method !== "CITY_LEDGER")
            .map((p) => p.amount),
    );
    return { paid, refunded, received };
}

const nightsLabel = (n: number) => (n === 1 ? "1 night" : `${n} nights`);

// The room charge as invoice lines: one per run of consecutive nights at the
// same rate (a weekend or season splits the stay). A single run reads like
// before; several runs carry their dates. A stay that sold no nights
// (cancelled / no-show) gets one zero line so the folio still shows the room.
function roomLines(r: FolioReservation): FolioLine[] {
    const room = `Room ${r.room.roomNumber} · ${r.room.roomType.name}`;
    const rates = ROOM_BILLED_STATUSES.has(r.status) ? r.nightlyRates : [];
    if (rates.length === 0) {
        return [
            {
                description: `${room} · 0 nights`,
                quantity: 0,
                unitPrice: money(r.nightlyRate),
                amount: money(ZERO),
            },
        ];
    }
    const checkIn = formatCalendarDate(r.checkInDate);
    const runs: { start: number; nights: number; rate: Decimal }[] = [];
    rates.forEach((rate, i) => {
        const last = runs[runs.length - 1];
        if (last && last.rate.equals(rate)) last.nights++;
        else runs.push({ start: i, nights: 1, rate });
    });
    return runs.map((run) => ({
        description:
            runs.length === 1
                ? `${room} · ${nightsLabel(run.nights)}`
                : `${room} · ${nightsLabel(run.nights)} (${addBusinessDays(checkIn, run.start)} → ${addBusinessDays(checkIn, run.start + run.nights)})`,
        quantity: run.nights,
        unitPrice: money(run.rate),
        amount: money(run.rate.times(run.nights)),
    }));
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

function invoiceLines(room: FolioLine[], charges: FolioCharge[]): FolioLine[] {
    return [
        ...room.filter((line) => line.quantity > 0),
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
    const room = roomLines(r);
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
        const subtotal = sum(room.map((line) => new Prisma.Decimal(line.amount))).plus(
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
        roomCharges: room,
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
        invoiceLines(folio.roomCharges, folio.charges).length,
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
        invoice: await findActiveInvoice(db, reservationId),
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
        assertNotInvoiced(await findActiveInvoice(tx, reservationId));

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
        assertNotInvoiced(await findActiveInvoice(tx, reservationId));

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
            const { received, refunded } = netPayments(payments);
            const refundable = received.minus(refunded);
            if (amount.greaterThan(refundable)) {
                throw new AppError(
                    409,
                    `Can't refund more than has been received (৳${money(refundable)} refundable).`,
                );
            }
        }

        if (input.method === "CITY_LEDGER") {
            const balance = new Prisma.Decimal(
                buildFolio(await loadFolioReservation(tx, organizationId, reservationId)).totals
                    .balance,
            );
            if (amount.greaterThan(balance)) {
                throw new AppError(
                    409,
                    `Only the outstanding balance (৳${money(Prisma.Decimal.max(balance, 0))}) can be moved to a company account.`,
                );
            }
            await chargeCompanyAccount(tx, organizationId, input.companyId!, amount);
        }

        // Serialize receipt issuance across the hotel's folios. Read the last
        // number after acquiring the lock and include voided receipts in the sequence.
        await tx.$queryRaw`SELECT id FROM organization WHERE id = ${organizationId} FOR NO KEY UPDATE`;
        const receivedAt = new Date();
        const month = todayBusinessDate(receivedAt).slice(2, 7).replace("-", "");
        const prefix = `RCT-${month}-`;
        const nextReceipt = await tx.$queryRaw<[{ sequence: bigint }]>`
            SELECT COALESCE(MAX(SUBSTRING("receiptNumber" FROM ${`^${prefix}([1-9][0-9]*)$`})::bigint), 0) + 1 AS sequence
            FROM payment
            WHERE "organizationId" = ${organizationId} AND "receiptNumber" LIKE ${`${prefix}%`}
        `;
        const receiptNumber = `${prefix}${nextReceipt[0].sequence}`;

        await tx.payment.create({
            data: {
                organizationId,
                reservationId,
                receiptNumber,
                receivedAt,
                type: input.type,
                method: input.method,
                companyId: input.method === "CITY_LEDGER" ? input.companyId! : null,
                amount,
                reference: input.reference || null,
                note: input.note || null,
                receivedById: userId,
            },
        });
        return buildFolio(await loadFolioReservation(tx, organizationId, reservationId));
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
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
            const { received, refunded } = netPayments(payments.filter((p) => p.id !== paymentId));
            if (refunded.greaterThan(received)) {
                throw new AppError(
                    409,
                    "Refunds on this stay exceed what would remain paid. Void the refund first.",
                );
            }
        }

        // Undoing a city-ledger transfer takes the amount back off the company.
        if (payment.companyId) {
            await tx.$queryRaw`SELECT id FROM company WHERE id = ${payment.companyId} FOR UPDATE`;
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
        const lines = invoiceLines(folio.roomCharges, folio.charges);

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
    return (await listOpenFoliosPage(organizationId)).rows;
}

export async function listOpenFoliosPage(organizationId: string, page?: ListPage) {
    const { room, organization, charges: chargesArgs, payments: paymentsArgs } = FOLIO_INCLUDE;
    const where: Prisma.ReservationWhereInput = {
            organizationId,
            invoices: { none: { voidedAt: null } },
            OR: [
                { status: { in: ["CHECKED_IN", "CHECKED_OUT"] } },
                { charges: { some: {} } },
                { payments: { some: {} } },
            ],
        };
    const { rows: reservations, pagination } = await listWindow(page, 500, (window) =>
        prisma.reservation.findMany({
            where,
            include: { room, organization },
            orderBy: [{ checkInDate: "desc" }, { id: "desc" }],
            ...window,
        }), () => prisma.reservation.count({ where }));
    const ids = reservations.map((r) => r.id);
    const [charges, payments] = await Promise.all([
        prisma.folioCharge.findMany({ where: { reservationId: { in: ids } }, ...chargesArgs }),
        prisma.payment.findMany({ where: { reservationId: { in: ids } }, ...paymentsArgs }),
    ]);

    const rows = reservations.map((r) => {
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
    return { rows, pagination };
}

export async function listInvoices(organizationId: string): Promise<InvoiceListItem[]> {
    return (await listInvoicesPage(organizationId)).rows;
}

export async function listInvoicesPage(organizationId: string, page?: ListPage) {
    const where = { organizationId };
    const { rows: invoices, pagination } = await listWindow(page, 500, (window) =>
        prisma.invoice.findMany({
            where,
            include: {
                voidedBy: USER_NAME,
                reservation: {
                    select: { payments: { select: { type: true, amount: true, voidedAt: true } } },
                },
            },
            orderBy: [{ issuedAt: "desc" }, { id: "desc" }],
            ...window,
        }), () => prisma.invoice.count({ where }));
    const rows = invoices.map((inv) => {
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
            // A voided invoice bills nothing.
            balance: money(inv.voidedAt ? ZERO : inv.total.minus(net)),
            voided: invoiceVoid(inv),
        };
    });
    return { rows, pagination };
}

function invoiceVoid(inv: {
    voidedAt: Date | null;
    voidReason: string | null;
    voidedBy: { name: string } | null;
}) {
    return inv.voidedAt
        ? {
              at: inv.voidedAt.toISOString(),
              by: inv.voidedBy?.name ?? "",
              reason: inv.voidReason ?? "",
          }
        : null;
}

export async function getInvoice(organizationId: string, id: string): Promise<InvoiceDetail> {
    const inv = await prisma.invoice.findFirst({
        where: { id, organizationId },
        include: {
            lines: { orderBy: { position: "asc" } },
            issuedBy: USER_NAME,
            voidedBy: USER_NAME,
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
        voided: invoiceVoid(inv),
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
            // A voided invoice bills nothing (same rule as the list).
            balance: money(inv.voidedAt ? ZERO : inv.total.minus(paid).plus(refunded)),
        },
        // Voided payments stay off the printed invoice.
        payments: inv.reservation.payments.filter((p) => !p.voidedAt).map(toFolioPayment),
    };
}

// ─── Discounts ──────────────────────────────────────────────────────────────

/**
 * Adds a discount line (negative, one unit) to an open folio. A percentage
 * is taken of the current subtotal (room + charges, after earlier
 * discounts); the subtotal can never go below zero. SC and VAT then apply to
 * the discounted subtotal.
 */
export async function applyDiscount(
    organizationId: string,
    reservationId: string,
    userId: string,
    input: DiscountInput,
    // Holds billing.discount_override: may go past the hotel's limit.
    canExceedLimit = false,
): Promise<Folio & { discountOverLimit: boolean }> {
    return prisma.$transaction(async (tx) => {
        await lockReservation(tx, organizationId, reservationId);
        const r = await loadFolioReservation(tx, organizationId, reservationId);
        assertNotInvoiced(r.invoice);
        const subtotal = new Prisma.Decimal(buildFolio(r).totals.subtotal);
        const value = new Prisma.Decimal(input.value);
        if (input.kind === "PERCENT" && value.greaterThan(100)) {
            throw new AppError(422, "A percentage discount can't exceed 100%.");
        }
        const amount = round2(
            input.kind === "PERCENT" ? subtotal.times(value).dividedBy(100) : value,
        );
        if (amount.lessThanOrEqualTo(0))
            throw new AppError(409, "There's nothing to discount yet.");
        if (amount.greaterThan(subtotal)) {
            throw new AppError(
                409,
                `The discount can't exceed the subtotal (৳${money(subtotal)}).`,
            );
        }
        // The limit is a share of the stay's subtotal, whichever way it's entered.
        const { maxDiscountPercent } = await tx.organization.findUniqueOrThrow({
            where: { id: organizationId },
            select: { maxDiscountPercent: true },
        });
        const overLimit = amount.times(100).greaterThan(subtotal.times(maxDiscountPercent));
        if (overLimit && !canExceedLimit) {
            throw new AppError(
                403,
                `Discounts above ${maxDiscountPercent.toString()}% of the bill need someone allowed to give large discounts (the owner or an admin).`,
                true,
                "DISCOUNT_LIMIT",
            );
        }
        const label = input.kind === "PERCENT" ? `Discount ${value.toString()}%` : "Discount";
        await tx.folioCharge.create({
            data: {
                organizationId,
                reservationId,
                category: "DISCOUNT",
                description: `${label} — ${input.reason}`,
                quantity: 1,
                unitPrice: amount.negated(),
                amount: amount.negated(),
                serviceDate: new Date(`${todayBusinessDate()}T00:00:00.000Z`),
                postedById: userId,
            },
        });
        return {
            ...buildFolio(await loadFolioReservation(tx, organizationId, reservationId)),
            discountOverLimit: overLimit,
        };
    });
}

// ─── Voiding an invoice ─────────────────────────────────────────────────────

/**
 * Cancels an issued invoice (it keeps its number, marked VOID) and reopens
 * the folio so charges and dates can be corrected and a new invoice issued
 * under the next number. Payments are untouched.
 */
export async function voidInvoice(
    organizationId: string,
    invoiceId: string,
    userId: string,
    reason: string,
): Promise<{ number: string; reservationId: string; guestName: string }> {
    return prisma.$transaction(async (tx) => {
        const inv = await tx.invoice.findFirst({ where: { id: invoiceId, organizationId } });
        if (!inv) throw new AppError(404, "Invoice not found");
        await lockReservation(tx, organizationId, inv.reservationId);
        if (inv.voidedAt) throw new AppError(409, `Invoice ${inv.number} is already void.`);
        await tx.invoice.update({
            where: { id: inv.id },
            data: { voidedAt: new Date(), voidedById: userId, voidReason: reason },
        });
        return { number: inv.number, reservationId: inv.reservationId, guestName: inv.guestName };
    });
}

// ─── Receipts ───────────────────────────────────────────────────────────────

export async function getReceipt(
    organizationId: string,
    paymentId: string,
): Promise<PaymentReceipt> {
    return prisma.$transaction(async (tx) => {
        const asOf = new Date().toISOString();
        const payment = await tx.payment.findFirst({
            where: { id: paymentId, organizationId },
            include: { receivedBy: USER_NAME, voidedBy: USER_NAME },
        });
        if (!payment || !payment.receiptNumber) throw new AppError(404, "Receipt not found");

        const hotel = await tx.organization.findUniqueOrThrow({
            where: { id: organizationId },
            select: {
                name: true,
                address: true,
                city: true,
                phone: true,
                email: true,
                vatRegistrationNo: true,
            },
        });
        const company = payment.companyId
            ? await tx.company.findFirst({
                  where: { id: payment.companyId, organizationId },
                  select: { name: true },
              })
            : null;
        const reservation = await loadFolioReservation(tx, organizationId, payment.reservationId);
        const folio = buildFolioBase(reservation);
        const charges = folio.charges
            .filter((charge) => !charge.voided)
            .map(({ id, category, description, serviceDate, quantity, unitPrice, amount }) => ({
                id, category, description, serviceDate, quantity, unitPrice, amount,
            }));
        const payments = folio.payments
            .filter((entry) => !entry.voided)
            .map(({ id, receiptNumber, type, method, amount, reference, receivedAt }) => ({
                id, receiptNumber, type, method, amount, reference, receivedAt,
            }));

        return {
            id: payment.id,
            receiptNumber: payment.receiptNumber,
            type: payment.type,
            method: payment.method,
            companyName: company?.name ?? null,
            amount: money(payment.amount),
            reference: payment.reference,
            note: payment.note,
            receivedAt: payment.receivedAt.toISOString(),
            receivedBy: payment.receivedBy.name,
            voided: voidInfo(payment),
            hotel,
            guest: { name: reservation.guestName, phone: reservation.guestPhone },
            stay: {
                reservationId: payment.reservationId,
                roomNumber: folio.reservation.roomNumber,
                checkInDate: folio.reservation.checkInDate,
                checkOutDate: folio.reservation.checkOutDate,
            },
            folioTotal: folio.totals.total,
            folioBalance: folio.totals.balance,
            breakdown: {
                asOf,
                roomCharges: folio.roomCharges.filter((charge) => charge.quantity > 0),
                extraCharges: charges.filter((charge) => charge.category !== "DISCOUNT"),
                discounts: charges.filter((charge) => charge.category === "DISCOUNT"),
                payments,
                totals: folio.totals,
                invoiceNumber: folio.invoice?.number ?? null,
            },
        };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

// ─── Emailing an invoice ────────────────────────────────────────────────────

/** Emails the invoice to the guest (or another address, e.g. their company). */
export async function emailInvoice(
    organizationId: string,
    invoiceId: string,
    to?: string,
): Promise<{ number: string; to: string; reservationId: string }> {
    const inv = await getInvoice(organizationId, invoiceId);
    if (inv.voided) throw new AppError(409, `Invoice ${inv.number} is void.`);
    const recipient = to ?? inv.guest.email;
    if (!recipient)
        throw new AppError(422, "The guest has no email address — enter one to send to.");
    const { vatRegistrationNo, ...contact } = inv.hotel;
    const html = await renderInvoiceEmail({
        hotel: { ...contact, vatRegistrationNo },
        number: inv.number,
        issuedAt: todayBusinessDate(new Date(inv.issuedAt)),
        guestName: inv.guest.name,
        roomNumber: inv.roomNumber,
        checkInDate: inv.checkInDate,
        checkOutDate: inv.checkOutDate,
        lines: inv.lines,
        totals: inv.totals,
    });
    try {
        await sendMail({
            to: recipient,
            subject: `Invoice ${inv.number} — ${inv.hotel.name}`,
            html,
        });
    } catch {
        throw new AppError(502, "The email couldn't be sent. Try again in a moment.");
    }
    return { number: inv.number, to: recipient, reservationId: inv.reservationId };
}
