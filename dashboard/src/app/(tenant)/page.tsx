import { getServerSession } from "@/lib/auth/session";
import { getTenantContext } from "@/lib/tenant/context";
import { FrontDeskStatCards, RoomStatCards } from "./_components/page-stats";

export default async function DashboardOverviewPage() {
  const session = await getServerSession();
  const tenant = await getTenantContext();
  const user = session?.user;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Welcome back{user ? `, ${user.name.split(" ")[0]}` : ""}
        </h1>
        <p className="text-sm text-muted-foreground">
          Here&rsquo;s what&rsquo;s happening at {tenant ? tenant.organization.name : "your hotel"} today.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">Front desk</h2>
        <FrontDeskStatCards />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">Rooms</h2>
        <RoomStatCards />
      </section>
    </div>
  );
}
