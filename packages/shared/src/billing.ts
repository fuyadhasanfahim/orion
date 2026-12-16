// Mirrors server/src/modules/billing/billing.types.ts. Money is always a
// decimal string from the API — only ever formatted for display, never
// summed in the browser (the server computes every total).

export type ChargeCategory =
  | "FOOD_BEVERAGE"
  | "LAUNDRY"
  | "MINIBAR"
  | "EXTRA_BED"
  | "TRANSPORT"
  | "OTHER"
  | "DISCOUNT";
export type PaymentMethod = "CASH" | "BKASH" | "NAGAD" | "ROCKET" | "CARD" | "BANK_TRANSFER" | "CITY_LEDGER";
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
  receiptNumber: string | null;
  type: PaymentType;
  method: PaymentMethod;
  /** The company account a CITY_LEDGER payment was charged to. */
  companyId: string | null;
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
  /** One line per run of nights at the same rate. */
  roomCharges: FolioLine[];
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
  voided: VoidInfo | null;
  reservationId: string;
  guestName: string;
  roomNumber: string;
  total: string;
  paid: string;
  balance: string;
}

export interface InvoiceDetail extends InvoiceSummary {
  voided: VoidInfo | null;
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
  DISCOUNT: "Discount",
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  CASH: "Cash",
  BKASH: "bKash",
  NAGAD: "Nagad",
  ROCKET: "Rocket",
  CARD: "Card",
  BANK_TRANSFER: "Bank transfer",
  CITY_LEDGER: "Company account",
};

/** Methods that are real money (everything but a company-account transfer). */
export const MONEY_METHODS = (Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).filter((m) => m !== "CITY_LEDGER");

export const COMPANIES_QUERY_KEY = ["billing", "companies"] as const;

export interface Company {
  id: string;
  name: string;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  creditLimit: string | null;
  notes: string | null;
  active: boolean;
  charged: string;
  paid: string;
  balance: string;
}

export const folioQueryKey = (reservationId: string) => ["billing", "folio", reservationId] as const;
export const INVOICES_QUERY_KEY = ["billing", "invoices"] as const;
export const OPEN_FOLIOS_QUERY_KEY = ["billing", "folios"] as const;
export const invoiceQueryKey = (id: string) => ["billing", "invoices", id] as const;
export const receiptQueryKey = (id: string) => ["billing", "receipts", id] as const;

export interface PaymentReceipt {
  id: string;
  receiptNumber: string;
  type: PaymentType;
  method: PaymentMethod;
  companyName?: string | null;
  amount: string;
  reference: string | null;
  note: string | null;
  receivedAt: string;
  receivedBy: string;
  voided: VoidInfo | null;
  hotel: InvoiceDetail["hotel"];
  guest: { name: string; phone: string };
  stay: { reservationId: string; roomNumber: string; checkInDate: string; checkOutDate: string };
  folioTotal: string;
  folioBalance: string;
  // Optional while the web app and API are deployed independently.
  breakdown?: {
    asOf: string;
    roomCharges: FolioLine[];
    extraCharges: ReceiptCharge[];
    discounts: ReceiptCharge[];
    payments: Pick<FolioPayment, "id" | "receiptNumber" | "type" | "method" | "amount" | "reference" | "receivedAt">[];
    totals: FolioTotals;
    invoiceNumber: string | null;
  };
}

type ReceiptCharge = FolioLine & Pick<FolioCharge, "id" | "category" | "serviceDate">;

// Reading billing — see can() in lib/tenant/access for every other check.
export function canReadBilling(access: { permissions?: readonly string[] }): boolean {
  return access.permissions?.includes("billing.view") ?? false;
}
