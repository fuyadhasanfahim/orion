// Runnable self-check for guest booking confirmations and the notification
// bell. SMS goes to a throwaway local HTTP server standing in for the
// gateway; email is exercised only on its skip paths (no real mail is sent).
// Creates its own temporary data and deletes everything on exit:
//   pnpm check:notifications
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

async function main() {
    // A fake gateway: records each request; answers 500 when told to.
    const received: URL[] = [];
    let failNext = false;
    const gateway = createServer((req, res) => {
        received.push(new URL(req.url ?? "/", "http://localhost"));
        res.statusCode = failNext ? 500 : 200;
        res.end("ok");
    });
    await new Promise<void>((resolve) => gateway.listen(0, "127.0.0.1", resolve));
    // env is read once on import, so configure the gateway before loading the app.
    process.env.SMS_API_URL = `http://127.0.0.1:${(gateway.address() as AddressInfo).port}/sms`;
    process.env.SMS_API_KEY = "test-key";
    process.env.SMS_SENDER_ID = "ORION";

    const { prisma } = await import("../lib/prisma.js");
    const { AppError } = await import("../core/errors.js");
    const { addBusinessDays, todayBusinessDate } = await import("../lib/business-date.js");
    const reservations = await import("../modules/reservations/reservation.service.js");
    const { sendBookingConfirmation, bookingReference } =
        await import("../modules/notifications/guest-notify.js");
    const { listAlerts } = await import("../modules/notifications/alerts.service.js");

    const suffix = Date.now().toString(36);
    const org = await prisma.organization.create({
        data: {
            name: `E2E Notify ${suffix}`,
            slug: `e2e-notify-${suffix}`,
            city: "Dhaka",
            address: "x",
            phone: "+8801800000000",
        },
    });
    const user = await prisma.user.create({
        data: { id: `notify-${suffix}`, name: "Desk", email: `desk-${suffix}@example.test` },
    });
    try {
        const roomType = await prisma.roomType.create({
            data: { organizationId: org.id, name: "Std", capacity: 2, basePrice: "3000" },
        });
        let n = 0;
        const room = () =>
            prisma.room.create({
                data: {
                    organizationId: org.id,
                    roomTypeId: roomType.id,
                    roomNumber: `N${++n}`,
                    floor: 1,
                },
            });
        const today = todayBusinessDate();
        const book = async (from: number, to: number, email?: string) =>
            reservations.createReservation(org.id, {
                roomId: (await room()).id,
                guestName: `Guest ${n}`,
                guestEmail: email,
                guestPhone: `+88017500000${String(n).padStart(2, "0")}`,
                checkInDate: addBusinessDays(today, from),
                checkOutDate: addBusinessDays(today, to),
            });

        // --- 1. Channels follow the hotel's settings ---
        const r = await book(3, 5);
        let result = await sendBookingConfirmation(org.id, r.id);
        assert.equal(result.email.status, "skipped", "no guest email");
        assert.equal(result.sms.status, "skipped", "SMS is off by default");
        await prisma.organization.update({
            where: { id: org.id },
            data: { notifyGuestSms: true, notifyGuestEmail: false },
        });
        result = await sendBookingConfirmation(org.id, r.id);
        assert.equal(result.email.reason, "Email confirmations are off in hotel settings");
        assert.equal(result.sms.status, "sent");
        const sms = received.at(-1)!;
        assert.equal(sms.searchParams.get("api_key"), "test-key");
        assert.equal(sms.searchParams.get("senderid"), "ORION");
        assert.equal(
            sms.searchParams.get("number"),
            r.guestPhone.slice(1),
            "gateway gets 8801…, no +",
        );
        assert.match(sms.searchParams.get("message")!, new RegExp(bookingReference(r.id)));
        failNext = true;
        assert.equal((await sendBookingConfirmation(org.id, r.id)).sms.status, "failed");
        failNext = false;
        await reservations.cancelReservation(org.id, r.id);
        await assert.rejects(
            () => sendBookingConfirmation(org.id, r.id),
            (err: unknown) => err instanceof AppError && err.statusCode === 409,
        );
        console.log(
            "✓ confirmations: settings decide the channels; SMS via the gateway; failures reported, not thrown",
        );

        // --- 2. Bell alerts ---
        const show = { frontDesk: true, billing: true, tasks: true };
        assert.deepEqual(await listAlerts(org.id, user.id, show), []);
        const arriving = await book(0, 2);
        await reservations.confirmReservation(org.id, arriving.id);
        await book(1, 2); // pending, arriving tomorrow
        const late = await book(-3, -1);
        await reservations.confirmReservation(org.id, late.id);
        await prisma.reservation.update({ where: { id: late.id }, data: { status: "CHECKED_IN" } });
        await prisma.room.update({ where: { id: arriving.roomId }, data: { status: "DIRTY" } });
        await prisma.task.create({
            data: {
                organizationId: org.id,
                kind: "REPAIR",
                title: "Fan",
                assigneeId: user.id,
                priority: "URGENT",
            },
        });
        const alerts = await listAlerts(org.id, user.id, show);
        const byKind = Object.fromEntries(alerts.map((a) => [a.id.split(":")[0], a]));
        assert.equal(byKind.overdue?.title, "1 guest past check-out");
        assert.equal(byKind["rooms-not-ready"]?.title, "1 arrival today waiting on a room");
        assert.equal(byKind.arrivals?.title, "1 arrival expected today");
        assert.equal(byKind.unconfirmed?.title, "1 booking still pending");
        assert.equal(byKind["my-tasks"]?.title, "1 task assigned to you");
        assert.equal(byKind["urgent-tasks"]?.severity, "critical");
        const housekeeperView = await listAlerts(org.id, "someone-else", {
            frontDesk: false,
            billing: false,
            tasks: false,
        });
        assert.deepEqual(
            housekeeperView.map((a) => a.id.split(":")[0]),
            ["rooms-not-ready"],
            "without front-desk or task rights you only see what you can act on",
        );
        console.log(
            "✓ bell: overdue, rooms not ready, arrivals, pending, my tasks, urgent — by permission",
        );

        console.log("\nAll notification checks passed.");
    } finally {
        await prisma.task.deleteMany({ where: { organizationId: org.id } });
        await prisma.reservation.deleteMany({ where: { organizationId: org.id } });
        await prisma.guest.deleteMany({ where: { organizationId: org.id } });
        await prisma.room.deleteMany({ where: { organizationId: org.id } });
        await prisma.roomType.deleteMany({ where: { organizationId: org.id } });
        await prisma.organization.delete({ where: { id: org.id } });
        await prisma.user.delete({ where: { id: user.id } });
        await prisma.$disconnect();
        gateway.close();
    }
}

main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
});
