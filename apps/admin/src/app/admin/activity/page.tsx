import type { Metadata } from "next";
import { ActivityPage } from "./activity-page";

export const metadata: Metadata = { title: "Activity — Orion Admin" };

export default function Page() {
  return <ActivityPage />;
}
