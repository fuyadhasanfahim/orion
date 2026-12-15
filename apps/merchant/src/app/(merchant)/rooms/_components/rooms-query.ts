export const ROOMS_QUERY_KEY = ["rooms"] as const;

// The list of RoomTypes to populate the Room form's picker. Deliberately a
// separate cache entry from the Room Types page's own query — this feature
// only ever needs id/name/capacity/basePrice for the dropdown, not the
// page's roomCount aggregation.
export const ROOM_TYPE_OPTIONS_QUERY_KEY = ["room-types", "options"] as const;

export const roomBlocksQueryKey = (roomId: string) => ["rooms", roomId, "blocks"] as const;
