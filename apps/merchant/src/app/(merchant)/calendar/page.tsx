import { redirect } from "next/navigation";

export default async function CalendarPage({ searchParams }: {
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  const { from } = await searchParams;
  const params = new URLSearchParams({ view: "calendar" });
  if (typeof from === "string") params.set("from", from);
  redirect(`/reservations?${params}`);
}
