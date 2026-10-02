import type { Metadata } from "next";
import { BillingPage } from "./billing-page";

export const metadata: Metadata = { title: "Billing — Orion Admin" };

export default function Page() {
  return <BillingPage />;
}
