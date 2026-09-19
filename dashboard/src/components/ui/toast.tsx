"use client";

import { Toaster as Sonner, toast } from "sonner";

export function Toaster() {
    return (
        <Sonner
            position="bottom-right"
            toastOptions={{
                classNames: {
                    toast: "rounded-lg! border! border-border! bg-glass-surface! text-foreground! shadow-lg! backdrop-blur-xl!",
                    title: "font-medium!",
                    description: "text-muted-foreground!",
                    actionButton: "bg-primary! text-primary-foreground!",
                    cancelButton: "bg-muted! text-muted-foreground!",
                },
            }}
        />
    );
}

export { toast };
