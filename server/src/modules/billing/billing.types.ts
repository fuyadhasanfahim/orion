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
    type: PaymentType;
    method: PaymentMethod;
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
    roomCharge: FolioLine;
    charges: FolioCharge[];
    payments: FolioPayment[];
    totals: FolioTotals;
    invoice: InvoiceSummary | null;
    // Charges are frozen once the invoice is issued; payments never are.
    locked: boolean;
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
