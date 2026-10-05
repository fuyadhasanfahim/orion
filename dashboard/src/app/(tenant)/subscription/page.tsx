import type { Metadata } from "next";
import { getTenantContext } from "@/lib/tenant/context";
import { can } from "@/lib/tenant/access";
import { SubscriptionPageClient } from "./_components/subscription-page-client";

export const metadata: Metadata = { title: "Subscription — Orion" };

export default async function SubscriptionPage() {
  const tenant = await getTenantContext();
  const canPay = tenant?.access.mode === "TENANT" && can(tenant.access, "settings.manage");
  return <SubscriptionPageClient canPay={Boolean(canPay)} />;
}
