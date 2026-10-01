// Mirrors server/src/modules/reports/reports.service.ts. Money = decimal string.
export interface ReportSummary {
  range: { from: string; to: string; days: number };
  kpis: {
    totalRooms: number;
    availableRoomNights: number;
    roomNightsSold: number;
    occupancyPercent: number;
    roomRevenue: string;
    adr: string;
    revpar: string;
    avgLengthOfStay: number;
    collected: string;
    refunded: string;
    invoicedTotal: string;
    invoiceCount: number;
    bookings: number;
    cancellations: number;
    noShows: number;
  };
  daily: {
    date: string;
    occupied: number;
    occupancyPercent: number;
    roomRevenue: string;
    collected: string;
    invoiced: string;
  }[];
  byRoomType: { name: string; nights: number; revenue: string }[];
  paymentMethods: { method: string; amount: string; count: number }[];
  chargeCategories: { category: string; amount: string; count: number }[];
}

export interface ActivityItem {
  id: string;
  actorId: string | null;
  actorName: string;
  action: string;
  category: "reservation" | "room" | "billing" | "team" | "settings";
  summary: string;
  createdAt: string;
}

export interface ActivityPage {
  data: ActivityItem[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

export interface DateRange {
  from: string;
  to: string;
}
