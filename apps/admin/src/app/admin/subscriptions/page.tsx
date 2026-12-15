import type { Metadata } from "next";
import { SubscriptionsPage } from "./subscriptions-page";

export const metadata: Metadata = { title: "Subscriptions — Orion Admin" };

export default function Page() {
  return <SubscriptionsPage />;
}
