"use client";

import {
  type ReactTable,
  type RowData,
  type TableFeatures,
  flexRender,
} from "@tanstack/react-table";
import { motion } from "framer-motion";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { PageError } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";

export interface DataTableProps<TFeatures extends TableFeatures, TData extends RowData> {
  table: ReactTable<TFeatures, TData>;
  loading?: boolean;
  error?: React.ReactNode;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: React.ReactNode;
  emptyIcon?: React.ReactNode;
}

export function DataTable<TFeatures extends TableFeatures, TData extends RowData>({
  table,
  loading,
  error,
  onRetry,
  emptyTitle = "No results",
  emptyDescription,
  emptyIcon,
}: DataTableProps<TFeatures, TData>) {
  const columnCount = table.getAllLeafColumns().length;
  const rows = table.getRowModel().rows;

  return (
    <Table>
      <TableHeader>
        {table.getHeaderGroups().map((headerGroup) => (
          <TableRow key={headerGroup.id}>
            {headerGroup.headers.map((header) => (
              <TableHead key={header.id} colSpan={header.colSpan}>
                {header.isPlaceholder
                  ? null
                  : flexRender(header.column.columnDef.header, header.getContext())}
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {error ? (
          <TableRow>
            <TableCell colSpan={columnCount}>
              <PageError
                description={error}
                action={
                  onRetry && (
                    <button onClick={onRetry} className="text-sm font-medium text-accent hover:underline">
                      Try again
                    </button>
                  )
                }
              />
            </TableCell>
          </TableRow>
        ) : loading ? (
          Array.from({ length: 5 }).map((_, i) => (
            <TableRow key={i}>
              {Array.from({ length: columnCount }).map((_, j) => (
                <TableCell key={j}>
                  <Skeleton className="h-4 w-full max-w-40" />
                </TableCell>
              ))}
            </TableRow>
          ))
        ) : rows.length === 0 ? (
          <TableRow>
            <TableCell colSpan={columnCount}>
              <EmptyState icon={emptyIcon} title={emptyTitle} description={emptyDescription} />
            </TableCell>
          </TableRow>
        ) : (
          rows.map((row, index) => (
            <motion.tr
              key={row.id}
              data-state={"getIsSelected" in row && row.getIsSelected() ? "selected" : undefined}
              className="transition-colors hover:bg-muted/60 data-[state=selected]:bg-muted"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.15, delay: Math.min(index, 8) * 0.015 }}
            >
              {row.getAllCells().map((cell) => (
                <TableCell key={cell.id}>
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </TableCell>
              ))}
            </motion.tr>
          ))
        )}
      </TableBody>
    </Table>
  );
}
