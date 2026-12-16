"use client";

import { useState } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./button";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

const monthFormatter = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const shortMonthFormatter = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });
const monthOptions = Array.from({ length: 12 }, (_, index) => ({
  number: String(index + 1).padStart(2, "0"),
  label: shortMonthFormatter.format(new Date(Date.UTC(2000, index, 1))),
}));

export function formatMonthLabel(value: string) {
  return monthFormatter.format(new Date(`${value}-01T00:00:00Z`));
}

export function MonthPicker({ value, onChange, id, "aria-describedby": descriptionId }: {
  value: string;
  onChange: (value: string) => void;
  id?: string;
  "aria-describedby"?: string;
}) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(() => Number(value.slice(0, 4)));
  const label = formatMonthLabel(value);

  return (
    <Popover open={open} onOpenChange={(next) => {
      if (next) setYear(Number(value.slice(0, 4)));
      setOpen(next);
    }}>
      <PopoverTrigger asChild>
        <Button id={id} type="button" variant="outline" aria-describedby={descriptionId} className="w-full min-w-44 justify-start">
          <CalendarDays aria-hidden="true" className="text-muted-foreground" />
          {label}
          <ChevronDown aria-hidden="true" className="ml-auto text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label="Choose a pay month">
        <div className="mb-2 flex items-center justify-between gap-2">
          <Button type="button" size="icon" variant="ghost" aria-label="Previous year" disabled={year <= 1000} onClick={() => setYear(year - 1)}>
            <ChevronLeft aria-hidden="true" />
          </Button>
          <span className="font-semibold tabular-nums" aria-live="polite">{year}</span>
          <Button type="button" size="icon" variant="ghost" aria-label="Next year" disabled={year >= 9999} onClick={() => setYear(year + 1)}>
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {monthOptions.map(({ number, label }) => {
            const option = `${year}-${number}`;
            const selected = value === option;
            return (
              <Button key={number} type="button" variant={selected ? "default" : "ghost"} aria-label={formatMonthLabel(option)} aria-pressed={selected}
                onClick={() => { onChange(option); setOpen(false); }}>
                {label}
              </Button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
