"use client";

import type { ComponentProps } from "react";
import { Combobox } from "@orion/ui/combobox";
import { BANGLADESH_DISTRICTS } from "@/lib/onboarding-data";

const DISTRICT_OPTIONS = BANGLADESH_DISTRICTS.map((district) => ({ value: district, label: district }));

export function DistrictCombobox(props: Pick<
  ComponentProps<typeof Combobox>,
  "id" | "ref" | "onBlur" | "aria-describedby" | "aria-invalid" | "value" | "onChange" | "disabled"
>) {
  return (
    <Combobox
      {...props}
      options={DISTRICT_OPTIONS}
      selectedLabel={props.value || undefined}
      placeholder="Select a district…"
      searchPlaceholder="Search districts…"
      clearable={false}
    />
  );
}
