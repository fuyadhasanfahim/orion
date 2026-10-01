// Mirrors server/src/modules/billing/billing.types.ts. Money is always a
// decimal string from the API — only ever formatted for display, never
// summed in the browser (the server computes every total).

export type ChargeCategory = "FOOD_BEVERAGE" | "LAUNDRY" | "MINIBAR" | "EXTRA_BED" | "TRANSPORT" | "OTHER";
export type PaymentMethod = "CASH" | "BKASH" | "NAGAD" | "ROCKET" | "CARD" | "BANK_TRANSFER";
export type PaymentType = "PAYMENT" | "REFUND";

export interface FolioLine {
  description: string;
  quantity: number;
  unitPrice: string;
  amount: string;
}

export interface FolioTotals {
  subtotal: string;
  serviceChargeRate: string;
  serviceCharge: string;
  vatRate: string;
  vatAmount: string;
  total: string;
  paid: string;
  refunded: string;
  balance: string;
}

export interface VoidInfo {
  at: string;
  by: string;
  reason: string;
}

export interface FolioCharge extends FolioLine {
  id: string;
  category: ChargeCategory;
  serviceDate: string;
  postedBy: string;
  createdAt: string;
  voided: VoidInfo | null;
}

export interface FolioPayment {
  id: string;
  type: PaymentType;
  method: PaymentMethod;
  amount: string;
  reference: string | null;
  note: string | null;
  receivedBy: string;
  receivedAt: string;
  voided: VoidInfo | null;
}

export interface InvoiceSummary {
  id: string;
  number: string;
  issuedAt: string;
}

export interface Folio {
  reservation: {
    id: string;
    status: string;
    guestName: string;
    roomNumber: string;
    checkInDate: string;
    checkOutDate: string;
  };
  roomCharge: FolioLine;
  charges: FolioCharge[];
  payments: FolioPayment[];
  totals: FolioTotals;
  invoice: InvoiceSummary | null;
  locked: boolean;
  /** Why "Issue invoice" isn't available yet; null = it can be issued now. */
  invoiceBlockedReason: string | null;
}

export interface OpenFolioItem {
  reservationId: string;
  status: string;
  guestName: string;
  roomNumber: string;
  checkInDate: string;
  checkOutDate: string;
  total: string;
  paid: string;
  balance: string;
  invoiceBlockedReason: string | null;
}

export interface InvoiceListItem extends InvoiceSummary {
  reservationId: string;
  guestName: string;
  roomNumber: string;
  total: string;
  paid: string;
  balance: string;
}

export interface InvoiceDetail extends InvoiceSummary {
  reservationId: string;
  issuedBy: string;
  hotel: {
    name: string;
    address: string;
    city: string;
    phone: string | null;
    email: string | null;
    vatRegistrationNo: string | null;
  };
  guest: { name: string; phone: string; email: string | null };
  roomNumber: string;
  checkInDate: string;
  checkOutDate: string;
  lines: FolioLine[];
  totals: FolioTotals;
  payments: FolioPayment[];
}

export const CHARGE_CATEGORY_LABEL: Record<ChargeCategory, string> = {
  FOOD_BEVERAGE: "Food & beverage",
  LAUNDRY: "Laundry",
  MINIBAR: "Minibar",
  EXTRA_BED: "Extra bed",
  TRANSPORT: "Transport",
  OTHER: "Other",
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  CASH: "Cash",
  BKASH: "bKash",
  NAGAD: "Nagad",
  ROCKET: "Rocket",
  CARD: "Card",
  BANK_TRANSFER: "Bank transfer",
};

export const folioQueryKey = (reservationId: string) => ["billing", "folio", reservationId] as const;
export const INVOICES_QUERY_KEY = ["billing", "invoices"] as const;
export const OPEN_FOLIOS_QUERY_KEY = ["billing", "folios"] as const;
export const invoiceQueryKey = (id: string) => ["billing", "invoices", id] as const;

// Mirror the server's BILLING_ROLES / BILLING_VOID_ROLES / SETTINGS_ROLES
// (require-tenant-context.ts) — UI hints only; the server re-checks.
export const BILLING_ROLES = ["OWNER", "ADMIN", "MANAGER", "RECEPTIONIST", "ACCOUNTANT"];
export const BILLING_VOID_ROLES = ["OWNER", "ADMIN", "MANAGER", "ACCOUNTANT"];
export const SETTINGS_ROLES = ["OWNER", "ADMIN"];

// Reading billing is also allowed in platform view (read-only).
export function canReadBilling(access: { mode: string; role: string }): boolean {
  return access.mode === "PLATFORM_VIEW" || BILLING_ROLES.includes(access.role);
}
