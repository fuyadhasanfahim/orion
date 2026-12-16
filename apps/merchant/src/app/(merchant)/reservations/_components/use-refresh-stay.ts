"use client";

import { useQueryClient } from "@tanstack/react-query";
import { INVOICES_QUERY_KEY, OPEN_FOLIOS_QUERY_KEY, folioQueryKey } from "@orion/shared/billing";
import { ROOMS_QUERY_KEY } from "@/app/(merchant)/rooms/_components/rooms-query";
import { HOUSEKEEPING_QUERY_KEY } from "@/app/(merchant)/housekeeping/_components/housekeeping-query";
import { STATS_QUERY_KEY } from "@/app/(merchant)/_components/page-stats";
import { RESERVATIONS_QUERY_KEY } from "./reservations-query";

/** Everything a stay change can affect: the stay, its room(s), its folio, stats. */
export function useRefreshStay(reservationId: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [
        RESERVATIONS_QUERY_KEY,
        ROOMS_QUERY_KEY,
        HOUSEKEEPING_QUERY_KEY,
        STATS_QUERY_KEY,
        INVOICES_QUERY_KEY,
        OPEN_FOLIOS_QUERY_KEY,
        folioQueryKey(reservationId),
      ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );
}
