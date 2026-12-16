import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTenantContext } from "@/lib/tenant/context";
import { HotelSettingsForm } from "./_components/hotel-settings-form";

export const metadata: Metadata = { title: "Settings — Orion" };

export default async function SettingsPage({ searchParams }: {
  searchParams: Promise<{ tab?: string; role?: string; view?: string; member?: string }>;
}) {
  const { tab, role, view, member } = await searchParams;
  if (tab === "permissions") {
    const filters = new URLSearchParams();
    if (role) filters.set("role", role);
    if (view) filters.set("view", view);
    if (member) filters.set("member", member);
    redirect(filters.size ? `/roles-access?${filters}` : "/roles-access");
  }

  const tenant = await getTenantContext();
  const access = tenant?.access ?? { mode: "TENANT" as const, role: "", permissions: [] };
  const organizationId = tenant?.organization.id;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Settings</h1>
        <p className="text-sm text-muted-foreground">Hotel profile, taxes, check-in and check-out times, and guest notifications.</p>
      </div>
      <HotelSettingsForm key={organizationId} access={access} organizationId={organizationId} />
    </div>
  );
}
