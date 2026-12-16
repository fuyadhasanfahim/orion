import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTenantContext } from "@/lib/tenant/context";
import { can } from "@/lib/tenant/access";
import { PayrollDirectory } from "./_components/payroll-directory";

export const metadata: Metadata = { title: "Payroll — Orion" };

export default async function PayrollPage() {
  const tenant = await getTenantContext();
  if (!tenant || !can(tenant.access, "payroll.view")) redirect("/staff");

  return (
    <PayrollDirectory
      organizationId={tenant.organization.id}
      canManage={can(tenant.access, "payroll.manage")}
      canApprove={can(tenant.access, "payroll.approve")}
      canPay={can(tenant.access, "payroll.pay")}
    />
  );
}
