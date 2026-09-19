"use client";

import { ChevronLeft, ChevronRight, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface PaginationProps {
    page: number;
    pageCount: number;
    onPageChange: (page: number) => void;
    disabled?: boolean;
    siblingCount?: number;
    className?: string;
}

const ELLIPSIS = "ellipsis" as const;

function getPageRange(page: number, pageCount: number, siblingCount: number) {
    const totalVisible = siblingCount * 2 + 5;
    if (pageCount <= totalVisible) {
        return Array.from({ length: pageCount }, (_, i) => i + 1);
    }

    const left = Math.max(page - siblingCount, 2);
    const right = Math.min(page + siblingCount, pageCount - 1);

    const pages: (number | typeof ELLIPSIS)[] = [1];
    if (left > 2) pages.push(ELLIPSIS);
    for (let i = left; i <= right; i++) pages.push(i);
    if (right < pageCount - 1) pages.push(ELLIPSIS);
    pages.push(pageCount);
    return pages;
}

export function Pagination({
    page,
    pageCount,
    onPageChange,
    disabled,
    siblingCount = 1,
    className,
}: PaginationProps) {
    if (pageCount <= 1) return null;
    const pages = getPageRange(page, pageCount, siblingCount);

    return (
        <nav
            role="navigation"
            aria-label="Pagination"
            className={cn("flex items-center justify-center gap-1", className)}
        >
            <Button
                variant="ghost"
                size="sm"
                disabled={disabled || page <= 1}
                onClick={() => onPageChange(page - 1)}
                aria-label="Previous page"
            >
                <ChevronLeft />
                <span className="hidden sm:inline">Previous</span>
            </Button>

            <div className="flex items-center gap-1">
                {pages.map((p, i) =>
                    p === ELLIPSIS ? (
                        <span
                            key={`ellipsis-${i}`}
                            className="flex size-8 items-center justify-center text-muted-foreground"
                        >
                            <MoreHorizontal className="size-4" />
                        </span>
                    ) : (
                        <Button
                            key={p}
                            variant={p === page ? "default" : "ghost"}
                            size="sm"
                            disabled={disabled}
                            aria-current={p === page ? "page" : undefined}
                            aria-label={`Page ${p}`}
                            onClick={() => onPageChange(p)}
                            className="size-8 px-0"
                        >
                            {p}
                        </Button>
                    ),
                )}
            </div>

            <Button
                variant="ghost"
                size="sm"
                disabled={disabled || page >= pageCount}
                onClick={() => onPageChange(page + 1)}
                aria-label="Next page"
            >
                <span className="hidden sm:inline">Next</span>
                <ChevronRight />
            </Button>
        </nav>
    );
}
