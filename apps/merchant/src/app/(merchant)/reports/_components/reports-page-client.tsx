"use client";

import { useUrlFilters } from "@orion/ui/pagination";
import { readCalendarDate } from "@orion/shared/format-date";
import { useQueryClient } from "@tanstack/react-query";
import { Download, Lock, Printer } from "lucide-react";
import { Button } from "@orion/ui/button";
import { toast } from "@orion/ui/toast";
import { api } from "@orion/shared/api/client";
import { Card } from "@orion/ui/card";
import { EmptyState } from "@orion/ui/empty-state";
import type { TenantContext } from "@/lib/tenant/context";
import type { ExportBranding } from "@/lib/export-branding";
import { ExportFooter } from "../../_components/export-footer";
import { can } from "@/lib/tenant/access";
import { RangePicker, rangePresets } from "./range-picker";
import { ReportSummaryView } from "./report-summary";
import { ActivityLog } from "./activity-log";
import type { DateRange, ReportSummary } from "./report-types";
import { reportToCsv } from "./report-csv";

export function ReportsPageClient({ access, branding }: { access: TenantContext["access"]; branding: ExportBranding }) {
  const { params, setParams } = useUrlFilters();
  const defaultRange = rangePresets()[1]!.range;
  const from = readCalendarDate(params.get("from"));
  const to = readCalendarDate(params.get("to"));
  const range: DateRange = from && to && to >= from ? { from, to } : defaultRange;
  const queryClient = useQueryClient();

  async function downloadCsv() {
    try {
      // Same query the summary on screen uses, so this is normally a cache hit.
      const summary = await queryClient.fetchQuery({
        queryKey: ["reports", "summary", range],
        queryFn: () => api.get<ReportSummary>(`/api/reports/summary?from=${range.from}&to=${range.to}`),
      });
      // BOM so Excel reads the file as UTF-8.
      const blob = new Blob(["\uFEFF", reportToCsv(summary, branding)], { type: "text/csv;charset=utf-8" });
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
          <RangePicker value={range} onChange={({ from, to }) => setParams({ from, to })} />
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
      <ExportFooter {...branding} />
    </div>
  );
}
