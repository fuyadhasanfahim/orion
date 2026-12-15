"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import type { SubscriptionState } from "@orion/shared/subscription-types";

// A cancelled hotel can only use the Subscription page (the API refuses
// everything else with 402 anyway) — send other pages there instead of
// showing a screen full of errors.
export function SubscriptionGate({
  subscription,
  children,
}: {
  subscription: SubscriptionState;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const blocked = subscription.access === "locked" && pathname !== "/subscription";
  React.useEffect(() => {
    if (blocked) router.replace("/subscription");
  }, [blocked, router]);
  return blocked ? null : <>{children}</>;
}
