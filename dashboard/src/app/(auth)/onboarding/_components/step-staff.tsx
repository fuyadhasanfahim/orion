"use client";

import * as React from "react";
import { Plus, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { EmptyState } from "@/components/ui/empty-state";
import { ROLE_LABELS, STAFF_ROLES, type Role } from "@/lib/onboarding-data";

export interface StaffInvite {
  id: string;
  email: string;
  role: Role;
}

export function StepStaff({
  defaultValues,
  onNext,
  onBack,
}: {
  defaultValues: StaffInvite[];
  onNext: (invites: StaffInvite[]) => void;
  onBack: () => void;
}) {
  const [invites, setInvites] = React.useState<StaffInvite[]>(defaultValues);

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

  function handleContinue() {
    onNext(invites.filter((row) => row.email.trim().length > 0));
  }

  return (
    <div className="space-y-5">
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
        Development mode — no invitation emails are sent from this step.
      </p>

      <div className="flex gap-3">
        <Button type="button" variant="secondary" onClick={onBack}>
          Back
        </Button>
        <Button type="button" fullWidth onClick={handleContinue}>
          {invites.length === 0 ? "Skip for now" : "Continue"}
        </Button>
      </div>
    </div>
  );
}
