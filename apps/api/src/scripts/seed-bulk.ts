// Development-only: a hotel owner and a hotel filled with ~100 of everything
// (rooms, guests, bookings, invoices, companies, tasks, staff) for testing
// pagination and search. The owner is created through Better Auth unless the
// account already exists:
//   pnpm db:seed-bulk <owner-email> [owner-password]
// Re-running is a no-op once the hotel exists. Super Admin: see seed.ts.
import { prisma } from "../lib/prisma.js";
import { redis } from "../lib/redis.js";
import { createVerifiedUser } from "./seed-users.js";
import { addBusinessDays, todayBusinessDate } from "../lib/business-date.js";
import { env } from "../config/env.js";
import {
    createReservation,
    confirmReservation,
    checkInReservation,
    checkOutReservation,
    cancelReservation,
    markReservationNoShow,
} from "../modules/reservations/reservation.service.js";
import { getFolio, issueInvoice, recordPayment } from "../modules/billing/billing.service.js";
import { createPaymentSchema } from "../modules/billing/billing.schema.js";
import { createCompany } from "../modules/companies/company.service.js";
import { createTask } from "../modules/tasks/task.service.js";
import { createRatePlan } from "../modules/rate-plans/rate-plan.service.js";
import { createRatePlanSchema } from "../modules/rate-plans/rate-plan.schema.js";
import type { TenantRole } from "../generated/prisma/client.js";

const SLUG = "orion-grand";
const N = 100;

const pick = <T>(xs: readonly T[], i: number): T => xs[i % xs.length]!;
const rand = (n: number) => Math.floor(Math.random() * n);

const FIRST = [
    "Rahim",
    "Karim",
    "Fatema",
    "Nusrat",
    "Tanvir",
    "Sadia",
    "Arif",
    "Mitu",
    "Shakib",
    "Rumana",
    "Imran",
    "Jannat",
    "Hasan",
    "Tania",
    "Sabbir",
    "Farhana",
    "Mahmud",
    "Lamia",
    "Rakib",
    "Sumaiya",
    "Nayeem",
    "Afsana",
    "Jahid",
    "Riya",
    "Sohel",
];
const LAST = [
    "Uddin",
    "Akter",
    "Hossain",
    "Islam",
    "Ahmed",
    "Rahman",
    "Chowdhury",
    "Khan",
    "Sarkar",
    "Talukder",
    "Mia",
    "Begum",
    "Sheikh",
    "Bhuiyan",
    "Molla",
];
const NATIONALITY = [
    "Bangladeshi",
    "Bangladeshi",
    "Bangladeshi",
    "Indian",
    "Nepali",
    "British",
    "Japanese",
    "American",
];
const CITIES = [
    "Dhaka",
    "Chattogram",
    "Sylhet",
    "Khulna",
    "Rajshahi",
    "Barishal",
    "Rangpur",
    "Cumilla",
];
const COMPANY_WORDS = [
    "Apex",
    "Bengal",
    "Delta",
    "Meghna",
    "Padma",
    "Jamuna",
    "Summit",
    "Square",
    "Pran",
    "Akij",
    "Navana",
    "Rupayan",
    "Unique",
    "Orion",
    "Basundhara",
    "Partex",
    "Abul Khair",
    "Transcom",
    "Beximco",
    "Walton",
];
const COMPANY_KIND = ["Group", "Ltd", "Textiles", "Pharma", "Holdings"];
const ROLES: TenantRole[] = [
    "ADMIN",
    "MANAGER",
    "RECEPTIONIST",
    "RECEPTIONIST",
    "HOUSEKEEPER",
    "HOUSEKEEPER",
    "HOUSEKEEPER",
    "ACCOUNTANT",
    "MAINTENANCE",
    "MAINTENANCE",
];
const TASKS = [
    "AC not cooling",
    "Leaking tap",
    "Replace bulb",
    "Deep clean carpet",
    "TV remote missing",
    "Change curtains",
    "Fix door lock",
    "Wi-Fi not working",
    "Bathroom drain blocked",
    "Repaint wall",
    "Restock minibar",
    "Shampoo sofa",
];
const METHODS = ["CASH", "BKASH", "NAGAD", "CARD", "BANK_TRANSFER"] as const;

const guestName = (i: number) => `${pick(FIRST, i)} ${pick(LAST, i * 7 + 3)}`;
// Unique per i: +8801 + operator digit + 8 digits.
const guestPhone = (i: number) =>
    `+8801${pick(["3", "5", "6", "7", "8", "9"], i)}${String(20000000 + i * 7919).padStart(8, "0")}`;

