import { cn } from "@orion/shared/utils";

export function EmptyState({
    icon,
    title,
    description,
    action,
    className,
}: {
    icon?: React.ReactNode;
    title: string;
    description?: React.ReactNode;
    action?: React.ReactNode;
    className?: string;
}) {
    return (
        <div
            className={cn(
                "flex flex-col items-center gap-3 rounded-xl border border-dashed border-border py-16 text-center",
                className,
            )}
        >
            {icon && (
                <div className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground glow-accent-sm [&_svg]:size-5">
                    {icon}
                </div>
            )}
            <div className="space-y-1">
                <p className="font-medium text-foreground">{title}</p>
                {description && (
                    <p className="text-sm text-muted-foreground max-w-sm">
                        {description}
                    </p>
                )}
            </div>
            {action}
        </div>
    );
}
