"use client";

import * as React from "react";
import { getClientMockSession } from "./mock-session";
import type { MockSession } from "./types";

const noop = () => () => {};

/** Reads the live client-side mock session without a hydration mismatch. */
export function useMockSession(): MockSession | null {
  return React.useSyncExternalStore(noop, getClientMockSession, () => null);
}
