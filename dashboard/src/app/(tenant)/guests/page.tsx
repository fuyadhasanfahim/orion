import type { Metadata } from "next";
import { GuestsPageClient } from "./_components/guests-page-client";

export const metadata: Metadata = { title: "Guests — Orion" };

export default function GuestsPage() {
  return <GuestsPageClient />;
}
