"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, UserCog, UserMinus } from "lucide-react";
import { IconButton } from "@orion/ui/icon-button";
import { ConfirmModal } from "@orion/ui/modal";
import { toast } from "@orion/ui/toast";
import { api, ApiError } from "@orion/shared/api/client";
import { STATS_QUERY_KEY } from "../../_components/page-stats";
import { EMPLOYEES_QUERY_KEY } from "./employee-query";
import { STAFF_QUERY_KEY } from "./staff-query";
import { StaffDetailDialog } from "./staff-detail-dialog";
import { StaffRoleDialog } from "./staff-role-dialog";
import type { StaffListItem } from "./types";

export interface StaffManageContext {
  canManage: boolean;
  isOwner: boolean;
  currentUserId: string;
}

export function StaffMemberActions({ member, manage }: { member: StaffListItem; manage: StaffManageContext }) {
  const queryClient = useQueryClient();
  const [changingRole, setChangingRole] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [viewing, setViewing] = useState(false);

  // Mirrors staff.service guards: never the owner or yourself, and the
  // admin tier only for the owner.
  const manageable =
    manage.canManage &&
    member.role !== "OWNER" &&
    member.id !== manage.currentUserId &&
    (member.role !== "ADMIN" || manage.isOwner);

  async function handleRemove() {
    if (!removing) return;
    setRemoveBusy(true);
    try {
      await api.delete(`/api/staff/${member.id}`);
      toast.success(`${member.name} no longer has login access to this hotel.`);
      setRemoving(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: STAFF_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: STATS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: EMPLOYEES_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ["permissions"] }),
        queryClient.invalidateQueries({ queryKey: ["payroll"] }),
        queryClient.invalidateQueries({ queryKey: ["attendance"] }),
      ]);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't remove this staff member.");
    } finally {
      setRemoveBusy(false);
    }
  }

  return (
    <>
      <IconButton label={`View sign-in details for ${member.name}`} tooltip="View sign-in details" icon={<Eye />} onClick={() => setViewing(true)} />
      {manageable && (
        <>
          <IconButton label={`Change role for ${member.name}`} tooltip="Change role" icon={<UserCog />} onClick={() => setChangingRole(true)} />
          <IconButton label={`Remove sign-in access for ${member.name}`} tooltip="Remove sign-in access" icon={<UserMinus />} onClick={() => setRemoving(true)} />
        </>
      )}
      {changingRole && (
        <StaffRoleDialog member={member} canAssignAdmin={manage.isOwner} onOpenChange={(open) => !open && setChangingRole(false)} />
      )}
      {removing && (
        <ConfirmModal open onOpenChange={(open) => { if (!open && !removeBusy) setRemoving(false); }}
          title="Remove sign-in access?" description={`${member.name} will lose sign-in access to this hotel.`}
          confirmText="Remove access" destructive loading={removeBusy} onConfirm={handleRemove} />
      )}
      {viewing && <StaffDetailDialog open staffId={member.id} onOpenChange={setViewing} />}
    </>
  );
}
