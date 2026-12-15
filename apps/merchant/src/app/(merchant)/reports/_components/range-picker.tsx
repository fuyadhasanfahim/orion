"use client";

import { DatePicker } from "@orion/ui/date-picker";
import { cn } from "@orion/shared/utils";
import { todayBusinessDate } from "@orion/shared/format-date";
import type { DateRange } from "./report-types";

function shift(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Presets are computed from the hotel's business date (Asia/Dhaka), so
// "Today" means the same day the server uses.
export function rangePresets(): { id: string; label: string; range: DateRange }[] {
  const today = todayBusinessDate();
  const monthStart = `${today.slice(0, 7)}-01`;
  const lastMonthEnd = shift(monthStart, -1);
  return [
    { id: "7d", label: "Last 7 days", range: { from: shift(today, -6), to: today } },
    { id: "30d", label: "Last 30 days", range: { from: shift(today, -29), to: today } },
    { id: "month", label: "This month", range: { from: monthStart, to: today } },
    { id: "last-month", label: "Last month", range: { from: `${lastMonthEnd.slice(0, 7)}-01`, to: lastMonthEnd } },
    { id: "next-30", label: "Next 30 days", range: { from: today, to: shift(today, 29) } },
  ];
}

export function RangePicker({ value, onChange }: { value: DateRange; onChange: (range: DateRange) => void }) {
  const presets = rangePresets();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex flex-wrap rounded-lg border border-border bg-surface-muted p-0.5">
        {presets.map((p) => {
          const active = p.range.from === value.from && p.range.to === value.to;
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(p.range)}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active ? "bg-surface text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {p.label}
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-1.5">
        <div className="w-40">
          <DatePicker value={value.from} onChange={(from) => onChange({ from, to: from > value.to ? from : value.to })} />
        </div>
        <span className="text-xs text-muted-foreground">to</span>
        <div className="w-40">
          <DatePicker value={value.to} minDate={value.from} onChange={(to) => onChange({ ...value, to })} />
        </div>
      </div>
    </div>
  );
}
