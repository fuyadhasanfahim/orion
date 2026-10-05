import type { Metadata } from "next";
import { PlatformSettingsPage } from "./settings-page";

export const metadata: Metadata = { title: "Settings — Orion Admin" };

export default function Page() {
  return <PlatformSettingsPage />;
}
