import * as React from "react";
import { cn } from "@orion/shared/utils";

export function FormField({
    label,
    description,
    error,
    required,
    optional,
    className,
    children,
}: {
    label?: string;
    description?: React.ReactNode;
    error?: React.ReactNode;
    required?: boolean;
    optional?: boolean;
    className?: string;
    children: React.ReactElement<{
        id?: string;
        "aria-describedby"?: string;
        "aria-invalid"?: boolean;
        invalid?: boolean;
    }>;
}) {
    const generatedId = React.useId();
    const childId = children.props.id ?? generatedId;
    const descriptionId = description ? `${childId}-description` : undefined;
    const errorId = error ? `${childId}-error` : undefined;

    return (
        <div className={cn("space-y-1.5", className)}>
            {label && (
                <label
                    htmlFor={childId}
                    className="flex items-center gap-1 text-sm font-medium text-foreground"
                >
                    {label}
                    {required && <span className="text-destructive">*</span>}
                    {optional && (
                        <span className="text-xs font-normal text-muted-foreground">
                            (optional)
                        </span>
                    )}
                </label>
            )}
            {React.cloneElement(children, {
                id: childId,
                "aria-describedby":
                    [descriptionId, errorId].filter(Boolean).join(" ") ||
                    undefined,
                "aria-invalid": Boolean(error) || undefined,
                invalid: Boolean(error),
            })}
            {description && !error && (
                <p id={descriptionId} className="text-xs text-muted-foreground">
                    {description}
                </p>
            )}
            {error && (
                <p
                    id={errorId}
                    role="alert"
                    className="text-xs text-destructive"
                >
                    {error}
                </p>
            )}
        </div>
    );
}
