import type { ReportSummary } from "./report-types";

// Plain, relative-import-only module so it can be unit tested with node:test.

type Cell = string | number;

/** RFC 4180 quoting: wrap when the cell has a comma, quote or newline. */
export function csvCell(value: Cell): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

const rows = (table: Cell[][]) => table.map((row) => row.map(csvCell).join(",")).join("\r\n");

/**
 * The report as one CSV file: KPIs, then the daily series, then each
 * breakdown, separated by blank lines — opens straight in Excel.
 */
export function reportToCsv(r: ReportSummary): string {
  const k = r.kpis;
  const sections: Cell[][][] = [
    [
      ["Report", `${r.range.from} to ${r.range.to}`],
      ["Metric", "Value"],
      ["Rooms", k.totalRooms],
      ["Available room nights", k.availableRoomNights],
      ["Room nights sold", k.roomNightsSold],
      ["Occupancy %", k.occupancyPercent],
      ["Room revenue", k.roomRevenue],
      ["ADR", k.adr],
      ["RevPAR", k.revpar],
      ["Average length of stay", k.avgLengthOfStay],
      ["Collected", k.collected],
      ["Refunded", k.refunded],
      ["Invoiced", k.invoicedTotal],
      ["Invoices", k.invoiceCount],
      ["Bookings", k.bookings],
      ["Cancellations", k.cancellations],
      ["No-shows", k.noShows],
    ],
    [
      ["Date", "Rooms occupied", "Occupancy %", "Room revenue", "Collected", "Invoiced"],
      ...r.daily.map((d) => [d.date, d.occupied, d.occupancyPercent, d.roomRevenue, d.collected, d.invoiced]),
    ],
    [["Room type", "Nights", "Revenue"], ...r.byRoomType.map((t) => [t.name, t.nights, t.revenue])],
    [["Payment method", "Payments", "Amount"], ...r.paymentMethods.map((p) => [p.method, p.count, p.amount])],
    [["Charge category", "Charges", "Amount"], ...r.chargeCategories.map((c) => [c.category, c.count, c.amount])],
  ];
  return sections.map(rows).join("\r\n\r\n") + "\r\n";
}
