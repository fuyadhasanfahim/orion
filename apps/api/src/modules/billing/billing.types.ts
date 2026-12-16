import type {
    ChargeCategory,
    PaymentMethod,
    PaymentType,
    ReservationStatus,
} from "../../generated/prisma/enums.js";

// All money fields are decimal strings ("6500.00") — never JS numbers.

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
    // total − (paid − refunded). Negative means the hotel owes the guest.
    balance: string;
}

export interface FolioCharge {
    id: string;
    category: ChargeCategory;
    description: string;
    quantity: number;
    unitPrice: string;
    amount: string;
    serviceDate: string;
    postedBy: string;
    createdAt: string;
    voided: { at: string; by: string; reason: string } | null;
}

export interface FolioPayment {
    id: string;
    receiptNumber: string | null;
    type: PaymentType;
    method: PaymentMethod;
    // The company account a CITY_LEDGER payment was charged to.
    companyId: string | null;
    amount: string;
    reference: string | null;
    note: string | null;
    receivedBy: string;
    receivedAt: string;
    voided: { at: string; by: string; reason: string } | null;
}

export interface InvoiceSummary {
    id: string;
    number: string;
    issuedAt: string;
}

export interface Folio {
    reservation: {
        id: string;
        status: ReservationStatus;
        guestName: string;
        roomNumber: string;
        checkInDate: string;
        checkOutDate: string;
    };
    // One line per run of nights at the same rate.
    roomCharges: FolioLine[];
    charges: FolioCharge[];
    payments: FolioPayment[];
    totals: FolioTotals;
    invoice: InvoiceSummary | null;
    // Charges are frozen once the invoice is issued; payments never are.
    locked: boolean;
    // Why "Issue invoice" isn't available yet, in words for the front desk —
    // null when it can be issued right now. The server enforces the same rule.
    invoiceBlockedReason: string | null;
}

// A stay with billing activity that hasn't been invoiced yet.
export interface OpenFolioItem {
    reservationId: string;
    status: ReservationStatus;
    guestName: string;
    roomNumber: string;
    checkInDate: string;
    checkOutDate: string;
    total: string;
    paid: string;
    balance: string;
    invoiceBlockedReason: string | null;
}

export interface InvoiceVoid {
    at: string;
    by: string;
    reason: string;
}

export interface InvoiceListItem extends InvoiceSummary {
    voided: InvoiceVoid | null;
    reservationId: string;
    guestName: string;
    roomNumber: string;
    total: string;
    paid: string;
    balance: string;
}

export interface InvoiceDetail extends InvoiceSummary {
    voided: InvoiceVoid | null;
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

export interface PaymentReceipt {
    id: string;
    receiptNumber: string;
    type: PaymentType;
    method: PaymentMethod;
    companyName: string | null;
    amount: string;
    reference: string | null;
    note: string | null;
    receivedAt: string;
    receivedBy: string;
    voided: { at: string; by: string; reason: string } | null;
    hotel: InvoiceDetail["hotel"];
    guest: { name: string; phone: string };
    stay: { reservationId: string; roomNumber: string; checkInDate: string; checkOutDate: string };
    // Today's folio position, including transactions recorded after this receipt.
    folioTotal: string;
    folioBalance: string;
    breakdown: {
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
