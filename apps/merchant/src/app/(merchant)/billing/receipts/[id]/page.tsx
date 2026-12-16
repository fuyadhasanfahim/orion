import type { Metadata } from "next";
import { getExportBranding } from "@/lib/export-branding";
import { ReceiptView } from "../../_components/receipt-view";

export const metadata: Metadata = { title: "Receipt — Orion" };

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ReceiptView paymentId={id} branding={getExportBranding()} />;
}
