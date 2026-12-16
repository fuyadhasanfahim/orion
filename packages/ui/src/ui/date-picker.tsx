"use client";

import * as React from "react";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { Button } from "./button";
import { formatCalendarDate } from "@orion/shared/format-date";
import { cn } from "@orion/shared/utils";

// Deliberately not `new Date(value)` / `toISOString()` — those round-trip
// through UTC and can shift a calendar date to the adjacent day depending on
// the viewer's browser timezone. Parsing/formatting through local Date
// components (never UTC ones) keeps the YYYY-MM-DD value round-trip exact.
export function parseDateValue(value?: string): Date | undefined {
  if (!value) return undefined;
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return undefined;
  return new Date(year, month - 1, day);
}

export function toDateValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const WEEKDAY_LABELS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export interface DatePickerProps {
  /** YYYY-MM-DD, matching the reservation API's calendar-date contract. */
  value?: string;
  onChange: (value: string) => void;
  /** YYYY-MM-DD — dates before this are disabled (e.g. check-out >= check-in). */
  minDate?: string;
  maxDate?: string;
  placeholder?: string;
  disabled?: boolean;
  // FormField clones its child with these when a label/error is present.
  id?: string;
  invalid?: boolean;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

export function DatePicker({
  value,
  onChange,
  minDate,
  maxDate,
  placeholder = "Select date",
  disabled,
  id,
  invalid,
  ...aria
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);
  const selected = parseDateValue(value);
  const [viewMonth, setViewMonth] = React.useState<Date>(() => selected ?? new Date());

  // Re-sync the visible month right when the popover opens (not on every
  // keystroke-driven `value` change elsewhere in the form) — done in the
  // open-change handler itself, not an effect, so it's not a cascading
  // render-triggering setState-in-effect.
  function handleOpenChange(next: boolean) {
    if (next) setViewMonth(selected ?? new Date());
    setOpen(next);
  }

  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(viewMonth)),
    end: endOfWeek(endOfMonth(viewMonth)),
  });

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          disabled={disabled}
          {...aria}
          className={cn(
            "flex h-9 w-full items-center gap-2 rounded-lg border bg-surface px-3 text-left text-sm shadow-sm outline-none transition-colors",
            "border-border text-foreground",
            "focus-visible:border-border-strong focus-visible:ring-2 focus-visible:ring-ring",
            invalid && "border-destructive focus-visible:ring-destructive/40",
            disabled && "cursor-not-allowed opacity-50",
          )}
        >
          <CalendarIcon className="size-4 shrink-0 text-muted-foreground" />
          <span className={cn("flex-1 truncate", !value && "text-muted-foreground")}>
            {value ? formatCalendarDate(value) : placeholder}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-3">
        <div className="flex items-center justify-between pb-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7"
            onClick={() => setViewMonth((m) => subMonths(m, 1))}
            aria-label="Previous month"
          >
            <ChevronLeft className="size-4" />
          </Button>
          <span className="text-sm font-medium text-foreground">{format(viewMonth, "MMMM yyyy")}</span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7"
            onClick={() => setViewMonth((m) => addMonths(m, 1))}
            aria-label="Next month"
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>

        <div className="grid grid-cols-7 gap-1">
          {WEEKDAY_LABELS.map((label) => (
            <div
              key={label}
              className="flex h-7 items-center justify-center text-xs font-medium text-muted-foreground"
            >
              {label}
            </div>
          ))}
          {days.map((day) => {
            const dayValue = toDateValue(day);
            const outsideMonth = !isSameMonth(day, viewMonth);
            const isSelected = selected ? isSameDay(day, selected) : false;
            const dayDisabled = (minDate !== undefined && dayValue < minDate) || (maxDate !== undefined && dayValue > maxDate);
            const todayFlag = isToday(day);

            return (
              <button
                key={dayValue}
                type="button"
                disabled={dayDisabled}
                aria-current={todayFlag ? "date" : undefined}
                aria-pressed={isSelected}
                aria-label={format(day, "d MMMM yyyy")}
                onClick={() => {
                  onChange(dayValue);
                  setOpen(false);
                }}
                className={cn(
                  "flex size-8 items-center justify-center rounded-md text-sm outline-none transition-colors",
                  "focus-visible:ring-2 focus-visible:ring-ring",
                  outsideMonth && "text-muted-foreground/50",
                  !outsideMonth && !isSelected && "text-foreground hover:bg-muted",
                  todayFlag && !isSelected && "border border-border-strong font-semibold",
                  isSelected &&
                    "bg-primary text-primary-foreground shadow-sm glow-accent-sm hover:opacity-90",
                  dayDisabled && "cursor-not-allowed opacity-30 hover:bg-transparent",
                )}
              >
                {day.getDate()}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
