import { cookies } from "next/headers";
import { serverApiUrl } from "@/lib/api/server-url";
import { Building2, Mail, ShieldCheck, Users } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import type { OrganizationListItem } from "./organizations/_components/types";

interface PlatformSummary {
  totalOrganizations: number;
  pendingInvitations: number;
  totalUsers: number;
}

// Same cookie-forwarding server fetch pattern as getServerSession /
// getTenantContext (@/lib/auth/session, @/lib/tenant/context). Not
// memoized with React `cache` since this page is the only caller.
async function fetchFromApi<T>(path: string): Promise<T | null> {
  const apiUrl = serverApiUrl();
  if (!apiUrl) return null;

  const cookieStore = await cookies();
  try {
    const res = await fetch(`${apiUrl}${path}`, {
      headers: { cookie: cookieStore.toString() },
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export default async function AdminOverviewPage() {
  const [summary, organizationsData] = await Promise.all([
    fetchFromApi<PlatformSummary>("/api/platform/summary"),
    fetchFromApi<{ organizations: OrganizationListItem[] }>("/api/platform/organizations"),
  ]);

  const recentOrganizations = organizationsData?.organizations.slice(0, 5) ?? [];

  const stats = [
    { label: "Total Organizations", value: summary?.totalOrganizations ?? "—", icon: Building2 },
    { label: "Pending Invitations", value: summary?.pendingInvitations ?? "—", icon: Mail },
    { label: "Total Users", value: summary?.totalUsers ?? "—", icon: Users },
    // No organization status field exists yet — never fabricate this number.
    { label: "Active Organizations", value: "—", icon: ShieldCheck },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Overview</h1>
        <p className="text-sm text-muted-foreground">Manage Orion and monitor your hotel organizations.</p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((stat) => (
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

      <div className="space-y-3">
        <h2 className="text-sm font-medium text-foreground">Recent Organizations</h2>
        {recentOrganizations.length === 0 ? (
          <Card className="p-6">
            <EmptyState
              icon={<Building2 />}
              title="No organizations have been created yet"
              description="Organizations will appear here once hotel owners are onboarded."
            />
          </Card>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Organization</TableHead>
                <TableHead>City</TableHead>
                <TableHead>Owner</TableHead>
                <TableHead>Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recentOrganizations.map((organization) => (
                <TableRow key={organization.id}>
                  <TableCell>{organization.name}</TableCell>
                  <TableCell>{organization.city}</TableCell>
                  <TableCell>
                    {organization.owner ? (organization.owner.name ?? organization.owner.email) : "—"}
                  </TableCell>
                  <TableCell>{new Date(organization.createdAt).toLocaleDateString()}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
}
