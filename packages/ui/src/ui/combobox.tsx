"use client";

import * as React from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { Command as CommandPrimitive, defaultFilter } from "cmdk";
import { Check, ChevronsUpDown, Search, X } from "lucide-react";
import { Spinner } from "./spinner";
import { cn } from "@orion/shared/utils";

export interface ComboboxOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface ComboboxProps extends Pick<
  React.ComponentPropsWithRef<"button">,
  "id" | "ref" | "onBlur" | "aria-describedby" | "aria-invalid" | "aria-label"
> {
  options: ComboboxOption[];
  value?: string;
  selectedLabel?: string;
  onChange: (value: string | undefined) => void;
  onSearchChange?: (search: string) => void;
  searching?: boolean;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  loading?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  clearable?: boolean;
  modal?: boolean;
  className?: string;
  contentClassName?: string;
}

export function Combobox({
  options,
  value,
  selectedLabel,
  onChange,
  onSearchChange,
  searching,
  placeholder = "Select an option…",
  searchPlaceholder = "Search…",
  emptyText = "No results found.",
  loading,
  disabled,
  invalid,
  clearable = true,
  modal,
  className,
  contentClassName,
  ...triggerProps
}: ComboboxProps) {
  const [open, setOpen] = React.useState(false);
  const selected = options.find((o) => o.value === value);
  const label = selectedLabel ?? selected?.label;
  const showClear = clearable && value && label && !loading;

  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) onSearchChange?.("");
  }

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={changeOpen} modal={modal}>
      <div className="relative min-w-0">
        <PopoverPrimitive.Trigger asChild>
          <button
            {...triggerProps}
            type="button"
            disabled={disabled || loading}
            aria-invalid={invalid || triggerProps["aria-invalid"]}
            className={cn(
              "flex h-9 w-full items-center justify-between gap-2 rounded-lg border bg-surface px-3 text-sm shadow-sm outline-none transition-colors",
              "border-border",
              "focus-visible:border-border-strong focus-visible:ring-2 focus-visible:ring-ring",
              "disabled:cursor-not-allowed disabled:opacity-50",
              invalid && "border-destructive focus-visible:ring-destructive/40",
              showClear && "pr-9",
              className,
            )}
          >
            <span className={cn("truncate text-left", !label && "text-muted-foreground")}>
              {label ?? placeholder}
            </span>
            <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
              {loading ? <Spinner size="sm" /> : <ChevronsUpDown className="size-3.5" />}
            </span>
          </button>
        </PopoverPrimitive.Trigger>
        {showClear && (
          <button
            type="button"
            aria-label="Clear selection"
            disabled={disabled}
            onClick={() => onChange(undefined)}
            className="absolute inset-y-1 right-1 flex w-7 items-center justify-center rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          aria-label={searchPlaceholder}
          className={cn(
            "z-50 w-(--radix-popover-trigger-width) overflow-hidden rounded-lg border border-border bg-surface-elevated text-foreground shadow-lg glow-accent-sm",
            "data-[state=open]:animate-scale-in origin-(--radix-popover-content-transform-origin)",
            contentClassName,
          )}
        >
          <CommandPrimitive
            label={searchPlaceholder}
            shouldFilter={!onSearchChange}
            filter={(_value, search, keywords) => defaultFilter(keywords?.[0] ?? "", search)}
            className="flex max-h-(--radix-popover-content-available-height) flex-col"
          >
            <div className="flex shrink-0 items-center gap-2 border-b border-border px-3 focus-within:bg-surface-muted">
              <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              <CommandPrimitive.Input
                placeholder={searchPlaceholder}
                onValueChange={onSearchChange}
                className="min-w-0 flex-1 bg-transparent py-2.5 text-base outline-none placeholder:text-muted-foreground sm:text-sm"
              />
            </div>
            <CommandPrimitive.List className="scrollbar-thin max-h-64 min-h-0 overflow-y-auto overscroll-contain p-1">
              <CommandPrimitive.Empty className="px-2.5 py-6 text-center text-sm text-muted-foreground">
                {searching ? "Searching…" : emptyText}
              </CommandPrimitive.Empty>
              {options.map((option) => (
                <CommandPrimitive.Item
                  key={option.value}
                  value={option.value}
                  keywords={[[option.label, option.description].filter(Boolean).join(" ")]}
                  disabled={option.disabled}
                  onSelect={() => {
                    onChange(clearable && option.value === value ? undefined : option.value);
                    changeOpen(false);
                  }}
                  className={cn(
                    "relative flex cursor-pointer items-center rounded-md py-1.5 pr-8 pl-2.5 text-sm select-none",
                    "data-[selected=true]:bg-muted",
                    "data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50",
                  )}
                >
                  <span className="min-w-0">
                    <span className="block">{option.label}</span>
                    {option.description && (
                      <span className="block break-words text-xs text-muted-foreground">{option.description}</span>
                    )}
                  </span>
                  {option.value === value && (
                    <Check aria-hidden="true" className="absolute right-2.5 size-3.5 text-accent" />
                  )}
                </CommandPrimitive.Item>
              ))}
            </CommandPrimitive.List>
          </CommandPrimitive>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
