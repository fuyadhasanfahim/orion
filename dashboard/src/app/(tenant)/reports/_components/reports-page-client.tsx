"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download, Lock, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { TenantContext } from "@/lib/tenant/context";
import { can } from "@/lib/tenant/access";
import { RangePicker, rangePresets } from "./range-picker";
import { ReportSummaryView } from "./report-summary";
import { ActivityLog } from "./activity-log";
import type { DateRange, ReportSummary } from "./report-types";
import { reportToCsv } from "./report-csv";

export function ReportsPageClient({ access }: { access: TenantContext["access"] }) {
  // Default: last 30 days.
  const [range, setRange] = React.useState<DateRange>(() => rangePresets()[1]!.range);
  const queryClient = useQueryClient();

  async function downloadCsv() {
    try {
      // Same query the summary on screen uses, so this is normally a cache hit.
      const summary = await queryClient.fetchQuery({
        queryKey: ["reports", "summary", range],
        queryFn: () => api.get<ReportSummary>(`/api/reports/summary?from=${range.from}&to=${range.to}`),
      });
      // BOM so Excel reads the file as UTF-8.
      const blob = new Blob(["\uFEFF", reportToCsv(summary)], { type: "text/csv;charset=utf-8" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `orion-report-${range.from}-to-${range.to}.csv`;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch {
      toast.error("Couldn't build the CSV. Please try again.");
    }
  }

  if (!can(access, "reports.view")) {
    return (
      <Card className="p-6">
        <EmptyState icon={<Lock />} title="No access" description="Your role doesn't include reports." />
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Reports</h1>
          <p className="text-sm text-muted-foreground">Occupancy, revenue and payments for any period, plus your team&rsquo;s activity.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <RangePicker value={range} onChange={setRange} />
          <Button variant="outline" icon={<Download />} onClick={downloadCsv}>
            CSV
          </Button>
          {/* The browser's print dialog saves a PDF; app chrome is print:hidden. */}
          <Button variant="outline" icon={<Printer />} onClick={() => window.print()}>
            PDF
          </Button>
        </div>
      </div>

      <ReportSummaryView range={range} />
      <ActivityLog />
    </div>
  );
}
