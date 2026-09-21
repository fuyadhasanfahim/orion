import type { Metadata } from "next";
import { RoomsPageClient } from "./_components/rooms-page-client";

export const metadata: Metadata = { title: "Rooms — Orion" };

export default function RoomsPage() {
  return <RoomsPageClient />;
}
