import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth/session";
import { getTenantContext } from "@/lib/tenant/context";
import { TenantSidebar } from "./_components/tenant-sidebar";
import { Header } from "./_components/header";
import { SubscriptionBanner } from "./_components/subscription-banner";
import { SubscriptionGate } from "./_components/subscription-gate";
import { can, isOwner } from "@/lib/tenant/access";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // Proxy already enforces this optimistically; this is the real,
  // database-backed check for a Server Component that renders user data.
  const session = await getServerSession();
  if (!session) redirect("/sign-in");

  // The real tenant authorization gate: a resolved OrganizationMembership +
  // Organization from the database. No membership means this account hasn't
  // set up (or been invited to) a hotel yet.
  //
  // A Super Admin has no membership by design — for them, a null tenant
  // means no organization is currently selected for viewing, so they belong
  // back at the organization picker, not the hotel-owner onboarding flow.
  const tenant = await getTenantContext();
  if (!tenant) {
    redirect(session.user.platformRole === "SUPER_ADMIN" ? "/admin" : "/onboarding");
  }
  // A new hotel's owner finishes setup first (rooms, staff); staff and
  // hotels that already went through it go straight in.
  if (!tenant.onboarded && isOwner(tenant.access)) redirect("/onboarding");
  const canPay = tenant.access.mode === "TENANT" && can(tenant.access, "settings.manage");

  return (
    <div className="flex min-h-screen">
      {/* App chrome is hidden when printing (e.g. an invoice). */}
      <div className="contents print:hidden">
        <TenantSidebar access={tenant.access} user={{ name: session.user.name, email: session.user.email }} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="contents print:hidden">
          <Header
            user={session.user}
            organization={tenant.organization}
            access={tenant.access}
            hotels={tenant.hotels ?? []}
          />
        </div>
        <SubscriptionBanner tenant={tenant} canPay={canPay} />
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 print:p-0">
          <SubscriptionGate subscription={tenant.subscription}>{children}</SubscriptionGate>
        </main>
      </div>
    </div>
  );
}
