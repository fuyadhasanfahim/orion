export const ROOMS_QUERY_KEY = ["rooms"] as const;

export const roomBlocksQueryKey = (roomId: string) => ["rooms", roomId, "blocks"] as const;
