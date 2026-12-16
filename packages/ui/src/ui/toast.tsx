"use client";

import { Toaster as Sonner, toast } from "sonner";

export function Toaster() {
    return (
        <Sonner
            position="top-right"
            closeButton
            toastOptions={{
                classNames: {
                    toast: "rounded-lg! border! border-border! bg-surface-elevated! pr-10! text-foreground! shadow-lg!",
                    title: "font-medium!",
                    description: "text-muted-foreground!",
                    closeButton: "top-2! right-2! left-auto! size-6! transform-none! rounded-md! border-transparent! bg-transparent! text-muted-foreground! hover:bg-muted! hover:text-foreground! focus-visible:ring-2! focus-visible:ring-ring!",
                    actionButton: "bg-primary! text-primary-foreground!",
                    cancelButton: "bg-muted! text-muted-foreground!",
                },
            }}
        />
    );
}

export { toast };
