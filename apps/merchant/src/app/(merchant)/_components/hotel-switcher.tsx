"use client";

import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Combobox } from "@orion/ui/combobox";
import { toast } from "@orion/ui/toast";
import { api, ApiError } from "@orion/shared/api/client";
import type { TenantContext } from "@/lib/tenant/context";

const roleLabel = (role: string) => role.charAt(0) + role.slice(1).toLowerCase();

/** For staff who work at several hotels: pick which one you're in. */
export function HotelSwitcher({
  current,
  hotels,
}: {
  current: TenantContext["organization"];
  hotels: TenantContext["hotels"];
}) {
  const router = useRouter();
  const queryClient = useQueryClient();

  async function switchTo(organizationId: string) {
    if (organizationId === current.id) return;
    try {
      await api.post("/api/tenant/switch", { organizationId });
      router.push("/dashboard");
      router.refresh();
      // Everything cached belongs to the previous hotel: drop it and refetch
      // what's on screen (clear() alone leaves mounted queries showing it).
      await queryClient.resetQueries();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't switch hotels.");
    }
  }

  return (
    <Combobox
      aria-label="Switch hotel"
      value={current.id}
      selectedLabel={current.name}
      onChange={(value) => { if (value) void switchTo(value); }}
      options={hotels.map((hotel) => ({
        value: hotel.id,
        label: hotel.name,
        description: roleLabel(hotel.role),
      }))}
      searchPlaceholder="Search your hotels…"
      clearable={false}
      className="h-8 max-w-52 border-transparent bg-transparent px-2 shadow-none hover:bg-muted"
      contentClassName="min-w-52"
    />
  );
}
