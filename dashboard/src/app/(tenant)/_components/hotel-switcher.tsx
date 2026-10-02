"use client";

import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Building2, Check, ChevronsUpDown } from "lucide-react";
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownLabel,
  DropdownTrigger,
} from "@/components/ui/dropdown";
import { toast } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api";
import type { TenantContext } from "@/lib/tenant/context";
import { useT } from "@/lib/i18n/provider";
import { msg } from "@/lib/i18n/translate";

const ROLE_LABEL: Record<string, string> = {
  OWNER: msg("Owner"),
  ADMIN: msg("Admin"),
  MANAGER: msg("Manager"),
  RECEPTIONIST: msg("Receptionist"),
  HOUSEKEEPER: msg("Housekeeper"),
  ACCOUNTANT: msg("Accountant"),
  MAINTENANCE: msg("Maintenance"),
};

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
  const t = useT();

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
      toast.error(err instanceof ApiError ? err.message : t("Couldn't switch hotels."));
    }
  }

  return (
    <Dropdown>
      <DropdownTrigger asChild>
        <button
          type="button"
          className="flex min-w-0 items-center gap-2 rounded-lg px-2 py-1 outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
            <Building2 className="size-3.5" />
          </span>
          <span className="truncate text-sm font-medium text-foreground">{current.name}</span>
          <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
        </button>
      </DropdownTrigger>
      <DropdownContent align="start" className="w-64">
        <DropdownLabel>{t("Your hotels")}</DropdownLabel>
        {hotels.map((hotel) => (
          <DropdownItem key={hotel.id} onSelect={() => switchTo(hotel.id)}>
            <Building2 />
            <span className="min-w-0 flex-1">
              <span className="block truncate">{hotel.name}</span>
              <span className="block text-xs text-muted-foreground">{t(ROLE_LABEL[hotel.role] ?? hotel.role)}</span>
            </span>
            {hotel.id === current.id && <Check className="text-accent" />}
          </DropdownItem>
        ))}
      </DropdownContent>
    </Dropdown>
  );
}
