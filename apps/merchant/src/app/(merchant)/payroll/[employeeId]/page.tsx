import { redirect } from "next/navigation";

export default async function EmployeePayrollPage({ params, searchParams }: {
  params: Promise<{ employeeId: string }>;
  searchParams: Promise<{ month?: string | string[] }>;
}) {
  const [{ employeeId }, { month }] = await Promise.all([params, searchParams]);
  const query = new URLSearchParams({ employee: employeeId, action: "edit" });
  if (typeof month === "string") query.set("month", month);
  redirect(`/payroll?${query}`);
}
