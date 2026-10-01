"use client";

import * as React from "react";
import { Clock } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const HOURS = Array.from({ length: 12 }, (_, i) => i + 1); // 1..12
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5); // 00..55, 5-min steps
const PERIODS = ["AM", "PM"] as const;
type Period = (typeof PERIODS)[number];

/** "14:30" → { hour12: 2, minute: 30, period: "PM" } */
function parse(value?: string): { hour12: number; minute: number; period: Period } | null {
  const match = value?.match(/^(\d{2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  return { hour12: h % 12 === 0 ? 12 : h % 12, minute: Number(match[2]), period: h < 12 ? "AM" : "PM" };
}

function toValue(hour12: number, minute: number, period: Period): string {
  const h = (hour12 % 12) + (period === "PM" ? 12 : 0);
  return `${String(h).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function formatTime(value?: string): string | null {
  const t = parse(value);
  return t ? `${t.hour12}:${String(t.minute).padStart(2, "0")} ${t.period}` : null;
}

export interface TimePickerProps {
  /** "HH:MM", 24-hour — the API's contract. */
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  // FormField clones its child with these when a label/error is present.
  id?: string;
  invalid?: boolean;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

function Column<T extends string | number>({
  label,
  options,
  selected,
  render,
  onSelect,
}: {
  label: string;
  options: readonly T[];
  selected: T | undefined;
  render: (option: T) => string;
  onSelect: (option: T) => void;
}) {
  const listRef = React.useRef<HTMLDivElement>(null);

  // Bring the selected option into view when the popover opens.
  React.useEffect(() => {
    listRef.current?.querySelector<HTMLElement>("[aria-selected=true]")?.scrollIntoView({ block: "center" });
  }, []);

  return (
    <div className="flex flex-col">
      <p className="px-1 pb-1.5 text-center text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </p>
      <div
        ref={listRef}
        role="listbox"
        aria-label={label}
        className="scrollbar-thin flex max-h-48 flex-col gap-0.5 overflow-y-auto pr-0.5"
      >
        {options.map((option) => {
          const isSelected = option === selected;
          return (
            <button
              key={option}
              type="button"
              role="option"
              aria-selected={isSelected}
              onClick={() => onSelect(option)}
              className={cn(
                "flex h-8 w-12 shrink-0 items-center justify-center rounded-md text-sm tabular-nums outline-none transition-colors",
                "focus-visible:ring-2 focus-visible:ring-ring",
                isSelected
                  ? "bg-primary text-primary-foreground shadow-sm glow-accent-sm"
                  : "text-foreground hover:bg-muted",
              )}
            >
              {render(option)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Time input matching DatePicker: a trigger showing "2:00 PM" and a popover
 * with hour / minute / AM-PM columns. Emits "HH:MM" (24-hour) on every pick.
 */
export function TimePicker({
  value,
  onChange,
  placeholder = "Select time",
  disabled,
  id,
  invalid,
  ...aria
}: TimePickerProps) {
  const [open, setOpen] = React.useState(false);
  const current = parse(value) ?? { hour12: 12, minute: 0, period: "PM" as Period };
  const hasValue = parse(value) !== null;

  function update(next: Partial<typeof current>) {
    const merged = { ...current, ...next };
    onChange(toValue(merged.hour12, merged.minute, merged.period));
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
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
          <Clock className="size-4 shrink-0 text-muted-foreground" />
          <span className={cn("flex-1 truncate tabular-nums", !hasValue && "text-muted-foreground")}>
            {formatTime(value) ?? placeholder}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-3">
        <div className="flex gap-2">
          <Column
            label="Hour"
            options={HOURS}
            selected={hasValue ? current.hour12 : undefined}
            render={(h) => String(h)}
            onSelect={(hour12) => update({ hour12 })}
          />
          <div className="w-px bg-border" aria-hidden="true" />
          <Column
            label="Min"
            options={MINUTES}
            selected={hasValue ? current.minute : undefined}
            render={(m) => String(m).padStart(2, "0")}
            onSelect={(minute) => update({ minute })}
          />
          <div className="w-px bg-border" aria-hidden="true" />
          <Column
            label=" "
            options={PERIODS}
            selected={hasValue ? current.period : undefined}
            render={(p) => p}
            onSelect={(period) => update({ period })}
          />
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-border pt-2">
          <span className="text-sm font-medium tabular-nums text-foreground">{formatTime(value) ?? "—"}</span>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-md px-2.5 py-1 text-sm font-medium text-accent outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          >
            Done
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
