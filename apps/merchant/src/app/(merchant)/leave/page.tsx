import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { can } from "@/lib/tenant/access";
import { getTenantContext } from "@/lib/tenant/context";
import { LeavePageClient } from "./_components/leave-page-client";

export const metadata: Metadata = { title: "Leave — Orion" };

export default async function LeavePage({ searchParams }: {
  searchParams: Promise<{ view?: string | string[] }>;
}) {
  const tenant = await getTenantContext();
  if (!tenant || tenant.access.mode !== "TENANT") redirect("/dashboard");

  const { view } = await searchParams;
  const canApprove = can(tenant.access, "leave.approve");
  const canApplyForOthers = can(tenant.access, "leave.apply_for_others");
  const scope = `${tenant.organization.id}:${tenant.user.id}:${canApprove}:${canApplyForOthers}`;

  return <LeavePageClient key={scope} scope={scope} canApprove={canApprove} canApplyForOthers={canApplyForOthers}
    pendingOnly={canApprove && view !== "all"} />;
}
