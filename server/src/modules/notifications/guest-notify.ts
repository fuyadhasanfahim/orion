import { prisma } from "../../lib/prisma.js";
import { logger } from "../../core/logger.js";
import { AppError } from "../../core/errors.js";
import { sendMail } from "../../lib/mailer.js";
import { sendSms, smsConfigured, type DeliveryResult } from "../../lib/sms.js";
import { renderBookingConfirmation } from "../../emails/guest-emails.js";
import {
    computeNights,
    formatCalendarDate,
    stayRoomTotal,
} from "../reservations/reservation.service.js";

export interface ChannelResult {
    status: DeliveryResult;
    // Why it was skipped or failed, for the person who asked.
    reason?: string;
}

export interface ConfirmationResult {
    email: ChannelResult;
    sms: ChannelResult;
}

const fmt = (date: Date) => {
    const [y, m, d] = formatCalendarDate(date).split("-");
    const month = [
        "Jan",
        "Feb",
        "Mar",
        "Apr",
        "May",
        "Jun",
        "Jul",
        "Aug",
        "Sep",
        "Oct",
        "Nov",
        "Dec",
    ][Number(m) - 1];
    return `${Number(d)} ${month} ${y}`;
};

/** Short, readable booking reference for the guest. */
export const bookingReference = (reservationId: string) => reservationId.slice(-8).toUpperCase();

/**
 * Tells the guest their booking is confirmed, by email and/or SMS as the
 * hotel's settings say. Never throws for a delivery problem — each channel
 * reports sent / skipped / failed so the caller can show or log it.
 */
export async function sendBookingConfirmation(
    organizationId: string,
    reservationId: string,
): Promise<ConfirmationResult> {
    const r = await prisma.reservation.findFirst({
        where: { id: reservationId, organizationId },
        include: {
            room: { select: { roomType: { select: { name: true } } } },
            organization: {
                select: {
                    name: true,
                    address: true,
                    city: true,
                    phone: true,
                    email: true,
                    checkInTime: true,
                    checkOutTime: true,
                    notifyGuestEmail: true,
                    notifyGuestSms: true,
                },
            },
        },
    });
    if (!r) throw new AppError(404, "Reservation not found");
    if (["CANCELLED", "NO_SHOW"].includes(r.status)) {
        throw new AppError(409, "This booking was cancelled — there's nothing to confirm.");
    }
    const org = r.organization;
    const nights = computeNights(r.checkInDate, r.checkOutDate);
    const reference = bookingReference(r.id);

    const email: ChannelResult = !org.notifyGuestEmail
        ? { status: "skipped", reason: "Email confirmations are off in hotel settings" }
        : !r.guestEmail
          ? { status: "skipped", reason: "The guest has no email address" }
          : await renderBookingConfirmation({
                hotel: org,
                guestName: r.guestName,
                reference,
                roomType: r.room.roomType.name,
                checkInDate: fmt(r.checkInDate),
                checkOutDate: fmt(r.checkOutDate),
                nights,
                roomTotal: stayRoomTotal(r.nightlyRates).toFixed(2),
            })
                .then((html) =>
                    sendMail({
                        to: r.guestEmail!,
                        subject: `Booking confirmed — ${org.name}, ${fmt(r.checkInDate)}`,
                        html,
                    }),
                )
                .then((): ChannelResult => ({ status: "sent" }))
                .catch((err: unknown): ChannelResult => {
                    logger.warn({ err, reservationId }, "Booking confirmation email failed");
                    return { status: "failed", reason: "The email couldn't be sent" };
                });

    const smsText = `${org.name}: booking ${reference} confirmed. Check-in ${fmt(r.checkInDate)} from ${org.checkInTime}, ${nights} night${nights === 1 ? "" : "s"}.${org.phone ? ` Call ${org.phone}` : ""}`;
    const sms: ChannelResult = !org.notifyGuestSms
        ? { status: "skipped", reason: "SMS confirmations are off in hotel settings" }
        : !smsConfigured()
          ? { status: "skipped", reason: "No SMS gateway is configured on the server" }
          : await sendSms(r.guestPhone, smsText)
                .then((): ChannelResult => ({ status: "sent" }))
                .catch((err: unknown): ChannelResult => {
                    logger.warn({ err, reservationId }, "Booking confirmation SMS failed");
                    return { status: "failed", reason: "The SMS gateway refused the message" };
                });

    return { email, sms };
}

/** "email and SMS" / "email" / null — for the activity log. */
export function sentChannels(result: ConfirmationResult): string | null {
    const sent = [
        result.email.status === "sent" && "email",
        result.sms.status === "sent" && "SMS",
    ].filter(Boolean);
    return sent.length ? sent.join(" and ") : null;
}
