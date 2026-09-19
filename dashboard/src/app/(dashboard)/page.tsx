import { cookies } from "next/headers";
import { BedDouble, CalendarCheck, Sparkles, Users } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  MOCK_SESSION_COOKIE,
  ROLE_LABELS,
  getRoleCapabilities,
  parseMockSession,
} from "@/lib/mock-auth";

const PLACEHOLDER_STATS = [
  { label: "Occupancy today", value: "—", icon: BedDouble },
  { label: "Arrivals today", value: "—", icon: CalendarCheck },
  { label: "In-house guests", value: "—", icon: Users },
  { label: "Housekeeping tasks", value: "—", icon: Sparkles },
];

export default async function DashboardOverviewPage() {
  const cookieStore = await cookies();
  const session = parseMockSession(cookieStore.get(MOCK_SESSION_COOKIE)?.value);
  const user = session?.user;
  const capabilities = user ? getRoleCapabilities(user.role) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Welcome back{user ? `, ${user.name.split(" ")[0]}` : ""}
          </h1>
          <p className="text-sm text-muted-foreground">
            Here&rsquo;s what&rsquo;s happening at {session?.organization?.name ?? "your hotel"} today.
          </p>
        </div>
        {user && <Badge variant="outline">{ROLE_LABELS[user.role]}</Badge>}
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {PLACEHOLDER_STATS.map((stat) => (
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

      <Card variant="subtle">
        <CardHeader>
          <CardTitle>This is the dashboard shell</CardTitle>
          <CardDescription>
            Real reservation, room and guest data will replace these placeholders once the backend is
            connected. Use the sidebar to explore the rest of the shell.
          </CardDescription>
        </CardHeader>
        {capabilities?.isPlatformAdmin && (
          <CardContent className="pt-0">
            <Badge variant="info">Platform admin capabilities available</Badge>
          </CardContent>
        )}
      </Card>
    </div>
  );
}
