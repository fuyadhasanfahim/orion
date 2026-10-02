import { test } from "node:test";
import assert from "node:assert/strict";
import { csvCell, reportToCsv } from "./report-csv.ts";
import type { ReportSummary } from "./report-types.ts";

test("cells with commas, quotes or newlines are quoted, quotes doubled", () => {
  assert.equal(csvCell("Deluxe"), "Deluxe");
  assert.equal(csvCell(12.5), "12.5");
  assert.equal(csvCell("Room 101, 102"), '"Room 101, 102"');
  assert.equal(csvCell('The "Suite"'), '"The ""Suite"""');
  assert.equal(csvCell("two\nlines"), '"two\nlines"');
});

test("the report CSV has every section, in order, with CRLF rows", () => {
  const summary: ReportSummary = {
    range: { from: "2026-10-01", to: "2026-10-02", days: 2 },
    kpis: {
      totalRooms: 10,
      availableRoomNights: 20,
      roomNightsSold: 5,
      occupancyPercent: 25,
      roomRevenue: "25000.00",
      adr: "5000.00",
      revpar: "1250.00",
      avgLengthOfStay: 2.5,
      collected: "20000.00",
      refunded: "0.00",
      invoicedTotal: "0.00",
      invoiceCount: 0,
      bookings: 3,
      cancellations: 1,
      noShows: 0,
    },
    daily: [
      { date: "2026-10-01", occupied: 2, occupancyPercent: 20, roomRevenue: "10000.00", collected: "0.00", invoiced: "0.00" },
      { date: "2026-10-02", occupied: 3, occupancyPercent: 30, roomRevenue: "15000.00", collected: "20000.00", invoiced: "0.00" },
    ],
    byRoomType: [{ name: "Deluxe, King", nights: 5, revenue: "25000.00" }],
    paymentMethods: [{ method: "BKASH", amount: "20000.00", count: 2 }],
    chargeCategories: [],
  };
  const csv = reportToCsv(summary);
  const sections = csv.trimEnd().split("\r\n\r\n");
  assert.equal(sections.length, 5);
  assert.match(sections[0]!, /^Report,2026-10-01 to 2026-10-02\r\nMetric,Value\r\nRooms,10\r\n/);
  assert.equal(sections[1]!.split("\r\n").length, 3, "header + one row per day");
  assert.equal(sections[2], 'Room type,Nights,Revenue\r\n"Deluxe, King",5,25000.00');
  assert.equal(sections[4], "Charge category,Charges,Amount", "an empty breakdown keeps its header");
});
