import type { Metadata } from "next";
import { RoomTypesPageClient } from "./_components/room-types-page-client";

export const metadata: Metadata = { title: "Room Types — Orion" };

export default function RoomTypesPage() {
  return <RoomTypesPageClient />;
}
