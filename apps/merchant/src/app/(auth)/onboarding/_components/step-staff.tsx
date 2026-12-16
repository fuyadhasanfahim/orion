"use client";

import * as React from "react";
import { Plus, Trash2, UserPlus } from "lucide-react";
import { Button } from "@orion/ui/button";
import { Input } from "@orion/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@orion/ui/select";
import { EmptyState } from "@orion/ui/empty-state";
import { Alert } from "@orion/ui/alert";
import { ROLE_LABELS, STAFF_ROLES, type Role } from "@/lib/onboarding-data";
import { api, ApiError } from "@orion/shared/api/client";

export interface StaffInvite {
  id: string;
  email: string;
  role: Role;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Sends real staff invitations (each gets an email with a sign-up link). */
export function StepStaff({ onNext, onBack }: { onNext: () => void; onBack: () => void }) {
  const [invites, setInvites] = React.useState<StaffInvite[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  function addRow() {
    setInvites((rows) => [
      ...rows,
      { id: `invite-${Date.now()}-${rows.length}`, email: "", role: "RECEPTIONIST" },
    ]);
  }

  function updateRow(id: string, patch: Partial<StaffInvite>) {
    setInvites((rows) => rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  function removeRow(id: string) {
    setInvites((rows) => rows.filter((row) => row.id !== id));
  }

  async function handleContinue() {
    const rows = invites.filter((row) => row.email.trim().length > 0);
    const bad = rows.find((row) => !EMAIL.test(row.email.trim()));
    if (bad) return setError(`"${bad.email}" isn't a valid email address.`);
    setError(null);
    setBusy(true);
    // One at a time so a failure says which address it was; the ones that
    // went through are dropped from the list so a retry doesn't resend them.
    for (const row of rows) {
      try {
        await api.post("/api/staff/invitations", { email: row.email.trim(), role: row.role });
        setInvites((all) => all.filter((r) => r.id !== row.id));
      } catch (err) {
        setBusy(false);
        return setError(`${row.email}: ${err instanceof ApiError ? err.message : "couldn't send the invitation."}`);
      }
    }
    setBusy(false);
    onNext();
  }

  return (
    <div className="space-y-5">
      {error && <Alert variant="destructive">{error}</Alert>}
      {invites.length === 0 ? (
        <EmptyState
          icon={<UserPlus />}
          title="No staff invited yet"
          description="You can invite your team now or skip and do it later from the dashboard."
        />
      ) : (
        <div className="space-y-3">
          {invites.map((row) => (
            <div key={row.id} className="flex items-center gap-2">
              <Input
                placeholder="colleague@hotel.com"
                value={row.email}
                onChange={(e) => updateRow(row.id, { email: e.target.value })}
                className="flex-1"
              />
              <Select value={row.role} onValueChange={(v) => updateRow(row.id, { role: v as Role })}>
                <SelectTrigger className="w-40 shrink-0">{ROLE_LABELS[row.role]}</SelectTrigger>
                <SelectContent>
                  {STAFF_ROLES.map((role) => (
                    <SelectItem key={role} value={role}>
                      {ROLE_LABELS[role]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Remove"
                onClick={() => removeRow(row.id)}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
        </div>
      )}

      <Button type="button" variant="outline" size="sm" icon={<Plus />} onClick={addRow}>
        Add staff member
      </Button>

      <p className="text-xs text-muted-foreground">
        Each person gets an email with a link to set up their account. You can invite more later from HR &amp; Payroll → Invitations.
      </p>

      <div className="flex gap-3">
        <Button type="button" variant="secondary" onClick={onBack}>
          Back
        </Button>
        <Button type="button" fullWidth loading={busy} loadingText="Sending invitations…" onClick={handleContinue}>
          {invites.some((r) => r.email.trim()) ? "Send invitations" : "Skip for now"}
        </Button>
      </div>
    </div>
  );
}
