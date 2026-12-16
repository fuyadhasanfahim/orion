import { listWindow, type ListPage } from "../../core/pagination.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../core/errors.js";
import type {
    CompanyPaymentInput,
    CreateCompanyInput,
    UpdateCompanyInput,
} from "./company.schema.js";

type Decimal = Prisma.Decimal;
type Db = Prisma.TransactionClient;
const ZERO = new Prisma.Decimal(0);
const money = (d: Decimal) => d.toFixed(2);

export interface CompanyItem {
    id: string;
    name: string;
    contactName: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    creditLimit: string | null;
    notes: string | null;
    active: boolean;
    charged: string;
    paid: string;
    balance: string;
}

export interface LedgerEntry {
    id: string;
    kind: "CHARGE" | "PAYMENT";
    at: string;
    description: string;
    // Charges: the stay it came from.
    reservationId: string | null;
    receiptNumber: string | null;
    method: string | null;
    reference: string | null;
    amount: string;
    by: string;
    voided: { at: string; by: string; reason: string } | null;
    // Running balance after this entry (voided entries leave it unchanged).
    balance: string;
}

/** Charged (city-ledger transfers) − paid (company payments), voids excluded. */
async function accountTotals(db: Db, companyIds: string[]) {
    const [charges, payments] = await Promise.all([
        db.payment.groupBy({
            by: ["companyId"],
            where: { companyId: { in: companyIds }, voidedAt: null, method: "CITY_LEDGER" },
            _sum: { amount: true },
        }),
        db.companyPayment.groupBy({
            by: ["companyId"],
            where: { companyId: { in: companyIds }, voidedAt: null },
            _sum: { amount: true },
        }),
    ]);
    return (id: string) => {
        const charged = charges.find((c) => c.companyId === id)?._sum.amount ?? ZERO;
        const paid = payments.find((p) => p.companyId === id)?._sum.amount ?? ZERO;
        return { charged, paid, balance: charged.minus(paid) };
    };
}

function toItem(
    c: Prisma.CompanyGetPayload<object>,
    totals: { charged: Decimal; paid: Decimal; balance: Decimal },
): CompanyItem {
    return {
        id: c.id,
        name: c.name,
        contactName: c.contactName,
        phone: c.phone,
        email: c.email,
        address: c.address,
        creditLimit: c.creditLimit ? money(c.creditLimit) : null,
        notes: c.notes,
        active: c.active,
        charged: money(totals.charged),
        paid: money(totals.paid),
        balance: money(totals.balance),
    };
}

function friendly(err: unknown, name?: string): unknown {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        return new AppError(409, `A company named "${name}" already exists.`);
    }
    return err;
}

async function findCompany(db: Db, organizationId: string, id: string) {
    const company = await db.company.findFirst({ where: { id, organizationId } });
    if (!company) throw new AppError(404, "Company not found");
    return company;
}

export async function listCompanies(organizationId: string): Promise<CompanyItem[]> {
    return (await listCompaniesPage(organizationId)).rows;
}

export async function listCompaniesPage(organizationId: string, page?: ListPage) {
    const where = { organizationId };
    const { rows: companies, pagination } = await listWindow(page, undefined, (window) =>
        prisma.company.findMany({
            where,
            orderBy: { name: "asc" },
            ...window,
        }), () => prisma.company.count({ where }));
    const totals = await accountTotals(
        prisma,
        companies.map((c) => c.id),
    );
    const rows = companies.map((c) => toItem(c, totals(c.id)));
    return { rows, pagination };
}

export async function createCompany(
    organizationId: string,
    input: CreateCompanyInput,
): Promise<CompanyItem> {
    try {
        const company = await prisma.company.create({ data: { organizationId, ...input } });
        return toItem(company, { charged: ZERO, paid: ZERO, balance: ZERO });
    } catch (err) {
        throw friendly(err, input.name);
    }
}

export async function updateCompany(
    organizationId: string,
    id: string,
    input: UpdateCompanyInput,
): Promise<CompanyItem> {
    await findCompany(prisma, organizationId, id);
    try {
        const company = await prisma.company.update({ where: { id }, data: input });
        return toItem(company, (await accountTotals(prisma, [id]))(id));
    } catch (err) {
        throw friendly(err, input.name);
    }
}

/**
 * Called inside the folio payment's transaction: locks the company row so two
 * transfers can't both slip under the credit limit, then checks it.
 */
