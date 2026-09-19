"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { StepIndicator } from "./step-indicator";
import { StepOrganization, type OrganizationValues } from "./step-organization";
import { StepHotel, type HotelValues } from "./step-hotel";
import { StepStaff, type StaffInvite } from "./step-staff";
import { StepComplete } from "./step-complete";
import {
  MARKET_COUNTRY,
  MARKET_CURRENCY,
  MARKET_TIMEZONE,
  mockCompleteOnboarding,
} from "@/lib/mock-auth";

const STEPS = ["Organization", "Hotel Setup", "Staff", "Complete"];

const DEFAULT_ORGANIZATION: OrganizationValues = {
  name: "",
  city: "",
  address: "",
};

const DEFAULT_HOTEL: HotelValues = { teamSize: "", description: "" };

export function OnboardingFlow() {
  const router = useRouter();
  const [step, setStep] = React.useState(0);
  const [organization, setOrganization] = React.useState(DEFAULT_ORGANIZATION);
  const [hotel, setHotel] = React.useState(DEFAULT_HOTEL);
  const [staff, setStaff] = React.useState<StaffInvite[]>([]);
  const [finishing, setFinishing] = React.useState(false);

  async function handleFinish() {
    setFinishing(true);
    await mockCompleteOnboarding({
      id: "org-" + Math.random().toString(36).slice(2, 8),
      name: organization.name,
      country: MARKET_COUNTRY,
      city: organization.city,
      address: organization.address,
      currency: MARKET_CURRENCY,
      timezone: MARKET_TIMEZONE,
      teamSize: hotel.teamSize,
    });
    router.push("/");
    router.refresh();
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
            <StepOrganization
              defaultValues={organization}
              onNext={(values) => {
                setOrganization(values);
                setStep(1);
              }}
            />
          )}
          {step === 1 && (
            <StepHotel
              defaultValues={hotel}
              onBack={() => setStep(0)}
              onNext={(values) => {
                setHotel(values);
                setStep(2);
              }}
            />
          )}
          {step === 2 && (
            <StepStaff
              defaultValues={staff}
              onBack={() => setStep(1)}
              onNext={(invites) => {
                setStaff(invites);
                setStep(3);
              }}
            />
          )}
          {step === 3 && (
            <StepComplete
              organizationName={organization.name || "Your hotel"}
              loading={finishing}
              onFinish={handleFinish}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
