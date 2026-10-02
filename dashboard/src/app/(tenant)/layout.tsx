import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth/session";
import { getTenantContext } from "@/lib/tenant/context";
import { TenantSidebar } from "./_components/tenant-sidebar";
import { Header } from "./_components/header";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // Proxy already enforces this optimistically; this is the real,
  // database-backed check for a Server Component that renders user data.
  const session = await getServerSession();
  if (!session) redirect("/sign-in");

  // The real tenant authorization gate: a resolved OrganizationMembership +
  // Organization from the database, not the onboarding cookie (that's a UX
  // convenience only — see @/lib/onboarding-status). No membership means
  // this account hasn't completed (or isn't eligible for) hotel setup yet.
  //
  // A Super Admin has no membership by design — for them, a null tenant
  // means no organization is currently selected for viewing, so they belong
  // back at the organization picker, not the hotel-owner onboarding flow.
  const tenant = await getTenantContext();
  if (!tenant) {
    redirect(session.user.platformRole === "SUPER_ADMIN" ? "/admin" : "/onboarding");
  }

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
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 print:p-0">{children}</main>
      </div>
    </div>
  );
}
