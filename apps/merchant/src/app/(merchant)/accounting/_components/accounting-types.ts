import type { PaginationMeta } from "@/app/(merchant)/staff/_components/types";

export const EXPENSE_CATEGORIES = {
  SUPPLIES: "Supplies",
  UTILITIES: "Utilities",
  MAINTENANCE: "Maintenance",
  RENT: "Rent",
  OTHER: "Other",
} as const;

export interface Expense {
  id: string;
  paidOn: string;
  description: string;
  category: keyof typeof EXPENSE_CATEGORIES;
  amount: string;
  reference: string | null;
}

export interface ExpenseList {
  data: Expense[];
  pagination: PaginationMeta;
}

export interface AccountingOverview {
  billedRevenue: string;
  netCollections: string;
  guestPayments: string;
  companyCollections: string;
  refunds: string;
  outstanding: string;
  guestOutstanding: string;
  companyOutstanding: string;
  operatingExpenses: string;
  paidPayroll: string;
  totalExpenses: string;
  payroll: { month: string; count: number; total: string }[];
}
