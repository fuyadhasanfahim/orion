"use client";

import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import { Check, ChevronRight, Circle } from "lucide-react";
import { cn } from "@/lib/utils";

export const Dropdown = DropdownMenuPrimitive.Root;
export const DropdownTrigger = DropdownMenuPrimitive.Trigger;
export const DropdownGroup = DropdownMenuPrimitive.Group;
export const DropdownSub = DropdownMenuPrimitive.Sub;
export const DropdownRadioGroup = DropdownMenuPrimitive.RadioGroup;

export function DropdownContent({
    className,
    sideOffset = 6,
    ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Content>) {
    return (
        <DropdownMenuPrimitive.Portal>
            <DropdownMenuPrimitive.Content
                sideOffset={sideOffset}
                className={cn(
                    "z-50 min-w-44 overflow-hidden rounded-lg border border-glass-border bg-glass-surface p-1 text-foreground shadow-lg glow-accent-sm backdrop-blur-xl",
                    "data-[state=open]:animate-scale-in origin-(--radix-dropdown-menu-content-transform-origin)",
                    className,
                )}
                {...props}
            />
        </DropdownMenuPrimitive.Portal>
    );
}

const itemStyles = cn(
    "relative flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-sm outline-none select-none",
    "focus:bg-muted data-[highlighted]:bg-muted",
    "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
    "[&_svg]:size-4 [&_svg]:text-muted-foreground",
);

export function DropdownItem({
    className,
    destructive,
    ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Item> & {
    destructive?: boolean;
}) {
    return (
        <DropdownMenuPrimitive.Item
            className={cn(
                itemStyles,
                destructive && "text-destructive [&_svg]:text-destructive",
                className,
            )}
            {...props}
        />
    );
}

export function DropdownCheckboxItem({
    className,
    children,
    ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.CheckboxItem>) {
    return (
        <DropdownMenuPrimitive.CheckboxItem
            className={cn(itemStyles, "pl-8", className)}
            {...props}
        >
            <DropdownMenuPrimitive.ItemIndicator className="absolute left-2.5 flex items-center text-accent">
                <Check className="size-3.5" />
            </DropdownMenuPrimitive.ItemIndicator>
            {children}
        </DropdownMenuPrimitive.CheckboxItem>
    );
}

export function DropdownRadioItem({
    className,
    children,
    ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.RadioItem>) {
    return (
        <DropdownMenuPrimitive.RadioItem
            className={cn(itemStyles, "pl-8", className)}
            {...props}
        >
            <DropdownMenuPrimitive.ItemIndicator className="absolute left-2.5 flex items-center text-accent">
                <Circle className="size-2 fill-current" />
            </DropdownMenuPrimitive.ItemIndicator>
            {children}
        </DropdownMenuPrimitive.RadioItem>
    );
}

export function DropdownLabel({
    className,
    ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Label>) {
    return (
        <DropdownMenuPrimitive.Label
            className={cn(
                "px-2.5 py-1.5 text-xs font-medium text-muted-foreground",
                className,
            )}
            {...props}
        />
    );
}

export function DropdownSeparator({
    className,
    ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Separator>) {
    return (
        <DropdownMenuPrimitive.Separator
            className={cn("my-1 h-px bg-border", className)}
            {...props}
        />
    );
}

export function DropdownSubTrigger({
    className,
    children,
    ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.SubTrigger>) {
    return (
        <DropdownMenuPrimitive.SubTrigger
            className={cn(itemStyles, "data-[state=open]:bg-muted", className)}
            {...props}
        >
            {children}
            <ChevronRight className="ml-auto size-4" />
        </DropdownMenuPrimitive.SubTrigger>
    );
}

export function DropdownSubContent({
    className,
    ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.SubContent>) {
    return (
        <DropdownMenuPrimitive.Portal>
            <DropdownMenuPrimitive.SubContent
                className={cn(
                    "z-50 min-w-40 overflow-hidden rounded-lg border border-glass-border bg-glass-surface p-1 shadow-lg glow-accent-sm backdrop-blur-xl",
                    "data-[state=open]:animate-scale-in",
                    className,
                )}
                {...props}
            />
        </DropdownMenuPrimitive.Portal>
    );
}

export const DropdownShortcut = ({
    className,
    ...props
}: React.HTMLAttributes<HTMLSpanElement>) => (
    <span
        className={cn(
            "ml-auto text-xs tracking-widest text-muted-foreground",
            className,
        )}
        {...props}
    />
);
