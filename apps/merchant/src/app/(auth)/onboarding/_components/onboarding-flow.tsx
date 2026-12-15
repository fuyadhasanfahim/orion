"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { StepIndicator } from "./step-indicator";
import { StepHotel } from "./step-hotel";
import { StepRooms } from "./step-rooms";
import { StepStaff } from "./step-staff";
import { StepComplete } from "./step-complete";
import { toast } from "@orion/ui/toast";
import { api, ApiError } from "@orion/shared/api/client";
import type { TenantContext } from "@/lib/tenant/context";

const STEPS = ["Hotel", "Rooms", "Team", "Done"];

/**
 * New hotel setup. Each step saves for real, so leaving halfway is fine:
 * coming back resumes after the hotel exists (the tenant layout sends an
 * owner here until setup is finished or skipped).
 */
export function OnboardingFlow({ token, existing }: { token?: string; existing: TenantContext | null }) {
  const router = useRouter();
  const [step, setStep] = React.useState(existing ? 1 : 0);
  const [hotelName, setHotelName] = React.useState(existing?.organization.name ?? "");
  const [trialEndsAt, setTrialEndsAt] = React.useState<string | null>(existing?.subscription.periodEnd ?? null);
  const [finishing, setFinishing] = React.useState(false);

  async function finish() {
    setFinishing(true);
    try {
      await api.post("/api/onboarding/complete");
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setFinishing(false);
      toast.error(err instanceof ApiError ? err.message : "Couldn't finish setup. Please try again.");
    }
  }

  return (
    <div>
      <StepIndicator steps={STEPS} currentStep={step} />
      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 8 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -8 }}
          transition={{ duration: 0.15, ease: "easeOut" }}
        >
          {step === 0 && (
            <StepHotel
              token={token}
              onCreated={async (name) => {
                setHotelName(name);
                // Pick up the trial end date the server set.
                const ctx = await api.get<TenantContext>("/api/tenant/context").catch(() => null);
                setTrialEndsAt(ctx?.subscription.periodEnd ?? null);
                setStep(1);
              }}
            />
          )}
          {step === 1 && <StepRooms onNext={() => setStep(2)} />}
          {step === 2 && <StepStaff onBack={() => setStep(1)} onNext={() => setStep(3)} />}
          {step === 3 && (
            <StepComplete hotelName={hotelName || "Your hotel"} trialEndsAt={trialEndsAt} loading={finishing} onFinish={finish} />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
