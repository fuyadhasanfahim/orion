"use client";

import * as React from "react";
import { Search, X } from "lucide-react";
import { Input, type InputProps } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

export interface SearchInputProps extends Omit<InputProps, "prefix" | "suffix"> {
  loading?: boolean;
  onClear?: () => void;
}

export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  ({ className, loading, onClear, value, ...props }, ref) => {
    const hasValue = typeof value === "string" && value.length > 0;

    return (
      <Input
        ref={ref}
        type="search"
        value={value}
        placeholder="Search…"
        className={cn("[&_input::-webkit-search-cancel-button]:appearance-none", className)}
        prefix={<Search />}
        suffix={
          loading ? (
            <Spinner size="sm" />
          ) : hasValue && onClear ? (
            <button
              type="button"
              onClick={onClear}
              className="text-muted-foreground hover:text-foreground"
              aria-label="Clear search"
            >
              <X />
            </button>
          ) : null
        }
        {...props}
      />
    );
  },
);
SearchInput.displayName = "SearchInput";
