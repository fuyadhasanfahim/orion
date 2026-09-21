import type { NextFunction, Request, Response } from "express";
import {
    createReservationSchema,
    updateReservationSchema,
    reservationIdParamSchema,
    guestLookupQuerySchema,
} from "./reservation.schema.js";
import {
    listReservations,
    getReservation,
    createReservation,
    updateReservation,
    cancelReservation,
    confirmReservation,
    checkInReservation,
    checkOutReservation,
    markReservationNoShow,
    findGuestByPhone,
} from "./reservation.service.js";
import type { TenantScopedRequest } from "../../middlewares/require-tenant-context.js";

export async function listReservationsHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const reservations = await listReservations(organizationId);
        res.status(200).json({ reservations });
    } catch (err) {
        next(err);
    }
}

export async function getReservationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = reservationIdParamSchema.parse(req.params);
        const reservation = await getReservation(organizationId, id);
        res.status(200).json(reservation);
    } catch (err) {
        next(err);
    }
}

export async function createReservationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const input = createReservationSchema.parse(req.body);
        const reservation = await createReservation(organizationId, input);
        res.status(201).json(reservation);
    } catch (err) {
        next(err);
    }
}

export async function updateReservationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = reservationIdParamSchema.parse(req.params);
        const input = updateReservationSchema.parse(req.body);
        const reservation = await updateReservation(organizationId, id, input);
        res.status(200).json(reservation);
    } catch (err) {
        next(err);
    }
}

export async function lookupGuestByPhoneHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { phone } = guestLookupQuerySchema.parse(req.query);
        const guest = await findGuestByPhone(organizationId, phone);
        res.status(200).json({ guest });
    } catch (err) {
        next(err);
    }
}

export async function cancelReservationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = reservationIdParamSchema.parse(req.params);
        const reservation = await cancelReservation(organizationId, id);
        res.status(200).json(reservation);
    } catch (err) {
        next(err);
    }
}

export async function confirmReservationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = reservationIdParamSchema.parse(req.params);
        const reservation = await confirmReservation(organizationId, id);
        res.status(200).json(reservation);
    } catch (err) {
        next(err);
    }
}

export async function checkInReservationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = reservationIdParamSchema.parse(req.params);
        const reservation = await checkInReservation(organizationId, id);
        res.status(200).json(reservation);
    } catch (err) {
        next(err);
    }
}

export async function checkOutReservationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = reservationIdParamSchema.parse(req.params);
        const reservation = await checkOutReservation(organizationId, id);
        res.status(200).json(reservation);
    } catch (err) {
        next(err);
    }
}

export async function noShowReservationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = reservationIdParamSchema.parse(req.params);
        const reservation = await markReservationNoShow(organizationId, id);
        res.status(200).json(reservation);
    } catch (err) {
        next(err);
    }
}
