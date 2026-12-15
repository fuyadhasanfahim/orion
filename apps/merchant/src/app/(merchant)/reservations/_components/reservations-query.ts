export const RESERVATIONS_QUERY_KEY = ["reservations"] as const;

// Real rooms belonging to the current organization, for the reservation
// form's room picker — the backend still snapshots the actual price, this
// is display-only.
export const ROOM_OPTIONS_QUERY_KEY = ["rooms", "options"] as const;
