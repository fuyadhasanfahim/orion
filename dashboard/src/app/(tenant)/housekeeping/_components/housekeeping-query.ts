// Always fetched with status=ALL — the summary counts and every filter tab
// derive from this one list client-side, so a tab click never needs a
// round trip. The backend's own status filter (housekeeping.service.ts)
// exists for direct API consumers and is covered by the housekeeping E2E
// check, not by this page.
export const HOUSEKEEPING_QUERY_KEY = ["housekeeping", "rooms"] as const;
