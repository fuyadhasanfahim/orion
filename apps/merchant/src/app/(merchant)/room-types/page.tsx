import { redirect } from "next/navigation";

export default async function RoomTypesPage({ searchParams }: {
  searchParams: Promise<{ page?: string | string[]; pageSize?: string | string[] }>;
}) {
  const { page, pageSize } = await searchParams;
  const params = new URLSearchParams({ view: "types" });
  if (typeof page === "string") params.set("typePage", page);
  if (typeof pageSize === "string") params.set("typePageSize", pageSize);
  redirect(`/rooms?${params}`);
}
