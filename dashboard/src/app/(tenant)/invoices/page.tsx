import type { Metadata } from "next";
import { getTenantContext } from "@/lib/tenant/context";
import { InvoicesTable } from "./_components/invoices-table";

export const metadata: Metadata = { title: "Invoices — Orion" };

export default async function InvoicesPage() {
  const tenant = await getTenantContext();
  const access = tenant?.access ?? { mode: "TENANT" as const, role: "" };
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Invoices</h1>
        <p className="text-sm text-muted-foreground">
          Final bills issued from reservation folios. Record payments against a stay from its folio.
        </p>
      </div>
      <InvoicesTable access={access} />
    </div>
  );
}
