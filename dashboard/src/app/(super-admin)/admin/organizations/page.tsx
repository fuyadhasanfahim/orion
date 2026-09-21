import type { Metadata } from "next";
import { OrganizationsTable } from "./_components/organizations-table";

export const metadata: Metadata = { title: "Organizations — Orion Platform" };

export default function PlatformOrganizationsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Organizations</h1>
        <p className="text-sm text-muted-foreground">
          View real hotel organizations and their owners on the platform.
        </p>
      </div>

      <OrganizationsTable />
    </div>
  );
}
