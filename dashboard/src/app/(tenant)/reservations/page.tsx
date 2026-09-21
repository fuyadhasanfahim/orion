import type { Metadata } from "next";
import { ReservationsPageClient } from "./_components/reservations-page-client";

export const metadata: Metadata = { title: "Reservations — Orion" };

export default function ReservationsPage() {
  return <ReservationsPageClient />;
}
