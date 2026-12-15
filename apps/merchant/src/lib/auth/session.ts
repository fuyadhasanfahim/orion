import { cache } from "react";
import { cookies } from "next/headers";
import { fetchServerSession } from "@orion/shared/auth/session";

export const getServerSession = cache(async () => {
  const cookieStore = await cookies();
  return fetchServerSession(cookieStore.toString());
});