async function main(): Promise<void> {
    if (env.NODE_ENV === "production") throw new Error("Refusing to seed demo data in production");
    const ownerEmail = process.argv[2]?.trim().toLowerCase();
    const ownerPassword = process.argv[3];
    if (!ownerEmail) throw new Error("Usage: pnpm db:seed-bulk <owner-email> [owner-password]");
    if (await prisma.organization.findUnique({ where: { slug: SLUG } })) {
        console.log("Bulk hotel already exists — nothing to do.");
        return;
    }

    let ownerId = (await prisma.user.findUnique({ where: { email: ownerEmail } }))?.id;
    if (!ownerId) {
        if (!ownerPassword)
            throw new Error(`No account for ${ownerEmail} — pass a password to create it`);
        ownerId = await createVerifiedUser(ownerEmail, "Hotel Owner", ownerPassword);
    }
    const org = await prisma.organization.create({
        data: {
            name: "Orion Grand Hotel",
            slug: SLUG,
            city: "Dhaka",
            address: "Plot 5, Road 11, Banani",
            phone: "+8801711223344",
            email: "frontdesk@orion-grand.test",
            vatRate: "15",
            serviceChargeRate: "10",
            // Enterprise: 100 rooms and 100 staff fit without plan limits.
            plan: "ENTERPRISE",
            subscriptionStatus: "ACTIVE",
            monthlyFee: "7500",
            onboardedAt: new Date(),
            currentPeriodEnd: new Date(Date.now() + 30 * 864e5),
            memberships: { create: { userId: ownerId, role: "OWNER" } },
        },
    });
    const orgId = org.id;
    console.log("Hotel created, adding staff…");

    // Staff (no password — listing only).
    const staff: { id: string; role: TenantRole }[] = [];
    for (let i = 0; i < N; i++) {
        const role = pick(ROLES, i);
        const id = await createVerifiedUser(
            `staff${i + 1}@orion-grand.test`,
            guestName(i + 11),
            null,
        );
        await prisma.organizationMembership.create({
            data: { organizationId: orgId, userId: id, role },
        });
        staff.push({ id, role });
    }

    const types = await Promise.all(
        (
            [
                ["Standard", 2, "3500"],
                ["Deluxe", 2, "5500"],
                ["Super Deluxe", 3, "7000"],
                ["Family", 4, "8500"],
                ["Suite", 4, "12000"],
            ] as const
        ).map(([name, capacity, basePrice]) =>
            prisma.roomType.create({ data: { organizationId: orgId, name, capacity, basePrice } }),
        ),
    );
    const rooms: { id: string }[] = [];
    for (let i = 0; i < N; i++) {
        const floor = Math.floor(i / 10) + 1;
        rooms.push(
            await prisma.room.create({
                data: {
                    organizationId: orgId,
                    roomTypeId: types[Math.floor((i % 10) / 2)]!.id,
                    roomNumber: `${floor}${String((i % 10) + 1).padStart(2, "0")}`,
                    floor,
                },
            }),
        );
    }

    for (const plan of [
        { name: "Weekend", kind: "WEEKEND", weekdays: [5, 6], adjustment: "PERCENT", value: "15" },
        { name: "Corporate", kind: "CORPORATE", adjustment: "PERCENT", value: "-10" },
    ]) {
        await createRatePlan(orgId, createRatePlanSchema.parse(plan));
    }

    console.log("Companies…");
    const companies = [];
    for (let i = 0; i < N; i++) {
        companies.push(
            await createCompany(orgId, {
                name: `${pick(COMPANY_WORDS, i)} ${pick(COMPANY_KIND, Math.floor(i / COMPANY_WORDS.length))}`,
                contactName: guestName(i + 40),
                phone: guestPhone(i + 500),
                email: `accounts${i + 1}@company.test`,
                address: `${pick(CITIES, i)}, Bangladesh`,
                creditLimit: i % 3 === 0 ? String(50000 + i * 1000) : null,
                active: i % 9 !== 0,
            }),
        );
    }

    const today = todayBusinessDate();
    const book = (room: number, guest: number, from: number, to: number) =>
        createReservation(orgId, {
            roomId: rooms[room]!.id,
            guestName: guestName(guest),
            guestPhone: guestPhone(guest),
            guestEmail: guest % 3 === 0 ? `guest${guest + 1}@mail.test` : undefined,
            checkInDate: addBusinessDays(today, from),
            checkOutDate: addBusinessDays(today, to),
        });

    // Past stays: checked out, invoiced, paid (some to a company account).
    console.log("Past stays + invoices…");
    for (let i = 0; i < N; i++) {
        const from = -30 + (i % 6);
        const r = await book(i, i, from, from + 2 + (i % 3));
        await confirmReservation(orgId, r.id);
        await checkInReservation(orgId, r.id);
        await checkOutReservation(orgId, r.id);
        await issueInvoice(orgId, r.id, ownerId);
        const { totals } = await getFolio(orgId, r.id);
        const toCompany = i % 7 === 0;
        await recordPayment(
            orgId,
            r.id,
            ownerId,
            createPaymentSchema.parse({
                type: "PAYMENT",
                method: toCompany ? "CITY_LEDGER" : pick(METHODS, i),
                companyId: toCompany ? companies.filter((c) => c.active)[i % 50]!.id : undefined,
                amount: totals.balance,
            }),
        );
    }
    await prisma.room.updateMany({ where: { organizationId: orgId }, data: { status: "CLEAN" } });

    // Current and upcoming: one booking per room, mixed statuses. Guests
    // overlap the past ones so some are returning guests.
    console.log("Current bookings…");
    for (let i = 0; i < N; i++) {
        const g = (i * 7) % N;
        switch (i % 10) {
            case 0:
            case 1:
            case 2: {
                const r = await book(i, g, -(i % 3), 1 + (i % 4));
                await confirmReservation(orgId, r.id);
                await checkInReservation(orgId, r.id);
                await recordPayment(
                    orgId,
                    r.id,
                    ownerId,
                    createPaymentSchema.parse({
                        type: "PAYMENT",
                        method: pick(METHODS, i),
                        amount: "2000",
                    }),
                );
                break;
            }
            case 3:
                await confirmReservation(orgId, (await book(i, g, 0, 2)).id);
                break;
            case 4:
                await book(i, g, i % 2, 3);
                break;
            case 5:
            case 6:
                await confirmReservation(orgId, (await book(i, g, 3 + (i % 10), 6 + (i % 10))).id);
                break;
            case 7:
                await book(i, g, 5 + (i % 15), 7 + (i % 15));
                break;
            case 8:
                await cancelReservation(orgId, (await book(i, g, 4, 6)).id);
                break;
            case 9: {
                const r = await book(i, g, -10, -8);
                await confirmReservation(orgId, r.id);
                await markReservationNoShow(orgId, r.id);
                break;
            }
        }
    }

    // Guest profile details for search / register.
    const guests = await prisma.guest.findMany({
        where: { organizationId: orgId },
        orderBy: { createdAt: "asc" },
    });
    for (const [i, g] of guests.entries()) {
        const nationality = pick(NATIONALITY, i);
        await prisma.guest.update({
            where: { id: g.id },
            data: {
                nationality,
                idType: nationality === "Bangladeshi" ? "NID" : "PASSPORT",
                idNumber:
                    nationality === "Bangladeshi"
                        ? String(1990000000 + i * 104729)
                        : `P${String(4000000 + i * 31)}`,
                address: `${pick(CITIES, i)}, ${nationality === "Bangladeshi" ? "Bangladesh" : nationality}`,
                dateOfBirth: new Date(Date.UTC(1965 + (i % 35), i % 12, 1 + (i % 28))),
            },
        });
    }

    // Free rooms get a mix of housekeeping states.
    const occupied = new Set(
        (
            await prisma.reservation.findMany({
                where: { organizationId: orgId, status: "CHECKED_IN" },
                select: { roomId: true },
            })
        ).map((r) => r.roomId),
    );
    for (const [i, room] of rooms.entries()) {
        if (occupied.has(room.id)) continue;
        await prisma.room.update({
            where: { id: room.id },
            data: {
                status: pick(["CLEAN", "DIRTY", "INSPECTED", "CLEANING", "CLEAN"] as const, i),
            },
        });
    }

    console.log("Tasks…");
    const assignees = staff.filter((s) => s.role === "HOUSEKEEPER" || s.role === "MAINTENANCE");
    for (let i = 0; i < N; i++) {
        const t = await createTask(
            orgId,
            { userId: ownerId, canManage: true },
            {
                kind: pick(["REPAIR", "CLEANING", "OTHER"] as const, i),
                title: `${pick(TASKS, i)} — room ${i + 1}`,
                description: i % 2 ? "Reported by guest at front desk." : undefined,
                priority: pick(["LOW", "NORMAL", "NORMAL", "HIGH", "URGENT"] as const, i),
                roomId: i % 4 === 3 ? null : rooms[rand(N)]!.id,
                assigneeId: i % 5 === 4 ? null : pick(assignees, i).id,
                dueDate: addBusinessDays(today, (i % 14) - 4),
                takeRoomOutOfService: false,
            },
        );
        const status = pick(["OPEN", "OPEN", "IN_PROGRESS", "DONE", "CANCELLED"] as const, i);
        if (status !== "OPEN") {
            await prisma.task.update({
                where: { id: t.id },
                data: {
                    status,
                    ...(status === "DONE" || status === "CANCELLED"
                        ? {
                              completedAt: new Date(),
                              resolution: status === "DONE" ? "Fixed." : "Not needed.",
                          }
                        : {}),
                },
            });
        }
    }

    console.log(
        `Done — ${N} rooms, ${guests.length} guests, ${2 * N} bookings, ${N} invoices, ${N} companies, ${N} tasks, ${N} staff.`,
    );
}

main()
    .catch((err: unknown) => {
        console.error("Bulk seed failed:", err);
        process.exitCode = 1;
    })
    .finally(() => Promise.all([prisma.$disconnect(), redis.quit()]));
