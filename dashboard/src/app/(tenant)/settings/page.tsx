import type { Metadata } from "next";
import { getTenantContext } from "@/lib/tenant/context";
import { HotelSettingsForm } from "./_components/hotel-settings-form";

export const metadata: Metadata = { title: "Settings — Orion" };

export default async function SettingsPage() {
  const tenant = await getTenantContext();
  const access = tenant?.access ?? { mode: "TENANT" as const, role: "" };
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Settings</h1>
        <p className="text-sm text-muted-foreground">Hotel profile, taxes, and front-desk times.</p>
      </div>
      <HotelSettingsForm access={access} />
    </div>
  );
}
