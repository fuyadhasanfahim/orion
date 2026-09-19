"use client";

import { motion } from "framer-motion";
import { PartyPopper } from "lucide-react";
import { Button } from "@/components/ui/button";

export function StepComplete({
  organizationName,
  loading,
  onFinish,
}: {
  organizationName: string;
  loading: boolean;
  onFinish: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center gap-4 py-4 text-center"
    >
      <span className="flex size-14 items-center justify-center rounded-full bg-success/10 text-success glow-accent-sm">
        <PartyPopper className="size-7" />
      </span>
      <div className="space-y-1.5">
        <h2 className="text-lg font-semibold text-foreground">You&rsquo;re all set</h2>
        <p className="max-w-xs text-sm text-muted-foreground">
          {organizationName} is ready on Orion. You can fine-tune everything later from Settings.
        </p>
      </div>
      <Button fullWidth loading={loading} loadingText="Setting up your dashboard…" onClick={onFinish}>
        Go to dashboard
      </Button>
    </motion.div>
  );
}
