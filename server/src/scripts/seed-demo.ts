// Development-only demo hotel: an owner account (email already verified),
// room types, rooms, rate plans and a handful of bookings around today, so
// the dashboard has something to show. Re-running is a no-op once the demo
// hotel exists. Never run against production:
//   pnpm db:seed-demo
// Sign in with DEMO_OWNER_EMAIL / DEMO_PASSWORD (defaults below).
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { prisma } from "../lib/prisma.js";
import { addBusinessDays, todayBusinessDate } from "../lib/business-date.js";
import { env } from "../config/env.js";
import {
    createReservation,
    confirmReservation,
    checkInReservation,
} from "../modules/reservations/reservation.service.js";
import { createRatePlan } from "../modules/rate-plans/rate-plan.service.js";
import { createRatePlanSchema } from "../modules/rate-plans/rate-plan.schema.js";

const DEMO_SLUG = "orion-demo";
const EMAIL = process.env.DEMO_OWNER_EMAIL ?? "owner@orion-demo.test";
const PASSWORD = process.env.DEMO_PASSWORD ?? "orion-demo-2026";
// A Super Admin for the platform console, same password.
const ADMIN_EMAIL = process.env.DEMO_ADMIN_EMAIL ?? "admin@orion-demo.test";

async function createVerifiedUser(
    email: string,
    name: string,
    platformRole: "USER" | "SUPER_ADMIN",
) {
    const id = randomUUID();
    await prisma.user.create({
        data: {
            id,
            name,
            email,
            emailVerified: true,
            platformRole,
            accounts: {
                create: {
                    id: randomUUID(),
                    accountId: id,
                    providerId: "credential",
                    password: await hashPassword(PASSWORD),
                },
            },
        },
    });
    return id;
}

async function main(): Promise<void> {
    if (env.NODE_ENV === "production") throw new Error("Refusing to seed demo data in production");
    if (!(await prisma.user.findUnique({ where: { email: ADMIN_EMAIL } }))) {
        await createVerifiedUser(ADMIN_EMAIL, "Demo Admin", "SUPER_ADMIN");
        console.log(`Demo Super Admin ready — sign in as ${ADMIN_EMAIL}.`);
    }
    if (await prisma.organization.findUnique({ where: { slug: DEMO_SLUG } })) {
        console.log(`Demo hotel already exists — sign in as ${EMAIL}.`);
        return;
    }

    const userId = await createVerifiedUser(EMAIL, "Demo Owner", "USER");
    const org = await prisma.organization.create({
        data: {
            name: "Orion Demo Hotel",
            slug: DEMO_SLUG,
            city: "Dhaka",
            address: "House 12, Road 7, Gulshan 1",
            phone: "+8801700000000",
            vatRate: "15",
            serviceChargeRate: "10",
            memberships: { create: { userId, role: "OWNER" } },
        },
    });

    const types = await Promise.all(
        [
            ["Standard", 2, "3500"],
            ["Deluxe", 2, "5500"],
            ["Suite", 4, "9000"],
        ].map(([name, capacity, basePrice]) =>
            prisma.roomType.create({
                data: {
                    organizationId: org.id,
                    name: name as string,
                    capacity: capacity as number,
                    basePrice: basePrice as string,
                },
            }),
        ),
    );
    const rooms: { id: string }[] = [];
    for (const [floor, type] of [
        [1, types[0]!],
        [2, types[1]!],
        [3, types[2]!],
    ] as const) {
        for (let n = 1; n <= (floor === 3 ? 2 : 4); n++) {
            rooms.push(
                await prisma.room.create({
                    data: {
                        organizationId: org.id,
                        roomTypeId: type.id,
                        roomNumber: `${floor}0${n}`,
                        floor,
                    },
                }),
            );
        }
    }

    await createRatePlan(
        org.id,
        createRatePlanSchema.parse({
            name: "Weekend",
            kind: "WEEKEND",
            weekdays: [5, 6],
            adjustment: "PERCENT",
            value: "15",
        }),
    );
    await createRatePlan(
        org.id,
        createRatePlanSchema.parse({
            name: "Corporate — Acme Ltd",
            kind: "CORPORATE",
            adjustment: "PERCENT",
            value: "-10",
        }),
    );

    const today = todayBusinessDate();
    const guests = [
        "Rahim Uddin",
        "Fatema Akter",
        "Karim Hossain",
        "Nusrat Jahan",
        "Tanvir Ahmed",
        "Sadia Islam",
    ];
    const book = (i: number, from: number, to: number) =>
        createReservation(org.id, {
            roomId: rooms[i]!.id,
            guestName: guests[i % guests.length]!,
            guestPhone: `+8801711000${String(100 + i)}`,
            checkInDate: addBusinessDays(today, from),
            checkOutDate: addBusinessDays(today, to),
        });

    // In house (one leaving today), arrivals today, and upcoming stays.
    for (const [i, from, to] of [
        [0, -2, 2],
        [4, -3, 0],
        [8, -1, 3],
    ] as const) {
        const r = await book(i, from, to);
        await confirmReservation(org.id, r.id);
        await checkInReservation(org.id, r.id);
    }
    await confirmReservation(org.id, (await book(1, 0, 2)).id);
    await book(5, 0, 1);
    await confirmReservation(org.id, (await book(2, 3, 6)).id);
    await book(6, 5, 9);

    console.log(
        `Demo hotel ready — sign in as ${EMAIL} (password: DEMO_PASSWORD or the default in seed-demo.ts).`,
    );
}

main()
    .catch((err: unknown) => {
        console.error("Demo seed failed:", err);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
