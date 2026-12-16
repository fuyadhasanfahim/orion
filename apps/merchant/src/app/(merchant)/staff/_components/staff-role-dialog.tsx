"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@orion/ui/button";
import { FormField } from "@orion/ui/form-field";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@orion/ui/select";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@orion/ui/dialog";
import { toast } from "@orion/ui/toast";
import { api, ApiError } from "@orion/shared/api/client";
import { STATS_QUERY_KEY } from "@/app/(merchant)/_components/page-stats";
import { EMPLOYEES_QUERY_KEY } from "./employee-query";
import { STAFF_QUERY_KEY } from "./staff-query";
import { TENANT_ROLE_LABEL } from "./staff-role";
import type { StaffListItem, TenantRole } from "./types";

const ROLE_HINT: Partial<Record<TenantRole, string>> = {
  ADMIN: "Runs the hotel day to day — everything except changing permissions.",
  MANAGER: "Supervises the front desk, rooms and billing.",
  RECEPTIONIST: "Bookings, check-in/out and taking payments.",
  HOUSEKEEPER: "Sees rooms and housekeeping.",
  ACCOUNTANT: "Billing and reports.",
  MAINTENANCE: "Sees rooms and maintenance.",
};

/** Move a staff member to another role (server enforces who may assign what). */
export function StaffRoleDialog({
  member,
  canAssignAdmin,
  onOpenChange,
}: {
  /** null = closed. */
  member: StaffListItem | null;
  canAssignAdmin: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [role, setRole] = React.useState<TenantRole | "">("");
  const [saving, setSaving] = React.useState(false);
  const roles = (Object.keys(ROLE_HINT) as TenantRole[]).filter((r) => r !== "ADMIN" || canAssignAdmin);
  const selected = role || member?.role || "";

  async function save() {
    if (!member || !selected || selected === member.role) return;
    setSaving(true);
    try {
      await api.patch(`/api/staff/${member.id}/role`, { role: selected });
      toast.success(`${member.name} is now ${TENANT_ROLE_LABEL[selected as TenantRole].toLowerCase()}.`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: STAFF_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: EMPLOYEES_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: STATS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ["permissions"] }),
      ]);
      setRole("");
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't change the role. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={member !== null}
      onOpenChange={(open) => {
        if (!open) setRole("");
        onOpenChange(open);
      }}
    >
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Change role</DialogTitle>
          <DialogDescription>
            {member ? `${member.name} is currently ${TENANT_ROLE_LABEL[member.role].toLowerCase()}.` : ""}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <FormField label="New role" required>
            <Select value={selected} onValueChange={(v) => setRole(v as TenantRole)}>
              <SelectTrigger>{selected ? TENANT_ROLE_LABEL[selected as TenantRole] : "Select a role"}</SelectTrigger>
              <SelectContent>
                {roles.map((r) => (
                  <SelectItem key={r} value={r}>
                    {TENANT_ROLE_LABEL[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          {selected && ROLE_HINT[selected as TenantRole] && (
            <p className="text-xs text-muted-foreground">{ROLE_HINT[selected as TenantRole]}</p>
          )}
          <p className="text-xs text-muted-foreground">
            They get the new role&rsquo;s permissions on their next page load. Any personal exceptions set in
            Settings → Permissions still apply.
          </p>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="ghost">
              Cancel
            </Button>
          </DialogClose>
          <Button disabled={!member || selected === member.role} loading={saving} loadingText="Saving…" onClick={save}>
            Change role
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
