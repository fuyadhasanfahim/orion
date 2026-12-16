import type { Metadata } from "next";
import { getTenantContext } from "@/lib/tenant/context";
import { can } from "@/lib/tenant/access";
import { getExportBranding } from "@/lib/export-branding";
import { InvoiceView } from "../../_components/invoice-view";

export const metadata: Metadata = { title: "Invoice — Orion" };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tenant = await getTenantContext();
  return <InvoiceView invoiceId={id} canVoid={tenant ? can(tenant.access, "billing.void") : false} branding={getExportBranding()} />;
}
