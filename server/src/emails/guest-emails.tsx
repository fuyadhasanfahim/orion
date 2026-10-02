import {
    Body,
    Column,
    Container,
    Head,
    Heading,
    Hr,
    Html,
    Preview,
    Row,
    Section,
    Text,
} from "@react-email/components";
import { render } from "@react-email/render";
import type { ReactNode } from "react";

// Emails a hotel sends its guests. Plain, printable, and signed by the hotel
// (not Orion) — the guest never heard of Orion.

export interface HotelContact {
    name: string;
    address: string;
    city: string;
    phone: string | null;
    email: string | null;
}

const taka = (amount: string) =>
    `Tk ${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function Layout({
    preview,
    hotel,
    children,
}: {
    preview: string;
    hotel: HotelContact;
    children: ReactNode;
}) {
    return (
        <Html>
            <Head />
            <Preview>{preview}</Preview>
            <Body
                style={{ backgroundColor: "#f4f4f5", fontFamily: "Helvetica, Arial, sans-serif" }}
            >
                <Container
                    style={{
                        backgroundColor: "#ffffff",
                        margin: "40px auto",
                        padding: "32px",
                        borderRadius: "12px",
                        maxWidth: "520px",
                    }}
                >
                    <Text style={{ fontSize: "13px", color: "#71717a", margin: 0 }}>
                        {hotel.name}
                    </Text>
                    {children}
                    <Hr style={{ borderColor: "#e4e4e7", margin: "24px 0" }} />
                    <Text style={{ fontSize: "12px", color: "#71717a", margin: 0 }}>
                        {hotel.name} · {hotel.address}, {hotel.city}
                        {hotel.phone ? ` · ${hotel.phone}` : ""}
                        {hotel.email ? ` · ${hotel.email}` : ""}
                    </Text>
                </Container>
            </Body>
        </Html>
    );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
    return (
        <Row>
            <Column style={{ fontSize: "14px", color: "#52525b", padding: "4px 0" }}>
                {label}
            </Column>
            <Column
                align="right"
                style={{
                    fontSize: "14px",
                    color: "#18181b",
                    padding: "4px 0",
                    fontWeight: strong ? 700 : 400,
                }}
            >
                {value}
            </Column>
        </Row>
    );
}

export interface BookingConfirmationProps {
    hotel: HotelContact & { checkInTime: string; checkOutTime: string };
    guestName: string;
    reference: string;
    roomType: string;
    checkInDate: string;
    checkOutDate: string;
    nights: number;
    roomTotal: string;
}

function BookingConfirmation(p: BookingConfirmationProps) {
    return (
        <Layout preview={`Your stay at ${p.hotel.name} is confirmed`} hotel={p.hotel}>
            <Heading style={{ fontSize: "20px", color: "#18181b" }}>
                Your booking is confirmed
            </Heading>
            <Text style={{ fontSize: "15px", color: "#18181b" }}>
                Dear {p.guestName}, thank you for choosing {p.hotel.name}. We look forward to
                welcoming you.
            </Text>
            <Section style={{ margin: "16px 0" }}>
                <Line label="Booking reference" value={p.reference} />
                <Line label="Room" value={p.roomType} />
                <Line label="Check-in" value={`${p.checkInDate}, from ${p.hotel.checkInTime}`} />
                <Line label="Check-out" value={`${p.checkOutDate}, by ${p.hotel.checkOutTime}`} />
                <Line label="Nights" value={String(p.nights)} />
                <Line label="Room charge" value={taka(p.roomTotal)} strong />
            </Section>
            <Text style={{ fontSize: "12px", color: "#71717a" }}>
                Room charge before VAT and service charge. Please bring your NID or passport at
                check-in.
            </Text>
        </Layout>
    );
}

export function renderBookingConfirmation(props: BookingConfirmationProps): Promise<string> {
    return render(<BookingConfirmation {...props} />);
}

export interface InvoiceEmailProps {
    hotel: HotelContact & { vatRegistrationNo: string | null };
    number: string;
    issuedAt: string;
    guestName: string;
    roomNumber: string;
    checkInDate: string;
    checkOutDate: string;
    lines: { description: string; quantity: number; unitPrice: string; amount: string }[];
    totals: {
        subtotal: string;
        serviceChargeRate: string;
        serviceCharge: string;
        vatRate: string;
        vatAmount: string;
        total: string;
        paid: string;
        balance: string;
    };
}

function InvoiceEmail(p: InvoiceEmailProps) {
    const t = p.totals;
    return (
        <Layout preview={`Invoice ${p.number} from ${p.hotel.name}`} hotel={p.hotel}>
            <Heading style={{ fontSize: "20px", color: "#18181b" }}>Invoice {p.number}</Heading>
            <Text style={{ fontSize: "14px", color: "#52525b" }}>
                {p.guestName} · room {p.roomNumber} · {p.checkInDate} → {p.checkOutDate}
                <br />
                Issued {p.issuedAt}
                {p.hotel.vatRegistrationNo ? ` · BIN ${p.hotel.vatRegistrationNo}` : ""}
            </Text>
            <Section style={{ margin: "16px 0" }}>
                {p.lines.map((l, i) => (
                    <Line
                        key={i}
                        label={`${l.description} × ${l.quantity}`}
                        value={taka(l.amount)}
                    />
                ))}
                <Hr style={{ borderColor: "#e4e4e7", margin: "8px 0" }} />
                <Line label="Subtotal" value={taka(t.subtotal)} />
                <Line
                    label={`Service charge (${Number(t.serviceChargeRate)}%)`}
                    value={taka(t.serviceCharge)}
                />
                <Line label={`VAT (${Number(t.vatRate)}%)`} value={taka(t.vatAmount)} />
                <Line label="Total" value={taka(t.total)} strong />
                <Line label="Paid" value={taka(t.paid)} />
                <Line label="Balance due" value={taka(t.balance)} strong />
            </Section>
            <Text style={{ fontSize: "14px", color: "#18181b" }}>
                Thank you for staying with us.
            </Text>
        </Layout>
    );
}

export function renderInvoiceEmail(props: InvoiceEmailProps): Promise<string> {
    return render(<InvoiceEmail {...props} />);
}
