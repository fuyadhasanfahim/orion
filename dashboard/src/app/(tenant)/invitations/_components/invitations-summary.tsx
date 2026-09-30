import { Card } from "@/components/ui/card";
import type { StaffInvitationSummary } from "./types";

const TILES: { key: keyof StaffInvitationSummary; label: string }[] = [
  { key: "pending", label: "Pending" },
  { key: "accepted", label: "Accepted" },
  { key: "expired", label: "Expired" },
  { key: "revoked", label: "Revoked" },
];

// Server-provided totals (staff.service.ts's listStaffInvitations), scoped
// to the whole organization — not derived from the current page/filter, so
// these stay accurate regardless of pagination or search.
export function InvitationsSummary({ summary }: { summary: StaffInvitationSummary }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {TILES.map((tile) => (
        <Card key={tile.key} className="p-4">
          <p className="text-sm text-muted-foreground">{tile.label}</p>
          <p className="text-2xl font-semibold tracking-tight text-foreground">
            {summary[tile.key]}
          </p>
        </Card>
      ))}
    </div>
  );
}
