import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTenantContext } from "@/lib/tenant/context";
import { can } from "@/lib/tenant/access";
import { AccountingPageClient } from "./_components/accounting-page-client";

export const metadata: Metadata = { title: "Accounting — Orion" };

export default async function AccountingPage() {
  const tenant = await getTenantContext();
  if (!tenant || !can(tenant.access, "accounting.view")) redirect("/dashboard");

  return (
    <AccountingPageClient
      key={tenant.organization.id}
      organizationId={tenant.organization.id}
      canRecordExpense={can(tenant.access, "accounting.manage")}
      canViewPayroll={can(tenant.access, "payroll.view")}
    />
  );
}
