import { Building2, Mail, ShieldCheck, Users } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getServerSession } from "@/lib/auth/session";

const PLATFORM_STATS = [
  { label: "Organizations", value: "—", icon: Building2 },
  { label: "Active Organizations", value: "—", icon: ShieldCheck },
  { label: "Pending Invitations", value: "—", icon: Mail },
  { label: "Total Users", value: "—", icon: Users },
];

export default async function PlatformOverviewPage() {
  const session = await getServerSession();
  const user = session?.user;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Welcome back{user ? `, ${user.name.split(" ")[0]}` : ""}
        </h1>
        <p className="text-sm text-muted-foreground">
          Platform overview — monitor organizations, users and platform activity.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {PLATFORM_STATS.map((stat) => (
          <Card key={stat.label}>
            <CardContent className="flex items-center gap-3 pt-6">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <stat.icon className="size-4" />
              </span>
              <div>
                <p className="text-lg font-semibold text-foreground">{stat.value}</p>
                <p className="text-xs text-muted-foreground">{stat.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="pt-6">
          <EmptyState
            icon={<Building2 />}
            title="No organizations have been created yet"
            description="Organizations will appear here once hotel owners are onboarded."
          />
        </CardContent>
      </Card>
    </div>
  );
}
