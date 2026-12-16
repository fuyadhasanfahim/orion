import { redirect } from "next/navigation";

export default async function InvitationsPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = new URLSearchParams({ tab: "invitations" });
  for (const [key, value] of Object.entries(await searchParams)) {
    if (typeof value === "string" && key !== "tab") query.set(key, value);
  }
  redirect(`/staff?${query}`);
}
