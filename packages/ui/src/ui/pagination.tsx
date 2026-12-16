"use client";

import { useCallback, useEffect } from "react";
import { ChevronsLeft, ChevronLeft, ChevronRight, ChevronsRight, MoreHorizontal } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Button } from "./button";
import { Select, SelectContent, SelectItem, SelectTrigger } from "./select";
import { cn } from "@orion/shared/utils";

export const PAGE_SIZES = [20, 50, 100, 150, 200] as const;
const DEFAULT_SIZE = PAGE_SIZES[0];

type FilterValue = string | number | boolean | null | undefined;

export function useUrlFilters() {
  const params = useSearchParams();

  const setParams = useCallback((values: Record<string, FilterValue>, replace = false) => {
    const url = new URL(window.location.href);
    for (const [key, value] of Object.entries(values)) {
      if (value === null || value === undefined || value === "") url.searchParams.delete(key);
      else url.searchParams.set(key, String(value));
    }
    if (url.href === window.location.href) return;
    if (replace) window.history.replaceState(null, "", url.href);
    else window.history.pushState(null, "", url.href);
  }, []);

  return { params, setParams };
}

export function useTablePagination(scope?: string) {
  const { params, setParams } = useUrlFilters();
  const pageKey = scope ? `${scope}Page` : "page";
  const sizeKey = scope ? `${scope}PageSize` : "pageSize";
  const rawPage = Number(params.get(pageKey));
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 && rawPage <= 10_000_000 ? rawPage : 1;
  const pageSize = PAGE_SIZES.find((size) => size === Number(params.get(sizeKey))) ?? DEFAULT_SIZE;

  return {
    page,
    pageSize,
    params,
    setPage: (next: number, replace = false) => setParams({ [pageKey]: next === 1 ? null : next }, replace),
    setPageSize: (next: number) => setParams({ [sizeKey]: next === DEFAULT_SIZE ? null : next, [pageKey]: null }),
    setFilters: (filters: Record<string, FilterValue>, replace = false) =>
      setParams({ ...filters, [pageKey]: null }, replace),
  };
}

export type PageMeta = { page: number; pageSize: number; total: number; totalPages: number };

export function useClientPagination<T>(rows: readonly T[], scope?: string) {
  const state = useTablePagination(scope);
  const totalPages = Math.max(1, Math.ceil(rows.length / state.pageSize));
  const page = Math.min(state.page, totalPages);
  const offset = (page - 1) * state.pageSize;
  return {
    ...state,
    rows: rows.slice(offset, offset + state.pageSize),
    meta: { page, pageSize: state.pageSize, total: rows.length, totalPages },
  };
}

export function paginationQuery(page: number, pageSize: number) {
  return new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
}

function pageNumbers(page: number, pageCount: number) {
  const numbers = new Set<number>();
  for (let i = 1; i <= Math.min(3, pageCount); i++) numbers.add(i);
  for (let i = Math.max(1, pageCount - 2); i <= pageCount; i++) numbers.add(i);
  for (let i = Math.max(1, page - 1); i <= Math.min(pageCount, page + 1); i++) numbers.add(i);
  const visible = [...numbers].sort((a, b) => a - b);
  return visible.flatMap((number, index) => {
    const previous = visible[index - 1];
    if (previous === undefined || number - previous === 1) return [number];
    if (number - previous === 2) return [number - 1, number];
    return [`gap-${number}`, number];
  });
}

export function Pagination({
  page,
  pageCount,
  onPageChange,
  disabled,
  className,
}: {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  disabled?: boolean;
  className?: string;
}) {
  const pages = pageNumbers(page, pageCount);
  const atStart = disabled || page <= 1;
  const atEnd = disabled || page >= pageCount;

  return (
    <nav aria-label="Pagination" className={cn("flex flex-wrap items-center justify-center gap-1", className)}>
      <Button type="button" variant="ghost" size="sm" disabled={atStart} onClick={() => onPageChange(1)} aria-label="First page">
        <ChevronsLeft />
      </Button>
      <Button type="button" variant="ghost" size="sm" disabled={atStart} onClick={() => onPageChange(page - 1)} aria-label="Previous page">
        <ChevronLeft />
      </Button>
      {pages.map((item) => typeof item === "string" ? (
        <span key={item} className="flex size-7 items-center justify-center text-muted-foreground" aria-hidden="true">
          <MoreHorizontal className="size-4" />
        </span>
      ) : (
        <Button
          type="button"
          key={item}
          variant={item === page ? "default" : "ghost"}
          size="sm"
          disabled={disabled}
          aria-current={item === page ? "page" : undefined}
          aria-label={`Page ${item}`}
          onClick={() => onPageChange(item)}
          className="min-w-8 px-1"
        >
          {item}
        </Button>
      ))}
      <Button type="button" variant="ghost" size="sm" disabled={atEnd} onClick={() => onPageChange(page + 1)} aria-label="Next page">
        <ChevronRight />
      </Button>
      <Button type="button" variant="ghost" size="sm" disabled={atEnd} onClick={() => onPageChange(pageCount)} aria-label="Last page">
        <ChevronsRight />
      </Button>
    </nav>
  );
}

export function TablePagination({
  state,
  meta,
  busy,
}: {
  state: Pick<ReturnType<typeof useTablePagination>, "page" | "pageSize" | "setPage" | "setPageSize">;
  meta?: PageMeta;
  busy?: boolean;
}) {
  const { page, pageSize, setPage, setPageSize } = state;
  const currentPage = meta && Math.min(page, meta.totalPages);

  useEffect(() => {
    if (!busy && currentPage !== undefined && page !== currentPage) setPage(currentPage, true);
  }, [busy, page, currentPage, setPage]);

  if (!meta) return null;
  const first = meta.total ? (meta.page - 1) * meta.pageSize + 1 : 0;
  const last = Math.min(meta.page * meta.pageSize, meta.total);

  return (
    <div className="my-3 flex flex-wrap items-center justify-between gap-3 print:hidden">
      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <Select value={String(pageSize)} onValueChange={(value) => setPageSize(Number(value))}>
          <SelectTrigger aria-label="Rows per page" className="w-auto min-w-28">
            {pageSize} per page
          </SelectTrigger>
          <SelectContent>
            {PAGE_SIZES.map((size) => <SelectItem key={size} value={String(size)}>{size} per page</SelectItem>)}
          </SelectContent>
        </Select>
        <span aria-live="polite">{first}–{last} of {meta.total}</span>
      </div>
      <Pagination page={currentPage ?? 1} pageCount={meta.totalPages} onPageChange={setPage} disabled={busy} />
    </div>
  );
}
