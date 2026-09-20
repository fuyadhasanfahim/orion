"use client";

import { Info } from "lucide-react";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { formatRetryAt, type PasswordResetOtpStatus } from "@/lib/password-reset-otp";

/** Server-sourced "N reset codes remaining today" line with a popover explaining the daily reset. */
export function RateLimitInfo({ status }: { status: PasswordResetOtpStatus }) {
  const atLimit = status.remaining <= 0;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <Info className="size-3.5" />
          {atLimit
            ? "No reset codes remaining today"
            : `${status.remaining} reset code${status.remaining === 1 ? "" : "s"} remaining today`}
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start">
        {atLimit ? (
          <div className="space-y-1.5">
            <p className="font-medium text-foreground">Daily reset limit reached</p>
            <p className="text-muted-foreground">
              You&rsquo;ve used {status.used} of {status.limit} reset codes today.
            </p>
            <p className="text-muted-foreground">
              You can request another code after:
              <br />
              <span className="font-medium text-foreground">
                {formatRetryAt(status.retryAt, status.timezone)}
              </span>
            </p>
            <p className="text-xs text-muted-foreground">Timezone: {status.timezone}</p>
          </div>
        ) : (
          <p className="text-muted-foreground">
            {status.remaining} of {status.limit} reset codes remaining today.
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
