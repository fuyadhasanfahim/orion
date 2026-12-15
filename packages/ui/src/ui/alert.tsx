import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { CheckCircle2, Info, TriangleAlert, CircleX } from "lucide-react";
import { cn } from "@orion/shared/utils";

const alertVariants = cva(
    "flex gap-3 rounded-lg border px-4 py-3 text-sm [&_svg]:size-4.5 [&_svg]:shrink-0 [&_svg]:mt-0.5",
    {
        variants: {
            variant: {
                info: "border-info/20 bg-info/10 text-info",
                success: "border-success/20 bg-success/10 text-success",
                warning: "border-warning/25 bg-warning/15 text-warning",
                destructive:
                    "border-destructive/20 bg-destructive/10 text-destructive",
            },
        },
        defaultVariants: {
            variant: "info",
        },
    },
);

const ICONS = {
    info: Info,
    success: CheckCircle2,
    warning: TriangleAlert,
    destructive: CircleX,
};

export interface AlertProps
    extends
        React.HTMLAttributes<HTMLDivElement>,
        VariantProps<typeof alertVariants> {
    title?: string;
}

export function Alert({
    className,
    variant = "info",
    title,
    children,
    ...props
}: AlertProps) {
    const Icon = ICONS[variant ?? "info"];
    return (
        <div
            role="alert"
            className={cn(alertVariants({ variant, className }))}
            {...props}
        >
            <Icon aria-hidden="true" />
            <div className="space-y-0.5 text-foreground/90">
                {title && (
                    <p className="font-medium text-foreground">{title}</p>
                )}
                {children && <div className="text-current/90">{children}</div>}
            </div>
        </div>
    );
}

export function FieldError({ children }: { children?: React.ReactNode }) {
    if (!children) return null;
    return (
        <p role="alert" className="text-sm text-destructive">
            {children}
        </p>
    );
}

export function PageError({
    title = "Something went wrong",
    description,
    action,
}: {
    title?: string;
    description?: React.ReactNode;
    action?: React.ReactNode;
}) {
    return (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
            <div className="flex size-11 items-center justify-center rounded-full bg-destructive/10">
                <CircleX
                    className="size-5 text-destructive"
                    aria-hidden="true"
                />
            </div>
            <div className="space-y-1">
                <p className="font-medium text-foreground">{title}</p>
                {description && (
                    <p className="text-sm text-muted-foreground">
                        {description}
                    </p>
                )}
            </div>
            {action}
        </div>
    );
}
