-- DB-level backstops for rules reservation.service.ts already enforces in
-- app code (under a room row lock). Prisma's schema language can't express
-- exclusion constraints, so they live only here — Prisma doesn't introspect
-- them, so they never show up as drift.
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- No two active bookings for the same room may overlap. '[)' makes the
-- check-out day free for the next arrival (same-day turnover).
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_no_overlap"
    EXCLUDE USING gist (
        "roomId" WITH =,
        daterange("checkInDate", "checkOutDate", '[)') WITH &&
    ) WHERE ("status" IN ('PENDING', 'CONFIRMED', 'CHECKED_IN'));

-- At most one in-house guest per room, even past the booked dates (an
-- overstaying guest who hasn't been checked out yet still holds the room).
-- An exclusion constraint rather than a partial unique index for the same
-- no-drift reason as above.
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_one_checked_in_per_room"
    EXCLUDE USING gist ("roomId" WITH =) WHERE ("status" = 'CHECKED_IN');
