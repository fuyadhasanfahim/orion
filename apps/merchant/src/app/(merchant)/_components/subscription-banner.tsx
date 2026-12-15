import Link from "next/link";
import { Megaphone } from "lucide-react";
import { Alert } from "@orion/ui/alert";
import type { TenantContext } from "@/lib/tenant/context";
import { subscriptionNotice } from "@orion/shared/subscription";

// Above every tenant page: the Super Admin's announcement, then the
// subscription warning (trial ending, grace, read-only). Only people who can
// pay get the "Renew" link; everyone sees why things are blocked.
export function SubscriptionBanner({ tenant, canPay }: { tenant: TenantContext; canPay: boolean }) {
  const notice = subscriptionNotice(tenant.subscription);
  const announcement = tenant.platform.announcement;
  if (!notice && !announcement) return null;
  return (
    <div className="space-y-2 px-4 pt-4 sm:px-6 lg:px-8 print:hidden">
      {announcement && (
        <div className="flex items-start gap-2 rounded-lg border border-border bg-surface-muted px-4 py-2.5 text-sm text-foreground">
          <Megaphone className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
          <p>{announcement}</p>
        </div>
      )}
      {notice && (
        <Alert variant={notice.tone} title={notice.title}>
          <span>
            {notice.detail}{" "}
            {canPay ? (
              <Link href="/subscription" className="font-medium underline underline-offset-2">
                Renew now
              </Link>
            ) : (
              <span>Ask the hotel owner to renew.</span>
            )}
          </span>
        </Alert>
      )}
    </div>
  );
}
