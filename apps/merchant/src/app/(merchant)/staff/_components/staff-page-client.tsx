"use client";

import { useState } from "react";
import { useUrlFilters } from "@orion/ui/pagination";
import { UserPlus } from "lucide-react";
import { Button } from "@orion/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@orion/ui/tabs";
import type { TenantContext } from "@/lib/tenant/context";
import { can, isOwner } from "@/lib/tenant/access";
import { InvitationsTable } from "../../invitations/_components/invitations-table";
import { StaffTable } from "./staff-table";
import { InviteStaffDialog } from "./invite-staff-dialog";
import { EmployeeDirectory } from "./employee-directory";
import { EmployeeProfileDialog } from "./employee-profile-dialog";
import type { EmployeeProfile } from "./employee-query";

type InviteStep = "lookup" | { employee: EmployeeProfile } | { search: string };

export function StaffPageClient({ access, currentUserId, organizationId }: {
  access: TenantContext["access"];
  currentUserId: string;
  organizationId: string;
}) {
  const [inviteStep, setInviteStep] = useState<InviteStep | null>(null);
  const { params, setParams } = useUrlFilters();
  const canManage = access.mode === "TENANT" && can(access, "staff.manage");
  const canInvite = access.mode === "TENANT" && can(access, "staff.invite");
  const canViewPayroll = can(access, "payroll.view");
  const canManageSalary = can(access, "payroll.manage");
  const manage = { canManage, isOwner: isOwner(access), currentUserId };
  const tab = canInvite && params.get("tab") === "invitations" ? "invitations" : "employees";

  const directory = canManage ? (
    <EmployeeDirectory key={`${organizationId}:${canViewPayroll}`} organizationId={organizationId} canInvite={canInvite}
      canViewPayroll={canViewPayroll} canManageSalary={canManageSalary} manage={manage} />
  ) : <StaffTable key={organizationId} organizationId={organizationId} manage={manage} />;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight text-foreground">Employees</h1>
      {canInvite ? (
        <Tabs value={tab} onValueChange={(value) => setParams({ tab: value === "invitations" ? value : null, search: null, status: null, page: null }, true)}>
          <TabsList aria-label="Employee sections">
            <TabsTrigger value="employees">Employees</TabsTrigger>
            <TabsTrigger value="invitations">Invitations</TabsTrigger>
          </TabsList>
          <TabsContent value="employees" className="mt-4">{directory}</TabsContent>
          <TabsContent value="invitations" className="mt-4 space-y-4">
            {canManage && (
              <div className="flex justify-end">
                <Button icon={<UserPlus />} onClick={() => setInviteStep("lookup")}>Invite staff</Button>
              </div>
            )}
            <InvitationsTable key={organizationId} organizationId={organizationId} access={access} />
          </TabsContent>
        </Tabs>
      ) : directory}

      {inviteStep === "lookup" && (
        <InviteStaffDialog organizationId={organizationId} canViewPayroll={canViewPayroll} onClose={() => setInviteStep(null)}
          onSelect={(employee) => setInviteStep({ employee })} onCreate={(search) => setInviteStep({ search })} />
      )}
      {inviteStep && inviteStep !== "lookup" && (
        <EmployeeProfileDialog
          employee={"employee" in inviteStep ? inviteStep.employee : undefined}
          inviteOnly={"employee" in inviteStep}
          startWithInvite
          initialEmail={"search" in inviteStep && inviteStep.search.includes("@") ? inviteStep.search : undefined}
          initialMobile={"search" in inviteStep && /^[+\d\s()-]+$/.test(inviteStep.search) ? inviteStep.search : undefined}
          canInvite={canInvite}
          canManageSalary={canManageSalary}
          onClose={() => setInviteStep(null)}
        />
      )}
    </div>
  );
}
