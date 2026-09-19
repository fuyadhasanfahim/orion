"use client";

import * as React from "react";

/** Ticks down from `seconds` to 0 once started; call `restart()` to run it again. */
export function useCountdown(seconds: number) {
  const [remaining, setRemaining] = React.useState(seconds);

  React.useEffect(() => {
    if (remaining <= 0) return;
    const timer = setTimeout(() => setRemaining((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [remaining]);

  const restart = React.useCallback(() => setRemaining(seconds), [seconds]);

  return { remaining, isDone: remaining <= 0, restart };
}
