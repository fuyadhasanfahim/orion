"use client";

import { GuestsTable } from "./guests-table";
import { GuestStatCards } from "@/app/(tenant)/_components/page-stats";

export function GuestsPageClient() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Guests</h1>
        <p className="text-sm text-muted-foreground">
          Manage your hotel&rsquo;s guests and reservation history.
        </p>
      </div>

      <GuestStatCards />

      <GuestsTable />
    </div>
  );
}
