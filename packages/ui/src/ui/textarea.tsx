import * as React from "react";
import { cn } from "@orion/shared/utils";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, invalid, ...props }, ref) => {
    return (
      <textarea
        ref={ref}
        aria-invalid={invalid || undefined}
        className={cn(
          "min-h-24 w-full resize-y rounded-lg border bg-surface px-3 py-2 text-sm text-foreground shadow-sm transition-colors",
          "border-border placeholder:text-muted-foreground outline-none",
          "focus-visible:border-border-strong focus-visible:ring-2 focus-visible:ring-ring",
          invalid && "border-destructive focus-visible:ring-destructive/40",
          "disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        {...props}
      />
    );
  },
);
Textarea.displayName = "Textarea";