export async function chargeCompanyAccount(
    tx: Db,
    organizationId: string,
    companyId: string,
    amount: Decimal,
): Promise<void> {
    await tx.$queryRaw`SELECT id FROM company WHERE id = ${companyId} FOR UPDATE`;
    const company = await findCompany(tx, organizationId, companyId);
    if (!company.active) throw new AppError(409, `${company.name}'s account is closed.`);
    if (company.creditLimit) {
        const { balance } = (await accountTotals(tx, [companyId]))(companyId);
        if (balance.plus(amount).greaterThan(company.creditLimit)) {
            throw new AppError(
                409,
                `That would take ${company.name} over its credit limit (৳${money(company.creditLimit)}; owing ৳${money(balance)}).`,
            );
        }
    }
}

export async function getCompanyStatement(
    organizationId: string,
    id: string,
): Promise<{ company: CompanyItem; entries: LedgerEntry[] }> {
    const company = await findCompany(prisma, organizationId, id);
    const USER = { select: { name: true } } as const;
    const [charges, payments] = await Promise.all([
        prisma.payment.findMany({
            where: { companyId: id, method: "CITY_LEDGER" },
            include: {
                receivedBy: USER,
                voidedBy: USER,
                reservation: {
                    select: {
                        guestName: true,
                        checkInDate: true,
                        checkOutDate: true,
                        room: { select: { roomNumber: true } },
                    },
                },
            },
        }),
        prisma.companyPayment.findMany({
            where: { companyId: id },
            include: { receivedBy: USER, voidedBy: USER },
        }),
    ]);
    const voided = (row: {
        voidedAt: Date | null;
        voidReason: string | null;
        voidedBy: { name: string } | null;
    }) =>
        row.voidedAt
            ? {
                  at: row.voidedAt.toISOString(),
                  by: row.voidedBy?.name ?? "",
                  reason: row.voidReason ?? "",
              }
            : null;
    const rows = [
        ...charges.map((p) => ({
            sortAt: p.receivedAt,
            signed: p.amount,
            entry: {
                id: p.id,
                kind: "CHARGE" as const,
                at: p.receivedAt.toISOString(),
                description: `${p.reservation.guestName} · room ${p.reservation.room.roomNumber} · ${p.reservation.checkInDate.toISOString().slice(0, 10)} → ${p.reservation.checkOutDate.toISOString().slice(0, 10)}`,
                reservationId: p.reservationId,
                receiptNumber: p.receiptNumber,
                method: null,
                reference: p.reference,
                amount: money(p.amount),
                by: p.receivedBy.name,
                voided: voided(p),
            },
        })),
        ...payments.map((p) => ({
            sortAt: p.receivedAt,
            signed: p.amount.negated(),
            entry: {
                id: p.id,
                kind: "PAYMENT" as const,
                at: p.receivedAt.toISOString(),
                description: p.note ?? "Payment received",
                reservationId: null,
                receiptNumber: null,
                method: p.method,
                reference: p.reference,
                amount: money(p.amount),
                by: p.receivedBy.name,
                voided: voided(p),
            },
        })),
    ].sort((a, b) => a.sortAt.getTime() - b.sortAt.getTime());

    let running = ZERO;
    const entries = rows.map(({ signed, entry }) => {
        if (!entry.voided) running = running.plus(signed);
        return { ...entry, balance: money(running) };
    });
    return {
        company: toItem(company, (await accountTotals(prisma, [id]))(id)),
        entries: entries.reverse(),
    };
}

export async function recordCompanyPayment(
    organizationId: string,
    companyId: string,
    userId: string,
    input: CompanyPaymentInput,
): Promise<{ companyName: string }> {
    const company = await findCompany(prisma, organizationId, companyId);
    await prisma.companyPayment.create({
        data: {
            organizationId,
            companyId,
            method: input.method,
            amount: input.amount,
            reference: input.reference || null,
            note: input.note || null,
            receivedById: userId,
        },
    });
    return { companyName: company.name };
}

export async function voidCompanyPayment(
    organizationId: string,
    companyId: string,
    paymentId: string,
    userId: string,
    reason: string,
): Promise<{ companyName: string; amount: string }> {
    const company = await findCompany(prisma, organizationId, companyId);
    const payment = await prisma.companyPayment.findFirst({
        where: { id: paymentId, companyId, organizationId },
    });
    if (!payment) throw new AppError(404, "Payment not found");
    if (payment.voidedAt) throw new AppError(409, "This payment is already voided.");
    await prisma.companyPayment.update({
        where: { id: paymentId },
        data: { voidedAt: new Date(), voidedById: userId, voidReason: reason },
    });
    return { companyName: company.name, amount: money(payment.amount) };
}
