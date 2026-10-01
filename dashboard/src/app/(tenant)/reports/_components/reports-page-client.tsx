"use client";

import * as React from "react";
import { Lock } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { TenantContext } from "@/lib/tenant/context";
import { can } from "@/lib/tenant/access";
import { RangePicker, rangePresets } from "./range-picker";
import { ReportSummaryView } from "./report-summary";
import { ActivityLog } from "./activity-log";
import type { DateRange } from "./report-types";

export function ReportsPageClient({ access }: { access: TenantContext["access"] }) {
  // Default: last 30 days.
  const [range, setRange] = React.useState<DateRange>(() => rangePresets()[1]!.range);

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
        <RangePicker value={range} onChange={setRange} />
      </div>

      <ReportSummaryView range={range} />
      <ActivityLog />
    </div>
  );
}
