import { useQuery } from "@tanstack/react-query";
import { api } from "@orion/shared/api/client";

export interface StayQuote {
  nights: { date: string; rate: string; plan: string | null }[];
  total: string;
}

export interface StayQuoteInput {
  roomId: string;
  checkInDate: string;
  checkOutDate: string;
  ratePlanId?: string;
}

/** What these nights would cost under the hotel's current rates. null = no quote. */
export function useStayQuote(input: StayQuoteInput | null) {
  return useQuery({
    queryKey: ["rate-plans", "quote", input],
    queryFn: () => {
      const params = new URLSearchParams({
        roomId: input!.roomId,
        checkInDate: input!.checkInDate,
        checkOutDate: input!.checkOutDate,
        ...(input!.ratePlanId ? { ratePlanId: input!.ratePlanId } : {}),
      });
      return api.get<StayQuote>(`/api/rate-plans/quote?${params}`);
    },
    enabled: input !== null && input.checkOutDate > input.checkInDate,
  });
}
