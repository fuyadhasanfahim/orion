import * as React from "react";
import { cn } from "@orion/shared/utils";

export interface InputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "prefix"> {
  invalid?: boolean;
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
    (
        {
            className,
            type = "text",
            invalid,
            prefix,
            suffix,
            disabled,
            ...props
        },
        ref,
    ) => {
        if (prefix || suffix) {
            return (
                <div
                    className={cn(
                        "flex h-9 items-center gap-2 rounded-lg border bg-surface px-3 text-sm shadow-sm transition-colors",
                        "border-border focus-within:border-border-strong focus-within:ring-2 focus-within:ring-ring",
                        invalid &&
                            "border-destructive focus-within:ring-destructive/40",
                        disabled && "cursor-not-allowed opacity-50",
                        className,
                    )}
                >
                    {prefix && (
                        <span className="flex shrink-0 text-muted-foreground [&_svg]:size-4">
                            {prefix}
                        </span>
                    )}
                    <input
                        ref={ref}
                        type={type}
                        disabled={disabled}
                        aria-invalid={invalid || undefined}
                        className="w-full min-w-0 bg-transparent text-foreground placeholder:text-muted-foreground outline-none disabled:cursor-not-allowed"
                        {...props}
                    />
                    {suffix && (
                        <span className="flex shrink-0 text-muted-foreground [&_svg]:size-4">
                            {suffix}
                        </span>
                    )}
                </div>
            );
        }

        return (
            <input
                ref={ref}
                type={type}
                disabled={disabled}
                aria-invalid={invalid || undefined}
                className={cn(
                    "h-9 w-full rounded-lg border bg-surface px-3 text-sm text-foreground shadow-sm transition-colors",
                    "border-border placeholder:text-muted-foreground outline-none",
                    "focus-visible:border-border-strong focus-visible:ring-2 focus-visible:ring-ring",
                    invalid &&
                        "border-destructive focus-visible:ring-destructive/40",
                    "disabled:cursor-not-allowed disabled:opacity-50",
                    className,
                )}
                {...props}
            />
        );
    },
);
Input.displayName = "Input";

export const EmailInput = React.forwardRef<
    HTMLInputElement,
    Omit<InputProps, "type">
>((props, ref) => (
    <Input
        ref={ref}
        type="email"
        autoComplete="email"
        inputMode="email"
        {...props}
    />
));
EmailInput.displayName = "EmailInput";
