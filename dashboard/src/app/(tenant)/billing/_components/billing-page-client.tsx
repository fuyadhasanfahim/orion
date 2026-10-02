"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarCheck, FileText, Lock, Wallet } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { TenantContext } from "@/lib/tenant/context";
import { canReadBilling } from "@/lib/billing";
import { BillingStatCards } from "@/app/(tenant)/_components/page-stats";
import { OpenFoliosTable } from "./open-folios-table";
import { InvoicesTable } from "./invoices-table";
import { CompaniesPanel } from "./companies-panel";
import { ShiftPanel } from "./shift-panel";
import { can } from "@/lib/tenant/access";
import { useT } from "@/lib/i18n/provider";

// The whole billing flow in three steps — shown on the page because "where
// did my payment go?" is the first question when it isn't on an invoice yet.
const STEPS = [
  {
    icon: Wallet,
    title: "1. Folio",
    body: "Every reservation has a folio. Record advance payments any time, and add charges (food, laundry…) during the stay.",
  },
  {
    icon: CalendarCheck,
    title: "2. Check in & out",
    body: "The room charge comes from the booking. Until it's invoiced, the stay is listed under Open folios.",
  },
  {
    icon: FileText,
    title: "3. Issue invoice",
    body: "After check-in, issue the final invoice from the folio. It moves to Invoices; payments can still settle the balance.",
  },
];

const TABS = ["open", "invoices", "companies", "shift"] as const;
type Tab = (typeof TABS)[number];

export function BillingPageClient({ access }: { access: TenantContext["access"] }) {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const requested = searchParams.get("tab") as Tab | null;
  const tab: Tab = requested && TABS.includes(requested) ? requested : "open";

  function setTab(next: string) {
    router.replace(next === "open" ? pathname : `${pathname}?tab=${next}`, { scroll: false });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">{t("Billing")}</h1>
        <p className="text-sm text-muted-foreground">{t("Folios for stays in progress, and the invoices issued from them.")}</p>
      </div>

      {!canReadBilling(access) ? (
        <Card className="p-6">
          <EmptyState icon={<Lock />} title={t("No access")} description={t("Your role doesn't include billing.")} />
        </Card>
      ) : (
        <>
          <BillingStatCards />

          <ol className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {STEPS.map((step) => (
              <li key={step.title} className="flex gap-3 rounded-lg border border-border bg-surface p-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <step.icon className="size-4" />
                </span>
                <div>
                  <p className="text-sm font-medium text-foreground">{step.title}</p>
                  <p className="text-xs text-muted-foreground">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>

          <Tabs value={tab} onValueChange={setTab}>
            <TabsList>
              <TabsTrigger value="open">{t("Open folios")}</TabsTrigger>
              <TabsTrigger value="invoices">{t("Invoices")}</TabsTrigger>
              <TabsTrigger value="companies">{t("Companies")}</TabsTrigger>
              <TabsTrigger value="shift">{t("Shift close")}</TabsTrigger>
            </TabsList>
            <TabsContent value="open" className="mt-4">
              <OpenFoliosTable access={access} />
            </TabsContent>
            <TabsContent value="invoices" className="mt-4">
              <InvoicesTable />
            </TabsContent>
            <TabsContent value="companies" className="mt-4">
              <CompaniesPanel canBill={can(access, "billing.manage")} canVoid={can(access, "billing.void")} />
            </TabsContent>
            <TabsContent value="shift" className="mt-4">
              <ShiftPanel canClose={can(access, "billing.manage")} />
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}
