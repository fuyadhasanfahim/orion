import { getServerSession } from "@/lib/auth/session";
import { getTenantContext } from "@/lib/tenant/context";
import { OverviewDashboard } from "../_components/overview-dashboard";

export default async function DashboardOverviewPage() {
  const session = await getServerSession();
  const tenant = await getTenantContext();
  return (
    <OverviewDashboard
      firstName={session?.user.name.split(" ")[0]}
      hotelName={tenant?.organization.name ?? "your hotel"}
      access={tenant?.access ?? { mode: "TENANT", role: "", permissions: [] }}
    />
  );
}
