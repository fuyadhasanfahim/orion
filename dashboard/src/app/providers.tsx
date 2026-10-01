"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { useState } from "react";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/toast";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            retry: 1,
          },
        },
      }),
  );

  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        {/* Centralizes prefers-reduced-motion handling for every Framer Motion
            animation in the app — no per-component opt-out needed. */}
        <MotionConfig reducedMotion="user">{children}</MotionConfig>
        <Toaster />
      </QueryClientProvider>
    </ThemeProvider>
  );
}
